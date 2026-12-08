import React, { useState } from 'react';
import { X, BookmarkPlus, Tag, Check, Sparkles, Box, Network, Square } from 'lucide-react';
import type { CanvasNode, CanvasConnection } from './CanvasStudio';

export interface CanvasShape {
  id: string;
  type: 'rect' | 'circle' | 'text';
  title: string;
  subtitle?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fillColor?: string;
  borderStyle?: 'solid' | 'dashed';
  fontSize?: number;
}

export interface SystemDesignTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  nodes: CanvasNode[];
  connections: CanvasConnection[];
  shapes: CanvasShape[];
  createdAt: string;
  workspaceId?: string;
}

interface SaveTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodes: CanvasNode[];
  connections: CanvasConnection[];
  shapes: CanvasShape[];
  workspaceId?: string;
  onTemplateSaved: (template: SystemDesignTemplate) => void;
}

export const SaveTemplateModal: React.FC<SaveTemplateModalProps> = ({
  isOpen,
  onClose,
  nodes,
  connections,
  shapes,
  workspaceId = 'personal',
  onTemplateSaved,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('custom');
  const [tagsInput, setTagsInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide a name for this system design template.');
      return;
    }

    setIsSaving(true);
    setError(null);

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const newTemplate: SystemDesignTemplate = {
      id: `tpl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: name.trim(),
      description: description.trim(),
      category,
      tags: tags.length > 0 ? tags : ['custom', category],
      nodes,
      connections,
      shapes,
      createdAt: new Date().toISOString(),
      workspaceId,
    };

    try {
      // 1. Save to Backend API
      await fetch('/api/canvas/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTemplate),
      }).catch(() => {});

      // 2. Save to LocalStorage as persistent backup
      try {
        const saved = localStorage.getItem('portgrid_system_templates');
        const list: SystemDesignTemplate[] = saved ? JSON.parse(saved) : [];
        const nextList = [newTemplate, ...list.filter((t) => t.id !== newTemplate.id)];
        localStorage.setItem('portgrid_system_templates', JSON.stringify(nextList));
      } catch {}

      onTemplateSaved(newTemplate);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save template');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col text-xs"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
          color: 'var(--text-main)',
        }}
      >
        {/* Modal Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-header)' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <BookmarkPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[var(--text-main)]">Save System Design Template</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Save the current canvas topology, wires, and boundary shapes as a reusable architecture blueprint.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Current Canvas Snapshot Stats */}
          <div
            className="p-3 rounded-xl border flex items-center justify-between"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-main)' }}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span className="font-semibold text-xs">Included in this template:</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
              <span className="flex items-center gap-1">
                <Box className="w-3.5 h-3.5 text-emerald-400" />
                <span>{nodes.length} Components</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Network className="w-3.5 h-3.5 text-sky-400" />
                <span>{connections.length} Wires</span>
              </span>
              {shapes.length > 0 && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Square className="w-3.5 h-3.5 text-amber-400" />
                    <span>{shapes.length} Shapes</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Template Name Input */}
          <div className="space-y-1.5">
            <label className="font-semibold text-xs text-[var(--text-secondary)]">
              Template Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Fintech Core Banking Cluster, AI Agentic Mesh..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-main)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {/* Category Dropdown */}
          <div className="space-y-1.5">
            <label className="font-semibold text-xs text-[var(--text-secondary)]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-main)',
                color: 'var(--text-main)',
              }}
            >
              <option value="fintech">Fintech & Payments</option>
              <option value="ai">AI & Machine Learning Mesh</option>
              <option value="streaming">Event Streaming & Analytics</option>
              <option value="ecommerce">E-Commerce & High-Load Web</option>
              <option value="microservices">Microservices Cloud Architecture</option>
              <option value="custom">Custom System Design</option>
            </select>
          </div>

          {/* Description Input */}
          <div className="space-y-1.5">
            <label className="font-semibold text-xs text-[var(--text-secondary)]">Description</label>
            <textarea
              rows={3}
              placeholder="Describe the system architecture, tiers, or target workload requirements..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-main)',
                color: 'var(--text-main)',
              }}
            />
          </div>

          {/* Tags Input */}
          <div className="space-y-1.5">
            <label className="font-semibold text-xs text-[var(--text-secondary)] flex items-center justify-between">
              <span>Tags (comma separated)</span>
              <span className="text-[11px] font-normal text-[var(--text-muted)]">e.g., pci-dss, zero-trust, redis</span>
            </label>
            <div className="relative">
              <Tag className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="production, multi-tier, high-availability"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-main)',
                  color: 'var(--text-main)',
                }}
              />
            </div>
          </div>

          {/* Actions */}
          <div className="pt-3 flex items-center justify-end gap-2.5 border-t" style={{ borderColor: 'var(--border-main)' }}>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border font-semibold text-xs hover:bg-[var(--bg-card-hover)] transition-colors"
              style={{ borderColor: 'var(--border-main)', color: 'var(--text-secondary)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving Template...' : 'Save Template'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
