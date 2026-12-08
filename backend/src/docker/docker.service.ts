import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as Docker from 'dockerode';
import * as net from 'net';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface ContainerMetricSnapshot {
  cpuPercent: number;
  memoryUsageBytes: number;
  memoryLimitBytes: number;
  memoryPercent: number;
  networkRxBytes: number;
  networkTxBytes: number;
}

export interface PortBindingSpec {
  hostPort: number;
  containerPort: number;
  protocol?: 'tcp' | 'udp';
}

export interface ImagePullProgress {
  image: string;
  percent: number;
  currentBytes: number;
  totalBytes: number;
  status: string;
  active: boolean;
  formatted: string;
}

@Injectable()
export class DockerService implements OnModuleInit {
  private readonly logger = new Logger(DockerService.name);
  private docker: Docker;
  public readonly networkName = 'portgrid-net';

  private currentPullProgress: ImagePullProgress = {
    image: '',
    percent: 0,
    currentBytes: 0,
    totalBytes: 0,
    status: 'idle',
    active: false,
    formatted: '',
  };

  getCurrentPullProgress(): ImagePullProgress {
    return this.currentPullProgress;
  }

  constructor() {
    this.docker = this.initDockerClient();
  }

  async onModuleInit() {
    try {
      await this.ensureNetwork();
      this.logger.log(`Initialized Docker connection and ensured network: ${this.networkName}`);
    } catch (err: any) {
      this.logger.warn(`Could not verify Docker connection during boot: ${err.message}`);
    }
  }

  private initDockerClient(): Docker {
    if (process.env.DOCKER_SOCKET && fs.existsSync(process.env.DOCKER_SOCKET)) {
      return new Docker({ socketPath: process.env.DOCKER_SOCKET });
    }

    const homeDir = os.homedir();
    const socketCandidates = [
      path.join(homeDir, '.docker/run/docker.sock'),
      '/var/run/docker.sock',
      path.join(homeDir, '.docker/desktop/docker.sock'),
      path.join(homeDir, '.colima/default/docker.sock'),
      path.join(homeDir, '.orbstack/run/docker.sock'),
      path.join(homeDir, '.rd/docker.sock'),
      ...(process.getuid ? [`/run/user/${process.getuid()}/docker.sock`] : []),
    ];

    for (const sock of socketCandidates) {
      if (fs.existsSync(sock)) {
        this.logger.log(`Using Docker socket: ${sock}`);
        return new Docker({ socketPath: sock });
      }
    }
    return new Docker(); // fallback to DOCKER_HOST env var
  }

  /**
   * Ping Docker engine to check health; re-probes Docker sockets if initially unreachable
   * (handles cases where Docker Desktop / OrbStack / Colima started after backend boot).
   */
  async ping(): Promise<boolean> {
    try {
      await this.docker.ping();
      return true;
    } catch {
      this.docker = this.initDockerClient();
      try {
        await this.docker.ping();
        await this.ensureNetwork();
        return true;
      } catch {
        return false;
      }
    }
  }

  /**
   * Ensures the internal bridge network exists
   */
  async ensureNetwork(): Promise<void> {
    try {
      const networks = await this.docker.listNetworks();
      const exists = networks.some((n) => n.Name === this.networkName);
      if (!exists) {
        await this.docker.createNetwork({
          Name: this.networkName,
          Driver: 'bridge',
          CheckDuplicate: true,
        });
        this.logger.log(`Created bridge network: ${this.networkName}`);
      }
    } catch (err: any) {
      this.logger.error(`Error ensuring network ${this.networkName}: ${err.message}`);
    }
  }

  /**
   * Finds the first available free port on localhost starting at preferredPort
   */
  async findAvailablePort(preferredPort: number, excludedPorts: number[] = []): Promise<number> {
    const checkHostAvailable = (port: number, host: string): Promise<boolean> => {
      return new Promise((resolve) => {
        const server = net.createServer();
        server.once('error', () => resolve(false));
        server.once('listening', () => {
          server.close(() => resolve(true));
        });
        server.listen(port, host);
      });
    };

    const dockerBoundPorts = new Set<number>();
    try {
      const containers = await this.docker.listContainers({ all: true });
      for (const c of containers) {
        if (c.Ports) {
          for (const p of c.Ports) {
            if (p.PublicPort) {
              dockerBoundPorts.add(p.PublicPort);
            }
          }
        }
      }
    } catch {
      // Docker daemon may be offline; rely on socket probe below
    }

    const isPortAvailable = async (port: number): Promise<boolean> => {
      if (dockerBoundPorts.has(port)) return false;
      const ipv4Wildcard = await checkHostAvailable(port, '0.0.0.0');
      if (!ipv4Wildcard) return false;
      return checkHostAvailable(port, '127.0.0.1');
    };

    let port = preferredPort;
    while (excludedPorts.includes(port) || !(await isPortAvailable(port))) {
      port++;
      if (port > preferredPort + 50) {
        throw new Error(`Could not find an available port near ${preferredPort}`);
      }
    }
    return port;
  }

