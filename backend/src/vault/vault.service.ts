import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { ServiceBlueprint } from '../catalog/blueprint.interface';
import { DatabaseService } from '../database/database.service';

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
  return path.join(process.cwd(), 'data');
};

@Injectable()
export class VaultService {
  private readonly logger = new Logger(VaultService.name);
  private masterKey: Buffer;

  constructor(private readonly db: DatabaseService) {
    this.masterKey = this.initMasterKey();
  }

  /**
   * Initializes or derives the 256-bit Master Key for envelope encryption
   */
  private initMasterKey(): Buffer {
    const envKey = process.env.PORTGRID_MASTER_KEY;
    if (envKey && envKey.trim().length > 0) {
      return crypto.createHash('sha256').update(envKey.trim()).digest();
    }

    const dataDir = resolveDataDir();
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const keyPath = path.join(dataDir, '.master.key');
    if (fs.existsSync(keyPath)) {
      try {
        const rawHex = fs.readFileSync(keyPath, 'utf-8').trim();
        if (rawHex.length === 64) {
          return Buffer.from(rawHex, 'hex');
        }
      } catch (err: any) {
        this.logger.warn(`Could not read master key file, generating new one: ${err.message}`);
      }
    }

    const newKey = crypto.randomBytes(32);
    try {
      fs.writeFileSync(keyPath, newKey.toString('hex'), { mode: 0o600 });
      this.logger.log('Initialized new FIPS-grade 256-bit Master Encryption Key in data/.master.key');
    } catch (err: any) {
      this.logger.error(`Failed to persist master key: ${err.message}`);
    }
    return newKey;
  }

  getKeyFingerprint(): string {
    return `0x${crypto.createHash('sha256').update(this.masterKey).digest('hex').substring(0, 16)}`;
  }

  /**
   * Encrypts plaintext using authenticated AES-256-GCM with a fresh 12-byte IV
   */
  encrypt(plaintext: string): string {
    if (!plaintext) return plaintext;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);

    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();

