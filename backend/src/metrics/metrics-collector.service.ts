import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { DockerService } from '../docker/docker.service';
import { EventsService } from '../events/events.service';
import { HealthIntelligenceService } from '../health/health-intelligence.service';

@Injectable()
export class MetricsCollectorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MetricsCollectorService.name);
  private collectionTimer: NodeJS.Timeout | null = null;
  private readonly INTERVAL_MS = 8000;

  constructor(
    private readonly db: DatabaseService,
    private readonly dockerService: DockerService,
    private readonly eventsService: EventsService,
    private readonly healthIntelligence: HealthIntelligenceService,
  ) {}

  onModuleInit() {
    // Stagger startup by 4s to allow Docker engine to settle
    setTimeout(() => {
      this.startCollector();
    }, 4000);
  }

  onModuleDestroy() {
    if (this.collectionTimer) {
      clearInterval(this.collectionTimer);
    }
  }

  private startCollector() {
    this.collectAll();
    this.collectionTimer = setInterval(() => this.collectAll(), this.INTERVAL_MS);
    this.logger.log('Metrics Collector Engine active: continuous Docker telemetry recording to SQLite');
  }

  private async collectAll() {
    try {
      const services = this.db.loadAllServices();
      const running = services.filter((s) => s.status === 'RUNNING' && s.engineContainerId);

      for (const s of running) {
        await this.collectSingleService(s);
      }
    } catch (err: any) {
      this.logger.warn(`Telemetry cycle warning: ${err.message}`);
    }
  }

  async collectSingleService(service: any): Promise<void> {
    if (!service.engineContainerId) return;

    try {
      const metrics = await this.dockerService.getContainerMetrics(service.engineContainerId);
      if (!metrics) return;

      // Persist snapshot to SQLite
      this.db.saveMetricSnapshot(service.id, metrics);

      // Broadcast live event over SSE
      this.eventsService.emitMetricsUpdate(
        service.id,
        {
          cpuPercent: metrics.cpuPercent,
          memoryUsageBytes: metrics.memoryUsageBytes,
          memoryLimitBytes: metrics.memoryLimitBytes,
          memoryPercent: metrics.memoryPercent,
          networkRxBytes: metrics.networkRxBytes,
          networkTxBytes: metrics.networkTxBytes,
        },
        service.workspaceId,
      );
    } catch (err: any) {
      // Container may have stopped or crashed
      if (err.message?.includes('no such container') || err.message?.includes('not running')) {
        this.logger.warn(`Service ${service.name} (${service.id}) container exited unexpectedly`);
        this.db.updateServiceStatus(service.id, 'STOPPED');
        this.eventsService.emitServiceStatusChange(service.id, 'STOPPED', service.workspaceId, {
          reason: 'CONTAINER_TERMINATED',
        });

        // Auto-analyze logs to surface root failure cause
        try {
          const logs = await this.dockerService.getContainerLogs(service.engineContainerId, 60);
          this.healthIntelligence.analyzeLog(service.id, logs, service.workspaceId);
        } catch {}
      }
    }
  }
}
