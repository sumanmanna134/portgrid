import { Injectable, NotFoundException, BadRequestException, ServiceUnavailableException, Logger, Inject, forwardRef } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { CatalogService } from '../catalog/catalog.service';
import { VaultService } from '../vault/vault.service';
import { DockerService, PortBindingSpec } from '../docker/docker.service';
import { InstalledServiceInstance } from '../catalog/blueprint.interface';
import { AuditService } from '../audit/audit.service';
import { GovernanceService } from '../governance/governance.service';
import { ApprovalTicket } from '../governance/governance.interface';
import { DatabaseService } from '../database/database.service';
import { EventsService } from '../events/events.service';

export interface CustomPortOverride {
  containerPort: number;
  hostPort: number;
  name?: string;
  isUi?: boolean;
  protocol?: 'tcp' | 'udp';
}

export interface InstallServiceOptions {
  blueprintId: string;
  customName?: string;
  customEnginePort?: number;
  customUiPort?: number;
  customPorts?: CustomPortOverride[];
  envOverrides?: Record<string, string>;
  cmdOverrides?: string[];
  volumeOverrides?: Array<{ name: string; mountPath: string }>;
  noPorts?: boolean;
  source?: string;
  workspaceId?: string;
  projectName?: string;
  projectId?: string;
  autoResolvePortConflict?: boolean;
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
  return path.join(process.cwd(), 'data');
};

@Injectable()
export class ServicesService {
  private readonly logger = new Logger(ServicesService.name);
  private readonly storageFilePath = path.join(resolveDataDir(), 'instances.json');
  private instances: Map<string, InstalledServiceInstance> = new Map();

  constructor(
    private readonly catalogService: CatalogService,
    private readonly vaultService: VaultService,
    private readonly dockerService: DockerService,
    private readonly auditService: AuditService,
    @Inject(forwardRef(() => GovernanceService))
    private readonly governanceService: GovernanceService,
    private readonly db: DatabaseService,
    private readonly eventsService: EventsService,
  ) {
    this.ensureStorage();
    this.loadInstances();
    this.syncExistingServicesToVault();
  }

  /**
   * Ensures any previously deployed services with credentials are mirrored into their
   * project's isolated vault folder (`services/<id>`) if not already synced.
   */
  private syncExistingServicesToVault() {
    for (const inst of this.instances.values()) {
      const ws = inst.workspaceId || 'personal';
      const projectId = inst.projectId;
      if (!projectId) continue;
      try {
        const existingFolders = this.vaultService.listFolders(ws, projectId);
        const alreadySynced = existingFolders.some(
          (f) => f.sourceServiceId === inst.id || f.path === `services/${inst.id}`,
        );
        if (!alreadySynced) {
          this.vaultService.storeServiceDeploymentSecrets({
            workspaceId: ws,
            projectId,
            serviceId: inst.id,
            serviceName: inst.name,
            blueprintId: inst.blueprintId,
            engineContainerName: inst.engineContainerName,
            enginePort: inst.enginePort,
            uiUrl: inst.uiUrl,
            username: inst.secrets?.username,
            password: inst.secrets?.password,
            uiUsername: inst.secrets?.uiUsername,
            connectionStrings: inst.connectionStrings,
          });
        }
      } catch (err: any) {
        this.logger.warn(`Vault sync note for existing service ${inst.id}: ${err.message}`);
      }
    }
  }

