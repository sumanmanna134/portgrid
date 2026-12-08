import React from 'react';
import { Layers, ArrowRight, ShieldCheck, Zap, Database, Play } from 'lucide-react';

interface ComposableStacksProps {
  onLoadBlueprint: (type: 'fintech' | 'ai' | 'enterprise') => void;
  onDirectDeployStack?: (type: 'fintech' | 'ai' | 'enterprise') => void;
}

export const ComposableStacks: React.FC<ComposableStacksProps> = ({ onLoadBlueprint, onDirectDeployStack }) => {
  return (
    <div className="flex-1 overflow-y-auto p-6 scrollbar-saas">
      <div className="max-w-6xl mx-auto space-y-6">
        <div
          className="pb-4 border-b"
          style={{ borderColor: 'var(--border-main)' }}
        >
          <h2 style={{ color: 'var(--text-main)' }} className="text-lg font-bold">
            Composable Polyglot Stacks
          </h2>
          <p style={{ color: 'var(--text-secondary)' }} className="text-xs mt-0.5">
            Pre-architected, zero-trust cloud infrastructure templates ready to deploy with one click.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Stack 1: Fintech Core */}
          <div
            className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between motion-smooth hover:border-emerald-500"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-card)',
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  High Frequency
                </span>
                <span className="text-xs font-medium tabular-nums text-zinc-400">4 Services</span>
              </div>
              <h3 style={{ color: 'var(--text-main)' }} className="text-base font-bold">
                Fintech Core High-Frequency
              </h3>
              <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                Kong Gateway + Go Payment Engine + Redis L1 + Postgres 16 CoW. Minimal scope IAM security with banking transaction isolation.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Kong:8000
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Go:8080
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Redis:6379
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  PG:5432
                </span>
              </div>
            </div>
            <div className="space-y-2 pt-2">
              {onDirectDeployStack && (
                <button
                  onClick={() => onDirectDeployStack('fintech')}
                  className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg font-bold text-xs shadow-md flex items-center justify-center gap-1.5 transition-all"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>1-Click Deploy to Cluster</span>
                </button>
              )}
              <button
                onClick={() => onLoadBlueprint('fintech')}
                className="w-full py-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Load Blueprint to Canvas</span>
                <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
              </button>
            </div>
          </div>

          {/* Stack 2: AI Multi-Agent Mesh */}
          <div
            className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between motion-smooth hover:border-emerald-500"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-card)',
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  AI Inference
                </span>
                <span className="text-xs font-medium tabular-nums text-zinc-400">3 Services</span>
              </div>
              <h3 style={{ color: 'var(--text-main)' }} className="text-base font-bold">
                AI Multi-Agent Mesh
              </h3>
              <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                Nginx Ingress Edge + FastAPI Python Inference Core + Redis Vector Cache. Tuned for high-concurrency LLM streaming workloads.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Nginx:80
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  FastAPI:8000
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Redis:6379
                </span>
              </div>
            </div>
            <div className="space-y-2 pt-2">
              {onDirectDeployStack && (
                <button
                  onClick={() => onDirectDeployStack('ai')}
                  className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg font-bold text-xs shadow-md flex items-center justify-center gap-1.5 transition-all"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>1-Click Deploy to Cluster</span>
                </button>
              )}
              <button
                onClick={() => onLoadBlueprint('ai')}
                className="w-full py-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Load Blueprint to Canvas</span>
                <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
              </button>
            </div>
          </div>

          {/* Stack 3: Enterprise Backbone */}
          <div
            className="p-5 rounded-2xl border space-y-4 flex flex-col justify-between motion-smooth hover:border-emerald-500"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-card)',
            }}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2 py-0.5 rounded text-xs font-medium bg-zinc-800 text-emerald-400 border border-zinc-700">
                  Enterprise
                </span>
                <span className="text-xs font-medium tabular-nums text-zinc-400">4 Services</span>
              </div>
              <h3 style={{ color: 'var(--text-main)' }} className="text-base font-bold">
                Enterprise Microservices Backbone
              </h3>
              <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                Nginx Ingress + Spring Boot 3.3 Core + Kafka Event Mesh + PostgreSQL 16. Compliant with strict SOC2 & ISO 27001 policies.
              </p>
              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Nginx:80
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Spring:8081
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  Kafka:9092
                </span>
                <span className="px-2 py-0.5 rounded-md bg-zinc-800/90 text-zinc-300 text-xs font-medium tabular-nums border border-zinc-700/50">
                  PG:5432
                </span>
              </div>
            </div>
            <div className="space-y-2 pt-2">
              {onDirectDeployStack && (
                <button
                  onClick={() => onDirectDeployStack('enterprise')}
                  className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg font-bold text-xs shadow-md flex items-center justify-center gap-1.5 transition-all"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>1-Click Deploy to Cluster</span>
                </button>
              )}
              <button
                onClick={() => onLoadBlueprint('enterprise')}
                className="w-full py-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <span>Load Blueprint to Canvas</span>
                <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
