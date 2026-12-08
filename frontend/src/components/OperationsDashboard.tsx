import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Cpu,
  Gauge,
  Layers3,
  Network,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import type { ContainerMetrics, InstalledServiceInstance } from '../types';
import { usePortGridEvents } from '../hooks/usePortGridEvents';

type WidgetType = 'health' | 'resources' | 'network' | 'inventory' | 'custom';
type WidgetMetric = 'services' | 'cpu' | 'memory' | 'network' | 'uptime';

interface DashboardWidget {
  id: string;
  title: string;
  type: WidgetType;
  metric: WidgetMetric;
}

interface OperationsDashboardProps {
  onShowToast: (msg: string) => void;
  services?: InstalledServiceInstance[];
  workspaceId?: string;
  workspaceName?: string;
  initialProjectId?: string;
}

const DEFAULT_WIDGETS: DashboardWidget[] = [
  { id: 'health', title: 'Service health', type: 'health', metric: 'services' },
  { id: 'resources', title: 'Resource usage', type: 'resources', metric: 'cpu' },
  { id: 'network', title: 'Network I/O', type: 'network', metric: 'network' },
  { id: 'inventory', title: 'Runtime inventory', type: 'inventory', metric: 'services' },
];

const WIDGET_STORAGE_PREFIX = 'portgrid_dashboard_widgets:';

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
};

const formatNumber = (value: number): string => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);

const isWidget = (value: unknown): value is DashboardWidget => {
  if (!value || typeof value !== 'object') return false;
  const widget = value as Record<string, unknown>;
  return typeof widget.id === 'string' && typeof widget.title === 'string' && ['health', 'resources', 'network', 'inventory', 'custom'].includes(String(widget.type)) && ['services', 'cpu', 'memory', 'network', 'uptime'].includes(String(widget.metric));
};

const readWidgets = (storageKey: string): DashboardWidget[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isWidget).slice(0, 12);
      if (valid.length > 0) return valid;
    }
  } catch {
    // Corrupt local dashboard state should not block the operator.
  }
  return DEFAULT_WIDGETS;
};

const getProjectKey = (service: InstalledServiceInstance): string => service.projectId || service.projectName || 'unassigned';
const getProjectName = (service: InstalledServiceInstance): string => service.projectName || 'Unassigned project';

const iconForWidget = (type: WidgetType): React.ReactNode => {
  if (type === 'health') return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
  if (type === 'resources') return <Cpu className="h-4 w-4" aria-hidden="true" />;
  if (type === 'network') return <Network className="h-4 w-4" aria-hidden="true" />;
  if (type === 'inventory') return <Layers3 className="h-4 w-4" aria-hidden="true" />;
  return <Gauge className="h-4 w-4" aria-hidden="true" />;
};