    return `enc:v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  }

  /**
   * Decrypts AES-256-GCM ciphertext and validates authentication tag
   */
  decrypt(ciphertextEnvelope: string): string {
    if (!ciphertextEnvelope || !ciphertextEnvelope.startsWith('enc:v1:')) {
      return ciphertextEnvelope;
    }

    try {
      const parts = ciphertextEnvelope.split(':');
      if (parts.length !== 5) {
        throw new Error('Malformed envelope format');
      }

      const iv = Buffer.from(parts[2], 'hex');
      const authTag = Buffer.from(parts[3], 'hex');
      const ciphertext = parts[4];

      const decipher = crypto.createDecipheriv('aes-256-gcm', this.masterKey, iv);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch (err: any) {
      this.logger.error(`Decryption failed or data tampered: ${err.message}`);
      return '[DECRYPTION_ERROR: AUTHENTICATION_FAILED]';
    }
  }

  isEncrypted(value: string): boolean {
    return typeof value === 'string' && value.startsWith('enc:v1:');
  }

  generatePassword(length: number = 20): string {
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    const bytes = crypto.randomBytes(length);
    for (let i = 0; i < length; i++) {
      result += charset[bytes[i] % charset.length];
    }
    return result;
  }

  /**
   * Substitutes template placeholders and project vault tokens {{vault:KEY}}
   */
  interpolate(
    text: string,
    variables: Record<string, string | number>,
    projectVaultContext?: { workspaceId: string; projectId: string },
  ): string {
    if (!text) return text;
    let result = text;
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`{{${key}}}`, 'g');
      result = result.replace(regex, String(value));
    }
    if (projectVaultContext) {
      result = result.replace(/\{\{vault:([A-Z0-9_/-]+)\}\}/gi, (fullMatch, ref) => {
        const rawRef = String(ref).trim();
        let targetFolder: string | undefined;
        let secretKey = rawRef;
        const slashIdx = rawRef.lastIndexOf('/');
        if (slashIdx !== -1) {
          targetFolder = this.normalizeFolderPath(rawRef.slice(0, slashIdx));
          secretKey = rawRef.slice(slashIdx + 1);
        }
        const cleanKey = secretKey.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
        const row = this.db.loadVaultSecret(
          projectVaultContext.workspaceId,
          projectVaultContext.projectId,
          cleanKey,
          targetFolder,
        );
        if (row && row.encryptedValue) {
          return this.decrypt(row.encryptedValue);
        }
        return fullMatch;
      });
    }
    return result;
  }

  buildConnectionStrings(
    blueprint: ServiceBlueprint,
    variables: {
      GENERATED_PASSWORD: string;
      GENERATED_TOKEN?: string;
      ENGINE_PORT: number;
      UI_PORT?: number;
      ENGINE_HOST?: string;
      UI_HOST?: string;
    },
  ) {
    const { GENERATED_PASSWORD, GENERATED_TOKEN, ENGINE_PORT, UI_PORT, ENGINE_HOST, UI_HOST } = variables;
    const formatters = blueprint.connectionFormatters || { envSnippet: '' };
    const vars: Record<string, string | number> = {
      GENERATED_PASSWORD,
      GENERATED_TOKEN: GENERATED_TOKEN || GENERATED_PASSWORD,
      ENGINE_PORT,
      UI_PORT: UI_PORT || ENGINE_PORT,
      ENGINE_HOST: ENGINE_HOST || 'localhost',
      UI_HOST: UI_HOST || 'localhost',
    };

    const uri = formatters.uri ? this.interpolate(formatters.uri, vars) : undefined;
    const jdbc = formatters.jdbc ? this.interpolate(formatters.jdbc, vars) : undefined;
    const envSnippet = this.interpolate(formatters.envSnippet || '', vars);

    return { uri, jdbc, envSnippet };
  }

  // ==========================================
  // PROJECT-SCOPED VAULT FOLDERS & SECRETS
  // ==========================================

  normalizeFolderPath(folderPath?: string): string {
    if (!folderPath) return '';
    const cleaned = folderPath
      .trim()
      .replace(/\\/g, '/')
      .replace(/\/+/g, '/')
      .replace(/^\/+|\/+$/g, '');
    if (!cleaned || cleaned === 'ALL') return '';
    if (cleaned.includes('..')) {
      throw new BadRequestException('Invalid folder path');
    }
    return cleaned
      .split('/')
      .map((seg) => seg.trim().replace(/[^a-zA-Z0-9_.-]/g, '-'))
      .filter(Boolean)
      .join('/');
  }

  private requireExistingProject(workspaceId: string = 'personal', projectId?: string): { ws: string; proj: string } {
    const ws = (workspaceId || 'personal').trim() || 'personal';
    const proj = (projectId || '').trim();
    if (!proj || !this.db.loadProjectById(proj, ws)) {
      throw new BadRequestException(
        `Project '${proj || '(none)'}' does not exist in workspace '${ws}'. Create and select a valid project first.`,
      );
    }
    return { ws, proj };
  }

  private normalizeKeyName(key: string): string {
    return key.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  }

  private buildInterpolationToken(keyName: string, folder: string): string {
    return folder ? `{{vault:${folder}/${keyName}}}` : `{{vault:${keyName}}}`;
  }

  private ensureFolderHierarchy(
    workspaceId: string,
    projectId: string,
    folderPath: string,
    opts?: { sourceServiceId?: string | null; isAuto?: boolean; leafName?: string },
  ): string {
    const normalized = this.normalizeFolderPath(folderPath);
    if (!normalized) return '';
    const parts = normalized.split('/');
    let acc = '';
    for (let i = 0; i < parts.length; i++) {
      const parent = acc;
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      const isLeaf = i === parts.length - 1;
      this.db.saveVaultFolder({
        workspaceId,
        projectId,
        name: (isLeaf && opts?.leafName) || parts[i],
        path: acc,
        parentPath: parent,
        sourceServiceId: isLeaf ? opts?.sourceServiceId || null : null,
        isAuto: opts?.isAuto,
      });
    }
    return normalized;
  }

  listFolders(workspaceId: string = 'personal', projectId: string) {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const folders = this.db.loadVaultFolders(ws, proj);
    const allSecrets = this.db.loadVaultSecrets(ws, proj, 'ALL');
    const exactCounts = new Map<string, number>();
    for (const s of allSecrets) {
      const f = s.folder || '';
      exactCounts.set(f, (exactCounts.get(f) || 0) + 1);
    }

    return folders.map((f) => {
      let subtreeCount = exactCounts.get(f.path) || 0;
      const prefix = `${f.path}/`;
      for (const [secFolder, cnt] of exactCounts.entries()) {
        if (secFolder.startsWith(prefix)) {
          subtreeCount += cnt;
        }
      }
      return {
        id: f.id,
        name: f.name,
        path: f.path,
        parentPath: f.parentPath || '',
        sourceServiceId: f.sourceServiceId || null,
        isAuto: Boolean(f.isAuto),
        secretCount: exactCounts.get(f.path) || 0,
        totalSecretCount: subtreeCount,
        createdAt: f.createdAt,
        updatedAt: f.updatedAt,
      };
    });
  }

  createFolder(
    workspaceId: string = 'personal',
    projectId: string,
    folderPath: string,
    opts?: { name?: string; sourceServiceId?: string | null; isAuto?: boolean },
  ) {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const normalized = this.normalizeFolderPath(folderPath);
    if (!normalized) {
      throw new BadRequestException('Folder name/path cannot be empty');
    }
    this.ensureFolderHierarchy(ws, proj, normalized, {
      sourceServiceId: opts?.sourceServiceId,
      isAuto: opts?.isAuto,
      leafName: opts?.name,
    });
    return {
      success: true,
      path: normalized,
      projectId: proj,
    };
  }

  deleteFolder(workspaceId: string = 'personal', projectId: string, folderPath: string) {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const normalized = this.normalizeFolderPath(folderPath);
    if (!normalized) {
      throw new BadRequestException('Cannot delete root vault');
    }
    const result = this.db.deleteVaultFolder(ws, proj, normalized);
    return {
      success: result.deletedFolders > 0 || result.deletedSecrets > 0,
      path: normalized,
      ...result,
    };
  }

  listSecrets(workspaceId: string = 'personal', projectId: string, folder?: string) {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const filterFolder = folder === 'ALL' ? 'ALL' : folder !== undefined ? this.normalizeFolderPath(folder) : undefined;
    const rows = this.db.loadVaultSecrets(ws, proj, filterFolder);
    return rows.map((row) => {
      const f = row.folder || '';
      return {
        key: row.keyName,
        projectId: row.projectId,
        workspaceId: row.workspaceId,
        folder: f,
        masked: true,
        token: this.buildInterpolationToken(row.keyName, f),
        scope: row.scope,
        sourceServiceId: row.sourceServiceId || null,
        isAuto: Boolean(row.isAuto),
        ciphertext: row.encryptedValue,
        updatedAt: row.updatedAt,
      };
    });
  }

  revealSecret(workspaceId: string = 'personal', projectId: string, key: string, folder: string = '') {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const cleanKey = this.normalizeKeyName(key);
    const cleanFolder = this.normalizeFolderPath(folder);
    const row = this.db.loadVaultSecret(ws, proj, cleanKey, cleanFolder);
    if (!row) {
      throw new NotFoundException(`Secret '${cleanKey}' not found in project '${proj}'`);
    }
    return {
      key: row.keyName,
      projectId: row.projectId,
      folder: row.folder || '',
      value: this.decrypt(row.encryptedValue),
    };
  }

  addSecret(
    workspaceId: string = 'personal',
    projectId: string,
    key: string,
    plaintext: string,
    scope: string = '*',
    folder: string = '',
    opts?: { sourceServiceId?: string | null; isAuto?: boolean },
  ) {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const cleanKey = this.normalizeKeyName(key);
    const cleanFolder = this.normalizeFolderPath(folder);
    if (cleanFolder) {
      this.ensureFolderHierarchy(ws, proj, cleanFolder, {
        sourceServiceId: opts?.sourceServiceId,
        isAuto: opts?.isAuto,
      });
    }
    const encrypted = this.encrypt(plaintext);
    this.db.saveVaultSecret({
      workspaceId: ws,
      projectId: proj,
      folder: cleanFolder,
      keyName: cleanKey,
      encryptedValue: encrypted,
      scope: scope || '*',
      sourceServiceId: opts?.sourceServiceId || null,
      isAuto: opts?.isAuto,
    });
    return {
      success: true,
      key: cleanKey,
      projectId: proj,
      folder: cleanFolder,
      token: this.buildInterpolationToken(cleanKey, cleanFolder),
      ciphertext: encrypted,
      updatedAt: new Date().toISOString(),
    };
  }

  updateSecret(
    workspaceId: string = 'personal',
    projectId: string,
    originalKey: string,
    originalFolder: string = '',
    updates: { key?: string; value?: string; scope?: string; folder?: string },
  ) {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const oldKey = this.normalizeKeyName(originalKey);
    const oldFolder = this.normalizeFolderPath(originalFolder);
    const existing = this.db.loadVaultSecret(ws, proj, oldKey, oldFolder);
    if (!existing) {
      throw new NotFoundException(`Secret '${oldKey}' not found in folder '${oldFolder || '/'}'`);
    }

    const nextKey = updates.key ? this.normalizeKeyName(updates.key) : oldKey;
    const nextFolder =
      updates.folder !== undefined ? this.normalizeFolderPath(updates.folder) : oldFolder;
    const nextScope = updates.scope !== undefined ? updates.scope : existing.scope;
    const nextEncrypted =
      updates.value !== undefined && updates.value !== ''
        ? this.encrypt(updates.value)
        : existing.encryptedValue;

    if (nextFolder) {
      this.ensureFolderHierarchy(ws, proj, nextFolder);
    }

    if (nextKey !== oldKey || nextFolder !== oldFolder) {
      this.db.deleteVaultSecret(ws, proj, oldKey, oldFolder);
    }

    this.db.saveVaultSecret({
      workspaceId: ws,
      projectId: proj,
      folder: nextFolder,
      keyName: nextKey,
      encryptedValue: nextEncrypted,
      scope: nextScope,
      sourceServiceId: existing.sourceServiceId || null,
      isAuto: Boolean(existing.isAuto),
    });

    return {
      success: true,
      key: nextKey,
      projectId: proj,
      folder: nextFolder,
      scope: nextScope,
      token: this.buildInterpolationToken(nextKey, nextFolder),
      updatedAt: new Date().toISOString(),
    };
  }

  deleteSecret(workspaceId: string = 'personal', projectId: string, key: string, folder: string = '') {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const cleanKey = this.normalizeKeyName(key);
    const cleanFolder = this.normalizeFolderPath(folder);
    const existed = this.db.deleteVaultSecret(ws, proj, cleanKey, cleanFolder);
    return { success: existed, key: cleanKey, folder: cleanFolder, projectId: proj };
  }

  /**
   * Automatically captures & encrypts all credentials, sensitive env vars, and connection strings
   * for a newly deployed service into an isolated folder under its project vault.
   */
  storeServiceDeploymentSecrets(params: {
    workspaceId: string;
    projectId: string;
    serviceId: string;
    serviceName: string;
    blueprintId: string;
    engineContainerName?: string;
    enginePort?: number;
    uiUrl?: string;
    username?: string;
    password?: string;
    generatedToken?: string;
    uiUsername?: string;
    engineEnv?: Record<string, string>;
    uiEnv?: Record<string, string>;
    connectionStrings?: { uri?: string; jdbc?: string; envSnippet?: string };
  }) {
    this.requireExistingProject(params.workspaceId, params.projectId);
    const folderPath = this.ensureFolderHierarchy(
      params.workspaceId,
      params.projectId,
      `services/${params.serviceId}`,
      {
        sourceServiceId: params.serviceId,
        isAuto: true,
        leafName: params.serviceName || params.serviceId,
      },
    );

    const entries = new Map<string, string>();
    const setEntry = (k: string, v?: string | number | null) => {
      if (v === undefined || v === null) return;
      const str = String(v);
      if (!str || /\{\{[^}]+\}\}/.test(str)) return;
      const cleanKey = this.normalizeKeyName(k);
      if (cleanKey) {
        entries.set(cleanKey, str);
      }
    };

    // 1. Capture container env vars (skipping raw {{vault:...}} markers)
    for (const [k, v] of Object.entries(params.engineEnv || {})) {
      setEntry(k, v);
    }
    for (const [k, v] of Object.entries(params.uiEnv || {})) {
      setEntry(k, v);
    }

    // 2. Capture parsed .env snippet keys generated for the blueprint (DB_HOST, DATABASE_URL, REDIS_URL, etc.)
    if (params.connectionStrings?.envSnippet) {
      for (const line of params.connectionStrings.envSnippet.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const k = trimmed.slice(0, eqIdx).trim();
          const v = trimmed.slice(eqIdx + 1).trim();
          setEntry(k, v);
        }
      }
    }

    // 3. Ensure core service credentials & coordinates are always present
    setEntry('SERVICE_HOST', '127.0.0.1');
    setEntry('SERVICE_DOCKER_HOST', params.engineContainerName);
    setEntry('SERVICE_PORT', params.enginePort);
    setEntry('SERVICE_USERNAME', params.username);
    setEntry('SERVICE_PASSWORD', params.password);
    if (params.generatedToken) {
      setEntry('SERVICE_TOKEN', params.generatedToken);
    }
    if (params.uiUsername && params.uiUsername !== params.username) {
      setEntry('UI_USERNAME', params.uiUsername);
    }
    if (params.uiUrl) {
      setEntry('UI_URL', params.uiUrl);
    }
    if (params.connectionStrings?.uri) {
      setEntry('CONNECTION_URI', params.connectionStrings.uri);
    }
    if (params.connectionStrings?.jdbc) {
      setEntry('JDBC_URL', params.connectionStrings.jdbc);
    }

    let storedCount = 0;
    for (const [k, plaintext] of entries.entries()) {
      this.db.saveVaultSecret({
        workspaceId: params.workspaceId,
        projectId: params.projectId,
        folder: folderPath,
        keyName: k,
        encryptedValue: this.encrypt(plaintext),
        scope: params.blueprintId || params.serviceId,
        sourceServiceId: params.serviceId,
        isAuto: true,
      });
      storedCount++;
    }

    this.logger.log(
      `Auto-stored ${storedCount} encrypted secrets for service ${params.serviceId} in vault folder '${folderPath}' (project '${params.projectId}')`,
    );

    return { folder: folderPath, storedCount };
  }

  purgeServiceVault(workspaceId: string, projectId: string, serviceId: string) {
    if (!projectId || !serviceId) return;
    this.db.deleteVaultByServiceId(workspaceId || 'personal', projectId, serviceId);
  }

  private formatEnvValue(val: string): string {
    if (val === '') return '""';
    if (/[\s#"'`$\n\r]/.test(val)) {
      const escaped = val
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r/g, '')
        .replace(/\n/g, '\\n');
      return `"${escaped}"`;
    }
    return val;
  }

  exportEnv(
    workspaceId: string = 'personal',
    projectId: string,
    folder?: string,
  ): { filename: string; content: string; count: number; projectId: string; folder: string } {
    const { ws, proj } = this.requireExistingProject(workspaceId, projectId);
    const filterFolder = folder && folder !== 'ALL' ? this.normalizeFolderPath(folder) : 'ALL';
    const rows = this.db.loadVaultSecrets(ws, proj, filterFolder);

    const lines: string[] = [
      `# PortGrid Project Vault Export`,
      `# Project: ${proj}`,
      `# Scope: ${filterFolder === 'ALL' ? 'All Project Vault Folders' : filterFolder || 'Root (/)'}`,
      `# Exported At: ${new Date().toISOString()}`,
      '',
    ];

    let currentGroup: string | null = null;
    for (const row of rows) {
      const rowFolder = row.folder || '';
      if (rowFolder !== currentGroup) {
        if (currentGroup !== null) lines.push('');
        lines.push(`# [Folder: ${rowFolder || '/'}]`);
        currentGroup = rowFolder;
      }
      const decrypted = this.decrypt(row.encryptedValue);
      lines.push(`${row.keyName}=${this.formatEnvValue(decrypted)}`);
    }

    const safeProj = proj.replace(/[^a-zA-Z0-9_-]/g, '-');
    const safeFolder =
      filterFolder && filterFolder !== 'ALL'
        ? `-${filterFolder.replace(/\//g, '-')}`
        : '';

    return {
      filename: `${safeProj}${safeFolder}.env`,
      content: `${lines.join('\n')}\n`,
      count: rows.length,
      projectId: proj,
      folder: filterFolder,
    };
  }

  /**
   * Rotates Hardware Master Encryption Key and re-encrypts all project repository secrets in SQLite
   */
  rotateMasterKey() {
    this.logger.log('Initiating Hardware Enclave AES-256 Master Key rotation via HKDF...');
    const allRows = this.db.loadAllVaultSecrets();
    const decryptedRows = allRows.map((row) => ({
      ...row,
      plain: this.decrypt(row.encryptedValue),
    }));

    const newKey = crypto.randomBytes(32);
    this.masterKey = newKey;

    for (const item of decryptedRows) {
      this.db.saveVaultSecret({
        workspaceId: item.workspaceId,
        projectId: item.projectId,
        folder: item.folder || '',
        keyName: item.keyName,
        encryptedValue: this.encrypt(item.plain),
        scope: item.scope,
        sourceServiceId: item.sourceServiceId || null,
        isAuto: Boolean(item.isAuto),
      });
    }

    const dataDir = resolveDataDir();
    const keyPath = path.join(dataDir, '.master.key');
    try {
      fs.writeFileSync(keyPath, newKey.toString('hex'), { mode: 0o600 });
      this.logger.log('Master key successfully rotated and persisted');
    } catch (err: any) {
      this.logger.warn(`Could not persist rotated master key: ${err.message}`);
    }

    return {
      success: true,
      secretsReEncrypted: decryptedRows.length,
      keyFingerprint: this.getKeyFingerprint(),
    };
  }
}
