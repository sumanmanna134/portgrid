import React, { useEffect, useState } from 'react';
import { Activity, Cpu, Database, ExternalLink, Key, Layers, Network, Play, Square, Terminal, Trash2, Zap } from 'lucide-react';
import type { ContainerMetrics, InstalledServiceInstance } from '../types';
import { COMMON_STRINGS, SERVICE_CARD_STRINGS } from '../constants/strings';

interface ServiceCardProps {
  service: InstalledServiceInstance;
  onOpenCredentials: (service: InstalledServiceInstance) => void;
  onOpenLogs: (service: InstalledServiceInstance) => void;
  onOpenTerminalLogs?: (service: InstalledServiceInstance) => void;
  onUninstall: (service: InstalledServiceInstance) => void;
  onStop: (serviceId: string) => void;
  onStart?: (serviceId: string) => void;
}

const iconFor = (blueprintId: string): React.ReactNode => {
  if (blueprintId.includes('redis')) return <Zap className="h-4 w-4 text-rose-500 dark:text-rose-400" aria-hidden="true" />;
  if (blueprintId.includes('kafka') || blueprintId.includes('rabbit')) return <Layers className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />;
  return <Database className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
};

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
};

const consoleUrl = (url?: string, port?: number): string => {
  if (!url && !port) return '';
  const host = window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname || '127.0.0.1';
  return url ? url.replace('localhost', host) : `http://${host}:${port}`;
};

export const ServiceCard: React.FC<ServiceCardProps> = ({ service, onOpenCredentials, onOpenLogs, onOpenTerminalLogs, onUninstall, onStop, onStart }) => {
  const isRunning = service.status === 'RUNNING';
  const [metrics, setMetrics] = useState<ContainerMetrics | null>(null);

  useEffect(() => {
    if (!isRunning) {
      setMetrics(null);
      return undefined;
    }
    let active = true;
    const load = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/services/${encodeURIComponent(service.id)}/metrics`);
        if (active && response.ok) {
          const data: unknown = await response.json();
          if (data && typeof data === 'object') setMetrics(data as ContainerMetrics);
        }
      } catch {
        // The card remains usable when the optional metrics endpoint is unavailable.
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isRunning, service.id]);

  const openLogs = (): void => {
    if (isRunning && onOpenTerminalLogs) onOpenTerminalLogs(service);
    else onOpenLogs(service);
  };

  return (
    <article className="group rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-3.5 transition-colors hover:border-emerald-500/30">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-input)]">{iconFor(service.blueprintId)}</span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[var(--text-main)]" title={service.name}>
              {service.name}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs font-semibold">
              {service.ports && service.ports.length > 0 ? (
                service.ports.map((p, idx) => (
                  <span
                    key={idx}
                    className={`px-1.5 py-0.5 rounded border font-mono text-xs ${
                      p.isUi
                        ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400'
                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    }`}
                    title={`${p.name || (p.isUi ? 'UI Console' : 'Service')}: localhost:${p.hostPort} -> container:${p.containerPort}`}
                  >
                    :{p.hostPort}{p.name ? ` (${p.name})` : ''}
                  </span>
                ))
              ) : (
                <p className="truncate text-xs font-semibold text-[var(--text-muted)]">
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono">:{service.enginePort}</span>
                  {service.uiPort && service.uiPort !== service.enginePort ? (
                    <span className="font-mono text-cyan-600 dark:text-cyan-400"> · UI :{service.uiPort}</span>
                  ) : null}
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold ${isRunning ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'border-[var(--border-main)] bg-[var(--bg-input)] text-[var(--text-muted)]'}`}><span className={`h-1.5 w-1.5 rounded-full ${isRunning ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-[var(--text-muted)]'}`} />{isRunning ? COMMON_STRINGS.live : COMMON_STRINGS.offline}</span>
          {isRunning ? <button type="button" onClick={() => onStop(service.id)} className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300" title={SERVICE_CARD_STRINGS.stopTooltip} aria-label={`Stop ${service.name}`}><Square className="h-3 w-3 fill-current" aria-hidden="true" /></button> : onStart ? <button type="button" onClick={() => onStart(service.id)} className="rounded-md p-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10" title={SERVICE_CARD_STRINGS.startTooltip} aria-label={`Start ${service.name}`}><Play className="h-3 w-3 fill-current" aria-hidden="true" /></button> : null}
        </div>
      </div>

      {/* Docker Container & Project Group Badge */}
      <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--text-muted)] font-mono bg-[var(--bg-input)] px-2.5 py-1 rounded-lg border border-[var(--border-main)]">
        <span className="flex items-center gap-1.5 truncate max-w-[210px]" title={service.engineContainerName || service.engineContainerId || 'container'}>
          <span>🐳</span>
          <span className="truncate">{service.engineContainerName || service.engineContainerId?.substring(0, 16)}</span>
        </span>
        <span className="shrink-0 text-emerald-600 dark:text-emerald-400 font-sans font-semibold text-xs px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
          {service.projectId || 'default-project'}
        </span>
      </div>

      {service.uiUrl && <a href={consoleUrl(service.uiUrl, service.uiPort)} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:border-emerald-400/40"><span className="flex items-center gap-1.5"><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />Admin console</span><span className="max-w-[150px] truncate font-semibold">{isRunning ? consoleUrl(service.uiUrl, service.uiPort).replace(/^https?:\/\//, '') : 'Offline'}</span></a>}

      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-input)] p-2.5"><Telemetry label="CPU" value={metrics ? `${metrics.cpuPercent.toFixed(1)}%` : isRunning ? '—' : '0%'} icon={<Cpu className="h-3 w-3" aria-hidden="true" />} /><Telemetry label="RAM" value={metrics ? formatBytes(metrics.memoryUsageBytes) : isRunning ? '—' : '0 B'} icon={<Activity className="h-3 w-3" aria-hidden="true" />} /><Telemetry label="NET" value={metrics ? `↓${formatBytes(metrics.networkRxBytes)}` : isRunning ? '—' : '0 B'} icon={<Network className="h-3 w-3" aria-hidden="true" />} /></div>

      <div className="mt-3 flex items-center gap-1.5 border-t border-[var(--border-main)] pt-3"><button type="button" onClick={openLogs} className="inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-input)] px-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)]"><Terminal className="h-3.5 w-3.5" aria-hidden="true" />Logs</button><button type="button" onClick={() => onOpenCredentials(service)} className="inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-input)] px-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-main)]"><Key className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />Env</button><button type="button" onClick={() => onUninstall(service)} className="inline-flex min-h-8 w-8 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/5 text-rose-600 dark:text-rose-300 hover:bg-rose-500/10" title={SERVICE_CARD_STRINGS.deleteTooltip} aria-label={`Remove ${service.name}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button></div>
    </article>
  );
};

const Telemetry: React.FC<{ label: string; value: string; icon: React.ReactNode }> = ({ label, value, icon }) => <div className="min-w-0"><div className="flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">{icon}<span>{label}</span></div><p className="mt-1 truncate text-xs font-semibold tabular-nums text-[var(--text-main)]">{value}</p></div>;
