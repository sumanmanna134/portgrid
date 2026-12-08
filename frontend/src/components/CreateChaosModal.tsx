import React, { useState } from 'react';
import { X, Flame, Radio, Activity, Cpu, AlertTriangle, HardDrive, Check } from 'lucide-react';

export interface CustomChaosDefinition {
  id: string;
  name: string;
  type: 'latency' | 'packet_loss' | 'throttle' | 'crash' | 'memory_leak' | 'disk_pressure';
  targetTier: 'all' | 'gateway' | 'compute' | 'database' | 'cache';
  magnitude: string;
  desc: string;
  isCustom: boolean;
}

interface CreateChaosModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (chaos: CustomChaosDefinition) => void;
}

export const CreateChaosModal: React.FC<CreateChaosModalProps> = ({
  isOpen,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<CustomChaosDefinition['type']>('latency');
  const [targetTier, setTargetTier] = useState<CustomChaosDefinition['targetTier']>('compute');
  const [magnitude, setMagnitude] = useState('+450ms');
  const [desc, setDesc] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const chaos: CustomChaosDefinition = {
      id: `chaos-${Date.now()}`,
      name: name.trim(),
      type,
      targetTier,
      magnitude: magnitude.trim() || '+300ms',
      desc: desc.trim() || `Synthetic ${type} fault injected on ${targetTier} tier`,
      isCustom: true,
    };

    onSave(chaos);
    onClose();
    // Reset form
    setName('');
    setMagnitude('+450ms');
    setDesc('');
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
            <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center font-bold">
              <Flame className="w-4 h-4 text-rose-500" />
            </div>
            <div>
              <h3
                className="text-base font-bold tracking-tight"
                style={{ color: 'var(--text-main)' }}
              >
                Create Chaos Experiment
              </h3>
              <p
                className="text-xs mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Define custom fault injection scenarios to validate distributed system resilience.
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
          {/* Experiment Name */}
          <div className="space-y-1.5">
            <label
              className="font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Experiment Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Upstream DNS Freeze, Cross-AZ Packet Corruption"
              className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:border-rose-500 transition-colors"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-card)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {/* Fault Type */}
          <div className="space-y-1.5">
            <label
              className="font-semibold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Fault Injection Mechanism
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setType('latency');
                  setMagnitude('+500ms');
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  type === 'latency'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-amber-500/30'
                }`}
                style={type !== 'latency' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Activity className="w-3.5 h-3.5 mb-1 text-amber-500" />
                <div className="font-bold">Latency Spike</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Cross-region lag</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setType('packet_loss');
                  setMagnitude('35% drop');
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  type === 'packet_loss'
                    ? 'bg-rose-500/15 border-rose-500 text-rose-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-rose-500/30'
                }`}
                style={type !== 'packet_loss' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Radio className="w-3.5 h-3.5 mb-1 text-rose-500" />
                <div className="font-bold">Packet Loss</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Drop & 502/504</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setType('throttle');
                  setMagnitude('95% CFS quota');
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  type === 'throttle'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-amber-500/30'
                }`}
                style={type !== 'throttle' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Cpu className="w-3.5 h-3.5 mb-1 text-amber-500" />
                <div className="font-bold">CPU Throttle</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>CFS quota clamp</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setType('crash');
                  setMagnitude('SIGKILL 137');
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  type === 'crash'
                    ? 'bg-rose-500/15 border-rose-500 text-rose-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-rose-500/30'
                }`}
                style={type !== 'crash' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <Flame className="w-3.5 h-3.5 mb-1 text-rose-500" />
                <div className="font-bold">Pod Crash</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>Kernel panic kill</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setType('memory_leak');
                  setMagnitude('100MB/s leak');
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  type === 'memory_leak'
                    ? 'bg-rose-500/15 border-rose-500 text-rose-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-rose-500/30'
                }`}
                style={type !== 'memory_leak' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <AlertTriangle className="w-3.5 h-3.5 mb-1 text-rose-500" />
                <div className="font-bold">Memory Leak</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>OOM eviction</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setType('disk_pressure');
                  setMagnitude('I/O read-only');
                }}
                className={`p-2 rounded-lg border text-left transition-all ${
                  type === 'disk_pressure'
                    ? 'bg-amber-500/15 border-amber-500 text-amber-500 font-bold'
                    : 'border-[var(--border-card)] hover:border-amber-500/30'
                }`}
                style={type !== 'disk_pressure' ? { backgroundColor: 'var(--bg-card-hover)', color: 'var(--text-secondary)' } : undefined}
              >
                <HardDrive className="w-3.5 h-3.5 mb-1 text-amber-500" />
                <div className="font-bold">Disk Freeze</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>I/O saturation</div>
              </button>
            </div>
          </div>

          {/* Target Tier & Magnitude */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                className="font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                Target Tier
              </label>
              <select
                value={targetTier}
                onChange={(e) => setTargetTier(e.target.value as any)}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:border-rose-500 transition-colors"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-card)',
                  color: 'var(--text-main)',
                }}
              >
                <option value="compute">Compute APIs & Workers</option>
                <option value="gateway">Ingress & Edge Gateways</option>
                <option value="database">Database Storage Tier</option>
                <option value="cache">In-Memory Cache Tier</option>
                <option value="all">Entire Distributed Mesh</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                className="font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                Fault Parameter / Magnitude
              </label>
              <input
                type="text"
                value={magnitude}
                onChange={(e) => setMagnitude(e.target.value)}
                placeholder="+500ms or 50%"
                className="w-full border rounded-lg px-3 py-2 font-mono focus:outline-none focus:border-rose-500 transition-colors"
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
              Failure Impact Description
            </label>
            <input
              type="text"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="e.g. Injects 500ms jitter and drops 1 in 5 HTTP connection handshakes"
              className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:border-rose-500 transition-colors"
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
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Create Experiment</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
