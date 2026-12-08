import React, { useState } from 'react';
import {
  Zap,
  ChevronDown,
  Sun,
  Moon,
  Building2,
  User,
  FolderGit2,
  Check,
  Plus,
  Search,
} from 'lucide-react';
import type { ProjectItem } from '../types';

interface TopBarProps {
  currentWorkspaceId: string;
  currentWorkspaceName?: string;
  workspaces?: Array<{ id: string; name: string; type: string }>;
  onSwitchWorkspace: (workspaceId: string) => void;
  onOpenWorkspaceSelector: () => void;
  projects?: ProjectItem[];
  activeProjectId?: string | null;
  onSelectProject?: (projectId: string) => void;
  onCreateProject?: (dto: { name: string; description?: string; environment?: string }) => Promise<ProjectItem>;
  currentTheme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentWorkspaceId,
  currentWorkspaceName,
  workspaces = [],
  onSwitchWorkspace,
  onOpenWorkspaceSelector,
  projects = [],
  activeProjectId,
  onSelectProject,
  onCreateProject,
  currentTheme,
  onToggleTheme,
}) => {
  const [workspaceDropdownOpen, setWorkspaceDropdownOpen] = useState(false);
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState('');
  const [quickProjectName, setQuickProjectName] = useState('');
  const [isCreatingProj, setIsCreatingProj] = useState(false);
  const isPersonal = currentWorkspaceId === 'personal';
  const displayName = currentWorkspaceName || (isPersonal ? 'Personal Sandbox' : currentWorkspaceId);
  const teamWorkspaces = workspaces.filter((w) => w.type === 'team');
  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  return (
    <header
      style={{
        backgroundColor: 'var(--bg-header)',
        borderColor: 'var(--border-main)',
      }}
      className="relative z-50 h-[54px] border-b px-4 flex items-center justify-between select-none shrink-0"
    >
      {/* Left: Brand, Workspace & Active Project Switcher */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-700 dark:border-emerald-700/80 flex items-center justify-center font-bold text-xs shadow-sm">
            <Zap className="w-4 h-4" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span style={{ color: 'var(--text-main)' }} className="font-bold text-sm tracking-tight">
              PortGrid
            </span>
            <span className="text-xs font-semibold px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
              v2.5
            </span>
          </div>
        </div>

        <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />

        {/* Workspace Dropdown */}
        <div className="relative">
          <button
            onClick={() => setWorkspaceDropdownOpen(!workspaceDropdownOpen)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs motion-smooth hover:border-zinc-700"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-card)',
              color: 'var(--text-main)',
            }}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="font-semibold flex items-center gap-1.5">
              {isPersonal ? (
                <>
                  <User className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Personal Sandbox</span>
                </>
              ) : (
                <>
                  <Building2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>{displayName}</span>
                </>
              )}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 ml-1" />
          </button>

          {workspaceDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setWorkspaceDropdownOpen(false)}
              />
              <div
                className="absolute left-0 top-full mt-1.5 w-64 rounded-xl border p-1.5 shadow-2xl z-50 text-xs animate-in fade-in zoom-in-95"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-card)',
                }}
              >
                <div className="px-2 py-1 text-xs font-semibold text-zinc-500 flex items-center justify-between">
                  <span>Environments</span>
                  <button
                    onClick={() => {
                      setWorkspaceDropdownOpen(false);
                      onOpenWorkspaceSelector();
                    }}
                    className="text-emerald-400 hover:underline text-xs font-semibold"
                  >
                    Manage All
                  </button>
                </div>

                <button
                  onClick={() => {
                    onSwitchWorkspace('personal');
                    setWorkspaceDropdownOpen(false);
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-[var(--bg-card-hover)] transition-colors ${
                    isPersonal ? 'text-emerald-500 font-semibold bg-emerald-500/10' : 'text-[var(--text-main)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Personal Sandbox</span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)] font-semibold">Local</span>
                </button>

                <div className="my-1 border-t" style={{ borderColor: 'var(--border-main)' }} />

                {teamWorkspaces.length > 0 ? (
                  teamWorkspaces.map((ws) => (
                    <button
                      key={ws.id}
                      onClick={() => {
                        onSwitchWorkspace(ws.id);
                        setWorkspaceDropdownOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center justify-between hover:bg-[var(--bg-card-hover)] transition-colors ${
                        ws.id === currentWorkspaceId ? 'font-semibold text-amber-500 bg-amber-500/10' : 'text-[var(--text-main)]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-amber-500" />
                        <span className="truncate">{ws.name}</span>
                      </div>
                      <span className="text-xs text-[var(--text-muted)] font-semibold">
                        {ws.id === currentWorkspaceId ? 'Active' : 'Switch'}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="px-2 py-2 text-center text-[var(--text-muted)] text-xs font-medium">
                    No team workspaces created
                  </div>
                )}

                <div className="my-1 border-t" style={{ borderColor: 'var(--border-main)' }} />

                <button
                  onClick={() => {
                    setWorkspaceDropdownOpen(false);
                    onOpenWorkspaceSelector();
                  }}
                  className="w-full text-center py-1.5 rounded-lg bg-[var(--bg-card-hover)] hover:bg-emerald-500 hover:text-slate-950 text-[var(--text-main)] text-xs font-semibold transition-colors border"
                  style={{ borderColor: 'var(--border-card)' }}
                >
                  Switch / Create Workspace
                </button>
              </div>
            </>
          )}
        </div>

        {/* GCP-Style Active Project Selector */}
        {onSelectProject && (
          <div className="relative">
            <button
              onClick={() => {
                setProjectDropdownOpen(!projectDropdownOpen);
                setProjectFilter('');
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs motion-smooth hover:border-emerald-500/40"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: activeProject ? 'rgba(16, 185, 129, 0.35)' : 'var(--border-card)',
                color: 'var(--text-main)',
              }}
              title="Switch active GCP-style isolated project"
            >
              <FolderGit2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="font-semibold truncate max-w-[160px]">
                {activeProject ? activeProject.name : 'Select Project'}
              </span>
              {activeProject && (
                <span className="hidden md:inline font-mono text-xs text-[var(--text-muted)]">
                  ({activeProject.id})
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            </button>

            {projectDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setProjectDropdownOpen(false)} />
                <div
                  className="absolute left-0 top-full mt-1.5 w-72 rounded-xl border p-2 shadow-2xl z-50 text-xs animate-in fade-in zoom-in-95 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-card)',
                  }}
                >
                  <div className="px-1.5 pt-0.5 flex items-center justify-between text-xs font-semibold text-zinc-400">
                    <span>Select a Project</span>
                    <span className="font-mono text-emerald-400">{projects.length}</span>
                  </div>

                  {projects.length > 3 && (
                    <div className="relative">
                      <Search className="w-3 h-3 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={projectFilter}
                        onChange={(e) => setProjectFilter(e.target.value)}
                        placeholder="Search project name or ID..."
                        className="w-full pl-7 pr-2 py-1.5 rounded-lg border text-xs bg-[var(--bg-input)] border-[var(--border-card)] text-[var(--text-main)] focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}

                  <div className="max-h-56 overflow-y-auto space-y-0.5">
                    {projects.length === 0 ? (
                      <div className="px-2 py-3 text-center text-zinc-500 text-xs">
                        No projects in this workspace yet
                      </div>
                    ) : (
                      projects
                        .filter((p) => {
                          if (!projectFilter.trim()) return true;
                          const q = projectFilter.trim().toLowerCase();
                          return p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q);
                        })
                        .map((proj) => {
                          const isCurrent = proj.id === activeProject?.id;
                          return (
                            <button
                              key={proj.id}
                              onClick={() => {
                                onSelectProject(proj.id);
                                setProjectDropdownOpen(false);
                              }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between hover:bg-[var(--bg-card-hover)] transition-colors ${
                                isCurrent
                                  ? 'text-emerald-400 font-semibold bg-emerald-500/10'
                                  : 'text-[var(--text-main)]'
                              }`}
                            >
                              <div className="min-w-0 pr-2">
                                <div className="truncate flex items-center gap-1.5">
                                  {isCurrent && <Check className="w-3 h-3 text-emerald-400 shrink-0" />}
                                  <span className="truncate">{proj.name}</span>
                                </div>
                                <div className="text-xs font-mono text-[var(--text-muted)] truncate">
                                  {proj.id} · {proj.environment || 'development'}
                                </div>
                              </div>
                              <span className="text-xs font-mono text-[var(--text-muted)] shrink-0">
                                {proj.servicesCount ?? 0} svc
                              </span>
                            </button>
                          );
                        })
                    )}
                  </div>

                  {onCreateProject && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!quickProjectName.trim() || isCreatingProj) return;
                        setIsCreatingProj(true);
                        try {
                          const created = await onCreateProject({ name: quickProjectName.trim() });
                          onSelectProject(created.id);
                          setQuickProjectName('');
                          setProjectDropdownOpen(false);
                        } finally {
                          setIsCreatingProj(false);
                        }
                      }}
                      className="pt-2 border-t flex items-center gap-1.5"
                      style={{ borderColor: 'var(--border-main)' }}
                    >
                      <input
                        type="text"
                        value={quickProjectName}
                        onChange={(e) => setQuickProjectName(e.target.value)}
                        placeholder="New project name..."
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg border text-xs bg-[var(--bg-input)] border-[var(--border-card)] text-[var(--text-main)] focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={!quickProjectName.trim() || isCreatingProj}
                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1 disabled:opacity-40 shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>New</span>
                      </button>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right Controls: Clean Status & Theme */}
      <div className="flex items-center gap-3 text-xs">
        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-card)',
          }}
          className="hidden sm:flex items-center gap-2 px-2.5 py-1 border rounded-lg text-xs font-medium text-[var(--text-secondary)] shadow-sm"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span className="text-[var(--text-main)] font-semibold">{isPersonal ? 'Localhost Enclave' : 'Enterprise VPC'}</span>
        </div>

        {/* Theme Switcher */}
        <button
          onClick={onToggleTheme}
          className="p-1.5 rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] transition-colors shadow-sm"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-card)',
          }}
          title={currentTheme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
        >
          {currentTheme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-zinc-600" />}
        </button>

        {/* Current operator */}
        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-card)',
          }}
          className="hidden md:flex items-center gap-2 px-2.5 py-1 border rounded-lg text-xs shadow-sm"
        >
          <div className="w-5 h-5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center font-bold text-xs">
            SM
          </div>
          <span className="text-xs font-semibold text-[var(--text-main)]">Local operator</span>
        </div>
      </div>
    </header>
  );
};
