import React, { useState } from 'react';
import {
  Activity,
  Clock,
  Cpu,
  HardDrive,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Terminal,
  Layers,
  Radio,
  CheckCircle2,
} from 'lucide-react';
import type { CanvasNode } from './CanvasStudio';

interface CanvasBottomMetricsPanelProps {
  nodes: CanvasNode[];
  isSimulating: boolean;
  simulationTick: number;
  trafficRps: number;
  calculatedP99: number;
  chaosEvents?: string[];
}

export const CanvasBottomMetricsPanel: React.FC<CanvasBottomMetricsPanelProps> = ({
  nodes,
  isSimulating,
  simulationTick,
  trafficRps,
  calculatedP99,
  chaosEvents = [],
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'metrics' | 'events' | 'logs'>('metrics');
  const [timeframe, setTimeframe] = useState('5m');

  const count = nodes.length;
  // Dynamic realistic telemetry derived from active nodes & traffic
  const currentRps = count > 0 ? (isSimulating ? Math.round(trafficRps + (simulationTick % 7 - 3) * 35) : 0) : 0;
  const currentLatency = count > 0 ? (isSimulating ? Math.max(0.8, calculatedP99 + ((simulationTick % 5) - 2) * 1.5) : 0) : 0;
  const cpuAvg = count > 0 ? (isSimulating ? Math.min(99, Math.round(45 + (count * 8) + (simulationTick % 9 - 4) * 2)) : 0) : 0;
  const memTotal = count > 0 ? (isSimulating ? Math.round(180 * count + (simulationTick % 11) * 8) : 0) : 0;
  const errorRate = count > 0 ? (isSimulating ? (calculatedP99 > 80 ? 4.8 : 0.4) : 0) : 0;

  // Mini Sparkline SVG Generator
  const generateSparkline = (points: number[], color: string, fillOpacity = 0.15) => {
    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = Math.max(1, max - min);
    const w = 120;
    const h = 28;
    const step = w / (points.length - 1);

    const coords = points.map((p, idx) => {
      const x = idx * step;
      const y = h - ((p - min) / range) * (h - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const pathD = `M ${coords.join(' L ')}`;
    const fillD = `M 0,${h} L ${coords.join(' L ')} L ${w},${h} Z`;

    return (
      <svg className="w-full h-7 overflow-visible" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`grad-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={fillOpacity} />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={fillD} fill={`url(#grad-${color.replace('#', '')})`} />
        <path d={pathD} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  };

  const rpsHistory = [2100, 2220, 2350, 2290, 2410, 2380, 2460, 2420, currentRps];
  const latencyHistory = [68, 72, 79, 74, 81, 75, 78, 76, Math.round(currentLatency)];
  const cpuHistory = [58, 62, 69, 74, 71, 76, 73, 75, cpuAvg];
  const memHistory = [510, 525, 540, 550, 560, 570, 575, 580, memTotal];
  const errHistory = [0.8, 0.7, 0.6, 0.6, 0.5, 0.5, 0.4, 0.5, errorRate];

  return (
    <div
      className="absolute bottom-3 left-4 right-4 z-20 rounded-2xl border shadow-2xl backdrop-blur-md overflow-hidden transition-all duration-200 select-none"
      style={{
        backgroundColor: 'var(--bg-header)',
        borderColor: 'var(--border-main)',
      }}
    >
      {/* Top Header Bar & Tabs */}
      <div
        className="px-4 py-2 border-b flex items-center justify-between text-xs"
        style={{ borderColor: 'var(--border-main)' }}
      >
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setActiveTab('metrics');
              setIsExpanded(true);
            }}
            className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'metrics'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span>Infrastructure Metrics</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('events');
              setIsExpanded(true);
            }}
            className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'events'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            <Radio className="w-3.5 h-3.5 text-purple-400" />
            <span>Topology Events</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('logs');
              setIsExpanded(true);
            }}
            className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'logs'
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-sky-400" />
            <span>Service Logs</span>
          </button>
        </div>

        {/* Right Actions: Timeframe Selector & Collapse Toggle */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 text-[var(--text-secondary)] font-semibold text-xs bg-[var(--bg-input)] px-2 py-0.5 rounded-lg border border-[var(--border-main)]">
            <Clock className="w-3 h-3 text-[var(--text-muted)]" />
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
              className="bg-transparent border-none text-xs font-semibold focus:outline-none cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <option value="5m">Last 5 minutes</option>
              <option value="15m">Last 15 minutes</option>
              <option value="1h">Last 1 hour</option>
              <option value="24h">Last 24 hours</option>
            </select>
          </div>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] transition-colors"
            title={isExpanded ? 'Collapse Metrics Panel' : 'Expand Metrics Panel'}
          >
            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Body */}
      {isExpanded && (
        <div className="p-3">
          {activeTab === 'metrics' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
              {/* Card 1: Requests / sec */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Requests / sec</span>
                  </div>
                  <span className="flex items-center gap-0.5 text-emerald-400 font-bold">
                    <ArrowUpRight className="w-3 h-3" /> 12%
                  </span>
                </div>
                <div className="my-1.5 flex items-baseline justify-between">
                  <span className="text-lg font-bold text-[var(--text-main)] tabular-nums">
                    {currentRps.toLocaleString()} <span className="text-xs font-semibold text-[var(--text-muted)]">rps</span>
                  </span>
                </div>
                {generateSparkline(rpsHistory, '#10b981')}
              </div>

              {/* Card 2: Average Latency */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-purple-400" />
                    <span>Average Latency</span>
                  </div>
                  <span className="flex items-center gap-0.5 text-emerald-400 font-bold">
                    <ArrowDownRight className="w-3 h-3" /> 18%
                  </span>
                </div>
                <div className="my-1.5 flex items-baseline justify-between">
                  <span className="text-lg font-bold text-[var(--text-main)] tabular-nums">
                    {currentLatency.toFixed(1)} <span className="text-xs font-semibold text-[var(--text-muted)]">ms</span>
                  </span>
                </div>
                {generateSparkline(latencyHistory, '#a855f7')}
              </div>

              {/* Card 3: CPU Usage */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-amber-400" />
                    <span>CPU Usage</span>
                  </div>
                  <span className="flex items-center gap-0.5 text-amber-400 font-bold">
                    <ArrowUpRight className="w-3 h-3" /> 12%
                  </span>
                </div>
                <div className="my-1.5 flex items-baseline justify-between">
                  <span className="text-lg font-bold text-[var(--text-main)] tabular-nums">
                    {cpuAvg}%
                  </span>
                </div>
                {generateSparkline(cpuHistory, '#f59e0b')}
              </div>

              {/* Card 4: Memory Usage */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-sky-400" />
                    <span>Memory Usage</span>
                  </div>
                  <span className="flex items-center gap-0.5 text-emerald-400 font-bold">
                    <ArrowDownRight className="w-3 h-3" /> 8%
                  </span>
                </div>
                <div className="my-1.5 flex items-baseline justify-between">
                  <span className="text-lg font-bold text-[var(--text-main)] tabular-nums">
                    {memTotal} <span className="text-xs font-semibold text-[var(--text-muted)]">MB</span>
                  </span>
                </div>
                {generateSparkline(memHistory, '#38bdf8')}
              </div>

              {/* Card 5: Error Rate */}
              <div
                className="p-3 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                    <span>Error Rate</span>
                  </div>
                  <span className="flex items-center gap-0.5 text-emerald-400 font-bold">
                    <ArrowDownRight className="w-3 h-3" /> 42%
                  </span>
                </div>
                <div className="my-1.5 flex items-baseline justify-between">
                  <span className="text-lg font-bold text-[var(--text-main)] tabular-nums">
                    {errorRate.toFixed(1)}%
                  </span>
                </div>
                {generateSparkline(errHistory, '#f43f5e')}
              </div>
            </div>
          )}

          {activeTab === 'events' && (
            <div
              className="p-3 rounded-xl border h-28 overflow-y-auto space-y-1.5 text-xs font-medium font-mono"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
            >
              {chaosEvents.length > 0 ? (
                chaosEvents.map((evt, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-zinc-300">
                    <span className="text-zinc-500">•</span>
                    <span>{evt}</span>
                  </div>
                ))
              ) : (
                <div className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Cluster topology is stable. Zero network partitions or critical anomalies detected.</span>
                </div>
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div
              className="p-3 rounded-xl border h-28 overflow-y-auto font-mono text-[11px] leading-relaxed text-zinc-300 space-y-1"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
            >
              <div className="text-zinc-500">[INFO] Cluster control plane connected to local Docker daemon via socket.</div>
              <div className="text-emerald-400">[STREAM] Aggregating live stdout/stderr streams across {nodes.length} cluster nodes.</div>
              {nodes.map((n) => (
                <div key={n.id} className="text-zinc-400">
                  <span className="text-sky-400">[{n.title}]</span> Listening on :{n.port} • HTTP/2 OK • P99: {calculatedP99}ms
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
