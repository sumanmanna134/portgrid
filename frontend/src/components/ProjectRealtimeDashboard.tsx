import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  CircleDotDashed,
  Clock3,
  Cpu,
  Gauge,
  HardDrive,
  Network,
  RefreshCw,
  Server,
  Wifi,
} from 'lucide-react';
import { ContainerMetrics, InstalledServiceInstance } from '../types';

interface ProjectRealtimeDashboardProps {
  projectName: string;
  projectId: string;
  services: InstalledServiceInstance[];
  scopeType: 'project' | 'workspace';
  selectedServiceId?: string;
  onBack: () => void;
}

type MetricsByService = Record<string, ContainerMetrics | null>;
type HistoryByService = Record<string, number[]>;

const formatBytes = (bytes: number | undefined) => {
  if (bytes === undefined || bytes === null || bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
};

const formatTimestamp = (date: Date | null) =>
  date
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Waiting for telemetry';

const getServiceTone = (service: InstalledServiceInstance) => {
  if (service.status === 'RUNNING') return 'healthy';
  if (service.status === 'ERROR') return 'error';
  return 'offline';
};

const MetricBar: React.FC<{ value: number; tone?: 'mint' | 'amber' | 'cyan' }> = ({ value, tone = 'mint' }) => {
  const color = tone === 'amber' ? 'bg-amber-400' : tone === 'cyan' ? 'bg-cyan-400' : 'bg-emerald-400';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
      <div className={`h-full rounded-full ${color} transition-[width] duration-500`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
};

const CpuChart: React.FC<{ values: number[] }> = ({ values }) => {
  const width = 520;
  const height = 132;
  const points = values.length > 1 ? values : [0, ...values];
  const line = points
    .map((value, index) => {
      const x = (index / Math.max(1, points.length - 1)) * width;
      const y = height - (Math.min(100, Math.max(0, value)) / 100) * (height - 12) - 6;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-32 w-full" role="img" aria-label="CPU usage history">
      <defs>
        <linearGradient id="cpu-chart-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#34d399" stopOpacity="0.3" />
          <stop offset="1" stopColor="#34d399" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[25, 50, 75].map((level) => {
        const y = height - (level / 100) * (height - 12) - 6;
        return <line key={level} x1="0" x2={width} y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeDasharray="4 6" />;
      })}
      <polygon points={`0,${height} ${line} ${width},${height}`} fill="url(#cpu-chart-fill)" />
      <polyline points={line} fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const ProjectRealtimeDashboard: React.FC<ProjectRealtimeDashboardProps> = ({
  projectName,
  projectId,
  services,
  scopeType,
  selectedServiceId,
  onBack,
}) => {
  const [activeServiceId, setActiveServiceId] = useState(selectedServiceId || services[0]?.id || '');
  const [metricsByService, setMetricsByService] = useState<MetricsByService>({});
  const [historyByService, setHistoryByService] = useState<HistoryByService>({});
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(true);

  useEffect(() => {
    if (selectedServiceId && services.some((service) => service.id === selectedServiceId)) {
      setActiveServiceId(selectedServiceId);
    } else if (!services.some((service) => service.id === activeServiceId)) {
      setActiveServiceId(services[0]?.id || '');
    }
  }, [activeServiceId, selectedServiceId, services]);

  useEffect(() => {
    let disposed = false;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      if (disposed) return;
      setIsRefreshing(true);

      const results = await Promise.all(
        services.map(async (service) => {
          if (service.status !== 'RUNNING') return [service.id, null] as const;
          try {
            const response = await fetch(`/api/services/${encodeURIComponent(service.id)}/metrics`);
            if (!response.ok) return [service.id, null] as const;
            return [service.id, (await response.json()) as ContainerMetrics] as const;
          } catch {
            return [service.id, null] as const;
          }
        }),
      );

      if (disposed) return;
      const nextMetrics = Object.fromEntries(results) as MetricsByService;
      setMetricsByService(nextMetrics);
      setHistoryByService((previous) => {
        const next = { ...previous };
        for (const service of services) {
          const cpu = nextMetrics[service.id]?.cpuPercent;
          next[service.id] = cpu === undefined ? (next[service.id] || []).slice(-29) : [...(next[service.id] || []), cpu].slice(-30);
        }
        return next;
      });
      setLastUpdated(new Date());
      setIsRefreshing(false);
      pollTimer = setTimeout(poll, 3000);
    };

    void poll();
    return () => {
      disposed = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [services]);

  const runningServices = services.filter((service) => service.status === 'RUNNING');
  const measuredMetrics = runningServices.map((service) => metricsByService[service.id]).filter(Boolean) as ContainerMetrics[];
  const averageCpu = measuredMetrics.length ? measuredMetrics.reduce((sum, metric) => sum + metric.cpuPercent, 0) / measuredMetrics.length : null;
  const averageMemory = measuredMetrics.length ? measuredMetrics.reduce((sum, metric) => sum + metric.memoryPercent, 0) / measuredMetrics.length : null;
  const totalNetwork = measuredMetrics.reduce((sum, metric) => sum + metric.networkRxBytes + metric.networkTxBytes, 0);
  const activeService = services.find((service) => service.id === activeServiceId) || services[0];
  const activeMetrics = activeService ? metricsByService[activeService.id] : null;
  const activeHistory = activeService ? historyByService[activeService.id] || [] : [];

  const dashboardStatus = useMemo(() => {
    if (services.length === 0) return { label: 'No services', tone: 'offline' };
    if (runningServices.length === services.length) return { label: 'All systems operational', tone: 'healthy' };
    if (runningServices.length > 0) return { label: 'Partial availability', tone: 'warning' };
    return { label: 'Awaiting services', tone: 'offline' };
  }, [runningServices.length, services.length]);

  return (
    <div className="workspace-dashboard min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 xl:px-12">
      <div className="mx-auto w-full max-w-[1536px] space-y-5 pb-8">
        <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <button type="button" onClick={onBack} className="mt-0.5 inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.04] px-3 text-xs font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-cyan-400/20 bg-cyan-400/[0.06] px-2 py-1 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  {scopeType === 'workspace' ? 'Workspace telemetry' : 'Project telemetry'}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-2.5 py-1 text-xs font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                  Live · 3s
                </span>
              </div>
              <h1 className="mt-2 truncate text-xl font-bold tracking-tight text-white sm:text-2xl">{projectName}</h1>
              <p className="mt-1 text-xs text-slate-400">{projectId === 'workspace' ? 'Aggregated view across every project in this workspace.' : `Enclave ${projectId} · container metrics from the active runtime.`}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> Updated {formatTimestamp(lastUpdated)}</span>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${dashboardStatus.tone === 'healthy' ? 'border-emerald-400/20 bg-emerald-400/[0.06] text-emerald-300' : dashboardStatus.tone === 'warning' ? 'border-amber-400/20 bg-amber-400/[0.06] text-amber-200' : 'border-white/[0.1] bg-white/[0.04] text-slate-300'}`}>
              {dashboardStatus.tone === 'healthy' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDotDashed className="h-3.5 w-3.5" />}
              {dashboardStatus.label}
            </span>
            {isRefreshing && <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-300" aria-label="Refreshing telemetry" />}
          </div>
        </header>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Running services', value: `${runningServices.length} / ${services.length}`, detail: 'Current runtime state', icon: Server, tone: 'text-emerald-300' },
            { label: 'Average CPU', value: averageCpu === null ? '—' : `${averageCpu.toFixed(1)}%`, detail: 'Across measured containers', icon: Cpu, tone: 'text-cyan-300' },
            { label: 'Memory pressure', value: averageMemory === null ? '—' : `${averageMemory.toFixed(1)}%`, detail: 'Average container usage', icon: Gauge, tone: 'text-amber-300' },
            { label: 'Network I/O', value: measuredMetrics.length ? formatBytes(totalNetwork) : '—', detail: 'Cumulative Rx + Tx', icon: Network, tone: 'text-violet-300' },
          ].map((stat) => {
            const Icon = stat.icon;
            return <div key={stat.label} className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-4 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-400">{stat.label}</span><Icon className={`h-4 w-4 ${stat.tone}`} /></div><strong className={`mt-2 block text-2xl font-bold tracking-tight ${stat.tone}`}>{stat.value}</strong><span className="mt-1 block text-xs text-slate-500">{stat.detail}</span></div>;
          })}
        </section>

        <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-4"><div><h2 className="text-sm font-semibold text-white">Component telemetry</h2><p className="mt-1 text-xs text-slate-500">Select a service to inspect its live resource profile.</p></div><Activity className="h-4 w-4 text-emerald-300" /></div>
            <div className="mt-4 space-y-2">
              {services.map((service) => {
                const metric = metricsByService[service.id];
                const selected = activeService?.id === service.id;
                const tone = getServiceTone(service);
                return <button key={service.id} type="button" onClick={() => setActiveServiceId(service.id)} className={`w-full rounded-lg border p-3 text-left transition-colors ${selected ? 'border-emerald-400/35 bg-emerald-400/[0.07]' : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.16] hover:bg-white/[0.045]'}`}><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2.5"><span className={`h-2 w-2 shrink-0 rounded-full ${tone === 'healthy' ? 'bg-emerald-400' : tone === 'error' ? 'bg-rose-400' : 'bg-slate-500'}`} /><span className="truncate text-xs font-semibold text-slate-200">{service.name}</span><span className="font-mono text-xs text-slate-500">:{service.enginePort}</span></div><span className={`text-xs font-semibold uppercase tracking-wider ${tone === 'healthy' ? 'text-emerald-300' : tone === 'error' ? 'text-rose-300' : 'text-slate-500'}`}>{service.status}</span></div><div className="mt-3 grid grid-cols-3 gap-3 text-xs"><div><div className="mb-1 flex justify-between text-slate-500"><span>CPU</span><span>{metric ? `${metric.cpuPercent.toFixed(1)}%` : '—'}</span></div><MetricBar value={metric?.cpuPercent || 0} /></div><div><div className="mb-1 flex justify-between text-slate-500"><span>Memory</span><span>{metric ? `${metric.memoryPercent.toFixed(1)}%` : '—'}</span></div><MetricBar value={metric?.memoryPercent || 0} tone="amber" /></div><div className="flex items-end justify-end gap-1 text-slate-400"><Wifi className="h-3 w-3 text-cyan-300" />{metric ? formatBytes(metric.networkRxBytes + metric.networkTxBytes) : '—'}</div></div></button>;
              })}
              {services.length === 0 && <div className="rounded-lg border border-dashed border-white/[0.1] p-8 text-center text-xs text-slate-500">No services are attached to this dashboard yet.</div>}
            </div>
          </section>

          <aside className="min-w-0 space-y-5">
            <section className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 sm:p-5"><div className="flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Selected component</p><h2 className="mt-1 truncate text-base font-semibold text-white">{activeService?.name || 'Nothing selected'}</h2></div><HardDrive className="h-4 w-4 text-cyan-300" /></div>{activeService ? <><div className="mt-4 grid grid-cols-2 gap-2 text-xs"><div className="rounded-lg bg-black/20 p-2.5"><span className="block text-slate-500">Status</span><strong className="mt-1 block text-slate-200">{activeService.status}</strong></div><div className="rounded-lg bg-black/20 p-2.5"><span className="block text-slate-500">Engine port</span><strong className="mt-1 block font-mono text-emerald-300">:{activeService.enginePort}</strong></div></div><div className="mt-4 rounded-lg border border-white/[0.06] bg-black/20 p-3"><div className="flex items-center justify-between"><span className="text-xs font-medium text-slate-400">CPU history</span><span className="font-mono text-xs text-emerald-300">last 30 samples</span></div><CpuChart values={activeHistory} /></div><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><span className="block text-slate-500">Memory</span><strong className="mt-1 block text-slate-200">{activeMetrics ? `${activeMetrics.memoryUsageBytes ? formatBytes(activeMetrics.memoryUsageBytes) : '0 B'} · ${activeMetrics.memoryPercent.toFixed(1)}%` : 'Waiting'}</strong></div><div><span className="block text-slate-500">Network I/O</span><strong className="mt-1 block text-slate-200">{activeMetrics ? formatBytes(activeMetrics.networkRxBytes + activeMetrics.networkTxBytes) : 'Waiting'}</strong></div></div></> : <p className="mt-5 text-xs text-slate-500">Choose a component from the telemetry list.</p>}</section>
          </aside>
        </div>
      </div>
    </div>
  );
};