  /**
   * Pulls an image if not already present locally
   */
  async pullImageIfNeeded(image: string): Promise<void> {
    const images = await this.docker.listImages();
    const exists = images.some((img) =>
      img.RepoTags?.some((tag) => tag === image || tag.startsWith(`${image}:`)),
    );

    if (exists) {
      this.logger.log(`Image ${image} already present locally.`);
      this.currentPullProgress = {
        image,
        percent: 100,
        currentBytes: 0,
        totalBytes: 0,
        status: 'Image cached locally',
        active: false,
        formatted: `${image} (Cached locally)`,
      };
      return;
    }

    this.logger.log(`Pulling image: ${image}... This may take a moment.`);
    this.currentPullProgress = {
      image,
      percent: 0,
      currentBytes: 0,
      totalBytes: 0,
      status: 'Connecting to registry...',
      active: true,
      formatted: `Pulling ${image}: 0%`,
    };

    const layerMap = new Map<string, { current: number; total: number; status: string }>();
    let lastLoggedPercent = -1;

    await new Promise<void>((resolve, reject) => {
      this.docker.pull(image, (err: any, stream: any) => {
        if (err) {
          this.currentPullProgress = {
            image,
            percent: 0,
            currentBytes: 0,
            totalBytes: 0,
            status: `Error: ${err.message}`,
            active: false,
            formatted: `Pull failed: ${err.message}`,
          };
          return reject(err);
        }

        this.docker.modem.followProgress(
          stream,
          (followErr: any) => {
            if (followErr) {
              this.currentPullProgress = {
                image,
                percent: 0,
                currentBytes: 0,
                totalBytes: 0,
                status: `Error: ${followErr.message}`,
                active: false,
                formatted: `Pull failed: ${followErr.message}`,
              };
              return reject(followErr);
            }
            this.currentPullProgress = {
              image,
              percent: 100,
              currentBytes: 0,
              totalBytes: 0,
              status: 'Pull complete',
              active: false,
              formatted: `Successfully pulled ${image} (100%)`,
            };
            this.logger.log(`Successfully pulled image ${image} (100%)`);
            resolve();
          },
          (event: any) => {
            if (!event) return;
            const layerId = event.id || 'manifest';
            const current = event.progressDetail?.current || 0;
            const total = event.progressDetail?.total || 0;
            const status = event.status || 'Downloading';

            layerMap.set(layerId, { current, total, status });

            let sumCurrent = 0;
            let sumTotal = 0;
            for (const layer of layerMap.values()) {
              sumCurrent += layer.current;
              sumTotal += layer.total;
            }

            let calculatedPercent = 0;
            if (sumTotal > 0) {
              calculatedPercent = Math.min(100, Math.round((sumCurrent / sumTotal) * 100));
            }

            const currentMB = (sumCurrent / (1024 * 1024)).toFixed(1);
            const totalMB = (sumTotal / (1024 * 1024)).toFixed(1);

            this.currentPullProgress = {
              image,
              percent: calculatedPercent,
              currentBytes: sumCurrent,
              totalBytes: sumTotal,
              status: `${status} (${currentMB} MB / ${totalMB} MB)`,
              active: true,
              formatted: `Pulling ${image}: ${calculatedPercent}% (${currentMB} MB / ${totalMB} MB)`,
            };

            // Stream progress in logs every 5% increments
            if (
              calculatedPercent >= lastLoggedPercent + 5 ||
              (calculatedPercent === 100 && lastLoggedPercent < 100)
            ) {
              lastLoggedPercent = calculatedPercent;
              this.logger.log(
                `[Docker Pull] ${image}: ${calculatedPercent}% (${status} - ${currentMB} MB / ${totalMB} MB)`,
              );
            }
          },
        );
      });
    });
  }

