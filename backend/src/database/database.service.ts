import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as path from 'path';
import * as fs from 'fs';

// Node 22.13+ / Node 24+ Native SQLite DatabaseSync
let DatabaseSync: any;
try {
  // @ts-ignore
  ({ DatabaseSync } = require('node:sqlite'));
} catch (err: any) {
  throw new Error(
    `Built-in 'node:sqlite' is unavailable on Node.js ${process.version}. Upgrade to Node.js 22.13+ or Node.js 24 LTS (Windows: 'winget install OpenJS.NodeJS.LTS' or 'nvm install 24 && nvm use 24'), or run the PortGrid Docker image (node:24-alpine). Original error: ${err?.message || err}`,
  );
}

const resolveDataDir = (): string => {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  const candidates = [
    path.join(process.cwd(), 'data'),
    path.join(process.cwd(), 'backend', 'data'),
    path.join(process.cwd(), 'infradock', 'backend', 'data'),
    path.join(__dirname, '..', '..', 'data'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const fallback = path.join(process.cwd(), 'data');
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
};

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private db: any;

  constructor() {
    this.ensureInitialized();
  }

  ensureInitialized() {
    if (this.db) return;
    try {
      const dataDir = resolveDataDir();
      const dbPath = path.join(dataDir, 'portgrid.db');
      this.db = new DatabaseSync(dbPath);
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA foreign_keys = ON;');
      this.applyMigrations();
      this.migrateFromInstancesJson(dataDir);
      this.logger.log(`Native SQLite database initialized at ${dbPath}`);
    } catch (err: any) {
      this.logger.error(`Error initializing SQLite database: ${err.message}`);
    }
  }

  onModuleInit() {
    this.ensureInitialized();
  }

  onModuleDestroy() {
    if (this.db) {
      try {
        this.db.close();
      } catch (err: any) {
        this.logger.warn(`Error closing SQLite: ${err.message}`);
      }
    }
  }

  private applyMigrations() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS services (
        id TEXT PRIMARY KEY,
        blueprintId TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'STOPPED',
        healthStatus TEXT DEFAULT 'UNKNOWN',
        healthMessage TEXT,
        healthSuggestion TEXT,
        workspaceId TEXT NOT NULL DEFAULT 'personal',
        projectId TEXT,
        projectName TEXT,
        enginePort INTEGER,
        uiPort INTEGER,
        ports TEXT DEFAULT '[]',
        engineContainerId TEXT,
        uiContainerId TEXT,
        engineContainerName TEXT,
        uiContainerName TEXT,
        volumes TEXT DEFAULT '[]',
        secrets TEXT DEFAULT '{}',
        connectionStrings TEXT DEFAULT '{}',
        uiUrl TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS metrics_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        serviceId TEXT NOT NULL,
        sampledAt TEXT NOT NULL,
        cpuPercent REAL DEFAULT 0,
        memoryUsageBytes INTEGER DEFAULT 0,
        memoryLimitBytes INTEGER DEFAULT 0,
        memoryPercent REAL DEFAULT 0,
        networkRxBytes INTEGER DEFAULT 0,
        networkTxBytes INTEGER DEFAULT 0,
        FOREIGN KEY (serviceId) REFERENCES services(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_metrics_service_time 
        ON metrics_history(serviceId, sampledAt DESC);

      CREATE TABLE IF NOT EXISTS health_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        serviceId TEXT NOT NULL,
        eventType TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'INFO',
        message TEXT,
        suggestion TEXT,
        createdAt TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_health_service 
        ON health_events(serviceId, createdAt DESC);

      CREATE TABLE IF NOT EXISTS canvas_topology (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workspaceId TEXT NOT NULL,
        fromServiceId TEXT NOT NULL,
        toServiceId TEXT NOT NULL,
        wireType TEXT DEFAULT 'tcp',
        confirmed INTEGER DEFAULT 0,
        source TEXT DEFAULT 'manual',
        createdAt TEXT NOT NULL,
        UNIQUE(workspaceId, fromServiceId, toServiceId)
      );

      CREATE INDEX IF NOT EXISTS idx_topology_workspace 
        ON canvas_topology(workspaceId);

      CREATE TABLE IF NOT EXISTS canvas_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        category TEXT DEFAULT 'custom',
        tags TEXT DEFAULT '[]',
        nodes TEXT NOT NULL,
        connections TEXT NOT NULL,
        shapes TEXT DEFAULT '[]',
        workspaceId TEXT DEFAULT 'personal',
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_templates_workspace
        ON canvas_templates(workspaceId);

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT NOT NULL,
        workspaceId TEXT NOT NULL DEFAULT 'personal',
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        environment TEXT DEFAULT 'development',
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        PRIMARY KEY (workspaceId, id)
      );

      CREATE TABLE IF NOT EXISTS vault_folders (
        id TEXT PRIMARY KEY,
        workspaceId TEXT NOT NULL DEFAULT 'personal',
        projectId TEXT NOT NULL,
        name TEXT NOT NULL,
        path TEXT NOT NULL,
        parentPath TEXT NOT NULL DEFAULT '',
        sourceServiceId TEXT,
        isAuto INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        UNIQUE(workspaceId, projectId, path)
      );

      CREATE INDEX IF NOT EXISTS idx_vault_folders_project
        ON vault_folders(workspaceId, projectId);

      CREATE TABLE IF NOT EXISTS vault_secrets (
        id TEXT PRIMARY KEY,
        workspaceId TEXT NOT NULL DEFAULT 'personal',
        projectId TEXT NOT NULL,
        folder TEXT NOT NULL DEFAULT '',
        keyName TEXT NOT NULL,
        encryptedValue TEXT NOT NULL,
        scope TEXT NOT NULL DEFAULT '*',
        sourceServiceId TEXT,
        isAuto INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        UNIQUE(workspaceId, projectId, folder, keyName)
      );

      CREATE INDEX IF NOT EXISTS idx_vault_project
        ON vault_secrets(workspaceId, projectId);

      CREATE TABLE IF NOT EXISTS project_manifests (
        id TEXT PRIMARY KEY,
        workspaceId TEXT NOT NULL DEFAULT 'personal',
        projectId TEXT NOT NULL,
        fileType TEXT NOT NULL,
        content TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        UNIQUE(workspaceId, projectId, fileType)
      );

      CREATE INDEX IF NOT EXISTS idx_manifests_project
        ON project_manifests(workspaceId, projectId);
    `);

    // Ensure backwards-compatible columns exist on existing databases
    try {
      this.db.exec("ALTER TABLE services ADD COLUMN ports TEXT DEFAULT '[]';");
    } catch {}
    try {
      this.db.exec("ALTER TABLE services ADD COLUMN engineContainerName TEXT;");
    } catch {}
    try {
      this.db.exec("ALTER TABLE services ADD COLUMN uiContainerName TEXT;");
    } catch {}

    // Upgrade legacy vault_secrets table (without `folder`) to support folder-scoped uniqueness
    try {
      const cols = this.db.prepare("PRAGMA table_info('vault_secrets')").all() as Array<{ name: string }>;
      const hasFolder = cols.some((c) => c.name === 'folder');
      if (!hasFolder) {
        this.db.exec(`
          CREATE TABLE vault_secrets_v2 (
            id TEXT PRIMARY KEY,
            workspaceId TEXT NOT NULL DEFAULT 'personal',
            projectId TEXT NOT NULL,
            folder TEXT NOT NULL DEFAULT '',
            keyName TEXT NOT NULL,
            encryptedValue TEXT NOT NULL,
            scope TEXT NOT NULL DEFAULT '*',
            sourceServiceId TEXT,
            isAuto INTEGER NOT NULL DEFAULT 0,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL,
            UNIQUE(workspaceId, projectId, folder, keyName)
          );
          INSERT INTO vault_secrets_v2 (id, workspaceId, projectId, folder, keyName, encryptedValue, scope, createdAt, updatedAt)
          SELECT workspaceId || ':' || projectId || '::' || keyName, workspaceId, projectId, '', keyName, encryptedValue, scope, createdAt, updatedAt
          FROM vault_secrets;
          DROP TABLE vault_secrets;
          ALTER TABLE vault_secrets_v2 RENAME TO vault_secrets;
          CREATE INDEX IF NOT EXISTS idx_vault_project ON vault_secrets(workspaceId, projectId);
        `);
        this.logger.log('Migrated vault_secrets schema to support project folders cleanly.');
      }
    } catch (err: any) {
      this.logger.warn(`vault_secrets migration note: ${err.message}`);
    }

    // Prune metrics older than 7 days
    try {
      const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const stmt = this.db.prepare('DELETE FROM metrics_history WHERE sampledAt < ?');
      stmt.run(cutoff);
    } catch {}
  }

  /**
   * Seamless zero-data-loss migration from instances.json on initial boot
   */
  private migrateFromInstancesJson(dataDir: string) {
    try {
      const jsonPath = path.join(dataDir, 'instances.json');
      if (!fs.existsSync(jsonPath)) return;

      const countRow = this.db.prepare('SELECT COUNT(*) as cnt FROM services').get();
      if (countRow && countRow.cnt > 0) return; // already populated

      const content = fs.readFileSync(jsonPath, 'utf-8');
      const instances = JSON.parse(content);
      if (!Array.isArray(instances) || instances.length === 0) return;

      for (const inst of instances) {
        this.saveService(inst);
      }
      this.logger.log(`Migrated ${instances.length} service instances from instances.json to SQLite`);
    } catch (err: any) {
      this.logger.warn(`Migration from instances.json note: ${err.message}`);
    }
  }

  // === SERVICES CRUD ===

  saveService(instance: any): void {
    this.ensureInitialized();
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO services (
        id, blueprintId, name, status, healthStatus, healthMessage, healthSuggestion,
        workspaceId, projectId, projectName, enginePort, uiPort, ports,
        engineContainerId, uiContainerId, engineContainerName, uiContainerName,
        volumes, secrets, connectionStrings, uiUrl, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        status = excluded.status,
        healthStatus = COALESCE(excluded.healthStatus, services.healthStatus),
        healthMessage = excluded.healthMessage,
        healthSuggestion = excluded.healthSuggestion,
        workspaceId = excluded.workspaceId,
        projectId = excluded.projectId,
        projectName = excluded.projectName,
        enginePort = excluded.enginePort,
        uiPort = excluded.uiPort,
        ports = excluded.ports,
        engineContainerId = excluded.engineContainerId,
        uiContainerId = excluded.uiContainerId,
        engineContainerName = excluded.engineContainerName,
        uiContainerName = excluded.uiContainerName,
        volumes = excluded.volumes,
        secrets = excluded.secrets,
        connectionStrings = excluded.connectionStrings,
        uiUrl = excluded.uiUrl,
        updatedAt = excluded.updatedAt
    `);

    stmt.run(
      instance.id,
      instance.blueprintId,
      instance.name,
      instance.status || 'STOPPED',
      instance.healthStatus || 'UNKNOWN',
      instance.healthMessage || null,
      instance.healthSuggestion || null,
      instance.workspaceId || 'personal',
      instance.projectId || null,
      instance.projectName || null,
      instance.enginePort || null,
      instance.uiPort || null,
      typeof instance.ports === 'string' ? instance.ports : JSON.stringify(instance.ports || []),
      instance.engineContainerId || null,
      instance.uiContainerId || null,
      instance.engineContainerName || null,
      instance.uiContainerName || null,
      typeof instance.volumes === 'string' ? instance.volumes : JSON.stringify(instance.volumes || []),
      typeof instance.secrets === 'string' ? instance.secrets : JSON.stringify(instance.secrets || {}),
      typeof instance.connectionStrings === 'string' ? instance.connectionStrings : JSON.stringify(instance.connectionStrings || {}),
      instance.uiUrl || null,
      instance.createdAt || now,
      now,
    );
  }

  loadAllServices(workspaceId?: string): any[] {
    this.ensureInitialized();
    let rows: any[];
    if (workspaceId) {
      rows = this.db.prepare('SELECT * FROM services WHERE workspaceId = ? ORDER BY createdAt DESC').all(workspaceId);
    } else {
      rows = this.db.prepare('SELECT * FROM services ORDER BY createdAt DESC').all();
    }
    return rows.map((r) => this.deserializeService(r));
  }

  loadServiceById(id: string): any | null {
    const row = this.db.prepare('SELECT * FROM services WHERE id = ?').get(id);
    return row ? this.deserializeService(row) : null;
  }

  updateServiceStatus(id: string, status: string): void {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE services SET status = ?, updatedAt = ? WHERE id = ?').run(status, now, id);
  }

  updateServiceHealth(id: string, healthStatus: string, healthMessage?: string, healthSuggestion?: string): void {
    const now = new Date().toISOString();
    this.db.prepare(`
      UPDATE services 
      SET healthStatus = ?, healthMessage = ?, healthSuggestion = ?, updatedAt = ? 
      WHERE id = ?
    `).run(healthStatus, healthMessage || null, healthSuggestion || null, now, id);
  }

  updateServiceContainerIds(id: string, engineContainerId?: string, uiContainerId?: string): void {
    const now = new Date().toISOString();
    this.db.prepare(`
      UPDATE services 
      SET engineContainerId = ?, uiContainerId = ?, updatedAt = ? 
      WHERE id = ?
    `).run(engineContainerId || null, uiContainerId || null, now, id);
  }

  deleteService(id: string): void {
    this.deleteServiceCompletely(id);
  }

  deleteServiceCompletely(id: string): void {
    try {
      this.db.prepare('DELETE FROM canvas_topology WHERE fromServiceId = ? OR toServiceId = ?').run(id, id);
      this.db.prepare('DELETE FROM health_events WHERE serviceId = ?').run(id);
      this.db.prepare('DELETE FROM metrics_history WHERE serviceId = ?').run(id);
      this.db.prepare('DELETE FROM services WHERE id = ?').run(id);
      this.logger.log(`Purged SQLite records for service: ${id}`);
    } catch (err: any) {
      this.logger.warn(`Notice purging SQLite records for service ${id}: ${err.message}`);
    }
  }

  deleteProjectCompletely(projectId: string, workspaceId?: string): string[] {
    try {
      let rows: any[];
      if (workspaceId) {
        rows = this.db
          .prepare(
            "SELECT id FROM services WHERE (projectId = ? OR (projectId IS NULL AND ? = 'fintech-core')) AND workspaceId = ?",
          )
          .all(projectId, projectId, workspaceId);
      } else {
        rows = this.db
          .prepare(
            "SELECT id FROM services WHERE projectId = ? OR (projectId IS NULL AND ? = 'fintech-core')",
          )
          .all(projectId, projectId);
      }
      const ids: string[] = rows.map((r) => r.id);
      for (const id of ids) {
        this.deleteServiceCompletely(id);
      }
      if (workspaceId) {
        this.db.prepare('DELETE FROM vault_secrets WHERE projectId = ? AND workspaceId = ?').run(projectId, workspaceId);
        this.db.prepare('DELETE FROM vault_folders WHERE projectId = ? AND workspaceId = ?').run(projectId, workspaceId);
        this.db.prepare('DELETE FROM project_manifests WHERE projectId = ? AND workspaceId = ?').run(projectId, workspaceId);
        this.db.prepare('DELETE FROM projects WHERE id = ? AND workspaceId = ?').run(projectId, workspaceId);
      } else {
        this.db.prepare('DELETE FROM vault_secrets WHERE projectId = ?').run(projectId);
        this.db.prepare('DELETE FROM vault_folders WHERE projectId = ?').run(projectId);
        this.db.prepare('DELETE FROM project_manifests WHERE projectId = ?').run(projectId);
        this.db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
      }
      this.logger.log(`Purged SQLite records for project: ${projectId} (${ids.length} services)`);
      return ids;
    } catch (err: any) {
      this.logger.warn(`Notice purging SQLite records for project ${projectId}: ${err.message}`);
      return [];
    }
  }

  // === METRICS HISTORY ===

  saveMetricSnapshot(serviceId: string, metrics: any): void {
    const stmt = this.db.prepare(`
      INSERT INTO metrics_history (
        serviceId, sampledAt, cpuPercent, memoryUsageBytes,
        memoryLimitBytes, memoryPercent, networkRxBytes, networkTxBytes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      serviceId,
      new Date().toISOString(),
      metrics.cpuPercent || 0,
      metrics.memoryUsageBytes || 0,
      metrics.memoryLimitBytes || 0,
      metrics.memoryPercent || 0,
      metrics.networkRxBytes || 0,
      metrics.networkTxBytes || 0,
    );
  }

  getMetricsHistory(serviceId: string, hours = 24): any[] {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
    return this.db.prepare(`
      SELECT * FROM metrics_history 
      WHERE serviceId = ? AND sampledAt > ? 
      ORDER BY sampledAt ASC
    `).all(serviceId, cutoff);
  }

  getLatestMetrics(serviceId: string): any | null {
    return this.db.prepare(`
      SELECT * FROM metrics_history 
      WHERE serviceId = ? 
      ORDER BY sampledAt DESC LIMIT 1
    `).get(serviceId) || null;
  }

  // === HEALTH EVENTS ===

  saveHealthEvent(serviceId: string, event: { type: string; severity: string; message: string; suggestion?: string }): void {
    const stmt = this.db.prepare(`
      INSERT INTO health_events (serviceId, eventType, severity, message, suggestion, createdAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(serviceId, event.type, event.severity, event.message, event.suggestion || null, new Date().toISOString());
  }

  getHealthEvents(serviceId: string, limit = 20): any[] {
    return this.db.prepare(`
      SELECT * FROM health_events 
      WHERE serviceId = ? 
      ORDER BY createdAt DESC LIMIT ?
    `).all(serviceId, limit);
  }

  // === CANVAS TOPOLOGY ===

  saveTopologyEdge(edge: { workspaceId: string; fromServiceId: string; toServiceId: string; wireType?: string; confirmed?: boolean; source?: string }): void {
    const stmt = this.db.prepare(`
      INSERT INTO canvas_topology (workspaceId, fromServiceId, toServiceId, wireType, confirmed, source, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(workspaceId, fromServiceId, toServiceId) DO UPDATE SET
        wireType = excluded.wireType,
        confirmed = excluded.confirmed,
        source = excluded.source
    `);
    stmt.run(
      edge.workspaceId,
      edge.fromServiceId,
      edge.toServiceId,
      edge.wireType || 'tcp',
      edge.confirmed ? 1 : 0,
      edge.source || 'manual',
      new Date().toISOString(),
    );
  }

  getTopologyEdges(workspaceId: string): any[] {
    return this.db.prepare(`
      SELECT * FROM canvas_topology 
      WHERE workspaceId = ? 
      ORDER BY createdAt ASC
    `).all(workspaceId);
  }

  deleteTopologyEdge(workspaceId: string, fromServiceId: string, toServiceId: string): void {
    this.db.prepare(`
      DELETE FROM canvas_topology 
      WHERE workspaceId = ? AND fromServiceId = ? AND toServiceId = ?
    `).run(workspaceId, fromServiceId, toServiceId);
  }

  saveTemplate(template: {
    id: string;
    name: string;
    description?: string;
    category?: string;
    tags?: string[];
    nodes: any[];
    connections: any[];
    shapes?: any[];
    workspaceId?: string;
  }): void {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO canvas_templates (
        id, name, description, category, tags, nodes, connections, shapes, workspaceId, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        category = excluded.category,
        tags = excluded.tags,
        nodes = excluded.nodes,
        connections = excluded.connections,
        shapes = excluded.shapes,
        updatedAt = excluded.updatedAt
    `);
    stmt.run(
      template.id,
      template.name,
      template.description || '',
      template.category || 'custom',
      JSON.stringify(template.tags || []),
      JSON.stringify(template.nodes || []),
      JSON.stringify(template.connections || []),
      JSON.stringify(template.shapes || []),
      template.workspaceId || 'personal',
      now,
      now,
    );
    this.logger.log(`Saved canvas template: "${template.name}" (${template.id})`);
  }

  loadAllTemplates(workspaceId?: string): any[] {
    const targetWs = workspaceId || 'personal';
    const rows = this.db.prepare(`
      SELECT * FROM canvas_templates
      WHERE workspaceId = ? OR workspaceId = 'all' OR workspaceId = 'default'
      ORDER BY createdAt DESC
    `).all(targetWs);

    return rows.map((r: any) => ({
      ...r,
      tags: this.parseJson(r.tags, []),
      nodes: this.parseJson(r.nodes, []),
      connections: this.parseJson(r.connections, []),
      shapes: this.parseJson(r.shapes, []),
    }));
  }

  deleteTemplate(id: string): void {
    this.db.prepare('DELETE FROM canvas_templates WHERE id = ?').run(id);
    this.logger.log(`Deleted canvas template: ${id}`);
  }

  // === PROJECTS CRUD ===

  saveProject(project: {
    id: string;
    workspaceId?: string;
    name: string;
    description?: string;
    environment?: string;
    createdAt?: string;
  }): void {
    this.ensureInitialized();
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO projects (id, workspaceId, name, description, environment, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(workspaceId, id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        environment = excluded.environment,
        updatedAt = excluded.updatedAt
    `);
    stmt.run(
      project.id,
      project.workspaceId || 'personal',
      project.name,
      project.description || '',
      project.environment || 'development',
      project.createdAt || now,
      now,
    );
  }

  loadProjects(workspaceId?: string): any[] {
    this.ensureInitialized();
    const ws = workspaceId || 'personal';
    return this.db
      .prepare('SELECT * FROM projects WHERE workspaceId = ? ORDER BY createdAt DESC')
      .all(ws);
  }

  loadProjectById(projectId: string, workspaceId?: string): any | null {
    this.ensureInitialized();
    const ws = workspaceId || 'personal';
    return this.db
      .prepare('SELECT * FROM projects WHERE id = ? AND workspaceId = ?')
      .get(projectId, ws) || null;
  }

  // === PROJECT VAULT FOLDERS & SECRETS CRUD ===

  saveVaultFolder(folder: {
    workspaceId?: string;
    projectId: string;
    name: string;
    path: string;
    parentPath?: string;
    sourceServiceId?: string | null;
    isAuto?: boolean;
  }): void {
    this.ensureInitialized();
    const ws = folder.workspaceId || 'personal';
    const now = new Date().toISOString();
    const id = `${ws}:${folder.projectId}:${folder.path}`;
    this.db.prepare(`
      INSERT INTO vault_folders (id, workspaceId, projectId, name, path, parentPath, sourceServiceId, isAuto, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(workspaceId, projectId, path) DO UPDATE SET
        name = excluded.name,
        parentPath = excluded.parentPath,
        sourceServiceId = COALESCE(excluded.sourceServiceId, vault_folders.sourceServiceId),
        isAuto = CASE WHEN excluded.isAuto = 1 THEN 1 ELSE vault_folders.isAuto END,
        updatedAt = excluded.updatedAt
    `).run(
      id,
      ws,
      folder.projectId,
      folder.name,
      folder.path,
      folder.parentPath || '',
      folder.sourceServiceId || null,
      folder.isAuto ? 1 : 0,
      now,
      now,
    );
  }

  loadVaultFolders(workspaceId: string, projectId: string): any[] {
    this.ensureInitialized();
    return this.db
      .prepare('SELECT * FROM vault_folders WHERE workspaceId = ? AND projectId = ? ORDER BY isAuto ASC, path ASC')
      .all(workspaceId || 'personal', projectId);
  }

  deleteVaultFolder(workspaceId: string, projectId: string, folderPath: string): { deletedSecrets: number; deletedFolders: number } {
    this.ensureInitialized();
    const ws = workspaceId || 'personal';
    const prefix = `${folderPath}/%`;
    const secRes = this.db
      .prepare('DELETE FROM vault_secrets WHERE workspaceId = ? AND projectId = ? AND (folder = ? OR folder LIKE ?)')
      .run(ws, projectId, folderPath, prefix);
    const fldRes = this.db
      .prepare('DELETE FROM vault_folders WHERE workspaceId = ? AND projectId = ? AND (path = ? OR path LIKE ?)')
      .run(ws, projectId, folderPath, prefix);
    return {
      deletedSecrets: secRes?.changes || 0,
      deletedFolders: fldRes?.changes || 0,
    };
  }

  deleteVaultByServiceId(workspaceId: string, projectId: string, serviceId: string): void {
    this.ensureInitialized();
    const ws = workspaceId || 'personal';
    this.db
      .prepare('DELETE FROM vault_secrets WHERE workspaceId = ? AND projectId = ? AND sourceServiceId = ?')
      .run(ws, projectId, serviceId);
    this.db
      .prepare('DELETE FROM vault_folders WHERE workspaceId = ? AND projectId = ? AND sourceServiceId = ?')
      .run(ws, projectId, serviceId);
  }

  saveVaultSecret(secret: {
    workspaceId?: string;
    projectId: string;
    folder?: string;
    keyName: string;
    encryptedValue: string;
    scope?: string;
    sourceServiceId?: string | null;
    isAuto?: boolean;
  }): void {
    this.ensureInitialized();
    const ws = secret.workspaceId || 'personal';
    const folder = secret.folder || '';
    const now = new Date().toISOString();
    const id = `${ws}:${secret.projectId}:${folder}:${secret.keyName}`;
    this.db.prepare(`
      INSERT INTO vault_secrets (id, workspaceId, projectId, folder, keyName, encryptedValue, scope, sourceServiceId, isAuto, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(workspaceId, projectId, folder, keyName) DO UPDATE SET
        encryptedValue = excluded.encryptedValue,
        scope = excluded.scope,
        sourceServiceId = COALESCE(excluded.sourceServiceId, vault_secrets.sourceServiceId),
        isAuto = CASE WHEN excluded.isAuto = 1 THEN 1 ELSE vault_secrets.isAuto END,
        updatedAt = excluded.updatedAt
    `).run(
      id,
      ws,
      secret.projectId,
      folder,
      secret.keyName,
      secret.encryptedValue,
      secret.scope || '*',
      secret.sourceServiceId || null,
      secret.isAuto ? 1 : 0,
      now,
      now,
    );
  }

  loadVaultSecrets(workspaceId: string, projectId: string, folder?: string): any[] {
    this.ensureInitialized();
    const ws = workspaceId || 'personal';
    if (folder !== undefined && folder !== 'ALL') {
      if (folder === '') {
        return this.db
          .prepare("SELECT * FROM vault_secrets WHERE workspaceId = ? AND projectId = ? AND folder = '' ORDER BY keyName ASC")
          .all(ws, projectId);
      }
      return this.db
        .prepare('SELECT * FROM vault_secrets WHERE workspaceId = ? AND projectId = ? AND (folder = ? OR folder LIKE ?) ORDER BY folder ASC, keyName ASC')
        .all(ws, projectId, folder, `${folder}/%`);
    }
    return this.db
      .prepare('SELECT * FROM vault_secrets WHERE workspaceId = ? AND projectId = ? ORDER BY folder ASC, keyName ASC')
      .all(ws, projectId);
  }

  loadAllVaultSecrets(): any[] {
    this.ensureInitialized();
    return this.db.prepare('SELECT * FROM vault_secrets ORDER BY projectId, folder, keyName ASC').all();
  }

  loadVaultSecret(workspaceId: string, projectId: string, keyName: string, folder?: string): any | null {
    this.ensureInitialized();
    const ws = workspaceId || 'personal';
    if (folder !== undefined) {
      return (
        this.db
          .prepare('SELECT * FROM vault_secrets WHERE workspaceId = ? AND projectId = ? AND folder = ? AND keyName = ?')
          .get(ws, projectId, folder, keyName) || null
      );
    }
    return (
      this.db
        .prepare("SELECT * FROM vault_secrets WHERE workspaceId = ? AND projectId = ? AND keyName = ? ORDER BY CASE WHEN folder = '' THEN 0 ELSE 1 END, folder ASC LIMIT 1")
        .get(ws, projectId, keyName) || null
    );
  }

  deleteVaultSecret(workspaceId: string, projectId: string, keyName: string, folder: string = ''): boolean {
    this.ensureInitialized();
    const res = this.db
      .prepare('DELETE FROM vault_secrets WHERE workspaceId = ? AND projectId = ? AND folder = ? AND keyName = ?')
      .run(workspaceId || 'personal', projectId, folder, keyName);
    return (res?.changes || 0) > 0;
  }

  // === PROJECT MANIFESTS CRUD ===

  saveProjectManifest(manifest: {
    workspaceId?: string;
    projectId: string;
    fileType: string;
    content: string;
  }): void {
    this.ensureInitialized();
    const ws = manifest.workspaceId || 'personal';
    const now = new Date().toISOString();
    const id = `${ws}:${manifest.projectId}:${manifest.fileType}`;
    this.db.prepare(`
      INSERT INTO project_manifests (id, workspaceId, projectId, fileType, content, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(workspaceId, projectId, fileType) DO UPDATE SET
        content = excluded.content,
        updatedAt = excluded.updatedAt
    `).run(id, ws, manifest.projectId, manifest.fileType, manifest.content, now);
  }

  loadProjectManifests(workspaceId: string, projectId: string): Record<string, { content: string; updatedAt: string }> {
    this.ensureInitialized();
    const rows = this.db
      .prepare('SELECT * FROM project_manifests WHERE workspaceId = ? AND projectId = ?')
      .all(workspaceId || 'personal', projectId);
    const out: Record<string, { content: string; updatedAt: string }> = {};
    for (const r of rows) {
      out[r.fileType] = { content: r.content, updatedAt: r.updatedAt };
    }
    return out;
  }

  deleteProjectManifests(workspaceId: string, projectId: string, fileType?: string): void {
    this.ensureInitialized();
    if (fileType) {
      this.db
        .prepare('DELETE FROM project_manifests WHERE workspaceId = ? AND projectId = ? AND fileType = ?')
        .run(workspaceId || 'personal', projectId, fileType);
    } else {
      this.db
        .prepare('DELETE FROM project_manifests WHERE workspaceId = ? AND projectId = ?')
        .run(workspaceId || 'personal', projectId);
    }
  }

  private deserializeService(row: any): any {
    return {
      ...row,
      ports: this.parseJson(row.ports, []),
      volumes: this.parseJson(row.volumes, []),
      secrets: this.parseJson(row.secrets, {}),
      connectionStrings: this.parseJson(row.connectionStrings, {}),
    };
  }

  private parseJson(val: any, fallback: any): any {
    try {
      return typeof val === 'string' ? JSON.parse(val) : (val || fallback);
    } catch {
      return fallback;
    }
  }
}
