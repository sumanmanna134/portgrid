import React, { useState } from 'react';
import { X, Plus, Server, Radio, Database, Zap, Layers, Cpu, Check } from 'lucide-react';
import { ArchetypeTier } from './CanvasStudio';

export interface CustomComponentDefinition {
  id: string;
  archetype: string;
  tier: ArchetypeTier;
  title: string;
  port: string;
  category: string;
  desc: string;
  defaultEnv: string;
  isCustom: boolean;
}

interface CreateComponentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (comp: CustomComponentDefinition) => void;
}

export const CreateComponentModal: React.FC<CreateComponentModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [tier, setTier] = useState<ArchetypeTier>('compute');
  const [port, setPort] = useState('8080');
  const [category, setCategory] = useState('Custom Services');
  const [desc, setDesc] = useState('');
  const [env, setEnv] = useState('PORT=8080\nNODE_ENV=production');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const archetypeSlug = title.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const comp: CustomComponentDefinition = {
      id: `custom-comp-${Date.now()}`,
      archetype: archetypeSlug,
      tier,
      title: title.trim(),
      port: port.trim() || '8080',
      category: category.trim() || 'Custom Services',
      desc: desc.trim() || 'User-defined custom architecture service',
      defaultEnv: env.trim(),
      isCustom: true,
    };

    onSave(comp);
    onClose();
    // Reset form
    setTitle('');
    setPort('8080');
    setDesc('');
    setEnv('PORT=8080\nNODE_ENV=production');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg border rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
          color: 'var(--text-main)',
        }}
      >
        {/* Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-main)' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center font-bold">
              <Plus className="w-4 h-4 text-emerald-500" />
            </div>
            <div>
              <h3
                className="text-base font-bold tracking-tight"
                style={{ color: 'var(--text-main)' }}
              >
                Create Custom Component
              </h3>
              <p
                className="text-xs mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Define a custom microservice archetype to drag and drop onto your canvas.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg transition-colors hover:bg-[var(--bg-card-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Component Name */}
          <div className="space-y-1.5">
            <label
              className="font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Component Name
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Stripe Webhook Worker, Recommendation Engine"
              className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-card)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {/* Architectural Tier */}
          <div className="space-y-1.5">
            <label
              className="font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Architectural Tier (Graphify Validation)
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setTier('gateway')}
                className={`p-2 rounded-lg border text-left transition-all ${
                  tier === 'gateway'
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-emerald-500/30'
                }`}
                style={tier !== 'gateway' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Radio className="w-3.5 h-3.5 mb-1 text-emerald-500" />
                <div className="font-bold">Gateway</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Ingress & Proxy</div>
              </button>

              <button
                type="button"
                onClick={() => setTier('compute')}
                className={`p-2 rounded-lg border text-left transition-all ${
                  tier === 'compute'
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-emerald-500/30'
                }`}
                style={tier !== 'compute' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Server className="w-3.5 h-3.5 mb-1 text-emerald-500" />
                <div className="font-bold">Compute API</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Business Logic</div>
              </button>

              <button
                type="button"
                onClick={() => setTier('cache')}
                className={`p-2 rounded-lg border text-left transition-all ${
                  tier === 'cache'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-amber-500/30'
                }`}
                style={tier !== 'cache' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Zap className="w-3.5 h-3.5 mb-1 text-amber-500" />
                <div className="font-bold">Cache</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>In-Memory Store</div>
              </button>

              <button
                type="button"
                onClick={() => setTier('database')}
                className={`p-2 rounded-lg border text-left transition-all ${
                  tier === 'database'
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-emerald-500/30'
                }`}
                style={tier !== 'database' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Database className="w-3.5 h-3.5 mb-1 text-emerald-500" />
                <div className="font-bold">Database</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>SQL / NoSQL</div>
              </button>

              <button
                type="button"
                onClick={() => setTier('message_bus')}
                className={`p-2 rounded-lg border text-left transition-all col-span-2 ${
                  tier === 'message_bus'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-amber-500/30'
                }`}
                style={tier !== 'message_bus' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Layers className="w-3.5 h-3.5 mb-1 text-amber-500" />
                <div className="font-bold">Message Bus / Event Stream</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Kafka, RabbitMQ, or NATS topics</div>
              </button>
            </div>
          </div>

          {/* Port & Category */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                className="font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                Container Port
              </label>
              <input
                type="number"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="8080"
                className="w-full border rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-emerald-500 transition-colors"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-card)',
                  color: 'var(--text-main)',
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                Catalog Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Custom Services"
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-card)',
                  color: 'var(--text-main)',
                }}
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label
              className="font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Short Description
            </label>
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="e.g. Asynchronous event consumer and notification emitter"
              className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:border-emerald-500 transition-colors"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-card)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {/* Default Environment Variables */}
          <div className="space-y-1.5">
            <label
              className="font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Environment Variables (KEY=VALUE)
            </label>
            <textarea
              rows={3}
              value={env}
              onChange={(e) => setEnv(e.target.value)}
              placeholder="PORT=8080&#10;WORKERS=4"
              className="w-full border rounded-lg px-3 py-2 font-mono text-xs focus:outline-none focus:border-emerald-500 transition-colors"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-card)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {/* Footer Actions */}
          <div
            className="pt-3 border-t flex items-center justify-end gap-2"
            style={{ borderColor: 'var(--border-main)' }}
          >
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg font-medium transition-colors hover:bg-[var(--bg-card-hover)]"
              style={{ color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save & Add to Palette</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
