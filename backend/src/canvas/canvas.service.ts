import { Injectable, Logger } from '@nestjs/common';
import { DockerService } from '../docker/docker.service';
import { DatabaseService } from '../database/database.service';

export interface DiscoveredEdge {
  fromServiceId: string;
  toServiceId: string;
  wireType: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  source: 'docker_network' | 'env_var' | 'port_convention';
  reason: string;
  confirmed: boolean;
}

const COMMON_SERVICE_LINK_RULES: Array<{
  consumerArch: string[];
  providerArch: string;
  wireType: string;
  reason: string;
}> = [
  {
    consumerArch: ['spring-core', 'payment-api', 'ai-engine', 'graphql-api', 'rust-worker'],
    providerArch: 'postgresql',
    wireType: 'sql',
    reason: 'Application connects to PostgreSQL database for transactional storage',
  },
  {
    consumerArch: ['spring-core', 'payment-api', 'ai-engine', 'graphql-api', 'rust-worker'],
    providerArch: 'redis',
    wireType: 'cache',
    reason: 'Application connects to Redis for low-latency session and L1 caching',
  },
  {
    consumerArch: ['spring-core', 'payment-api', 'ai-engine', 'rust-worker'],
    providerArch: 'kafka',
    wireType: 'event',
    reason: 'Application produces/consumes streaming events via Apache Kafka',
  },
  {
    consumerArch: ['spring-core', 'payment-api'],
    providerArch: 'rabbitmq',
    wireType: 'event',
    reason: 'Application routes asynchronous messages through RabbitMQ',
  },
  {
    consumerArch: ['kong', 'nginx', 'envoy', 'traefik'],
    providerArch: 'payment-api',
    wireType: 'http',
    reason: 'Edge Ingress Gateway routes external HTTP requests to API service',
  },
  {
    consumerArch: ['kong', 'nginx', 'envoy', 'traefik'],
    providerArch: 'spring-core',
    wireType: 'http',
    reason: 'Edge Ingress Gateway routes upstream traffic to Spring Boot microservice',
  },
];

@Injectable()
export class CanvasService {
  private readonly logger = new Logger(CanvasService.name);

  constructor(
    private readonly dockerService: DockerService,
    private readonly db: DatabaseService,
  ) {}

