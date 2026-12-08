import { Injectable, Logger } from '@nestjs/common';
import { Subject, Observable } from 'rxjs';

export interface PortGridEvent {
  type:
    | 'SERVICE_STATUS_CHANGED'
    | 'METRICS_UPDATE'
    | 'HEALTH_EVENT'
    | 'CONTAINER_LOG'
    | 'PULL_PROGRESS'
    | 'TOPOLOGY_CHANGED'
    | 'SERVICE_UNINSTALLED'
    | 'PROJECT_DELETED';
  serviceId?: string;
  workspaceId?: string;
  payload: Record<string, any>;
  timestamp: string;
}

export interface SseMessage {
  data: PortGridEvent;
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  private readonly eventSubject = new Subject<SseMessage>();

  getEventStream(): Observable<SseMessage> {
    return this.eventSubject.asObservable();
  }

  emit(event: PortGridEvent): void {
    this.eventSubject.next({ data: event });
  }

  emitServiceStatusChange(serviceId: string, status: string, workspaceId?: string, extra?: Record<string, any>): void {
    this.emit({
      type: 'SERVICE_STATUS_CHANGED',
      serviceId,
      workspaceId,
      payload: { status, ...extra },
      timestamp: new Date().toISOString(),
    });
  }

  emitMetricsUpdate(serviceId: string, metrics: any, workspaceId?: string): void {
    this.emit({
      type: 'METRICS_UPDATE',
      serviceId,
      workspaceId,
      payload: metrics,
      timestamp: new Date().toISOString(),
    });
  }

  emitHealthEvent(serviceId: string, event: any, workspaceId?: string): void {
    this.emit({
      type: 'HEALTH_EVENT',
      serviceId,
      workspaceId,
      payload: event,
      timestamp: new Date().toISOString(),
    });
  }

  emitPullProgress(progress: any): void {
    this.emit({
      type: 'PULL_PROGRESS',
      payload: progress,
      timestamp: new Date().toISOString(),
    });
  }

  emitServiceUninstalled(serviceId: string, workspaceId?: string, extra?: Record<string, any>): void {
    this.emit({
      type: 'SERVICE_UNINSTALLED',
      serviceId,
      workspaceId,
      payload: { id: serviceId, ...(extra || {}) },
      timestamp: new Date().toISOString(),
    });
  }

  emitProjectDeleted(projectId: string, workspaceId?: string, deletedServiceIds?: string[]): void {
    this.emit({
      type: 'PROJECT_DELETED',
      workspaceId,
      payload: { projectId, deletedServiceIds: deletedServiceIds || [] },
      timestamp: new Date().toISOString(),
    });
  }
}
