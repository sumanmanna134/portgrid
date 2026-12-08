import React, { useState } from 'react';
import {
  User,
  Building2,
  Plus,
  ArrowRight,
  Shield,
  Layers,
  Server,
  Sparkles,
  Zap,
  Globe,
  Lock,
  X,
  CheckCircle2,
} from 'lucide-react';

export interface WorkspaceItem {
  id: string;
  name: string;
  type: 'personal' | 'team';
  region: string;
  tier: string;
  servicesCount: number;
  description: string;
  createdAt: string;
}

interface WorkspaceSelectorProps {
  workspaces: WorkspaceItem[];
  onCreateWorkspace: (ws: Omit<WorkspaceItem, 'id' | 'createdAt' | 'servicesCount'>) => void;
  onSelectWorkspace: (workspaceId: string) => void;
  onDeleteWorkspace?: (workspaceId: string) => void;
}

export const WorkspaceSelector: React.FC<WorkspaceSelectorProps> = ({
  workspaces,
  onCreateWorkspace,
  onSelectWorkspace,
  onDeleteWorkspace,
}) => {
  const [activeTab, setActiveTab] = useState<'options' | 'team-list'>('options');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsRegion, setNewWsRegion] = useState('us-east-1');
  const [newWsTier, setNewWsTier] = useState('Bank-Grade Strict');
  const [newWsDesc, setNewWsDesc] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) {
      setErrorMsg('Workspace name is required');
      return;
    }
    onCreateWorkspace({
      name: newWsName.trim(),
      type: 'team',
      region: newWsRegion,
      tier: newWsTier,
      description: newWsDesc.trim() || 'Custom isolated enterprise workspace enclave.',
    });
    setIsCreateModalOpen(false);
    setNewWsName('');
    setNewWsDesc('');
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col font-['Inter',sans-serif] relative overflow-hidden select-none">
      {/* Subtle Dot Grid Background */}
      <div className="absolute inset-0 bg-dot-grid opacity-30 pointer-events-none" />

      {/* Local operator and brand strip */}
      <header className="relative z-10 border-b border-zinc-800/80 bg-[#09090b]/80 backdrop-blur-md px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-950 border border-emerald-700/80 text-emerald-400 flex items-center justify-center font-bold text-sm shadow-md">
            <Zap className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-tight text-white">PortGrid</span>
              <span className="text-xs font-semibold uppercase px-1.5 py-0.2 rounded border border-emerald-800 bg-emerald-950/60 text-emerald-400">
                v2.5 SaaS
              </span>
            </div>
            <p className="text-xs text-zinc-500">Deterministic Cloud Enclaves & Microservices Platform</p>
          </div>
        </div>

        {/* Current operator */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/60 text-xs">
            <div className="w-6 h-6 rounded-full bg-emerald-950 border border-emerald-800 text-emerald-400 flex items-center justify-center font-bold text-xs">
              SM
            </div>
            <div className="leading-tight text-left">
              <div className="font-semibold text-white text-xs">Local operator</div>
              <div className="text-zinc-500 text-xs">Local operator • Connected session</div>
            </div>
          </div>
          <span className="text-xs px-2 py-1 rounded-md bg-amber-950/60 border border-amber-800/80 text-amber-400 font-medium">
            Auth: Local session
          </span>
        </div>
      </header>

      {/* Central Selection Viewport */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-12 max-w-5xl mx-auto w-full">
        <div className="text-center max-w-xl mb-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/40 border border-emerald-800/60 text-xs font-medium text-emerald-400 mb-1">
            <Shield className="w-3.5 h-3.5" />
            <span>Isolated Cloud Sandbox Environments</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Choose Your Operating Environment
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Select between your personal developer sandbox or a multi-tenant enterprise workspace. Every environment is cryptographically isolated.
          </p>
        </div>

        {/* Dual Primary Choice Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">
          {/* OPTION 1: PERSONAL SANDBOX */}
          <div
            onClick={() => onSelectWorkspace('personal')}
            className="group relative bg-[#121215] hover:bg-[#18181b] border border-zinc-800 hover:border-emerald-500/50 rounded-2xl p-7 flex flex-col justify-between transition-all duration-300 shadow-xl hover:shadow-[0_8px_30px_rgba(0,229,153,0.12)] cursor-pointer"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div className="w-12 h-12 rounded-xl bg-emerald-950/60 border border-emerald-800 text-emerald-400 flex items-center justify-center">
                  <User className="w-6 h-6 text-emerald-400" />
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-emerald-950 text-emerald-400 border border-emerald-800">
                  Ready • Loopback
                </span>
              </div>

              <div>
                <h2 className="text-xl font-bold text-white tracking-tight group-hover:text-emerald-400 transition-colors">
                  Personal Sandbox
                </h2>
                <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                  Single-tenant developer enclave running directly on your local workstation. Full loopback access to PostgreSQL, Redis, Kafka, and custom blueprints.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-zinc-800/80 text-xs text-zinc-400">
                <div className="flex items-center justify-between">
                  <span>Enclave Scope:</span>
                  <span className="text-zinc-200">Localhost :3000 / :4000</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>IAM Mode:</span>
                  <span className="text-emerald-400 font-medium">Local Enclave PDP (&lt;0.2ms)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Storage Isolation:</span>
                  <span className="text-zinc-200">Personal Data Mount</span>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-4 border-t border-zinc-800/80 flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-400 group-hover:translate-x-1 transition-transform flex items-center gap-1.5">
                <span>Launch Personal Enclave</span>
                <ArrowRight className="w-4 h-4" />
              </span>
              <span className="text-xs text-zinc-500 font-mono">127.0.0.1</span>
            </div>
          </div>

          {/* OPTION 2: TEAM WORKSPACES */}
          <div
            onClick={() => setActiveTab('team-list')}
            className="group relative bg-[#121215] hover:bg-[#18181b] border border-zinc-800 hover:border-amber-500/50 rounded-2xl p-7 flex flex-col justify-between transition-all duration-300 shadow-xl hover:shadow-[0_8px_30px_rgba(245,158,11,0.12)] cursor-pointer"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between">
                <div className="w-12 h-12 rounded-xl bg-amber-950/50 border border-amber-800/80 text-amber-400 flex items-center justify-center">
                  <Building2 className="w-6 h-6 text-amber-400" />
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-amber-950/80 text-amber-300 border border-amber-800">
                  {workspaces.filter((w) => w.type === 'team').length} Active Workspaces
                </span>
              </div>

              <div>
                <h2 className="text-xl font-bold text-white tracking-tight group-hover:text-amber-400 transition-colors">
                  Team Workspaces
                </h2>
                <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                  Multi-tenant isolated namespaces with project-scoped Docker groups, AES-256 hardware key vaults, code synthesis manifests, and Merkle audit ledgers.
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-zinc-800/80 text-xs text-zinc-400">
                <div className="flex items-center justify-between">
                  <span>Enclave Scope:</span>
                  <span className="text-zinc-200">Multi-Region Isolated VPC</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Orchestration:</span>
                  <span className="text-amber-400 font-medium">Project-Grouped Docker Compose</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Governance:</span>
                  <span className="text-zinc-200">Maker-Checker Dual Auth</span>
                </div>
              </div>
            </div>

            <div className="pt-6 mt-4 border-t border-zinc-800/80 flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-400 group-hover:translate-x-1 transition-transform flex items-center gap-1.5">
                <span>Browse & Create Workspaces</span>
                <ArrowRight className="w-4 h-4" />
              </span>
              <span className="text-xs text-zinc-500 font-medium">Multi-Tenant</span>
            </div>
          </div>
        </div>

        {/* WORKSPACE LIST DRAWER (WHEN TEAM WORKSPACES SELECTED) */}
        {activeTab === 'team-list' && (
          <div className="mt-8 w-full max-w-4xl bg-[#121215] border border-zinc-800 rounded-2xl p-6 shadow-2xl animate-in fade-in slide-in-from-bottom-3 space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-800">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-amber-400" />
                  <span>Select Active Workspace</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Choose an isolated workspace or create a fresh tenant environment.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-all shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Workspace</span>
                </button>
                <button
                  onClick={() => setActiveTab('options')}
                  className="px-3 py-1.5 text-zinc-400 hover:text-zinc-200 text-xs rounded-lg hover:bg-zinc-800 transition-colors"
                >
                  Back
                </button>
              </div>
            </div>

            {/* List of Workspaces */}
            {workspaces.filter((w) => w.type === 'team').length === 0 ? (
              <div className="py-10 text-center border border-dashed border-zinc-800 rounded-xl space-y-3 p-6 bg-[#18181b]/30">
                <Building2 className="w-10 h-10 text-zinc-600 mx-auto" />
                <div>
                  <h4 className="text-sm font-bold text-white">No Team Workspaces Created</h4>
                  <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
                    Every workspace is an isolated enclave. Projects, deployments, secrets, and manifests cannot leak across boundaries.
                  </p>
                </div>
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 transition-all shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Isolated Workspace</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {workspaces
                  .filter((w) => w.type === 'team')
                  .map((ws) => (
                    <div
                      key={ws.id}
                      onClick={() => onSelectWorkspace(ws.id)}
                      className="p-4 rounded-xl border border-zinc-800 hover:border-amber-500/50 bg-[#18181b]/70 hover:bg-[#18181b] cursor-pointer transition-all space-y-2.5 group relative"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono uppercase text-zinc-500">
                          {ws.region}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono px-1.5 py-0.2 rounded bg-amber-950/60 text-amber-300 border border-amber-800/60">
                            {ws.tier}
                          </span>
                          {onDeleteWorkspace && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteWorkspace(ws.id);
                              }}
                              className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors"
                              title="Delete Workspace"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <h4 className="text-sm font-bold text-white group-hover:text-amber-400 transition-colors">
                        {ws.name}
                      </h4>

                      <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                        {ws.description}
                      </p>

                      <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between text-xs font-mono text-zinc-500">
                        <span>{ws.servicesCount} Active Services</span>
                        <span className="text-amber-400 group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5">
                          <span>Enter</span>
                          <ArrowRight className="w-2.5 h-2.5" />
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* CREATE WORKSPACE MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#18181b] border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">Create Isolated Workspace</h3>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-800 text-rose-300 text-xs">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
                  Workspace Name
                </label>
                <input
                  type="text"
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  placeholder="e.g. Healthcare Core, E-Commerce Mesh"
                  className="w-full bg-[#121215] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
                    Cloud Region
                  </label>
                  <select
                    value={newWsRegion}
                    onChange={(e) => setNewWsRegion(e.target.value)}
                    className="w-full bg-[#121215] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="us-east-1">us-east-1 (N. Virginia)</option>
                    <option value="eu-central-1">eu-central-1 (Frankfurt)</option>
                    <option value="ap-southeast-1">ap-southeast-1 (Singapore)</option>
                    <option value="local-loopback">local-loopback (Workstation)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
                    Security Profile
                  </label>
                  <select
                    value={newWsTier}
                    onChange={(e) => setNewWsTier(e.target.value)}
                    className="w-full bg-[#121215] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Bank-Grade Strict">Bank-Grade Strict</option>
                    <option value="Enclave Isolated">Enclave Isolated</option>
                    <option value="Standard Dev">Standard Dev</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
                  Description / Purpose
                </label>
                <textarea
                  value={newWsDesc}
                  onChange={(e) => setNewWsDesc(e.target.value)}
                  placeholder="Primary ledger microservices and zero-trust event backbone."
                  rows={2}
                  className="w-full bg-[#121215] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-400 space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Isolation Guarantee</span>
                </div>
                <p>
                  Provisioning will initialize isolated project storage, an AES-256 hardware key vault, and a scoped Merkle ledger root for this workspace.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-3.5 py-2 text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg transition-all shadow-sm"
                >
                  Create & Launch Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