  /**
   * Creates and starts a container with multi-port mapping and DNS network aliases
   */
  async runContainer(options: {
    name: string;
    image: string;
    ports?: PortBindingSpec[];
    hostPort?: number;
    containerPort?: number;
    env?: Record<string, string>;
    volumes?: Array<{ name: string; mountPath: string }>;
    cmd?: string[];
    aliases?: string[];
    labels?: Record<string, string>;
  }): Promise<string> {
    await this.ensureNetwork();
    await this.pullImageIfNeeded(options.image);

    // Format environment variables
    const envArray: string[] = options.env
      ? Object.entries(options.env).map(([k, v]) => `${k}=${v}`)
      : [];

    // Format port bindings (support both options.ports and legacy hostPort/containerPort)
    const exposedPorts: Record<string, {}> = {};
    const portBindings: Record<string, Array<{ HostIp?: string; HostPort: string }>> = {};

    const mappings: PortBindingSpec[] = options.ports ? [...options.ports] : [];
    if (options.hostPort && options.containerPort) {
      mappings.push({ hostPort: options.hostPort, containerPort: options.containerPort });
    }

    for (const m of mappings) {
      const proto = m.protocol === 'udp' ? 'udp' : 'tcp';
      const portKey = `${m.containerPort}/${proto}`;
      exposedPorts[portKey] = {};
      // Bank-Grade Security: Enforce strict 127.0.0.1 binding to eliminate LAN exposure
      portBindings[portKey] = [{ HostIp: '127.0.0.1', HostPort: String(m.hostPort) }];
    }

    // Format volume binds
    const binds: string[] = options.volumes
      ? options.volumes.map((v) => `${v.name}:${v.mountPath}`)
      : [];

    // Cleanup existing container with same name if any
    try {
      const existing = this.docker.getContainer(options.name);
      await existing.stop().catch(() => {});
      await existing.remove({ force: true }).catch(() => {});
    } catch {}

    // Prepare DNS aliases for container on portgrid-net
    const dnsAliases = options.aliases ? Array.from(new Set([options.name, ...options.aliases])) : [options.name];
    const securityOpts = os.platform() === 'linux' ? ['no-new-privileges:true'] : undefined;

    let container: Docker.Container;
    try {
      container = await this.docker.createContainer({
        name: options.name,
        Image: options.image,
        Env: envArray,
        ...(options.cmd && options.cmd.length > 0 ? { Cmd: options.cmd } : {}),
        ExposedPorts: exposedPorts,
        Labels: {
          'portgrid.managed': 'true',
          ...(options.labels || {}),
        },
        HostConfig: {
          PortBindings: portBindings,
          Binds: binds,
          NetworkMode: this.networkName,
          RestartPolicy: { Name: 'unless-stopped' },
          ...(securityOpts ? { SecurityOpt: securityOpts } : {}),
        },
        NetworkingConfig: {
          EndpointsConfig: {
            [this.networkName]: {
              Aliases: dnsAliases,
            },
          },
        },
      });
    } catch (createErr: any) {
      if (createErr.message?.includes('already in use') || createErr.message?.includes('Conflict')) {
        const fallbackName = `${options.name}-${Math.random().toString(36).substring(2, 6)}`;
        this.logger.warn(`Container name conflict for ${options.name}, auto-resolving name to ${fallbackName}`);
        container = await this.docker.createContainer({
          name: fallbackName,
          Image: options.image,
          Env: envArray,
          ...(options.cmd && options.cmd.length > 0 ? { Cmd: options.cmd } : {}),
          ExposedPorts: exposedPorts,
          Labels: {
            'portgrid.managed': 'true',
            ...(options.labels || {}),
          },
          HostConfig: {
            PortBindings: portBindings,
            Binds: binds,
            NetworkMode: this.networkName,
            RestartPolicy: { Name: 'unless-stopped' },
            ...(securityOpts ? { SecurityOpt: securityOpts } : {}),
          },
          NetworkingConfig: {
            EndpointsConfig: {
              [this.networkName]: {
                Aliases: [...dnsAliases, fallbackName],
              },
            },
          },
        });
      } else {
        throw createErr;
      }
    }

    await container.start();
    this.logger.log(`Started container: ${options.name} (${container.id.substring(0, 12)}) with aliases: [${dnsAliases.join(', ')}]`);
    return container.id;
  }