  async discoverTopology(workspaceId: string): Promise<{
    nodes: any[];
    edges: DiscoveredEdge[];
    summary: { totalNodes: number; runningNodes: number; autoDiscoveredEdges: number };
  }> {
    const targetWs = workspaceId && workspaceId.trim() ? workspaceId.trim() : 'personal';

    // 1. Load registered services from SQLite
    let allServices =
      targetWs === 'all'
        ? this.db.loadAllServices()
        : this.db.loadAllServices(targetWs);

    // If target workspace is empty, fallback to all services to avoid false negatives
    if (allServices.length === 0 && targetWs !== 'all') {
      const fallbackServices = this.db.loadAllServices();
      if (fallbackServices.length > 0) {
        allServices = fallbackServices;
      }
    }

    // 2. Query Docker daemon for ground truth on all running and created containers
    let containers: any[] = [];
    try {
      containers = await this.dockerService.listContainers({ all: true });
    } catch (err: any) {
      this.logger.warn(`Notice probing Docker daemon during topology discovery: ${err.message}`);
    }

    const matchedContainerIds = new Set<string>();

    // 3. Cross-reference SQLite services with actual Docker state
    for (const svc of allServices) {
      const shortSvcId = svc.id ? svc.id.substring(0, 8) : '';
      const match = containers.find((c) => {
        const idMatch =
          svc.engineContainerId &&
          (c.Id.startsWith(svc.engineContainerId) ||
            svc.engineContainerId.startsWith(c.Id) ||
            c.Id.substring(0, 12) === svc.engineContainerId.substring(0, 12));
        const nameMatch = c.Names?.some((n: string) => {
          const lower = n.toLowerCase();
          return (
            lower.includes(svc.id.toLowerCase()) ||
            (shortSvcId && lower.includes(shortSvcId.toLowerCase()))
          );
        });
        return idMatch || nameMatch;
      });

      if (match) {
        matchedContainerIds.add(match.Id);
        svc.engineContainerId = match.Id;
        svc.status = match.State === 'running' ? 'RUNNING' : 'STOPPED';
      } else {
        // Container does not exist on Docker host
        svc.status = 'STOPPED';
      }
    }

    // 4. Auto-discover unmanaged/external Docker containers on host
    const inferArchetype = (
      image: string,
      name: string,
    ): { blueprintId: string; displayName: string; defaultPort: number } => {
      const str = `${image} ${name}`.toLowerCase();
      if (str.includes('postgres')) return { blueprintId: 'postgresql', displayName: 'PostgreSQL Database', defaultPort: 5432 };
      if (str.includes('redis')) return { blueprintId: 'redis', displayName: 'Redis Cache', defaultPort: 6379 };
      if (str.includes('kafka')) return { blueprintId: 'kafka', displayName: 'Apache Kafka Event Bus', defaultPort: 9092 };
      if (str.includes('kong')) return { blueprintId: 'kong', displayName: 'Kong API Gateway', defaultPort: 8000 };
      if (str.includes('nginx')) return { blueprintId: 'nginx', displayName: 'Nginx Ingress Edge', defaultPort: 80 };
      if (str.includes('mongo')) return { blueprintId: 'mongodb', displayName: 'MongoDB Database', defaultPort: 27017 };
      if (str.includes('rabbit')) return { blueprintId: 'rabbitmq', displayName: 'RabbitMQ Message Broker', defaultPort: 5672 };
      if (str.includes('clickhouse')) return { blueprintId: 'clickhouse', displayName: 'ClickHouse Analytics', defaultPort: 8123 };
      if (str.includes('minio')) return { blueprintId: 'minio', displayName: 'MinIO Object Storage', defaultPort: 9000 };
      if (str.includes('qdrant')) return { blueprintId: 'qdrant', displayName: 'Qdrant Vector DB', defaultPort: 6333 };
      if (str.includes('payment') || str.includes('pay')) return { blueprintId: 'payment-api', displayName: 'Payment Core Service', defaultPort: 8080 };
      if (str.includes('spring')) return { blueprintId: 'spring-core', displayName: 'Spring Boot Microservice', defaultPort: 8080 };
      if (str.includes('ai') || str.includes('llm') || str.includes('agent')) return { blueprintId: 'ai-engine', displayName: 'AI Agent Mesh', defaultPort: 8000 };

      const clean = name.replace(/^\//, '').split('-')[0] || 'App Service';
      return { blueprintId: 'compute', displayName: clean, defaultPort: 8080 };
    };

    for (const c of containers) {
      if (matchedContainerIds.has(c.Id)) continue;
      const rawName = c.Names?.[0] || '';
      // Skip companion UI and internal proxy containers to avoid noisy duplicate nodes
      if (rawName.includes('-ui') || rawName.includes('commander') || rawName.includes('pgadmin')) continue;

      const image = c.Image || '';
      const { blueprintId, displayName, defaultPort } = inferArchetype(image, rawName);
      const port = c.Ports?.[0]?.PublicPort || c.Ports?.[0]?.PrivatePort || defaultPort;
      const shortId = c.Id.substring(0, 6);

      allServices.push({
        id: `docker-${shortId}`,
        blueprintId,
        name: `${displayName} (#${shortId})`,
        status: c.State === 'running' ? 'RUNNING' : 'STOPPED',
        healthStatus: 'HEALTHY',
        healthMessage: 'Auto-discovered directly from Docker daemon',
        healthSuggestion: null,
        enginePort: port,
        uiPort: null,
        engineContainerId: c.Id,
        workspaceId: targetWs,
        projectId: 'discovered-host',
        projectName: 'Host Docker Containers',
        createdAt: new Date().toISOString(),
      });
    }

    // 5. Intelligent, scoped, non-criss-cross EDGE DISCOVERY
    const discoveredEdges: DiscoveredEdge[] = [];
    const projects = new Map<string, any[]>();

    for (const s of allServices) {
      const pId = s.projectId || 'default-enclave';
      if (!projects.has(pId)) projects.set(pId, []);
      projects.get(pId)!.push(s);
    }

    for (const [, svcList] of projects.entries()) {
      const gateways = svcList.filter((s) =>
        ['kong', 'nginx', 'envoy', 'traefik'].includes(s.blueprintId),
      );
      const compute = svcList.filter((s) =>
        ['payment-api', 'spring-core', 'ai-engine', 'graphql-api', 'rust-worker', 'compute'].includes(
          s.blueprintId,
        ),
      );
      const caches = svcList.filter((s) =>
        ['redis', 'memcached', 'dragonfly'].includes(s.blueprintId),
      );
      const databases = svcList.filter((s) =>
        ['postgresql', 'postgres', 'mongodb', 'clickhouse', 'qdrant', 'minio'].includes(
          s.blueprintId,
        ),
      );
      const messageBuses = svcList.filter((s) =>
        ['kafka', 'rabbitmq', 'nats'].includes(s.blueprintId),
      );

      // Gateway -> Compute (HTTP wire)
      for (const gw of gateways) {
        for (const app of compute) {
          discoveredEdges.push({
            fromServiceId: gw.id,
            toServiceId: app.id,
            wireType: 'http',
            confidence: 'HIGH',
            source: 'docker_network',
            reason: 'Edge Gateway routes inbound client requests to microservice',
            confirmed: false,
          });
        }
        if (compute.length === 0) {
          for (const db of databases) {
            discoveredEdges.push({
              fromServiceId: gw.id,
              toServiceId: db.id,
              wireType: 'tcp',
              confidence: 'MEDIUM',
              source: 'port_convention',
              reason: 'Direct edge ingress route to persistence backend',
              confirmed: false,
            });
          }
        }
      }

      // Compute -> Cache, Database, Message Bus
      for (const app of compute) {
        for (const cache of caches) {
          discoveredEdges.push({
            fromServiceId: app.id,
            toServiceId: cache.id,
            wireType: 'cache',
            confidence: 'HIGH',
            source: 'env_var',
            reason: 'Microservice writes and queries low-latency memory cache',
            confirmed: false,
          });
        }

        for (const db of databases) {
          discoveredEdges.push({
            fromServiceId: app.id,
            toServiceId: db.id,
            wireType: 'sql',
            confidence: 'HIGH',
            source: 'env_var',
            reason: 'Transactional database query and persistence channel',
            confirmed: false,
          });
        }

        for (const bus of messageBuses) {
          discoveredEdges.push({
            fromServiceId: app.id,
            toServiceId: bus.id,
            wireType: 'event',
            confidence: 'HIGH',
            source: 'env_var',
            reason: 'Streaming event ingestion and message pub/sub',
            confirmed: false,
          });
        }
      }
    }

    // 6. Merge with confirmed edges from SQLite
    const savedEdges = this.db.getTopologyEdges(targetWs);
    const confirmedMap = new Map<string, any>();
    for (const edge of savedEdges) {
      confirmedMap.set(`${edge.fromServiceId}->${edge.toServiceId}`, edge);
    }

    const seen = new Set<string>();
    const finalEdges: DiscoveredEdge[] = [];

    for (const edge of discoveredEdges) {
      const key = `${edge.fromServiceId}->${edge.toServiceId}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const saved = confirmedMap.get(key);
      if (saved) {
        finalEdges.push({
          ...edge,
          wireType: saved.wireType || edge.wireType,
          confirmed: true,
        });
      } else {
        finalEdges.push(edge);
      }
    }

    for (const saved of savedEdges) {
      const key = `${saved.fromServiceId}->${saved.toServiceId}`;
      if (!seen.has(key)) {
        seen.add(key);
        finalEdges.push({
          fromServiceId: saved.fromServiceId,
          toServiceId: saved.toServiceId,
          wireType: saved.wireType || 'tcp',
          confidence: 'HIGH',
          source: 'docker_network',
          reason: 'User-defined confirmed topology link',
          confirmed: true,
        });
      }
    }

    const runningCount = allServices.filter((s) => s.status === 'RUNNING').length;

    return {
      nodes: allServices.map((s) => ({
        id: s.id,
        blueprintId: s.blueprintId,
        name: s.name,
        status: s.status,
        healthStatus: s.healthStatus || 'UNKNOWN',
        healthMessage: s.healthMessage,
        healthSuggestion: s.healthSuggestion,
        enginePort: s.enginePort,
        uiPort: s.uiPort,
        engineContainerId: s.engineContainerId,
        workspaceId: s.workspaceId,
        projectId: s.projectId,
        projectName: s.projectName,
        createdAt: s.createdAt,
      })),
      edges: finalEdges,
      summary: {
        totalNodes: allServices.length,
        runningNodes: runningCount,
        autoDiscoveredEdges: finalEdges.length,
      },
    };
  }

  confirmEdge(workspaceId: string, fromServiceId: string, toServiceId: string, wireType = 'tcp'): void {
    const ws = (workspaceId && workspaceId.trim()) ? workspaceId.trim() : 'personal';
    this.db.saveTopologyEdge({
      workspaceId: ws,
      fromServiceId,
      toServiceId,
      wireType,
      confirmed: true,
      source: 'manual',
    });
    this.logger.log(`Confirmed topology edge: ${fromServiceId} -> ${toServiceId} (${wireType}) in workspace '${ws}'`);
  }

  rejectEdge(workspaceId: string, fromServiceId: string, toServiceId: string): void {
    const ws = (workspaceId && workspaceId.trim()) ? workspaceId.trim() : 'personal';
    this.db.deleteTopologyEdge(ws, fromServiceId, toServiceId);
    this.logger.log(`Removed topology edge: ${fromServiceId} -> ${toServiceId} in workspace '${ws}'`);
  }

  getTemplates(workspaceId?: string) {
    return this.db.loadAllTemplates(workspaceId);
  }

  saveTemplate(template: {
    id?: string;
    name: string;
    description?: string;
    category?: string;
    tags?: string[];
    nodes: any[];
    connections: any[];
    shapes?: any[];
    workspaceId?: string;
  }) {
    const id = template.id || `tpl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const full = { ...template, id };
    this.db.saveTemplate(full);
    return full;
  }

  deleteTemplate(id: string) {
    this.db.deleteTemplate(id);
    return { success: true, id };
  }
}
