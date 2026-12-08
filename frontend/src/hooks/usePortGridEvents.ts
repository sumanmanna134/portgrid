import { useEffect, useRef, useState, useCallback } from 'react';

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

export const usePortGridEvents = (onEvent?: (event: PortGridEvent) => void) => {
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<PortGridEvent | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const callbackRef = useRef(onEvent);
  callbackRef.current = onEvent;

  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      try {
        es = new EventSource('/api/events');
        eventSourceRef.current = es;

        es.onopen = () => {
          setIsConnected(true);
        };

        es.onmessage = (e) => {
          try {
            const data: PortGridEvent = JSON.parse(e.data);
            setLastEvent(data);
            if (callbackRef.current) {
              callbackRef.current(data);
            }
          } catch {}
        };

        es.onerror = () => {
          setIsConnected(false);
          if (es) {
            es.close();
          }
          // Exponential backoff reconnect
          reconnectTimeout = setTimeout(connect, 4000);
        };
      } catch {
        reconnectTimeout = setTimeout(connect, 5000);
      }
    };

    connect();

    return () => {
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (es) es.close();
    };
  }, []);

  return { isConnected, lastEvent };
};