export const OperationsDashboard: React.FC<OperationsDashboardProps> = ({
  onShowToast,
  services = [],
  workspaceId = 'personal',
  workspaceName = 'Workspace',
  initialProjectId = 'all',
}) => {
  const [selectedProject, setSelectedProject] = useState(initialProjectId);
  const storageKey = `${WIDGET_STORAGE_PREFIX}${workspaceId}:${selectedProject}`;
  const [widgets, setWidgets] = useState<DashboardWidget[]>(() => readWidgets(storageKey));
  const [metrics, setMetrics] = useState<Record<string, ContainerMetrics>>({});
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isWidgetModalOpen, setIsWidgetModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newMetric, setNewMetric] = useState<WidgetMetric>('cpu');
  const hydratedWidgetKey = useRef<string | null>(null);
  const skipWidgetSave = useRef(false);

  const projects = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number; running: number }>();
    services.forEach((service) => {
      const id = getProjectKey(service);
      const current = map.get(id) || { id, name: getProjectName(service), count: 0, running: 0 };
      current.count += 1;
      if (service.status === 'RUNNING') current.running += 1;
      map.set(id, current);
    });
    return Array.from(map.values()).sort((left, right) => left.name.localeCompare(right.name));
  }, [services]);

  useEffect(() => {
    if (initialProjectId && initialProjectId !== 'all') {
      setSelectedProject(initialProjectId);
    } else if (projects.length > 0) {
      setSelectedProject(projects[0].id);
    }
  }, [initialProjectId, projects]);

  useEffect(() => {
    if (hydratedWidgetKey.current !== storageKey) {
      hydratedWidgetKey.current = storageKey;
      skipWidgetSave.current = true;
      setWidgets(readWidgets(storageKey));
    }
  }, [storageKey]);

  useEffect(() => {
    if (skipWidgetSave.current) {
      skipWidgetSave.current = false;
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(widgets));
    } catch {
      onShowToast('Dashboard layout could not be saved in this browser.');
    }
  }, [onShowToast, storageKey, widgets]);

  const visibleServices = useMemo(() => selectedProject === 'all' ? services : services.filter((service) => getProjectKey(service) === selectedProject), [selectedProject, services]);
  const runningServices = visibleServices.filter((service) => service.status === 'RUNNING');
  const stoppedServices = visibleServices.length - runningServices.length;
  const measuredServices = runningServices.filter((service) => metrics[service.id]);
  const aggregate = useMemo(() => {
    const values = measuredServices.map((service) => metrics[service.id]);
    const cpu = values.reduce((sum, item) => sum + item.cpuPercent, 0);
    const memory = values.reduce((sum, item) => sum + item.memoryUsageBytes, 0);
    const rx = values.reduce((sum, item) => sum + item.networkRxBytes, 0);
    const tx = values.reduce((sum, item) => sum + item.networkTxBytes, 0);
    return { cpu, memory, rx, tx };
  }, [measuredServices, metrics]);

  const refreshMetrics = async (): Promise<void> => {
    setIsRefreshing(true);
    const entries = await Promise.all(runningServices.map(async (service): Promise<[string, ContainerMetrics] | null> => {
      try {
        const response = await fetch(`/api/services/${encodeURIComponent(service.id)}/metrics`);
        if (!response.ok) return null;
        const payload: unknown = await response.json();
        if (!payload || typeof payload !== 'object') return null;
        const data = payload as Partial<ContainerMetrics>;
        if (![data.cpuPercent, data.memoryUsageBytes, data.networkRxBytes, data.networkTxBytes].every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
        return [service.id, { cpuPercent: data.cpuPercent as number, memoryUsageBytes: data.memoryUsageBytes as number, memoryLimitBytes: typeof data.memoryLimitBytes === 'number' ? data.memoryLimitBytes : 0, memoryPercent: typeof data.memoryPercent === 'number' ? data.memoryPercent : 0, networkRxBytes: data.networkRxBytes as number, networkTxBytes: data.networkTxBytes as number }];
      } catch {
        return null;
      }
    }));
    setMetrics(Object.fromEntries(entries.filter((entry): entry is [string, ContainerMetrics] => entry !== null)));
    setLastUpdated(new Date());
    setIsRefreshing(false);
  };

  usePortGridEvents((event) => {
    if (event.type === 'METRICS_UPDATE' && event.serviceId) {
      setMetrics((prev) => ({
        ...prev,
        [event.serviceId!]: {
          cpuPercent: event.payload.cpuPercent || 0,
          memoryUsageBytes: event.payload.memoryUsageBytes || 0,
          memoryLimitBytes: event.payload.memoryLimitBytes || 0,
          memoryPercent: event.payload.memoryPercent || 0,
          networkRxBytes: event.payload.networkRxBytes || 0,
          networkTxBytes: event.payload.networkTxBytes || 0,
        },
      }));
      setLastUpdated(new Date());
    }
  });

  useEffect(() => {
    void refreshMetrics();
    const interval = window.setInterval(() => void refreshMetrics(), 8000);
    return () => window.clearInterval(interval);
  }, [selectedProject, services]);

  const removeWidget = (id: string): void => setWidgets((current) => current.filter((widget) => widget.id !== id));
  const addWidget = (): void => {
    const title = newTitle.trim();
    if (!title) {
      onShowToast('Enter a widget title.');
      return;
    }
    const type: WidgetType = newMetric === 'services' || newMetric === 'uptime' ? 'health' : newMetric === 'memory' || newMetric === 'cpu' ? 'resources' : newMetric === 'network' ? 'network' : 'custom';
    setWidgets((current) => [...current, { id: `custom-${Date.now()}`, title: title.slice(0, 80), type, metric: newMetric }].slice(0, 12));
    setNewTitle('');
    setIsWidgetModalOpen(false);
    onShowToast(`Added ${title.slice(0, 80)} to this workspace dashboard.`);
  };

  const renderWidget = (widget: DashboardWidget): React.ReactNode => {
    const unavailable = measuredServices.length === 0;
    if (widget.type === 'health') {
      return <div className="space-y-3"><div className="flex items-end justify-between"><span className="text-3xl font-semibold tracking-tight text-[var(--text-main)]">{runningServices.length}<span className="text-base text-[var(--text-muted)]"> / {visibleServices.length}</span></span><span className={`text-xs font-semibold ${stoppedServices === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-300'}`}>{stoppedServices === 0 ? 'Healthy' : `${stoppedServices} stopped`}</span></div><div className="h-2 overflow-hidden rounded-full bg-[var(--bg-input)]"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${visibleServices.length ? `${runningServices.length / visibleServices.length * 100}%` : '0%'}` }} /></div><p className="text-xs font-semibold text-[var(--text-muted)]">{visibleServices.length ? 'Runtime status from the service registry.' : 'No services in the selected project.'}</p></div>;
    }
    if (widget.type === 'resources') {
      return <div className="space-y-3"><div className="flex items-end justify-between"><span className="text-3xl font-semibold tracking-tight text-[var(--text-main)]">{unavailable ? '—' : `${formatNumber(aggregate.cpu)}%`}</span><span className="text-xs font-semibold text-[var(--text-muted)]">aggregate CPU</span></div><MetricBar label="CPU" value={unavailable ? 0 : aggregate.cpu / Math.max(measuredServices.length, 1)} color="emerald" /><MetricBar label="RAM" value={unavailable ? 0 : Math.min(100, aggregate.memory / Math.max(measuredServices.length, 1) / 1_000_000)} color="cyan" /><p className="text-xs font-semibold text-[var(--text-muted)]">{unavailable ? 'Telemetry unavailable for running services.' : `${measuredServices.length} service${measuredServices.length === 1 ? '' : 's'} reporting metrics.`}</p></div>;
    }
    if (widget.type === 'network') {
      return <div className="space-y-4"><div className="grid grid-cols-2 gap-3"><TelemetryValue label="Received" value={unavailable ? '—' : formatBytes(aggregate.rx)} /><TelemetryValue label="Transmitted" value={unavailable ? '—' : formatBytes(aggregate.tx)} /></div><div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]"><Network className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />Container network counters, refreshed every 5 seconds.</div></div>;
    }
    if (widget.type === 'inventory') {
      return <div className="grid grid-cols-2 gap-2">{['Running', 'Stopped', 'Projects', 'Measured'].map((label) => <div key={label} className="rounded-lg border border-[var(--border-main)] bg-[var(--bg-input)] p-3"><p className="text-xs font-semibold text-[var(--text-muted)]">{label}</p><p className="mt-1 text-xl font-semibold text-[var(--text-main)]">{label === 'Running' ? runningServices.length : label === 'Stopped' ? stoppedServices : label === 'Projects' ? projects.length : measuredServices.length}</p></div>)}</div>;
    }
    return <div className="space-y-3"><p className="text-2xl font-semibold text-[var(--text-main)]">{widget.metric === 'cpu' && !unavailable ? `${formatNumber(aggregate.cpu)}%` : widget.metric === 'memory' && !unavailable ? formatBytes(aggregate.memory) : widget.metric === 'network' && !unavailable ? formatBytes(aggregate.rx + aggregate.tx) : widget.metric === 'services' ? `${runningServices.length} live` : '—'}</p><p className="text-xs font-semibold leading-relaxed text-[var(--text-muted)]">Custom view using the selected project and current runtime telemetry.</p>{unavailable && <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />Waiting for a telemetry source.</p>}</div>;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 scrollbar-saas">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <header className="flex flex-col gap-4 border-b border-[var(--border-main)] pb-5 xl:flex-row xl:items-end xl:justify-between">
          <div><p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Operations / {workspaceName}</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-main)]">Project dashboard</h1><p className="mt-1 text-sm text-[var(--text-secondary)]">A compact view of runtime health, resources, and telemetry for this workspace.</p></div>
          <div className="flex flex-wrap items-center gap-2"><span className="flex h-9 items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-400"><Layers3 className="h-3.5 w-3.5" aria-hidden="true" /><span>{workspaceName}</span></span><button type="button" onClick={() => void refreshMetrics()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-main)] transition-colors hover:border-emerald-500/50" aria-label="Refresh telemetry"><RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-emerald-600 dark:text-emerald-400' : 'text-[var(--text-muted)]'}`} aria-hidden="true" />Refresh</button><button type="button" onClick={() => setIsWidgetModalOpen(true)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 px-3 text-xs font-semibold shadow-sm transition-colors"><Plus className="h-3.5 w-3.5" aria-hidden="true" />Add widget</button></div>
        </header>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Workspace summary"><SummaryCard label="Live services" value={`${runningServices.length}/${visibleServices.length}`} icon={<Server className="h-4 w-4" aria-hidden="true" />} tone="emerald" /><SummaryCard label="Projects" value={String(projects.length)} icon={<Layers3 className="h-4 w-4" aria-hidden="true" />} /><SummaryCard label="Telemetry" value={`${measuredServices.length}/${runningServices.length || 0}`} icon={<Activity className="h-4 w-4" aria-hidden="true" />} tone={measuredServices.length ? 'emerald' : 'amber'} /><SummaryCard label="Last update" value={lastUpdated ? lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'} icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />} /></section>

        {visibleServices.length === 0 ? <EmptyDashboard hasProjects={projects.length > 0} /> : <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{widgets.map((widget) => <article key={widget.id} className="group min-h-[178px] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-4 shadow-sm transition-colors hover:border-emerald-500/30"><div className="mb-4 flex items-start justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">{iconForWidget(widget.type)}</span><div className="min-w-0"><h2 className="truncate text-sm font-semibold text-[var(--text-main)]">{widget.title}</h2><p className="mt-0.5 text-xs font-semibold text-[var(--text-muted)]">{widget.type} · {selectedProject === 'all' ? 'all projects' : projects.find((project) => project.id === selectedProject)?.name}</p></div></div><button type="button" onClick={() => removeWidget(widget.id)} className="rounded-md p-1.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300 group-hover:opacity-100" aria-label={`Remove ${widget.title}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button></div>{renderWidget(widget)}</article>)}</section>}
      </div>

      {isWidgetModalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="widget-dialog-title"><div className="w-full max-w-md rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] shadow-2xl"><div className="flex items-center justify-between border-b border-[var(--border-main)] px-5 py-4"><div><h2 id="widget-dialog-title" className="text-sm font-semibold text-[var(--text-main)]">Add dashboard widget</h2><p className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">Saved to this workspace dashboard.</p></div><button type="button" onClick={() => setIsWidgetModalOpen(false)} className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-input)] hover:text-[var(--text-main)]" aria-label="Close dialog"><X className="h-4 w-4" aria-hidden="true" /></button></div><div className="space-y-4 p-5"><label className="block"><span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Widget name</span><input autoFocus maxLength={80} value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="e.g. Payment API CPU" className="w-full rounded-lg border border-[var(--border-main)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500" /></label><label className="block"><span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">Metric</span><select value={newMetric} onChange={(event) => setNewMetric(event.target.value as WidgetMetric)} className="w-full rounded-lg border border-[var(--border-main)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"><option value="cpu">CPU usage</option><option value="memory">Memory usage</option><option value="network">Network I/O</option><option value="services">Live services</option><option value="uptime">Service availability</option></select></label></div><div className="flex justify-end gap-2 border-t border-[var(--border-main)] px-5 py-4"><button type="button" onClick={() => setIsWidgetModalOpen(false)} className="rounded-lg border border-[var(--border-main)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-main)]">Cancel</button><button type="button" onClick={addWidget} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 px-3 py-2 text-xs font-semibold shadow-sm"><Check className="h-3.5 w-3.5" aria-hidden="true" />Add widget</button></div></div></div>}
    </div>
  );
};

const SummaryCard: React.FC<{ label: string; value: string; icon: React.ReactNode; tone?: 'emerald' | 'amber' }> = ({ label, value, icon, tone }) => <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] p-3.5"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-[var(--text-muted)]">{label}</span><span className={tone === 'amber' ? 'text-amber-600 dark:text-amber-300' : tone === 'emerald' ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--text-muted)]'}>{icon}</span></div><p className={`mt-2 text-xl font-semibold tracking-tight ${tone === 'amber' ? 'text-amber-600 dark:text-amber-300' : 'text-[var(--text-main)]'}`}>{value}</p></div>;

const MetricBar: React.FC<{ label: string; value: number; color: 'emerald' | 'cyan' }> = ({ label, value, color }) => <div><div className="mb-1 flex justify-between text-xs font-semibold text-[var(--text-muted)]"><span>{label}</span><span>{value ? `${Math.min(100, value).toFixed(1)}%` : '—'}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-input)]"><div className={`h-full rounded-full ${color === 'cyan' ? 'bg-cyan-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div></div>;

const TelemetryValue: React.FC<{ label: string; value: string }> = ({ label, value }) => <div className="rounded-lg border border-[var(--border-main)] bg-[var(--bg-input)] p-3"><p className="text-xs font-semibold text-[var(--text-muted)]">{label}</p><p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text-main)]">{value}</p></div>;

const EmptyDashboard: React.FC<{ hasProjects: boolean }> = ({ hasProjects }) => <div className="rounded-xl border border-dashed border-[var(--border-card)] bg-[var(--bg-card)] px-6 py-16 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"><BarChart3 className="h-5 w-5" aria-hidden="true" /></div><h2 className="mt-4 text-base font-semibold text-[var(--text-main)]">{hasProjects ? 'No services in this project' : 'Your dashboard is ready'}</h2><p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">{hasProjects ? 'Choose another project to inspect its runtime, or deploy a service into this project.' : 'Deploy a service to begin collecting runtime health and resource telemetry.'}</p></div>;
