import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { EventsService } from '../events/events.service';

interface FailurePattern {
  pattern: RegExp;
  type: string;
  severity: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  message: (match: RegExpMatchArray, serviceId: string) => string;
  suggestion: string;
}

@Injectable()
export class HealthIntelligenceService {
  private readonly logger = new Logger(HealthIntelligenceService.name);

  private readonly FAILURE_PATTERNS: FailurePattern[] = [
    {
      pattern: /Connection refused.*?(\d+\.\d+\.\d+\.\d+:\d+|[\w-]+:\d+)/i,
      type: 'CONNECTION_REFUSED',
      severity: 'ERROR',
      message: (m) => `Cannot reach ${m[1]} — service may not be running or not ready`,
      suggestion: 'Check if the target dependency is running and healthy in PortGrid',
    },
    {
      pattern: /out of memory|OOM|Killed process|memory exhausted/i,
      type: 'OOM_KILLED',
      severity: 'CRITICAL',
      message: () => 'Container was killed due to out-of-memory condition',
      suggestion: 'Increase container memory allocation or optimize heap limits',
    },
    {
      pattern: /address already in use|port.*already allocated|bind: address already in use/i,
      type: 'PORT_CONFLICT',
      severity: 'ERROR',
      message: () => 'Port conflict — another local process is already binding this port',
      suggestion: 'PortGrid auto-resolves port conflicts on startup. Restarting the service will allocate an open port.',
    },
    {
      pattern: /database.*does not exist|FATAL.*database/i,
      type: 'DB_NOT_INITIALIZED',
      severity: 'ERROR',
      message: () => 'Target database was not initialized before service startup',
      suggestion: 'Ensure PostgreSQL is healthy and the database is created before starting the application',
    },
    {
      pattern: /ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH/i,
      type: 'NETWORK_UNREACHABLE',
      severity: 'ERROR',
      message: (m) => `Network connection failed: ${m[0]}`,
      suggestion: 'Verify inter-service network connectivity and container health',
    },
    {
      pattern: /authentication.*failed|password.*authentication.*failed|invalid.*password/i,
      type: 'AUTH_FAILED',
      severity: 'ERROR',
      message: () => 'Authentication failed — credentials mismatch detected',
      suggestion: 'Check credentials in PortGrid Vault and ensure password matches the service config',
    },
    {
      pattern: /no space left on device|ENOSPC|disk.*full/i,
      type: 'DISK_FULL',
      severity: 'CRITICAL',
      message: () => 'Disk space exhausted — container cannot write persistent logs or WAL',
      suggestion: 'Purge unused Docker volumes or reclaim host disk space',
    },
  ];

  constructor(
    private readonly db: DatabaseService,
    private readonly eventsService: EventsService,
  ) {}

  analyzeLog(serviceId: string, logText: string, workspaceId?: string): { detected: boolean; events: any[] } {
    const events: any[] = [];

    for (const pattern of this.FAILURE_PATTERNS) {
      const match = logText.match(pattern.pattern);
      if (match) {
        const event = {
          type: pattern.type,
          severity: pattern.severity,
          message: pattern.message(match, serviceId),
          suggestion: pattern.suggestion,
        };
        events.push(event);

        try {
          this.db.saveHealthEvent(serviceId, event);
          this.db.updateServiceHealth(serviceId, pattern.severity === 'CRITICAL' ? 'UNHEALTHY' : 'DEGRADED', event.message, event.suggestion);
          this.eventsService.emitHealthEvent(serviceId, event, workspaceId);
        } catch (err: any) {
          this.logger.warn(`Could not record health event: ${err.message}`);
        }
      }
    }

    return { detected: events.length > 0, events };
  }

  getHealthHistory(serviceId: string, limit = 10): any[] {
    return this.db.getHealthEvents(serviceId, limit);
  }
}
