import React from 'react';
import {
  LayoutDashboard,
  Server,
  Box,
  Terminal,
  KeyRound,
  FileCheck2,
  Code2,
  Activity,
  PanelLeftClose,
  PanelLeftOpen,
  FolderGit2,
} from 'lucide-react';

export type ViewTab =
  | 'home'
  | 'services'
  | 'catalog'
  | 'logs'
  | 'vault'
  | 'audit'
  | 'editor'
  | 'dashboard';

interface SidebarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  projectsCount?: number;
  activeProjectName?: string;
  servicesCount?: number;
  runningCount?: number;
  blueprintsCount?: number;
  pendingTicketsCount?: number;
  workspaceName?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  projectsCount = 0,
  activeProjectName,
  servicesCount = 0,
  runningCount = 0,
  blueprintsCount = 0,
  pendingTicketsCount = 0,
  workspaceName = 'Personal',
}) => {
  return (
    <aside
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-main)',
      }}
      className={`${
        collapsed ? 'w-16' : 'w-60'
      } border-r flex flex-col z-20 shrink-0 select-none transition-all duration-200`}
    >
      {/* Sidebar Header & Collapse Toggle */}
      <div
        className={`p-3 border-b flex items-center ${
          collapsed ? 'justify-center' : 'justify-between'
        }`}
        style={{ borderColor: 'var(--border-main)' }}
      >
        {!collapsed && (
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span
              style={{ color: 'var(--text-main)' }}
              className="text-xs font-semibold tracking-tight truncate max-w-[140px]"
              title={workspaceName}
            >
              {workspaceName}
            </span>
          </div>
        )}

        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {collapsed ? (
            <PanelLeftOpen className="w-4 h-4 text-emerald-400" />
          ) : (
            <PanelLeftClose className="w-4 h-4 text-zinc-400 hover:text-white" />
          )}
        </button>
      </div>

      {/* Active Project Context Pill */}
      {!collapsed && activeProjectName && (
        <div className="px-3 pt-2.5">
          <div
            onClick={() => onSelectTab('services')}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 text-xs cursor-pointer hover:bg-emerald-500/15 transition-colors"
            title={`Active Project: ${activeProjectName}`}
          >
            <FolderGit2 className="w-3.5 h-3.5 shrink-0" />
            <span className="font-semibold truncate flex-1">{activeProjectName}</span>
          </div>
        </div>
      )}

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto p-2 space-y-4 scrollbar-saas">
        {/* SECTION 1: CORE RUNTIME PLATFORM */}
        <div>
          {!collapsed && (
            <span
              style={{ color: 'var(--text-muted)' }}
              className="text-xs font-semibold block mb-1.5 px-3"
            >
              Platform
            </span>
          )}
          <nav className="space-y-0.5">
            <button
              onClick={() => onSelectTab('home')}
              title={collapsed ? 'Overview' : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'home'
                  ? 'text-emerald-500 bg-emerald-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 text-emerald-500 shrink-0" />
              {!collapsed && <span className="flex-1 text-left">Overview</span>}
            </button>

            <button
              onClick={() => onSelectTab('services')}
              title={collapsed ? `Projects & Services (${runningCount} running)` : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'services'
                  ? 'text-emerald-500 bg-emerald-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <Server className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Projects &amp; Services</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                      runningCount > 0 || projectsCount > 0
                        ? 'bg-emerald-500/10 text-emerald-500'
                        : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {projectsCount}/{servicesCount}
                  </span>
                </>
              )}
            </button>

            <button
              onClick={() => onSelectTab('catalog')}
              title={collapsed ? 'Service Catalog' : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'catalog'
                  ? 'text-emerald-500 bg-emerald-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <Box className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Service Catalog</span>
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    {blueprintsCount > 0 ? blueprintsCount : 'Browse'}
                  </span>
                </>
              )}
            </button>

            <button
              onClick={() => onSelectTab('logs')}
              title={collapsed ? 'Live Terminal Logs' : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'logs'
                  ? 'text-emerald-500 bg-emerald-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <Terminal className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Terminal Logs</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-card-hover)] text-[var(--text-secondary)] border border-[var(--border-main)] font-semibold">
                    Live
                  </span>
                </>
              )}
            </button>
          </nav>
        </div>

        {/* SECTION 2: CODE & SECRETS */}
        <div>
          {!collapsed && (
            <span
              style={{ color: 'var(--text-muted)' }}
              className="text-xs font-semibold block mb-1.5 px-3"
            >
              Code &amp; Secrets
            </span>
          )}
          <nav className="space-y-0.5">
            <button
              onClick={() => onSelectTab('editor')}
              title={collapsed ? 'Code & Synthesis' : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'editor'
                  ? 'text-emerald-500 bg-emerald-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <Code2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Code &amp; Synthesis</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-card-hover)] text-[var(--text-secondary)] border border-[var(--border-main)] font-semibold">
                    YAML
                  </span>
                </>
              )}
            </button>

            <button
              onClick={() => onSelectTab('vault')}
              title={collapsed ? 'Project Vault Secrets' : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'vault'
                  ? 'text-amber-500 bg-amber-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <KeyRound className="w-4 h-4 text-amber-500 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Isolated Vault</span>
                  <span className="text-xs px-2 py-0.5 rounded bg-[var(--bg-card-hover)] text-[var(--text-secondary)] border border-[var(--border-main)] font-semibold">
                    AES-256
                  </span>
                </>
              )}
            </button>
          </nav>
        </div>

        {/* SECTION 3: GOVERNANCE & OPERATIONS */}
        <div>
          {!collapsed && (
            <span
              style={{ color: 'var(--text-muted)' }}
              className="text-xs font-semibold block mb-1.5 px-3"
            >
              Governance &amp; Metrics
            </span>
          )}
          <nav className="space-y-0.5">
            <button
              onClick={() => onSelectTab('audit')}
              title={collapsed ? 'Audit Ledger & Governance' : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'audit'
                  ? 'text-emerald-500 bg-emerald-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <FileCheck2 className="w-4 h-4 text-emerald-500 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Audit &amp; Ledger</span>
                  {pendingTicketsCount > 0 ? (
                    <span className="text-xs px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 border border-amber-500/30 font-semibold">
                      {pendingTicketsCount}
                    </span>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-semibold">
                      SHA
                    </span>
                  )}
                </>
              )}
            </button>

            <button
              onClick={() => onSelectTab('dashboard')}
              title={collapsed ? 'Workspace Operations & Telemetry' : undefined}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
              } rounded-lg text-xs transition-all relative ${
                activeTab === 'dashboard'
                  ? 'text-emerald-500 bg-emerald-500/10 font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] font-medium'
              }`}
            >
              <Activity className="w-4 h-4 text-emerald-500 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">Operations</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                </>
              )}
            </button>
          </nav>
        </div>
      </div>

      {/* Sidebar Footer */}
      <div
        style={{ borderColor: 'var(--border-main)' }}
        className={`p-3 border-t text-xs ${collapsed ? 'flex justify-center' : 'space-y-3'}`}
      >
        {!collapsed ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-muted)' }} className="font-medium">Cluster Allocation:</span>
              <span className="text-emerald-400 font-semibold font-mono">
                {runningCount} / {servicesCount} Active
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{
                  width: `${servicesCount > 0 ? Math.min(100, (runningCount / servicesCount) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" title={`Cluster: ${runningCount}/${servicesCount} Active`} />
        )}
      </div>
    </aside>
  );
};
