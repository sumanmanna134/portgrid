import React from 'react';
import { Layers, Box, Cpu, Activity, LayoutGrid, Terminal, ShieldCheck, Building2 } from 'lucide-react';
import { NAVBAR_STRINGS } from '../constants/strings';

interface NavbarProps {
  activeTab: 'home' | 'services' | 'catalog' | 'logs';
  setActiveTab: (tab: 'home' | 'services' | 'catalog' | 'logs') => void;
  installedCount: number;
  runningCount: number;
  blueprintsCount?: number;
  onOpenAudit?: () => void;
  onSwitchToWorkspaces?: () => void;
  pendingTicketsCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  installedCount,
  runningCount,
  blueprintsCount = 0,
  onOpenAudit,
  onSwitchToWorkspaces,
  pendingTicketsCount = 0,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#080c14]/80 backdrop-blur-2xl transition-all">
      <div className="w-full max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 h-16 flex items-center justify-between">
        {/* Brand Identity */}
        <div
          onClick={() => setActiveTab('home')}
          className="flex items-center space-x-3.5 cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 flex items-center justify-center shadow-[0_2px_12px_rgba(0,229,153,0.25)] border border-white/20 group-hover:scale-105 transition-transform">
            <Layers className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-semibold text-[15px] tracking-tight text-white group-hover:text-emerald-300 transition-colors">
                {NAVBAR_STRINGS.brandName}
              </span>
              <span className="text-xs font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300 border border-white/[0.08]">
                v1.2.6-beta
              </span>
              <span className="text-xs font-semibold uppercase px-1.5 py-0.2 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-800">
                Personal
              </span>
            </div>
            <p className="text-xs text-slate-400 font-normal hidden lg:block">{NAVBAR_STRINGS.brandSubtitle}</p>
          </div>
        </div>

        {/* Apple macOS Style Segmented Control Tabs */}
        <div className="flex items-center bg-white/[0.04] p-1 rounded-xl border border-white/[0.06] shadow-inner shrink-0">
          <button
            onClick={() => setActiveTab('home')}
            className={`flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
              activeTab === 'home'
                ? 'bg-white/[0.12] text-white shadow-[0_1px_8px_rgba(0,0,0,0.3)] border border-white/[0.1]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">{NAVBAR_STRINGS.homeTab}</span>
          </button>

          <button
            onClick={() => setActiveTab('services')}
            className={`flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
              activeTab === 'services'
                ? 'bg-white/[0.12] text-white shadow-[0_1px_8px_rgba(0,0,0,0.3)] border border-white/[0.1]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{NAVBAR_STRINGS.activeServicesTab}</span>
            <span className="sm:hidden">Services</span>
            <span
              className={`text-xs px-1.5 py-0.5 rounded font-medium tabular-nums ${
                activeTab === 'services'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {installedCount}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
              activeTab === 'catalog'
                ? 'bg-white/[0.12] text-white shadow-[0_1px_8px_rgba(0,0,0,0.3)] border border-white/[0.1]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{NAVBAR_STRINGS.catalogTab}</span>
            <span className="sm:hidden">Catalog</span>
            {blueprintsCount > 0 && (
              <span
                className={`text-xs px-1.5 py-0.5 rounded font-medium tabular-nums ${
                  activeTab === 'catalog'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-white/[0.06] text-slate-400'
                }`}
              >
                {blueprintsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('logs')}
            className={`flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
              activeTab === 'logs'
                ? 'bg-white/[0.12] text-white shadow-[0_1px_8px_rgba(0,0,0,0.3)] border border-white/[0.1]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Terminal Logs</span>
          </button>
        </div>

        {/* Right Controls: Security, Engine Status & Switch to Workspaces */}
        <div className="flex items-center space-x-3 text-xs">
          {onOpenAudit && (
            <button
              onClick={onOpenAudit}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all active:scale-95 shadow-sm border ${
                pendingTicketsCount > 0
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300'
                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/25 text-emerald-300'
              }`}
              title={NAVBAR_STRINGS.securityShieldTooltip}
            >
              <ShieldCheck
                className={`w-3.5 h-3.5 ${
                  pendingTicketsCount > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              />
              <span className="hidden sm:inline">{NAVBAR_STRINGS.securityShield}</span>
              {pendingTicketsCount > 0 && (
                <span className="ml-1 text-xs font-bold px-1.5 py-0.2 rounded-full bg-amber-500/30 text-amber-200 border border-amber-400/40 animate-pulse">
                  {pendingTicketsCount}
                </span>
              )}
            </button>
          )}

          <div className="hidden md:flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-slate-300 text-xs font-medium">
              {runningCount} {NAVBAR_STRINGS.runningSuffix}
            </span>
          </div>

          {/* Switch to Workspaces CTA */}
          {onSwitchToWorkspaces && (
            <button
              onClick={onSwitchToWorkspaces}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all active:scale-95 shadow-sm"
              title="Switch to Team Workspaces (Cloud Version with Sidebar & Topologies)"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Workspaces</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