  /**
   * Starts an existing container
   */
  async startContainer(containerIdOrName: string): Promise<void> {
    try {
      const container = this.docker.getContainer(containerIdOrName);
      await container.start();
      this.logger.log(`Successfully started container ${containerIdOrName}`);
    } catch (err: any) {
      if (!err.message?.includes('already started')) {
        this.logger.warn(`Failed to start container ${containerIdOrName}: ${err.message}`);
        throw err;
      }
    }
  }

  /**
   * Stops a container
   */
  async stopContainer(containerIdOrName: string): Promise<void> {
    try {
      const container = this.docker.getContainer(containerIdOrName);
      await container.stop();
    } catch (err: any) {
      if (!err.message?.includes('already stopped') && !err.message?.includes('not running')) {
        this.logger.warn(`Failed to stop container ${containerIdOrName}: ${err.message}`);
      }
    }
  }

  /**
   * Lists Docker containers on the host
   */
  async listContainers(options: Docker.ContainerListOptions = { all: true }): Promise<Docker.ContainerInfo[]> {
    return new Promise((resolve) => {
      this.docker.listContainers(options, (err: any, containers: any) => {
        if (err) {
          this.logger.warn(`Error listing containers: ${err.message}`);
          return resolve([]);
        }
        resolve(containers || []);
      });
    });
  }

  /**
   * Inspects a single Docker container for detailed env, mounts, ports, and labels
   */
  async inspectContainer(containerIdOrName: string): Promise<Docker.ContainerInspectInfo | null> {
    try {
      const container = this.docker.getContainer(containerIdOrName);
      return await container.inspect();
    } catch {
      return null;
    }
  }

  /**
   * Removes a container forcefully including any anonymous volumes
   */
  async removeContainer(containerIdOrName: string): Promise<void> {
    try {
      const container = this.docker.getContainer(containerIdOrName);
      await container.stop({ t: 2 }).catch(() => {});
      await container.remove({ force: true, v: true });
    } catch (err: any) {
      if (!err.message?.includes('no such container') && !err.message?.includes('not found')) {
        this.logger.warn(`Failed to remove container ${containerIdOrName}: ${err.message}`);
      }
    }
  }

  /**
   * Lists Docker persistent volumes
   */
  async listVolumes(): Promise<any[]> {
    return new Promise((resolve) => {
      this.docker.listVolumes({}, (err: any, data: any) => {
        if (err) {
          return resolve([]);
        }
        resolve(data?.Volumes || []);
      });
    });
  }