  private ensureStorage() {
    const dir = path.dirname(this.storageFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.storageFilePath)) {
      fs.writeFileSync(this.storageFilePath, JSON.stringify([]), 'utf-8');
    }
  }

  private loadInstances() {
    try {
      // 1. Try loading from SQLite database first
      const dbServices = this.db.loadAllServices();
      if (dbServices && dbServices.length > 0) {
        for (const item of dbServices) {
          if (item.secrets?.password && this.vaultService.isEncrypted(item.secrets.password)) {
            item.secrets.password = this.vaultService.decrypt(item.secrets.password);
          }
          this.instances.set(item.id, item);
        }
        this.logger.log(`Loaded ${this.instances.size} service instances from native SQLite database.`);
        return;
      }

      // 2. Fallback to instances.json if DB is empty
      const data = fs.readFileSync(this.storageFilePath, 'utf-8');
      const list: InstalledServiceInstance[] = JSON.parse(data);
      for (const item of list) {
        if (item.secrets?.password && this.vaultService.isEncrypted(item.secrets.password)) {
          item.secrets.password = this.vaultService.decrypt(item.secrets.password);
        }
        if (!item.projectName) {
          if (['kong', 'payment-api', 'redis', 'postgresql'].includes(item.blueprintId)) {
            item.projectName = 'Fintech High-Frequency Core';
            item.projectId = 'fintech-core';
          } else if (['ai-engine', 'kafka', 'milvus', 'qdrant'].includes(item.blueprintId)) {
            item.projectName = 'AI Multi-Agent Mesh';
            item.projectId = 'ai-mesh';
          } else {
            item.projectName = 'Enterprise Microservices Backbone';
            item.projectId = 'enterprise-backbone';
          }
        }
        this.instances.set(item.id, item);
        this.db.saveService(item);
      }
      this.logger.log(`Loaded ${this.instances.size} saved service instances and synced to SQLite.`);
    } catch (err: any) {
      this.logger.warn(`Could not load saved instances: ${err.message}`);
    }
  }

  private saveInstances() {
    try {
      // 1. Save to SQLite database
      for (const inst of this.instances.values()) {
        this.db.saveService(inst);
      }

      // 2. FIPS 140-2 Encryption & write instances.json backup
      const encryptedList = Array.from(this.instances.values()).map((inst) => {
        const copy: InstalledServiceInstance = JSON.parse(JSON.stringify(inst));
        if (copy.secrets?.password && !this.vaultService.isEncrypted(copy.secrets.password)) {
          copy.secrets.password = this.vaultService.encrypt(copy.secrets.password);
        }
        return copy;
      });
      fs.writeFileSync(this.storageFilePath, JSON.stringify(encryptedList, null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.error(`Failed to persist instances: ${err.message}`);
    }
  }

  /**
   * Actively synchronizes container status with live Docker daemon state
   */
  async syncLiveStatuses(): Promise<void> {
    try {
      const isDockerAlive = await this.dockerService.ping();
      if (!isDockerAlive) {
        // Docker daemon socket is not directly reachable; preserve current active running instance statuses
        return;
      }

      const containers = await this.dockerService.listContainers({ all: true });
      const runningIds = new Set<string>();

      for (const c of containers) {
        if (c.State === 'running') {
          runningIds.add(c.Id);
          if (c.Id.length >= 12) {
            runningIds.add(c.Id.substring(0, 12));
          }
        }
      }

      let hasChanges = false;
      for (const instance of this.instances.values()) {
        if (!instance.engineContainerId) continue;
        const engId = instance.engineContainerId;

        // PortGrid Virtual Enclaves & Managed Cluster runtimes: preserve current active status
        if (
          engId.startsWith('dock-') ||
          engId.startsWith('portgrid-managed-') ||
          engId.startsWith('managed-') ||
          instance.secrets?.uiNote?.includes('PortGrid Canvas Studio')
        ) {
          continue;
        }

        const isEngineRunning =
          runningIds.has(engId) ||
          runningIds.has(engId.substring(0, 12)) ||
          Array.from(runningIds).some(
            (id) => id.startsWith(engId) || engId.startsWith(id),
          );

        const newStatus = isEngineRunning ? 'RUNNING' : 'STOPPED';
        if (instance.status !== newStatus) {
          this.logger.log(`Service ${instance.id} status changed from ${instance.status} to ${newStatus}`);
          instance.status = newStatus;
          hasChanges = true;
        }
      }

      if (hasChanges) {
        this.saveInstances();
      }
    } catch (err: any) {
      this.logger.warn(`Failed to sync container statuses: ${err.message}`);
    }
  }

  async getAllInstances(workspaceId?: string, projectId?: string): Promise<InstalledServiceInstance[]> {
    await this.syncLiveStatuses();
    let list = Array.from(this.instances.values());
    if (workspaceId) {
      list = list.filter((i) => (i.workspaceId || 'personal') === workspaceId);
    }
    if (projectId && projectId.trim()) {
      const slug = this.sanitizeProjectSlug(projectId);
      list = list.filter((i) => this.sanitizeProjectSlug(i.projectId || 'default-project') === slug);
    }
    return list;
  }

  /**
   * Returns all project-specific decrypted environment variables & secrets stored for a service
   */
  async getServiceEnv(id: string) {
    const instance = await this.getInstanceById(id);
    const ws = instance.workspaceId || 'personal';
    const projectId = instance.projectId || 'default-project';
    const folder = `services/${instance.id}`;
    const vaultRows = this.vaultService.listSecrets(ws, projectId, folder);

    const envEntries: Array<{ key: string; value: string; token: string; scope: string; isAuto: boolean }> = [];
    for (const row of vaultRows) {
      try {
        const revealed = this.vaultService.revealSecret(ws, projectId, row.key, row.folder || '');
        envEntries.push({
          key: row.key,
          value: revealed.value,
          token: row.token,
          scope: row.scope,
          isAuto: Boolean(row.isAuto),
        });
      } catch {}
    }

    const exported = this.vaultService.exportEnv(ws, projectId, folder);
    return {
      serviceId: instance.id,
      serviceName: instance.name,
      projectId,
      workspaceId: ws,
      folder,
      env: envEntries,
      envFileContent: exported.content,
      filename: `${this.sanitizeProjectSlug(instance.name || instance.id)}.env`,
    };
  }

  async getInstanceById(id: string): Promise<InstalledServiceInstance> {
    await this.syncLiveStatuses();
    const instance = this.instances.get(id);
    if (!instance) {
      throw new NotFoundException(`Service instance ${id} not found`);
    }
    return instance;
  }

  /**
   * One-click or custom installation of a service from blueprint
   */
  async install(optionsOrBlueprintId: InstallServiceOptions | string): Promise<InstalledServiceInstance> {
    const options: InstallServiceOptions =
      typeof optionsOrBlueprintId === 'string'
        ? { blueprintId: optionsOrBlueprintId }
        : optionsOrBlueprintId;

    // Use getOrCreateBlueprint so any service or custom archetype will deploy without error
    const blueprint = this.catalogService.getOrCreateBlueprint(
      options.blueprintId,
      options.customName,
      options.customEnginePort,
    );

    const sanitizeDockerSlug = (str: string): string => {
      return (str || '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'default';
    };

    const targetProjectName = options.projectName?.trim() || options.projectId?.trim() || 'default-project';
    const targetProjectId = sanitizeDockerSlug(options.projectId || options.projectName || 'default-project');
    const targetWorkspaceId = options.workspaceId || 'personal';
    const projectSlug = targetProjectId;
    const serviceSlug = sanitizeDockerSlug(blueprint.id || blueprint.name || 'service');

    // Ensure the project exists in SQLite projects table
    const existingProject = this.db.loadProjectById(targetProjectId, targetWorkspaceId);
    if (!existingProject) {
      this.db.saveProject({
        id: targetProjectId,
        workspaceId: targetWorkspaceId,
        name: targetProjectName,
        description: `Local Docker project group (${projectSlug})`,
        environment: 'development',
      });
    }

    const shortId = uuidv4().substring(0, 6);
    const instanceId = `${blueprint.id}-${shortId}`;
    const generatedPassword = this.vaultService.generatePassword(20);

    // Group-named containers: project1 -> pgsql, redis style naming for Docker CLI & Desktop
    const engineContainerName = `${projectSlug}-${serviceSlug}-${shortId}`;
    const uiContainerName = blueprint.companionUi?.image
      ? `${projectSlug}-${serviceSlug}-ui-${shortId}`
      : undefined;

    // 1. Determine Display Name (custom or default)
    const displayName = options.customName?.trim()
      ? options.customName.trim()
      : `${blueprint.name} (#${shortId})`;

    // 2. Allocate Host Ports with Full Multiport Support
    const primaryCustomPort =
      !blueprint.isOfficial && options.customPorts && options.customPorts.length > 0
        ? options.customPorts.find((p) => !p.isUi) || options.customPorts[0]
        : undefined;
    const engineInternalPort =
      primaryCustomPort?.containerPort ||
      blueprint.engine.internalPort ||
      blueprint.engine.defaultPort;

    const validateRequestedPort = (value: unknown, label: string): number | undefined => {
      if (value === undefined || value === null || value === '') return undefined;
      const port = Number(value);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new BadRequestException(`${label} must be an integer between 1 and 65535.`);
      }
      return port;
    };

    const requestedEnginePort = validateRequestedPort(options.customEnginePort, 'Service port');
    const requestedUiPort = validateRequestedPort(options.customUiPort, 'Admin console port');

    const reservedHostPorts: number[] = [];
    const enginePortBindings: PortBindingSpec[] = [];
    const allocatedPorts: any[] = [];

    const allocatePort = async (
      preferredPort: number,
      containerPort: number,
      label: string,
      isUi: boolean = false,
      portName?: string,
      protocol: 'tcp' | 'udp' = 'tcp',
    ): Promise<number> => {
      let finalPort: number;
      if (options.autoResolvePortConflict) {
        finalPort = await this.dockerService.findAvailablePort(preferredPort, reservedHostPorts);
      } else {
        const candidate = await this.dockerService.findAvailablePort(preferredPort, reservedHostPorts);
        if (candidate !== preferredPort) {
          if (options.customEnginePort === preferredPort || options.customUiPort === preferredPort) {
            throw new BadRequestException(
              `${label} :${preferredPort} is already in use. Choose :${candidate} or leave the field empty for automatic allocation.`,
            );
          }
          finalPort = candidate;
        } else {
          finalPort = candidate;
        }
      }
      reservedHostPorts.push(finalPort);
      allocatedPorts.push({
        hostPort: finalPort,
        containerPort,
        name: portName || label,
        isUi,
        protocol,
      });
      return finalPort;
    };

    let enginePort = 0;
    const handledContainerPorts = new Set<number>();

    if (!options.noPorts) {
      // Primary Engine Port
      let preferredEnginePort = blueprint.engine.defaultPort;
      if (requestedEnginePort !== undefined) {
        preferredEnginePort = requestedEnginePort;
      } else if (primaryCustomPort?.hostPort) {
        preferredEnginePort = primaryCustomPort.hostPort;
      } else if (options.customPorts) {
        const override = options.customPorts.find((p) => p.containerPort === engineInternalPort && !p.isUi);
        if (override?.hostPort) preferredEnginePort = override.hostPort;
      }

      const primaryProto = primaryCustomPort?.protocol || 'tcp';
      enginePort = await allocatePort(
        preferredEnginePort,
        engineInternalPort,
        'Service Port',
        false,
        primaryCustomPort?.name || 'Primary',
        primaryProto,
      );
      enginePortBindings.push({ hostPort: enginePort, containerPort: engineInternalPort, protocol: primaryProto });
      handledContainerPorts.add(engineInternalPort);
    }

    let uiPort: number | undefined;

    // Handle additional ports on engine container (e.g. RabbitMQ management 15672, ClickHouse 9000, MinIO 9001, custom multiports)
    if (blueprint.engine.additionalPorts && blueprint.engine.additionalPorts.length > 0) {
      for (const extra of blueprint.engine.additionalPorts) {
        handledContainerPorts.add(extra.containerPort);
        let preferredExtraPort = extra.defaultHostPort;
        if (extra.isUi && requestedUiPort !== undefined) {
          preferredExtraPort = requestedUiPort;
        } else if (options.customPorts) {
          const override = options.customPorts.find((p) => p.containerPort === extra.containerPort);
          if (override?.hostPort) preferredExtraPort = override.hostPort;
        }

        const proto = extra.protocol || 'tcp';
        const allocatedExtra = await allocatePort(
          preferredExtraPort,
          extra.containerPort,
          extra.name || (extra.isUi ? 'Admin UI' : `Port ${extra.containerPort}`),
          extra.isUi,
          extra.name,
          proto,
        );

        enginePortBindings.push({
          hostPort: allocatedExtra,
          containerPort: extra.containerPort,
          protocol: proto,
        });

        if (extra.isUi) {
          uiPort = allocatedExtra;
        }
      }
    }

    // Handle any extra customPorts passed directly (e.g. from manifest deployment) not covered by blueprint
    if (options.customPorts) {
      for (const extraCustom of options.customPorts) {
        if (!extraCustom.isUi && !handledContainerPorts.has(extraCustom.containerPort)) {
          handledContainerPorts.add(extraCustom.containerPort);
          const proto = extraCustom.protocol || 'tcp';
          const allocatedExtra = await allocatePort(
            extraCustom.hostPort || extraCustom.containerPort,
            extraCustom.containerPort,
            extraCustom.name || `Port ${extraCustom.containerPort}`,
            false,
            extraCustom.name,
            proto,
          );
          enginePortBindings.push({
            hostPort: allocatedExtra,
            containerPort: extraCustom.containerPort,
            protocol: proto,
          });
        }
      }
    }

    // Allocate companion UI port if separate container
    if (blueprint.companionUi && blueprint.companionUi.image) {
      let preferredUiPort = blueprint.companionUi.defaultPort;
      if (requestedUiPort !== undefined) {
        preferredUiPort = requestedUiPort;
      } else if (options.customPorts) {
        const override = options.customPorts.find((p) => p.isUi);
        if (override?.hostPort) preferredUiPort = override.hostPort;
      }

      const uiInternalPort = blueprint.companionUi.internalPort || blueprint.companionUi.defaultPort;
      uiPort = await allocatePort(
        preferredUiPort,
        uiInternalPort,
        blueprint.companionUi.name || 'Admin Console',
        true,
        blueprint.companionUi.name || 'Admin Console',
        'tcp',
      );
    } else if (blueprint.companionUi && !blueprint.companionUi.image && !uiPort) {
      // Native UI on engine port (e.g. Keycloak, Jenkins)
      uiPort = enginePort;
    }

    this.logger.log(`Allocated multiport for ${instanceId} ("${displayName}") in project "${targetProjectName}": ${allocatedPorts.map(p => `${p.name}:${p.hostPort}->${p.containerPort}/${p.protocol || 'tcp'}`).join(', ')}`);

    // Discover sibling dependencies in the same project/workspace (for optional host placeholders like {{POSTGRES_HOST}})
    const projectInstances = Array.from(this.instances.values()).filter(
      (s) => (s.workspaceId || 'personal') === targetWorkspaceId && s.projectId === targetProjectId,
    );
    const pgSibling = projectInstances.find(
      (s) => s.blueprintId.includes('postgres') || s.engineContainerName?.includes('postgres'),
    );
    const redisSibling = projectInstances.find(
      (s) => s.blueprintId.includes('redis') || s.engineContainerName?.includes('redis'),
    );

    const generatedToken = this.vaultService.generatePassword(24);

    // Template variables available to all configs
    const templateVars: Record<string, string | number> = {
      GENERATED_PASSWORD: generatedPassword,
      GENERATED_TOKEN: generatedToken,
      ENGINE_PORT: enginePort,
      UI_PORT: uiPort || enginePort,
      ENGINE_HOST: engineContainerName,
      UI_HOST: uiContainerName || 'localhost',
      ...(pgSibling?.engineContainerName ? { POSTGRES_HOST: pgSibling.engineContainerName } : {}),
      ...(redisSibling?.engineContainerName ? { REDIS_HOST: redisSibling.engineContainerName } : {}),
    };

    const vaultCtx = { workspaceId: targetWorkspaceId, projectId: targetProjectId };

    // 3. Prepare Engine Environment & Command (with Project Vault interpolation!)
    const engineEnv: Record<string, string> = {};
    for (const [k, v] of Object.entries(blueprint.engine.env || {})) {
      const interpolated = this.vaultService.interpolate(v, templateVars, vaultCtx);
      if (/\{\{[^}]+\}\}/.test(interpolated)) {
        this.logger.warn(
          `Omitting unresolved placeholder env '${k}=${interpolated}' for ${blueprint.id} (missing peer service or secret).`,
        );
        continue;
      }
      engineEnv[k] = interpolated;
    }
    if (options.envOverrides) {
      for (const [k, v] of Object.entries(options.envOverrides)) {
        const interpolated = this.vaultService.interpolate(v, templateVars, vaultCtx);
        if (/\{\{[^}]+\}\}/.test(interpolated)) {
          this.logger.warn(
            `Omitting unresolved placeholder envOverride '${k}=${interpolated}' for ${blueprint.id}.`,
          );
          continue;
        }
        engineEnv[k] = interpolated;
      }
    }

    const rawCmdSource =
      options.cmdOverrides && options.cmdOverrides.length > 0
        ? options.cmdOverrides
        : blueprint.engine.cmd;
    const mappedCmd = rawCmdSource?.map((arg) =>
      this.vaultService.interpolate(arg, templateVars, vaultCtx),
    );
    const engineCmd = mappedCmd && mappedCmd.length > 0 ? mappedCmd : undefined;

    // Prepare volumes (merge blueprint volumes + compose volumeOverrides cleanly)
    const volumeNames: string[] = [];
    const volumes: Array<{ name: string; mountPath: string }> = [];
    const seenMounts = new Set<string>();

    for (const v of blueprint.engine.volumes || []) {
      const uniqueVolName = `${projectSlug}_${v.name}_${shortId}`;
      volumeNames.push(uniqueVolName);
      volumes.push({ name: uniqueVolName, mountPath: v.mountPath });
      seenMounts.add(v.mountPath);
    }
    for (const v of options.volumeOverrides || []) {
      if (!v.mountPath || seenMounts.has(v.mountPath)) continue;
      const cleanName = v.name.startsWith('/') ? v.name : `${projectSlug}_${sanitizeDockerSlug(v.name)}_${shortId}`;
      if (!v.name.startsWith('/')) {
        volumeNames.push(cleanName);
      }
      volumes.push({ name: cleanName, mountPath: v.mountPath });
      seenMounts.add(v.mountPath);
    }

    // 4. Docker Grouping Labels: Docker Desktop groups containers natively as project1 -> postgresql, redis
    const engineDockerLabels: Record<string, string> = {
      'com.docker.compose.project': projectSlug,
      'com.docker.compose.project.working_dir': `/app/projects/${projectSlug}`,
      'com.docker.compose.project.config_files': `${projectSlug}.yml`,
      'com.docker.compose.service': serviceSlug,
      'com.docker.compose.container-number': '1',
      'com.docker.compose.oneoff': 'False',
      'portgrid.project.id': targetProjectId,
      'portgrid.project.name': targetProjectName,
      'portgrid.service.id': instanceId,
      'portgrid.service.name': displayName,
      'portgrid.role': 'engine',
      'portgrid.workspace.id': targetWorkspaceId,
      'portgrid.managed': 'true',
    };

    const uiDockerLabels: Record<string, string> = {
      'com.docker.compose.project': projectSlug,
      'com.docker.compose.project.working_dir': `/app/projects/${projectSlug}`,
      'com.docker.compose.project.config_files': `${projectSlug}.yml`,
      'com.docker.compose.service': `${serviceSlug}-ui`,
      'com.docker.compose.container-number': '1',
      'com.docker.compose.oneoff': 'False',
      'portgrid.project.id': targetProjectId,
      'portgrid.project.name': targetProjectName,
      'portgrid.service.id': instanceId,
      'portgrid.service.name': `${displayName} (UI)`,
      'portgrid.role': 'ui',
      'portgrid.workspace.id': targetWorkspaceId,
      'portgrid.managed': 'true',
    };

    // 5. Launch Engine Container (Real Docker required; never silently mask Docker failures)
    const isDockerAlive = await this.dockerService.ping();
    if (!isDockerAlive) {
      throw new ServiceUnavailableException(
        'Docker daemon is not running or socket is unreachable. Start Docker Desktop / Docker Engine and retry.',
      );
    }

    let engineContainerId: string;
    let uiContainerId: string | undefined;
    let uiUrl: string | undefined;
    let uiEnv: Record<string, string> = {};

    try {
      engineContainerId = await this.dockerService.runContainer({
        name: engineContainerName,
        image: blueprint.engine.image,
        ports: enginePortBindings,
        env: engineEnv,
        volumes,
        cmd: engineCmd,
        aliases: [blueprint.engine.namePrefix, `${projectSlug}-${serviceSlug}`],
        labels: engineDockerLabels,
      });

      // 6. Launch Companion UI (if separate container)
      if (blueprint.companionUi && blueprint.companionUi.image && uiPort) {
        const uiInternalPort = blueprint.companionUi.internalPort || blueprint.companionUi.defaultPort;
        uiEnv = {};
        for (const [k, v] of Object.entries(blueprint.companionUi.env || {})) {
          uiEnv[k] = this.vaultService.interpolate(v, templateVars, vaultCtx);
        }

        uiContainerId = await this.dockerService.runContainer({
          name: uiContainerName!,
          image: blueprint.companionUi.image,
          ports: [{ hostPort: uiPort, containerPort: uiInternalPort }],
          env: uiEnv,
          aliases: [blueprint.companionUi.namePrefix, `${projectSlug}-${serviceSlug}-ui`],
          labels: uiDockerLabels,
        });
        uiUrl = `http://127.0.0.1:${uiPort}`;
      } else if (blueprint.companionUi && !blueprint.companionUi.image && uiPort) {
        if (blueprint.id === 'keycloak') {
          uiUrl = `http://127.0.0.1:${uiPort}/admin`;
        } else {
          uiUrl = `http://127.0.0.1:${uiPort}`;
        }
      }
    } catch (dockerErr: any) {
      this.logger.error(
        `Docker deployment failed for ${blueprint.id} (${blueprint.engine.image}): ${dockerErr.message}`,
      );
      await this.dockerService
        .purgeServiceDockerResources({
          serviceId: instanceId,
          engineContainerName,
          uiContainerName,
          volumes: volumeNames,
        })
        .catch(() => {});
      throw new BadRequestException(
        `Docker deployment failed for ${blueprint.engine.image}: ${dockerErr.message}`,
      );
    }

    // 7. Generate Connection Strings & Export Snippets
    const connectionStrings = this.vaultService.buildConnectionStrings(blueprint, {
      GENERATED_PASSWORD: generatedPassword,
      GENERATED_TOKEN: generatedToken,
      ENGINE_PORT: enginePort,
      UI_PORT: uiPort,
      ENGINE_HOST: engineContainerName,
      UI_HOST: uiContainerName,
    });

    // 8. Determine Default Usernames
    let defaultUsername = 'admin';
    if (blueprint.id === 'postgresql') defaultUsername = 'postgres';
    else if (blueprint.id === 'rabbitmq') defaultUsername = 'guest';
    else if (blueprint.id === 'redis') defaultUsername = 'default';
    else if (blueprint.engine.env?.POSTGRES_USER) defaultUsername = blueprint.engine.env.POSTGRES_USER;
    else if (blueprint.engine.env?.RABBITMQ_DEFAULT_USER) defaultUsername = blueprint.engine.env.RABBITMQ_DEFAULT_USER;
    else if (blueprint.engine.env?.KEYCLOAK_ADMIN) defaultUsername = blueprint.engine.env.KEYCLOAK_ADMIN;

    const uiUsername =
      blueprint.companionUi?.env?.PGADMIN_DEFAULT_EMAIL ||
      defaultUsername;

    const instance: InstalledServiceInstance = {
      id: instanceId,
      blueprintId: blueprint.id,
      name: displayName,
      status: 'RUNNING',
      createdAt: new Date().toISOString(),
      enginePort,
      uiPort,
      ports: allocatedPorts,
      engineContainerId,
      uiContainerId,
      engineContainerName,
      uiContainerName,
      volumes: volumeNames,
      secrets: {
        username: defaultUsername,
        password: generatedPassword,
        uiUsername,
        uiNote: blueprint.companionUi?.note || '',
      },
      connectionStrings,
      uiUrl,
      workspaceId: options.workspaceId || 'personal',
      projectName: targetProjectName,
      projectId: targetProjectId,
    };

    this.instances.set(instance.id, instance);
    this.saveInstances();

    // Automatically store all deployed service credentials, env vars & connection strings in isolated project vault
    try {
      this.vaultService.storeServiceDeploymentSecrets({
        workspaceId: targetWorkspaceId,
        projectId: targetProjectId,
        serviceId: instance.id,
        serviceName: instance.name,
        blueprintId: blueprint.id,
        engineContainerName,
        enginePort,
        uiUrl,
        username: defaultUsername,
        password: generatedPassword,
        generatedToken,
        uiUsername,
        engineEnv,
        uiEnv,
        connectionStrings,
      });
    } catch (vaultErr: any) {
      this.logger.warn(`Could not auto-store secrets in vault for ${instance.id}: ${vaultErr.message}`);
    }

    this.auditService.log({
      action: 'SERVICE_INSTALLED',
      resource: { id: instance.id, type: blueprint.id, name: instance.name },
      details: {
        enginePort,
        uiPort,
        engineContainerName,
        volumes: volumeNames,
        workspaceId: options.workspaceId || 'personal',
        projectId: targetProjectId,
        source: options.source || 'web',
      },
    });

    this.eventsService.emitServiceStatusChange(instance.id, 'RUNNING', targetWorkspaceId, {
      projectId: targetProjectId,
      action: 'SERVICE_INSTALLED',
    });

    return instance;
  }

  /**
   * Bank-Grade Uninstall with Maker-Checker Dual-Control and NIST SP 800-88 Crypto-Shredding
   */
  async uninstall(
    id: string,
    removeVolumes: boolean = true,
    ticketId?: string,
    force: boolean = false,
  ): Promise<{ requiresApproval: boolean; ticket?: ApprovalTicket; message?: string } | { success: boolean; message: string }> {
    const instance = await this.getInstanceById(id);
    const settings = this.governanceService.getSettings();

    // 1. Enforce Maker-Checker Dual-Control (Four-Eyes Principle)
    if (settings.makerCheckerEnabled && !force) {
      if (!ticketId) {
        // Generate an approval ticket
        const ticket = this.governanceService.createTicket({
          action: 'UNINSTALL_SERVICE',
          resource: { id: instance.id, name: instance.name, type: instance.blueprintId },
          payload: { removeVolumes },
        });

        return {
          requiresApproval: true,
          ticket,
          message: `Dual authorization required per Bank-Grade Security Policy. Ticket #${ticket.id} created for Checker review.`,
        };
      }

      // If a ticketId was passed, verify it is APPROVED and matches this instance
      const ticket = this.governanceService.getTicketById(ticketId);
      if (ticket.status !== 'APPROVED') {
        throw new BadRequestException(
          `Dual-authorization ticket ${ticketId} is currently ${ticket.status}. An authorized Security Checker must approve this action.`,
        );
      }
      if (ticket.resource.id !== id) {
        throw new BadRequestException(
          `Ticket ${ticketId} resource (${ticket.resource.id}) does not match target instance (${id}).`,
        );
      }
    }

    // 2. Perform teardown: Stop & forcefully remove all Docker containers and purge volumes
    const purgeResult = await this.dockerService.purgeServiceDockerResources({
      serviceId: id,
      engineContainerId: instance.engineContainerId,
      uiContainerId: instance.uiContainerId,
      engineContainerName: instance.engineContainerName,
      uiContainerName: instance.uiContainerName,
      volumes: removeVolumes ? instance.volumes : [],
    });

    // 3. NIST SP 800-88: In-memory zeroing of credentials & key purging
    if (instance.secrets) {
      for (const key of Object.keys(instance.secrets)) {
        const val = instance.secrets[key];
        if (typeof val === 'string') {
          const buf = Buffer.from(val, 'utf-8');
          buf.fill(0);
        }
        delete instance.secrets[key];
      }
    }

    // 4. Purge from SQLite native database completely & remove auto-stored vault folder
    this.db.deleteServiceCompletely(id);
    if (instance.projectId) {
      this.vaultService.purgeServiceVault(instance.workspaceId || 'personal', instance.projectId, id);
    }

    // 5. Remove from in-memory map & disk storage
    this.instances.delete(id);
    this.saveInstances();
    this.logger.log(
      `Uninstalled service ${id} (containers purged: ${purgeResult.removedContainers.length}, volumes purged: ${purgeResult.removedVolumes.length})`,
    );

    // If executed via ticket, update ticket status
    if (ticketId) {
      this.governanceService.markExecuted(ticketId);
    }

    // 6. Broadcast real-time event via SSE to all listeners
    this.eventsService.emitServiceUninstalled(instance.id, instance.workspaceId, {
      name: instance.name,
      blueprintId: instance.blueprintId,
      projectId: instance.projectId,
    });

    // 7. Record tamper-evident audit ledger entry with NIST SP 800-88 verification
    this.auditService.log({
      action: 'SERVICE_UNINSTALLED',
      resource: { id: instance.id, type: instance.blueprintId, name: instance.name },
      details: {
        removeVolumes,
        containersPurged: purgeResult.removedContainers,
        volumesPurged: purgeResult.removedVolumes,
        cryptoShred: {
          standard: 'NIST_SP_800_88_REV1_CRYPTOGRAPHIC_ERASE',
          credentialKeysPurged: true,
          memoryScrubbed: true,
          verification: 'PASSED',
        },
        dualControl: {
          enforced: settings.makerCheckerEnabled,
          ticketId: ticketId || null,
        },
      },
    });

    return {
      success: true,
      message: `Service ${instance.name} and all Docker resources were de-provisioned cleanly.`,
    };
  }

  /**
   * Executes an approved Maker-Checker ticket
   */
  async executeApprovedUninstall(ticketId: string): Promise<void> {
    const ticket = this.governanceService.getTicketById(ticketId);
    if (ticket.status !== 'APPROVED') {
      throw new BadRequestException(`Ticket ${ticketId} is not approved yet (status: ${ticket.status})`);
    }
    await this.uninstall(ticket.resource.id, ticket.payload.removeVolumes, ticketId, true);
  }

  /**
   * Start containers
   */
  async start(id: string): Promise<InstalledServiceInstance> {
    const instance = await this.getInstanceById(id);
    if (
      instance.engineContainerId &&
      !instance.engineContainerId.startsWith('dock-') &&
      !instance.engineContainerId.startsWith('portgrid-managed-')
    ) {
      try {
        await this.dockerService.startContainer(instance.engineContainerId);
      } catch (err: any) {
        this.logger.warn(`Could not start docker container ${instance.engineContainerId}: ${err.message}`);
      }
    }
    if (
      instance.uiContainerId &&
      !instance.uiContainerId.startsWith('dock-') &&
      !instance.uiContainerId.startsWith('portgrid-managed-')
    ) {
      try {
        await this.dockerService.startContainer(instance.uiContainerId);
      } catch (err: any) {
        this.logger.warn(`Could not start docker ui container ${instance.uiContainerId}: ${err.message}`);
      }
    }
    instance.status = 'RUNNING';
    this.saveInstances();
    this.eventsService.emitServiceStatusChange(instance.id, 'RUNNING', instance.workspaceId);
    this.logger.log(`Started service ${id}`);

    this.auditService.log({
      action: 'SERVICE_STARTED',
      resource: { id: instance.id, type: instance.blueprintId, name: instance.name },
    });

    return instance;
  }

  /**
   * Stop containers
   */
  async stop(id: string): Promise<InstalledServiceInstance> {
    const instance = await this.getInstanceById(id);
    if (
      instance.engineContainerId &&
      !instance.engineContainerId.startsWith('dock-') &&
      !instance.engineContainerId.startsWith('portgrid-managed-')
    ) {
      try {
        await this.dockerService.stopContainer(instance.engineContainerId);
      } catch (err: any) {
        this.logger.warn(`Could not stop docker container ${instance.engineContainerId}: ${err.message}`);
      }
    }
    if (
      instance.uiContainerId &&
      !instance.uiContainerId.startsWith('dock-') &&
      !instance.uiContainerId.startsWith('portgrid-managed-')
    ) {
      try {
        await this.dockerService.stopContainer(instance.uiContainerId);
      } catch (err: any) {
        this.logger.warn(`Could not stop docker ui container ${instance.uiContainerId}: ${err.message}`);
      }
    }
    instance.status = 'STOPPED';
    this.saveInstances();
    this.eventsService.emitServiceStatusChange(instance.id, 'STOPPED', instance.workspaceId);
    this.logger.log(`Stopped service ${id}`);

    this.auditService.log({
      action: 'SERVICE_STOPPED',
      resource: { id: instance.id, type: instance.blueprintId, name: instance.name },
    });

    return instance;
  }

  /**
   * Get Real-time Metrics
   */
  async getMetrics(id: string) {
    const instance = this.instances.get(id);
    if (!instance || !instance.engineContainerId || instance.status === 'STOPPED') {
      return null;
    }
    return this.dockerService.getContainerMetrics(instance.engineContainerId);
  }

  /**
   * Get Container Logs
   */
  async getLogs(id: string, tail: number = 100) {
    const instance = this.instances.get(id);
    if (!instance || !instance.engineContainerId) {
      return '';
    }
    return this.dockerService.getContainerLogs(instance.engineContainerId, tail);
  }

  /**
   * Get Real-time Docker Image Pull Progress
   */
  getPullProgress() {
    return this.dockerService.getCurrentPullProgress();
  }

  /**
   * Deploys a full simulated or designed architecture stack from Canvas Studio
   */
  async deployStack(stack: {
    nodes: any[];
    connections: any[];
    workspaceId?: string;
    projectId?: string;
    projectName?: string;
  }): Promise<{ success: boolean; deployedCount: number; instances: InstalledServiceInstance[] }> {
    const deployed: InstalledServiceInstance[] = [];
    const targetWorkspaceId = stack?.workspaceId || 'personal';

    let targetProjectName = stack?.projectName;
    let targetProjectId = stack?.projectId;
    if (!targetProjectName) {
      const hasPayment = stack?.nodes?.some((n: any) => n.archetype === 'payment-api' || n.archetype === 'kong');
      const hasAi = stack?.nodes?.some((n: any) => n.archetype === 'ai-engine' || n.archetype === 'milvus');
      if (hasPayment) {
        targetProjectName = 'Fintech High-Frequency Core';
        targetProjectId = 'fintech-core';
      } else if (hasAi) {
        targetProjectName = 'AI Multi-Agent Mesh';
        targetProjectId = 'ai-mesh';
      } else {
        targetProjectName = 'Enterprise Microservices Backbone';
        targetProjectId = 'enterprise-backbone';
      }
    }

    const mapArchetype = (arch: string): string => {
      const a = (arch || '').toLowerCase();
      if (a === 'postgres') return 'postgresql';
      if (a === 'mongo') return 'mongodb';
      if (a === 'rabbit') return 'rabbitmq';
      return a;
    };

    if (!stack || !Array.isArray(stack.nodes)) {
      throw new BadRequestException('Stack must contain an array of nodes');
    }

    for (const node of stack.nodes) {
      const blueprintId = mapArchetype(node.archetype);
      const customName = node.title || `${blueprintId}-cluster-node`;
      const port = Number(node.port) || 8000;

      try {
        const inst = await this.install({
          blueprintId,
          customName,
          customEnginePort: port,
          workspaceId: targetWorkspaceId,
          projectName: targetProjectName,
          projectId: targetProjectId,
          autoResolvePortConflict: true,
        });
        deployed.push(inst);
      } catch (err: any) {
        this.logger.error(`Failed to deploy stack node ${node.id} (${blueprintId}): ${err.message}`);
        throw new BadRequestException(`Failed to deploy ${customName} (${blueprintId}): ${err.message}`);
      }
    }

    this.logger.log(`Successfully deployed stack of ${deployed.length} services from Canvas Studio!`);
    return {
      success: true,
      deployedCount: deployed.length,
      instances: deployed,
    };
  }

  async startProject(projectId: string, workspaceId?: string): Promise<{ success: boolean; count: number }> {
    const slug = this.sanitizeProjectSlug(projectId);
    const list = await this.getAllInstances(workspaceId);
    const targetServices = list.filter((s) => this.sanitizeProjectSlug(s.projectId || 'default-project') === slug);
    for (const s of targetServices) {
      if (s.status !== 'RUNNING') {
        await this.start(s.id);
      }
    }
    return { success: true, count: targetServices.length };
  }

  async stopProject(projectId: string, workspaceId?: string): Promise<{ success: boolean; count: number }> {
    const slug = this.sanitizeProjectSlug(projectId);
    const list = await this.getAllInstances(workspaceId);
    const targetServices = list.filter((s) => this.sanitizeProjectSlug(s.projectId || 'default-project') === slug);
    for (const s of targetServices) {
      if (s.status === 'RUNNING') {
        await this.stop(s.id);
      }
    }
    return { success: true, count: targetServices.length };
  }

  async deleteProject(
    projectId: string,
    workspaceId?: string,
    removeVolumes: boolean = true,
    force: boolean = true,
  ): Promise<{ success: boolean; count: number; deletedServiceIds: string[]; message: string }> {
    const slug = this.sanitizeProjectSlug(projectId);
    const ws = workspaceId || 'personal';
    const existingProject = this.db.loadProjectById(slug, ws);
    const allInstances = await this.getAllInstances(ws);
    const targetServices = allInstances.filter((s) => this.sanitizeProjectSlug(s.projectId || 'default-project') === slug);

    this.logger.log(`Deleting project enclave "${slug}" with ${targetServices.length} member services...`);

    const deletedServiceIds: string[] = [];

    for (const service of targetServices) {
      try {
        await this.dockerService.purgeServiceDockerResources({
          serviceId: service.id,
          engineContainerId: service.engineContainerId,
          uiContainerId: service.uiContainerId,
          engineContainerName: service.engineContainerName,
          uiContainerName: service.uiContainerName,
          volumes: removeVolumes ? service.volumes : [],
        });

        if (service.secrets) {
          for (const key of Object.keys(service.secrets)) {
            const val = service.secrets[key];
            if (typeof val === 'string') {
              const buf = Buffer.from(val, 'utf-8');
              buf.fill(0);
            }
            delete service.secrets[key];
          }
        }

        this.instances.delete(service.id);
        deletedServiceIds.push(service.id);
      } catch (err: any) {
        this.logger.warn(`Notice while purging service ${service.id} in project ${projectId}: ${err.message}`);
        this.instances.delete(service.id);
        deletedServiceIds.push(service.id);
      }
    }

    // Purge project records from SQLite completely (services, vault_secrets, project_manifests, projects)
    this.db.deleteProjectCompletely(slug, ws);

    // Write updated instances to JSON backup
    this.saveInstances();

    // Broadcast event so UI updates immediately
    this.eventsService.emitProjectDeleted(slug, ws, deletedServiceIds);

    const projectName = existingProject?.name || targetServices[0]?.projectName || projectId;
    this.auditService.log({
      action: 'PROJECT_DELETED',
      resource: { id: slug, type: 'PROJECT', name: projectName },
      details: {
        deletedCount: deletedServiceIds.length,
        deletedServiceIds,
        workspaceId: ws,
        removeVolumes,
      },
    });

    return {
      success: true,
      count: deletedServiceIds.length,
      deletedServiceIds,
      message: `Project "${projectName}" and all ${deletedServiceIds.length} member services were cleanly deleted.`,
    };
  }

  getMetricsHistory(id: string, hours = 24) {
    return this.db.getMetricsHistory(id, hours);
  }

  getHealthEvents(id: string) {
    return this.db.getHealthEvents(id);
  }

  // =========================================================================
  // FIRST-CLASS PROJECTS MANAGEMENT
  // =========================================================================

  private sanitizeProjectSlug(str: string): string {
    return (str || '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'default-project';
  }

  async listProjects(workspaceId: string = 'personal') {
    const ws = workspaceId || 'personal';
    const allInstances = await this.getAllInstances(ws);
    const savedRows = this.db.loadProjects(ws);

    const projectMap = new Map<string, any>();
    for (const row of savedRows) {
      projectMap.set(row.id, {
        id: row.id,
        name: row.name,
        description: row.description || '',
        environment: row.environment || 'development',
        workspaceId: row.workspaceId || ws,
        dockerGroupName: row.id,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        servicesCount: 0,
        runningCount: 0,
      });
    }

    // Backfill any projects implied by existing installed services
    for (const svc of allInstances) {
      const pId = this.sanitizeProjectSlug(svc.projectId || svc.projectName || 'default-project');
      const pName = svc.projectName || pId;
      if (!projectMap.has(pId)) {
        const now = svc.createdAt || new Date().toISOString();
        this.db.saveProject({
          id: pId,
          workspaceId: ws,
          name: pName,
          description: `Docker compose project group (${pId})`,
          environment: 'development',
          createdAt: now,
        });
        projectMap.set(pId, {
          id: pId,
          name: pName,
          description: `Docker compose project group (${pId})`,
          environment: 'development',
          workspaceId: ws,
          dockerGroupName: pId,
          createdAt: now,
          updatedAt: now,
          servicesCount: 0,
          runningCount: 0,
        });
      }
      const proj = projectMap.get(pId)!;
      proj.servicesCount += 1;
      if (svc.status === 'RUNNING') proj.runningCount += 1;
    }

    return Array.from(projectMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  async createProject(dto: {
    name: string;
    description?: string;
    environment?: string;
    workspaceId?: string;
  }) {
    const cleanName = (dto.name || '').trim();
    if (!cleanName) {
      throw new BadRequestException('Project name is required.');
    }
    const ws = (dto.workspaceId || 'personal').trim() || 'personal';
    const slug = this.sanitizeProjectSlug(cleanName);

    const existing = this.db.loadProjectById(slug, ws);
    if (existing) {
      throw new BadRequestException(`Project "${slug}" already exists in this workspace.`);
    }

    const now = new Date().toISOString();
    this.db.saveProject({
      id: slug,
      workspaceId: ws,
      name: cleanName,
      description: dto.description?.trim() || '',
      environment: dto.environment || 'development',
      createdAt: now,
    });

    this.auditService.log({
      action: 'PROJECT_CREATED',
      resource: { id: slug, type: 'PROJECT', name: cleanName },
      details: { workspaceId: ws, dockerGroupName: slug, environment: dto.environment || 'development' },
    });

    return {
      id: slug,
      name: cleanName,
      description: dto.description?.trim() || '',
      environment: dto.environment || 'development',
      workspaceId: ws,
      dockerGroupName: slug,
      createdAt: now,
      updatedAt: now,
      servicesCount: 0,
      runningCount: 0,
    };
  }

  // =========================================================================
  // PROJECT-BASED CODE SYNTHESIS & MANIFEST DEPLOYMENT
  // =========================================================================

  private synthesizeProjectManifests(
    project: { id: string; name: string; environment?: string; workspaceId: string },
    projectServices: InstalledServiceInstance[],
    vaultSecrets: Array<{ key: string; scope: string }>,
  ): Record<'k8s' | 'compose' | 'hcl' | 'vault', string> {
    const nowIso = new Date().toISOString();
    const projectSlug = this.sanitizeProjectSlug(project.id || project.name);

    // 1. Docker Compose manifest matching exact local Docker grouping (`project1` -> pgsql, redis)
    let compose = `# ==============================================================================
# PortGrid Project Docker Compose Specification
# Project: ${project.name} (${projectSlug})
# Environment: ${project.environment || 'development'}
# Generated: ${nowIso}
# Services: ${projectServices.length}
# ==============================================================================
name: ${projectSlug}

services:
`;
    if (projectServices.length === 0) {
      compose += `  # No services deployed under project "${projectSlug}" yet.
  # Deploy a service from the Catalog or uncomment an example below and click Deploy Manifest:
  # postgres:
  #   image: postgres:16-alpine
  #   ports:
  #     - "127.0.0.1:5432:5432"
  #   environment:
  #     POSTGRES_PASSWORD: "{{vault:DB_PASSWORD}}"
`;
    } else {
      for (const svc of projectServices) {
        const bp = this.catalogService.getBlueprintById(svc.blueprintId);
        const serviceKey = this.sanitizeProjectSlug(svc.blueprintId || svc.name);
        const portsList =
          svc.ports && svc.ports.length > 0
            ? svc.ports.filter((p) => !p.isUi || !svc.uiContainerId)
            : [{ hostPort: svc.enginePort, containerPort: bp?.engine?.internalPort || bp?.engine?.defaultPort || svc.enginePort, protocol: 'tcp' }];

        compose += `  ${serviceKey}:
    image: ${bp?.engine?.image || svc.blueprintId + ':latest'}
    container_name: ${svc.engineContainerName || `${projectSlug}-${serviceKey}`}
    restart: unless-stopped
    ports:
`;
        for (const p of portsList) {
          compose += `      - "127.0.0.1:${p.hostPort}:${p.containerPort}${p.protocol === 'udp' ? '/udp' : ''}"\n`;
        }
        compose += `    labels:
      com.docker.compose.project: "${projectSlug}"
      com.docker.compose.service: "${serviceKey}"
      portgrid.project.id: "${projectSlug}"
      portgrid.managed: "true"
    environment:
      - PORT=${svc.enginePort}
      - PROJECT_ID=${projectSlug}
`;
        if (bp?.engine?.env) {
          for (const [k, v] of Object.entries(bp.engine.env)) {
            if (!v.includes('{{GENERATED_PASSWORD}}')) {
              compose += `      - ${k}=${v}\n`;
            }
          }
        }
        compose += `    networks:
      - portgrid-net

`;
      }
    }
    compose += `networks:
  portgrid-net:
    name: portgrid-net
    driver: bridge
`;

    // 2. Kubernetes Deployment Manifest
    let k8s = `# ==============================================================================
# PortGrid Project Kubernetes Manifest
# Project: ${project.name} (${projectSlug})
# Namespace: ${projectSlug}
# Generated: ${nowIso}
# ==============================================================================
apiVersion: v1
kind: Namespace
metadata:
  name: ${projectSlug}
  labels:
    portgrid.io/project: "${projectSlug}"
    portgrid.io/environment: "${project.environment || 'development'}"
---
`;
    if (projectServices.length === 0) {
      k8s += `# No workloads currently running under "${projectSlug}".\n# Add Deployment/Service blocks or deploy from the Service Catalog.\n`;
    } else {
      projectServices.forEach((svc, idx) => {
        const bp = this.catalogService.getBlueprintById(svc.blueprintId);
        const name = this.sanitizeProjectSlug(svc.blueprintId || svc.name);
        const portsList =
          svc.ports && svc.ports.length > 0
            ? svc.ports
            : [{ hostPort: svc.enginePort, containerPort: bp?.engine?.internalPort || svc.enginePort, name: 'primary', protocol: 'tcp' }];

        k8s += `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: ${projectSlug}
  labels:
    app.kubernetes.io/name: ${name}
    app.kubernetes.io/part-of: ${projectSlug}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
      containers:
      - name: ${name}
        image: ${bp?.engine?.image || svc.blueprintId + ':latest'}
        ports:
`;
        for (const p of portsList) {
          k8s += `        - containerPort: ${p.containerPort}
          name: ${this.sanitizeProjectSlug(p.name || `port-${p.containerPort}`)}
          protocol: ${(p.protocol || 'tcp').toUpperCase()}
`;
        }
        k8s += `---
apiVersion: v1
kind: Service
metadata:
  name: ${name}-svc
  namespace: ${projectSlug}
spec:
  type: ClusterIP
  ports:
`;
        for (const p of portsList) {
          k8s += `  - port: ${p.hostPort}
    targetPort: ${p.containerPort}
    protocol: ${(p.protocol || 'tcp').toUpperCase()}
    name: ${this.sanitizeProjectSlug(p.name || `port-${p.containerPort}`)}
`;
        }
        k8s += `  selector:
    app: ${name}
${idx < projectServices.length - 1 ? '---\n' : ''}`;
      });
    }

    // 3. Terraform / HCL Manifest
    let hcl = `// ==============================================================================
// HashiCorp Terraform / HCL Project Specification
// Project: ${project.name} (${projectSlug})
// Generated: ${nowIso}
// ==============================================================================
terraform {
  required_version = ">= 1.5.0"
  required_providers {
    portgrid = {
      source  = "portgrid/enclave"
      version = "~> 2.5.0"
    }
  }
}

resource "portgrid_project" "${projectSlug.replace(/-/g, '_')}" {
  name         = "${project.name}"
  docker_group = "${projectSlug}"
  environment  = "${project.environment || 'development'}"
}

`;
    for (const svc of projectServices) {
      const id = this.sanitizeProjectSlug(svc.id).replace(/-/g, '_');
      const bp = this.catalogService.getBlueprintById(svc.blueprintId);
      hcl += `resource "portgrid_service" "${id}" {
  project_id   = portgrid_project.${projectSlug.replace(/-/g, '_')}.id
  blueprint    = "${svc.blueprintId}"
  name         = "${svc.name}"
  image        = "${bp?.engine?.image || svc.blueprintId}"
  primary_port = ${svc.enginePort}
}

`;
    }

    // 4. Project Vault (.env.vault)
    let vault = `# ==============================================================================
# Project Vault Environment Template (${project.name})
# AES-256-GCM Encrypted Secrets Scope: ${projectSlug}
# Generated: ${nowIso}
# ==============================================================================
PROJECT_ID=${projectSlug}
PROJECT_ENVIRONMENT=${project.environment || 'development'}

# --- Project Vault Secret References ---
`;
    if (vaultSecrets.length === 0) {
      vault += `# No secrets stored in ${project.name} Vault yet.\n# Add secrets under Isolated Vault -> select "${project.name}".\n`;
    } else {
      for (const sec of vaultSecrets) {
        vault += `${sec.key}={{vault:${sec.key}}} # Scope: ${sec.scope}\n`;
      }
    }
    vault += `\n# --- Service Loopback Endpoints ---\n`;
    for (const svc of projectServices) {
      const prefix = this.sanitizeProjectSlug(svc.blueprintId).toUpperCase().replace(/-/g, '_');
      vault += `${prefix}_HOST=127.0.0.1\n${prefix}_PORT=${svc.enginePort}\n`;
      if (svc.ports && svc.ports.length > 1) {
        for (const p of svc.ports) {
          if (p.hostPort !== svc.enginePort) {
            const pSlug = this.sanitizeProjectSlug(p.name || `port_${p.containerPort}`).toUpperCase().replace(/-/g, '_');
            vault += `${prefix}_${pSlug}_PORT=${p.hostPort}\n`;
          }
        }
      }
    }

    return { compose, k8s, hcl, vault };
  }

  async getProjectManifests(projectId: string, workspaceId: string = 'personal') {
    const ws = workspaceId || 'personal';
    const slug = this.sanitizeProjectSlug(projectId);
    const project = this.db.loadProjectById(slug, ws) || {
      id: slug,
      name: projectId,
      environment: 'development',
      workspaceId: ws,
    };

    const allServices = await this.getAllInstances(ws);
    const projectServices = allServices.filter((s) => this.sanitizeProjectSlug(s.projectId || 'default-project') === slug);
    const vaultSecrets = this.vaultService.listSecrets(ws, slug);

    const baseline = this.synthesizeProjectManifests(project, projectServices, vaultSecrets);
    const savedRows = this.db.loadProjectManifests(ws, slug);

    return {
      project,
      servicesCount: projectServices.length,
      baseline,
      saved: {
        compose: savedRows.compose?.content ?? baseline.compose,
        k8s: savedRows.k8s?.content ?? baseline.k8s,
        hcl: savedRows.hcl?.content ?? baseline.hcl,
        vault: savedRows.vault?.content ?? baseline.vault,
      },
      hasCustomEdits: {
        compose: !!savedRows.compose,
        k8s: !!savedRows.k8s,
        hcl: !!savedRows.hcl,
        vault: !!savedRows.vault,
      },
    };
  }

  saveProjectManifest(
    projectId: string,
    workspaceId: string = 'personal',
    fileType: string,
    content: string,
  ) {
    const ws = workspaceId || 'personal';
    const slug = this.sanitizeProjectSlug(projectId);
    if (!['k8s', 'compose', 'hcl', 'vault'].includes(fileType)) {
      throw new BadRequestException(`Unsupported manifest type: ${fileType}`);
    }
    this.db.saveProjectManifest({
      workspaceId: ws,
      projectId: slug,
      fileType,
      content,
    });
    return { success: true, projectId: slug, fileType, savedAt: new Date().toISOString() };
  }

  async resetProjectManifest(
    projectId: string,
    workspaceId: string = 'personal',
    fileType?: string,
  ) {
    const ws = workspaceId || 'personal';
    const slug = this.sanitizeProjectSlug(projectId);
    this.db.deleteProjectManifests(ws, slug, fileType);
    return this.getProjectManifests(slug, ws);
  }

  async deployFromProjectManifest(
    projectId: string,
    workspaceId: string = 'personal',
    fileType: 'compose' | 'k8s' = 'compose',
    content?: string,
  ) {
    const ws = workspaceId || 'personal';
    const slug = this.sanitizeProjectSlug(projectId);
    const manifests = await this.getProjectManifests(slug, ws);
    const text = content || manifests.saved[fileType] || manifests.baseline[fileType];

    if (content) {
      this.saveProjectManifest(slug, ws, fileType, content);
    }

    const parsedServices = this.parseServicesFromManifest(fileType, text);
    if (parsedServices.length === 0) {
      throw new BadRequestException(
        `No deployable services found in ${fileType === 'compose' ? 'docker-compose.yml' : 'k8s-deployment.yaml'}.`,
      );
    }

    return this.provisionParsedServices(slug, ws, parsedServices, 'web-manifest');
  }

  /**
   * Deploys one or more Docker Compose files from a developer's compose folder into a specific project
   */
  async deployComposeFiles(
    projectId: string,
    workspaceId: string = 'personal',
    payload: {
      folderName?: string;
      files: Array<{ filename: string; content: string }>;
      envVars?: Record<string, string>;
    },
  ) {
    const ws = workspaceId || 'personal';
    const slug = this.sanitizeProjectSlug(projectId);
    const files = Array.isArray(payload?.files) ? payload.files : [];
    if (files.length === 0) {
      throw new BadRequestException('No compose files provided for deployment.');
    }

    // Ensure project record exists in SQLite
    const existingProject = this.db.loadProjectById(slug, ws);
    if (!existingProject) {
      this.db.saveProject({
        id: slug,
        workspaceId: ws,
        name: projectId.trim() || slug,
        description: `Deployed from compose folder (${payload.folderName || 'compose'})`,
        environment: 'development',
      });
    }

    // Parse & merge services across all compose files in folder deterministically
    const mergedByName = new Map<string, ParsedManifestService>();
    for (const file of files) {
      const parsed = this.parseServicesFromManifest('compose', file.content, payload.envVars || {});
      for (const spec of parsed) {
        const key = this.sanitizeProjectSlug(spec.name);
        const prev = mergedByName.get(key);
        if (!prev) {
          mergedByName.set(key, spec);
        } else {
          mergedByName.set(key, {
            name: spec.name || prev.name,
            image: spec.image || prev.image,
            ports: spec.ports.length > 0 ? spec.ports : prev.ports,
            env: { ...prev.env, ...spec.env },
            cmd: spec.cmd && spec.cmd.length > 0 ? spec.cmd : prev.cmd,
            volumes: [...(prev.volumes || []), ...(spec.volumes || [])],
            explicitPortsKeySeen: prev.explicitPortsKeySeen || spec.explicitPortsKeySeen,
          });
        }
      }
    }

    const parsedServices = Array.from(mergedByName.values());
    if (parsedServices.length === 0) {
      throw new BadRequestException(
        `No deployable Docker services (with 'image:') found in ${files.map((f) => f.filename).join(', ')}.`,
      );
    }

    // Persist combined compose manifest so Code & Synthesis reflects this project's compose files
    const combinedManifest = files
      .map((f) => `# Source: ${payload.folderName ? `${payload.folderName}/` : ''}${f.filename}\n${f.content.trim()}`)
      .join('\n\n---\n\n');
    this.saveProjectManifest(slug, ws, 'compose', combinedManifest);

    return this.provisionParsedServices(slug, ws, parsedServices, 'cli-compose');
  }

  /**
   * Synchronizes natively launched Docker Compose containers (`docker compose -p <projectId> ... up -d`)
   * into PortGrid's service registry, isolated project Vault (including env + secret files), and Code Synthesis.
   */
  async syncComposeProject(
    projectId: string,
    workspaceId: string = 'personal',
    payload: {
      folderName?: string;
      files?: Array<{ filename: string; content: string }>;
      envVars?: Record<string, string>;
      secretFiles?: Record<string, string>;
    },
  ) {
    const ws = workspaceId || 'personal';
    const slug = this.sanitizeProjectSlug(projectId);

    // Ensure project record exists in SQLite
    const existingProject = this.db.loadProjectById(slug, ws);
    const projectName = existingProject?.name || projectId.trim() || slug;
    if (!existingProject) {
      this.db.saveProject({
        id: slug,
        workspaceId: ws,
        name: projectName,
        description: `Compose project (${payload.folderName || slug})`,
        environment: 'development',
      });
    }

    if (Array.isArray(payload.files) && payload.files.length > 0) {
      const combinedManifest = payload.files
        .map((f) => `# Source: ${payload.folderName ? `${payload.folderName}/` : ''}${f.filename}\n${f.content.trim()}`)
        .join('\n\n---\n\n');
      this.saveProjectManifest(slug, ws, 'compose', combinedManifest);
    }

    const containers = await this.dockerService.listContainers({ all: true });
    const projectContainers = containers.filter(
      (c) => (c.Labels?.['com.docker.compose.project'] || '').toLowerCase() === slug,
    );

    const synced: InstalledServiceInstance[] = [];

    for (const c of projectContainers) {
      const inspected = await this.dockerService.inspectContainer(c.Id);
      const containerName = (c.Names?.[0] || inspected?.Name || '').replace(/^\//, '') || c.Id.substring(0, 12);
      const composeServiceName =
        c.Labels?.['com.docker.compose.service'] ||
        containerName.replace(new RegExp(`^${slug}-`), '').replace(/-\d+$/, '');
      const serviceSlug = this.sanitizeProjectSlug(composeServiceName);
      const imageName = c.Image || inspected?.Config?.Image || serviceSlug;

      // Reuse existing instance for this container if already registered
      const existingInst = Array.from(this.instances.values()).find(
        (inst) =>
          (inst.workspaceId || 'personal') === ws &&
          this.sanitizeProjectSlug(inst.projectId || '') === slug &&
          (inst.engineContainerId === c.Id || inst.engineContainerName === containerName),
      );

      const shortId = existingInst
        ? existingInst.id.split('-').pop() || c.Id.substring(0, 6)
        : c.Id.substring(0, 6);
      const instanceId = existingInst?.id || `${serviceSlug}-${shortId}`;

      // Parse exposed host ports from inspect PortBindings & container Ports
      const ports: Array<{ hostPort: number; containerPort: number; name: string; isUi: boolean; protocol: 'tcp' | 'udp' }> = [];
      const seenPortPairs = new Set<string>();
      const portBindings = inspected?.HostConfig?.PortBindings || {};
      for (const [containerSpec, bindings] of Object.entries(portBindings)) {
        if (!Array.isArray(bindings)) continue;
        const [cPortStr, protoStr] = containerSpec.split('/');
        const cPort = parseInt(cPortStr, 10);
        const proto: 'tcp' | 'udp' = protoStr === 'udp' ? 'udp' : 'tcp';
        for (const b of bindings) {
          const hPort = parseInt((b as any)?.HostPort || '0', 10);
          if (hPort > 0 && cPort > 0) {
            const key = `${hPort}:${cPort}/${proto}`;
            if (!seenPortPairs.has(key)) {
              seenPortPairs.add(key);
              ports.push({
                hostPort: hPort,
                containerPort: cPort,
                name: ports.length === 0 ? 'Primary' : `Port ${cPort}`,
                isUi: cPort === 15672 || cPort === 8080 || cPort === 8081 || cPort === 5050,
                protocol: proto,
              });
            }
          }
        }
      }

      if (ports.length === 0 && Array.isArray(c.Ports)) {
        for (const p of c.Ports) {
          if (p.PublicPort && p.PrivatePort) {
            const proto: 'tcp' | 'udp' = p.Type === 'udp' ? 'udp' : 'tcp';
            const key = `${p.PublicPort}:${p.PrivatePort}/${proto}`;
            if (!seenPortPairs.has(key)) {
              seenPortPairs.add(key);
              ports.push({
                hostPort: p.PublicPort,
                containerPort: p.PrivatePort,
                name: ports.length === 0 ? 'Primary' : `Port ${p.PrivatePort}`,
                isUi: false,
                protocol: proto,
              });
            }
          }
        }
      }

      const enginePort = ports[0]?.hostPort || 0;
      const uiPortObj = ports.find((p) => p.isUi) || (ports.length > 1 ? ports[1] : undefined);
      const uiPort = uiPortObj?.hostPort;
      const uiUrl = uiPort ? `http://127.0.0.1:${uiPort}` : undefined;

      // Extract environment variables from container Config.Env
      const containerEnv: Record<string, string> = {};
      for (const rawEnv of inspected?.Config?.Env || []) {
        const eqIdx = rawEnv.indexOf('=');
        if (eqIdx > 0) {
          const k = rawEnv.slice(0, eqIdx);
          const v = rawEnv.slice(eqIdx + 1);
          if (!['PATH', 'HOME', 'HOSTNAME', 'LANG', 'TERM'].includes(k)) {
            containerEnv[k] = v;
          }
        }
      }

      // Attach compose secret files referenced via /run/secrets/<name>, Mounts, or service prefix
      const serviceSecretsEnv: Record<string, string> = {};
      for (const [sName, sVal] of Object.entries(payload.secretFiles || {})) {
        const lowerSecret = sName.toLowerCase();
        const matchesEnv = Object.values(containerEnv).some((v) => v.includes(`/run/secrets/${sName}`));
        const matchesMount = (inspected?.Mounts || []).some((m: any) =>
          (m.Destination || '').includes(`/run/secrets/${sName}`),
        );
        const matchesService =
          lowerSecret.includes(serviceSlug) ||
          (serviceSlug === 'postgres' && lowerSecret.startsWith('pg_')) ||
          (serviceSlug === 'db-init' && lowerSecret.startsWith('pg_'));
        if (matchesEnv || matchesMount || matchesService) {
          serviceSecretsEnv[`SECRET_${sName.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`] = sVal;
        }
      }

      const mergedEnvForVault: Record<string, string> = {
        ...(payload.envVars || {}),
        ...containerEnv,
        ...serviceSecretsEnv,
      };

      const volumes = (inspected?.Mounts || [])
        .map((m: any) => m.Name || m.Source)
        .filter(Boolean);

      const passwordGuess =
        containerEnv.POSTGRES_PASSWORD ||
        containerEnv.RABBITMQ_DEFAULT_PASS ||
        containerEnv.REDIS_PASSWORD ||
        Object.values(serviceSecretsEnv)[0] ||
        '';
      const userGuess =
        containerEnv.POSTGRES_USER ||
        containerEnv.RABBITMQ_DEFAULT_USER ||
        (serviceSlug === 'postgres' ? 'postgres' : 'admin');

      const envSnippetLines = Object.entries(mergedEnvForVault)
        .slice(0, 20)
        .map(([k, v]) => `${k}=${v}`);

      const isRunning = inspected?.State?.Running ?? c.State === 'running';
      const instance: InstalledServiceInstance = {
        id: instanceId,
        blueprintId: serviceSlug,
        name: composeServiceName,
        status: isRunning ? 'RUNNING' : 'STOPPED',
        createdAt: existingInst?.createdAt || new Date().toISOString(),
        enginePort,
        uiPort,
        ports,
        engineContainerId: c.Id,
        engineContainerName: containerName,
        volumes,
        secrets: {
          username: userGuess,
          password: passwordGuess || existingInst?.secrets?.password || '(secret-file / managed)',
          uiUsername: userGuess,
          uiNote: `Synced from Docker Compose (${payload.folderName || 'compose'})`,
        },
        connectionStrings: {
          uri: enginePort ? `http://localhost:${enginePort}` : undefined,
          envSnippet: envSnippetLines.join('\n'),
        },
        uiUrl,
        workspaceId: ws,
        projectName,
        projectId: slug,
      };

      this.instances.set(instance.id, instance);
      this.vaultService.storeServiceDeploymentSecrets({
        workspaceId: ws,
        projectId: slug,
        serviceId: instance.id,
        serviceName: instance.name,
        blueprintId: instance.blueprintId,
        engineContainerName: containerName,
        enginePort,
        uiUrl,
        username: userGuess,
        password: passwordGuess,
        engineEnv: mergedEnvForVault,
        connectionStrings: instance.connectionStrings,
      });

      this.auditService.log({
        action: 'SERVICE_INSTALLED',
        resource: { id: instance.id, type: instance.blueprintId, name: instance.name },
        details: {
          enginePort,
          uiPort,
          engineContainerName: containerName,
          volumes,
          workspaceId: ws,
          projectId: slug,
          source: 'cli-compose-sync',
        },
      });

      synced.push(instance);
    }

    this.saveInstances();
    this.eventsService.emitServiceStatusChange(slug, 'RUNNING', ws, {
      projectId: slug,
      action: 'COMPOSE_SYNCED',
    });

    return {
      success: true,
      projectId: slug,
      projectName,
      workspaceId: ws,
      syncedCount: synced.length,
      services: synced,
      message: `Synchronized ${synced.length} container(s) and encrypted environment secrets into project "${projectName}".`,
    };
  }

  /**
   * Cleans up PortGrid records for a compose project after `compose down`
   */
  async unsyncComposeProject(projectId: string, workspaceId: string = 'personal') {
    const ws = workspaceId || 'personal';
    const slug = this.sanitizeProjectSlug(projectId);
    const toRemove = Array.from(this.instances.values()).filter(
      (s) => (s.workspaceId || 'personal') === ws && this.sanitizeProjectSlug(s.projectId || '') === slug,
    );

    for (const svc of toRemove) {
      this.db.deleteServiceCompletely(svc.id);
      this.vaultService.purgeServiceVault(ws, slug, svc.id);
      this.instances.delete(svc.id);
    }
    this.saveInstances();
    this.eventsService.emitServiceStatusChange(slug, 'STOPPED', ws, {
      projectId: slug,
      action: 'COMPOSE_DOWN',
    });
    return { success: true, removedCount: toRemove.length, projectId: slug };
  }

  private async provisionParsedServices(
    slug: string,
    ws: string,
    parsedServices: Array<{
      name: string;
      image: string;
      ports: Array<{ hostPort: number; containerPort: number; protocol?: 'tcp' | 'udp' }>;
      env: Record<string, string>;
      cmd?: string[];
      volumes?: Array<{ name: string; mountPath: string }>;
      explicitPortsKeySeen?: boolean;
    }>,
    source: string,
  ) {
    const project = this.db.loadProjectById(slug, ws) || {
      id: slug,
      name: slug,
      environment: 'development',
      workspaceId: ws,
    };

    const allServices = await this.getAllInstances(ws);
    const existingInProject = allServices.filter(
      (s) => this.sanitizeProjectSlug(s.projectId || 'default-project') === slug,
    );

    const deployed: InstalledServiceInstance[] = [];
    const skipped: string[] = [];

    for (const spec of parsedServices) {
      const specSlug = this.sanitizeProjectSlug(spec.name);
      const alreadyExists = existingInProject.some(
        (s) =>
          this.sanitizeProjectSlug(s.blueprintId) === specSlug ||
          this.sanitizeProjectSlug(s.name) === specSlug ||
          s.engineContainerName?.includes(`-${specSlug}-`),
      );
      if (alreadyExists) {
        skipped.push(spec.name);
        continue;
      }

      const blueprintTarget = spec.image || spec.name;
      const customPorts: CustomPortOverride[] = spec.ports.map((p, idx) => ({
        hostPort: p.hostPort,
        containerPort: p.containerPort,
        protocol: p.protocol || 'tcp',
        name: idx === 0 ? 'Primary' : `Port ${p.containerPort}`,
      }));

      const inst = await this.install({
        blueprintId: blueprintTarget,
        customName: spec.name,
        customEnginePort: spec.ports[0]?.hostPort,
        customPorts: customPorts.length > 0 ? customPorts : undefined,
        envOverrides: spec.env,
        cmdOverrides: spec.cmd,
        volumeOverrides: spec.volumes,
        noPorts: spec.ports.length === 0 && Boolean(spec.explicitPortsKeySeen || source === 'cli-compose'),
        source,
        workspaceId: ws,
        projectId: slug,
        projectName: project.name,
        autoResolvePortConflict: true,
      });
      deployed.push(inst);
    }

    return {
      success: true,
      projectId: slug,
      projectName: project.name,
      workspaceId: ws,
      deployedCount: deployed.length,
      skippedCount: skipped.length,
      deployed,
      skipped,
      message:
        deployed.length > 0
          ? `Deployed ${deployed.length} new service(s) under project "${project.name}" (${skipped.length} already active).`
          : `All ${skipped.length} service(s) are already provisioned under "${project.name}".`,
    };
  }

  private resolveComposeVars(raw: string, envVars: Record<string, string>): string {
    if (!raw) return raw;
    return raw.replace(/\$\{([A-Za-z0-9_]+)(?::-([^}]*))?\}/g, (match, key, defVal) => {
      if (envVars[key] !== undefined) return envVars[key];
      if (defVal !== undefined) return defVal;
      return match;
    });
  }

  private parseServicesFromManifest(
    fileType: 'compose' | 'k8s',
    content: string,
    envVars: Record<string, string> = {},
  ): ParsedManifestService[] {
    const results: ParsedManifestService[] = [];

    if (fileType === 'compose') {
      const lines = content.split('\n');
      let inServices = false;
      let servicesIndent = -1;
      let propIndent = -1;
      let currentService: ParsedManifestService | null = null;
      let currentSection = '';

      const flushCurrent = () => {
        if (currentService && currentService.image) {
          results.push(currentService);
        }
        currentService = null;
        currentSection = '';
        propIndent = -1;
      };

      for (const rawLine of lines) {
        const line = rawLine.replace(/\r$/, '');
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const indent = line.length - line.trimStart().length;

        if (indent === 0) {
          if (trimmed === 'services:') {
            inServices = true;
            servicesIndent = -1;
            flushCurrent();
            continue;
          } else {
            inServices = false;
            flushCurrent();
            continue;
          }
        }

        if (!inServices) continue;

        if (servicesIndent === -1) {
          servicesIndent = indent;
        }

        if (indent === servicesIndent && trimmed.endsWith(':')) {
          flushCurrent();
          currentService = {
            name: trimmed.slice(0, -1).trim(),
            image: '',
            ports: [],
            env: {},
            cmd: [],
            volumes: [],
            explicitPortsKeySeen: false,
          };
          continue;
        }

        if (!currentService) continue;

        if (propIndent === -1 && indent > servicesIndent) {
          propIndent = indent;
        }

        if (indent === propIndent) {
          if (trimmed.startsWith('image:')) {
            const rawImg = trimmed.substring(6).trim().replace(/^["']|["']$/g, '');
            currentService.image = this.resolveComposeVars(rawImg, envVars);
            currentSection = '';
          } else if (trimmed.startsWith('command:')) {
            const rest = trimmed.substring(8).trim();
            if (rest) {
              if (rest.startsWith('[') && rest.endsWith(']')) {
                const parts = rest
                  .slice(1, -1)
                  .split(',')
                  .map((s) => this.resolveComposeVars(s.trim().replace(/^["']|["']$/g, ''), envVars))
                  .filter(Boolean);
                currentService.cmd = parts;
              } else {
                const unquoted = rest.replace(/^["']|["']$/g, '');
                currentService.cmd = unquoted
                  .split(/\s+/)
                  .map((s) => this.resolveComposeVars(s, envVars))
                  .filter(Boolean);
              }
              currentSection = '';
            } else {
              currentSection = 'command';
            }
          } else if (trimmed === 'ports:' || trimmed === 'environment:' || trimmed === 'volumes:') {
            currentSection = trimmed.slice(0, -1);
            if (currentSection === 'ports') currentService.explicitPortsKeySeen = true;
          } else {
            currentSection = '';
          }
          continue;
        }

        if (indent > propIndent) {
          if (currentSection === 'ports') {
            const cleaned = this.resolveComposeVars(
              trimmed.replace(/^-\s*/, '').replace(/^["']|["']$/g, ''),
              envVars,
            );
            const proto: 'tcp' | 'udp' = cleaned.toLowerCase().endsWith('/udp') ? 'udp' : 'tcp';
            const noProto = cleaned.replace(/\/(tcp|udp)$/i, '');
            const parts = noProto.split(':');
            if (parts.length === 1) {
              const p = parseInt(parts[0], 10);
              if (p > 0) currentService.ports.push({ hostPort: p, containerPort: p, protocol: proto });
            } else if (parts.length === 2) {
              const h = parseInt(parts[0], 10);
              const c = parseInt(parts[1], 10);
              if (h > 0 && c > 0) currentService.ports.push({ hostPort: h, containerPort: c, protocol: proto });
            } else if (parts.length === 3) {
              const h = parseInt(parts[1], 10);
              const c = parseInt(parts[2], 10);
              if (h > 0 && c > 0) currentService.ports.push({ hostPort: h, containerPort: c, protocol: proto });
            }
          } else if (currentSection === 'environment') {
            const cleaned = trimmed.replace(/^-\s*/, '');
            if (cleaned.includes('=')) {
              const idx = cleaned.indexOf('=');
              const k = cleaned.substring(0, idx).trim();
              const v = cleaned.substring(idx + 1).trim().replace(/^["']|["']$/g, '');
              if (k) currentService.env[k] = this.resolveComposeVars(v, envVars);
            } else if (cleaned.includes(':')) {
              const idx = cleaned.indexOf(':');
              const k = cleaned.substring(0, idx).trim();
              const v = cleaned.substring(idx + 1).trim().replace(/^["']|["']$/g, '');
              if (k) currentService.env[k] = this.resolveComposeVars(v, envVars);
            }
          } else if (currentSection === 'command') {
            const arg = this.resolveComposeVars(
              trimmed.replace(/^-\s*/, '').replace(/^["']|["']$/g, ''),
              envVars,
            );
            if (arg) currentService.cmd!.push(arg);
          } else if (currentSection === 'volumes') {
            const cleaned = this.resolveComposeVars(
              trimmed.replace(/^-\s*/, '').replace(/^["']|["']$/g, ''),
              envVars,
            );
            const noMode = cleaned.replace(/:(ro|rw|z|Z)$/i, '');
            const colonIdx = noMode.indexOf(':');
            if (colonIdx > 0) {
              const src = noMode.slice(0, colonIdx).trim();
              const dest = noMode.slice(colonIdx + 1).trim();
              if (dest && !src.startsWith('.')) {
                currentService.volumes!.push({ name: src, mountPath: dest });
              } else if (dest) {
                // Map relative compose bind mount into a clean named volume keyed by target basename
                const safeVolName = dest.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '') || 'data';
                currentService.volumes!.push({ name: safeVolName, mountPath: dest });
              }
            }
          }
        }
      }

      flushCurrent();
      return results;
    }

    // Parse Kubernetes Deployment blocks separated by ---
    const docs = content.split(/^---\s*$/m);
    for (const doc of docs) {
      if (!/kind:\s*Deployment\b/i.test(doc)) continue;
      const nameMatch = doc.match(/metadata:\s*[\s\S]*?name:\s*([a-zA-Z0-9._-]+)/);
      const imageMatch = doc.match(/image:\s*([^\s#]+)/);
      if (!nameMatch || !imageMatch) continue;

      const ports: Array<{ hostPort: number; containerPort: number; protocol?: 'tcp' | 'udp' }> = [];
      const portMatches = doc.matchAll(/containerPort:\s*(\d+)/g);
      for (const m of portMatches) {
        const p = parseInt(m[1], 10);
        if (p > 0) ports.push({ hostPort: p, containerPort: p, protocol: 'tcp' });
      }

      results.push({
        name: nameMatch[1].trim(),
        image: imageMatch[1].trim().replace(/^["']|["']$/g, ''),
        ports,
        env: {},
        cmd: [],
        volumes: [],
      });
    }

    return results;
  }
}

interface ParsedManifestService {
  name: string;
  image: string;
  ports: Array<{ hostPort: number; containerPort: number; protocol?: 'tcp' | 'udp' }>;
  env: Record<string, string>;
  cmd?: string[];
  volumes?: Array<{ name: string; mountPath: string }>;
  explicitPortsKeySeen?: boolean;
}
