import React, { useState } from 'react';
import { X, KeyRound, Cpu, HardDrive } from 'lucide-react';
import { CanvasNode } from './CanvasStudio';

interface QuickConfigModalProps {
  node: CanvasNode;
  onClose: () => void;
  onSave: (updatedNode: CanvasNode) => void;
  onDelete: (nodeId: string) => void;
  onShowToast: (msg: string) => void;
}

export const QuickConfigModal: React.FC<QuickConfigModalProps> = ({
  node,
  onClose,
  onSave,
  onDelete,
  onShowToast,
}) => {
  const [title, setTitle] = useState(node.title);
  const [port, setPort] = useState(node.port);
  const [replicas, setReplicas] = useState(node.replicas || 1);
  const [env, setEnv] = useState(node.env || '');
  const [cpu, setCpu] = useState('1.0');
  const [mem, setMem] = useState('512Mi');

  const handleInsertVaultToken = () => {
    setEnv((prev) => `${prev}\nPOSTGRES_PWD={{vault:POSTGRES_DB_PASSWORD}}`);
    onShowToast('Inserted vault secret token interpolation');
  };

  const handleSave = () => {
    onSave({
      ...node,
      title,
      port,
      replicas,
      env,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden motion-smooth"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
        }}
      >
        {/* Modal Header */}
        <div
          className="p-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-main)' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center justify-center font-bold text-xs">
              {node.archetype.substring(0, 2).toUpperCase()}
            </div>
            <div>
              <h3 style={{ color: 'var(--text-main)' }} className="text-sm font-bold">
                Configure Component
              </h3>
              <p className="text-xs text-zinc-500 font-mono">
                {node.id} ({node.archetype})
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-200 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                style={{ color: 'var(--text-muted)' }}
                className="block text-xs uppercase font-bold mb-1"
              >
                Service Name
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full p-2 rounded-lg border font-medium focus:outline-none focus:border-emerald-500"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-card)',
                  color: 'var(--text-main)',
                }}
              />
            </div>
            <div>
              <label
                style={{ color: 'var(--text-muted)' }}
                className="block text-xs uppercase font-bold mb-1"
              >
                External Port Mapping
              </label>
              <input
                type="text"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full p-2 rounded-lg border font-mono focus:outline-none focus:border-emerald-500"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-card)',
                  color: 'var(--text-main)',
                }}
              />
            </div>
          </div>

          {/* Replicas Slider */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label
                style={{ color: 'var(--text-muted)' }}
                className="text-xs uppercase font-bold"
              >
                Replicas & Scale
              </label>
              <span className="font-bold text-emerald-400 font-mono">
                {replicas} Replicas
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={replicas}
              onChange={(e) => setReplicas(parseInt(e.target.value, 10))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Environment Variables & Vault Token */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label
                style={{ color: 'var(--text-muted)' }}
                className="text-xs uppercase font-bold"
              >
                Environment Variables & Vault Secrets
              </label>
              <button
                type="button"
                onClick={handleInsertVaultToken}
                className="text-xs text-amber-400 hover:underline flex items-center gap-1"
              >
                <KeyRound className="w-3 h-3" />
                <span>+ Insert Vault Token</span>
              </button>
            </div>
            <textarea
              rows={3}
              value={env}
              onChange={(e) => setEnv(e.target.value)}
              spellCheck={false}
              className="w-full p-2.5 rounded-lg border font-mono text-xs leading-relaxed focus:outline-none focus:border-emerald-500 resize-none"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-card)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {/* Resource Limits */}
          <div
            className="grid grid-cols-2 gap-3 pt-2 border-t"
            style={{ borderColor: 'var(--border-main)' }}
          >
            <div>
              <label
                style={{ color: 'var(--text-muted)' }}
                className="block text-xs uppercase font-bold mb-1 flex items-center gap-1"
              >
                <Cpu className="w-3 h-3" />
                <span>CPU Limit (vCPU)</span>
              </label>
              <input
                type="text"
                value={cpu}
                onChange={(e) => setCpu(e.target.value)}
                className="w-full p-2 rounded-lg border font-mono"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-card)',
                  color: 'var(--text-main)',
                }}
              />
            </div>
            <div>
              <label
                style={{ color: 'var(--text-muted)' }}
                className="block text-xs uppercase font-bold mb-1 flex items-center gap-1"
              >
                <HardDrive className="w-3 h-3" />
                <span>RAM Limit (MB)</span>
              </label>
              <input
                type="text"
                value={mem}
                onChange={(e) => setMem(e.target.value)}
                className="w-full p-2 rounded-lg border font-mono"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-card)',
                  color: 'var(--text-main)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          className="p-3 border-t flex items-center justify-between"
          style={{
            borderColor: 'var(--border-main)',
            backgroundColor: 'var(--bg-input)',
          }}
        >
          <button
            onClick={() => onDelete(node.id)}
            className="text-rose-400 hover:text-rose-300 font-semibold text-xs px-2 py-1"
          >
            Delete Node
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs shadow-sm"
            >
              Save & Sync
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