  /**
   * Forcefully and completely purges all Docker resources belonging to a service:
   * Engine container, UI companion container, any matching labeled or named containers,
   * and all persistent volumes.
   */
  async purgeServiceDockerResources(params: {
    serviceId: string;
    engineContainerId?: string;
    uiContainerId?: string;
    engineContainerName?: string;
    uiContainerName?: string;
    volumes?: string[];
  }): Promise<{ removedContainers: string[]; removedVolumes: string[] }> {
    const removedContainers: string[] = [];
    const removedVolumes: string[] = [];
    const candidates = new Set<string>();

    if (params.engineContainerId) candidates.add(params.engineContainerId);
    if (params.uiContainerId) candidates.add(params.uiContainerId);
    if (params.engineContainerName) candidates.add(params.engineContainerName);
    if (params.uiContainerName) candidates.add(params.uiContainerName);

    // 1. Scan Docker daemon for containers belonging strictly to this service ID
    const suffixMatch = params.serviceId?.match(/-([a-f0-9]{6})$/i);
    const uniqueSuffix = suffixMatch ? suffixMatch[1].toLowerCase() : '';
    try {
      const allContainers = await this.listContainers({ all: true });
      for (const c of allContainers) {
        const matchesLabel =
          c.Labels &&
          (c.Labels['portgrid.service.id'] === params.serviceId ||
            c.Labels['portgrid.service'] === params.serviceId ||
            c.Labels['portgrid.serviceId'] === params.serviceId);
        const matchesName = c.Names?.some((n) => {
          const cleanName = n.replace(/^\//, '').toLowerCase();
          return (
            cleanName.includes(params.serviceId.toLowerCase()) ||
            (params.engineContainerName && cleanName === params.engineContainerName.toLowerCase()) ||
            (params.uiContainerName && cleanName === params.uiContainerName.toLowerCase())
          );
        });
        if (matchesLabel || matchesName) {
          candidates.add(c.Id);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Notice inspecting containers during purge: ${err.message}`);
    }

    // 2. Stop and force-remove all candidate containers with volume purge { force: true, v: true }
    for (const target of candidates) {
      if (!target || target.startsWith('dock-') || target.startsWith('portgrid-managed-mock')) {
        continue;
      }
      try {
        const container = this.docker.getContainer(target);
        await container.stop({ t: 2 }).catch(() => {});
        await container.remove({ force: true, v: true });
        removedContainers.push(target);
        this.logger.log(`Purged container: ${target}`);
      } catch (err: any) {
        if (!err.message?.includes('no such container') && !err.message?.includes('not found')) {
          this.logger.warn(`Notice while removing container ${target}: ${err.message}`);
        }
      }
    }

    // 3. Brief cooldown for Docker daemon to release storage drivers and volume locks
    await new Promise((resolve) => setTimeout(resolve, 200));

    // 4. Collect all volumes to purge
    const volumeTargets = new Set<string>(params.volumes || []);
    try {
      const allVolumes = await this.listVolumes();
      for (const vol of allVolumes) {
        const volName = vol.Name || '';
        if (
          volName.includes(params.serviceId) ||
          (uniqueSuffix && volName.toLowerCase().endsWith(`_${uniqueSuffix}`))
        ) {
          volumeTargets.add(volName);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Notice listing volumes during purge: ${err.message}`);
    }

    // 5. Remove persistent volumes with retry
    for (const volName of volumeTargets) {
      if (!volName) continue;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const vol = this.docker.getVolume(volName);
          await vol.remove({ force: true } as any);
          removedVolumes.push(volName);
          this.logger.log(`Purged persistent volume: ${volName}`);
          break;
        } catch (err: any) {
          if (err.message?.includes('no such volume') || err.message?.includes('not found')) {
            break;
          }
          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, 250));
          } else {
            this.logger.warn(`Could not remove volume ${volName}: ${err.message}`);
          }
        }
      }
    }

    return { removedContainers, removedVolumes };
  }

  /**
   * Safely deletes Docker persistent volumes
   */
  async removeVolume(volumeName: string): Promise<void> {
    try {
      const volume = this.docker.getVolume(volumeName);
      await volume.remove();
      this.logger.log(`Successfully purged volume: ${volumeName}`);
    } catch (err: any) {
      this.logger.warn(`Could not remove volume ${volumeName}: ${err.message}`);
    }
  }

  /**
   * Fetches container metrics (CPU %, Memory, Network I/O)
   */
  async getContainerMetrics(containerId: string): Promise<ContainerMetricSnapshot | null> {
    try {
      const container = this.docker.getContainer(containerId);
      const stats = await container.stats({ stream: false });

      // CPU % calculation
      let cpuPercent = 0.0;
      const cpuDelta =
        stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
      const systemDelta =
        stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
      const onlineCpus = stats.cpu_stats.online_cpus || 1;

      if (systemDelta > 0 && cpuDelta > 0) {
        cpuPercent = (cpuDelta / systemDelta) * onlineCpus * 100.0;
      }

      // Memory
      const memoryUsage =
        stats.memory_stats.usage - (stats.memory_stats.stats?.cache || 0);
      const memoryLimit = stats.memory_stats.limit || 1;
      const memoryPercent = (memoryUsage / memoryLimit) * 100.0;

      // Network
      let networkRxBytes = 0;
      let networkTxBytes = 0;
      if (stats.networks) {
        for (const net of Object.values<any>(stats.networks)) {
          networkRxBytes += net.rx_bytes || 0;
          networkTxBytes += net.tx_bytes || 0;
        }
      }

      return {
        cpuPercent: Math.round(cpuPercent * 100) / 100,
        memoryUsageBytes: memoryUsage,
        memoryLimitBytes: memoryLimit,
        memoryPercent: Math.round(memoryPercent * 100) / 100,
        networkRxBytes,
        networkTxBytes,
      };
    } catch (err) {
      return null;
    }
  }

  /**
   * Fetches container logs (last 100 lines)
   */
  async getContainerLogs(containerId: string, tail: number = 100): Promise<string> {
    try {
      const container = this.docker.getContainer(containerId);
      const logsBuffer = await container.logs({
        stdout: true,
        stderr: true,
        tail,
        timestamps: true,
      });
      return logsBuffer.toString('utf-8');
    } catch (err: any) {
      return `Failed to fetch logs: ${err.message}`;
    }
  }
}
