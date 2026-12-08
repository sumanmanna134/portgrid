import React, { lazy, Suspense, useEffect, useMemo, useState, useCallback } from 'react';
import { Sidebar, ViewTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { WorkspaceSelector, WorkspaceItem } from './components/WorkspaceSelector';
import { HomePage } from './components/HomePage';
import { CatalogCard } from './components/CatalogCard';
import { TerminalLogsPage } from './components/TerminalLogsPage';
import { ProjectEnclaveView } from './components/ProjectEnclaveView';
import { usePortGridEvents, PortGridEvent } from './hooks/usePortGridEvents';

const VaultManager = lazy(() => import('./components/VaultManager').then((module) => ({ default: module.VaultManager })));
const CodeEditorView = lazy(() => import('./components/CodeEditorView').then((module) => ({ default: module.CodeEditorView })));
const AuditLedgerView = lazy(() => import('./components/AuditLedgerView').then((module) => ({ default: module.AuditLedgerView })));
const OperationsDashboard = lazy(() => import('./components/OperationsDashboard').then((module) => ({ default: module.OperationsDashboard })));

// Modals
import { InstallModal } from './components/InstallModal';
import { CredentialsModal } from './components/CredentialsModal';
import { LogsModal } from './components/LogsModal';
import { UninstallModal } from './components/UninstallModal';
import { WorkflowEditorModal } from './components/WorkflowEditorModal';
import { AuditModal } from './components/AuditModal';

// Types & Constants
import { ServiceBlueprint, InstalledServiceInstance, ApprovalTicket, GovernanceSettings, ProjectItem } from './types';
import { DASHBOARD_STRINGS, CATALOG_STRINGS } from './constants/strings';
import { DEFAULT_OFFICIAL_BLUEPRINTS } from './constants/defaultBlueprints';
import { Plus, Search, CheckCircle2, FolderGit2 } from 'lucide-react';

const VALID_VIEW_TABS: ViewTab[] = [
  'home',
  'services',
  'catalog',
  'logs',
  'vault',
  'audit',
  'editor',
  'dashboard',
];

export const App: React.FC = () => {
  const [workspaceTab, setWorkspaceTab] = useState<ViewTab>(() => {
    try {
      const queryParams = new URLSearchParams(window.location.search);
      let urlTab = queryParams.get('tab') as string | null;
      if (urlTab === 'code') urlTab = 'editor';
      if (urlTab === 'installed') urlTab = 'services';
      if (urlTab === 'canvas' || urlTab === 'stacks' || urlTab === 'iam') urlTab = 'services';
      if (urlTab && VALID_VIEW_TABS.includes(urlTab as ViewTab)) {
        return urlTab as ViewTab;
      }
      const saved = localStorage.getItem('portgrid_workspace_tab');
      if (saved && VALID_VIEW_TABS.includes(saved as ViewTab)) return saved as ViewTab;
    } catch {}
    return 'home';
  });

  const [currentTheme, setCurrentTheme] = useState<'dark' | 'light'>(() => {
    try {
      const queryParams = new URLSearchParams(window.location.search);
      const urlTheme = queryParams.get('theme');
      if (urlTheme === 'light' || urlTheme === 'dark') return urlTheme;
      const savedTheme = localStorage.getItem('portgrid_theme');
      if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme;
    } catch {}
    return 'dark';
  });

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [dashboardProjectId, setDashboardProjectId] = useState('all');

  useEffect(() => {
    const syncSidebarToViewport = () => {
      if (window.innerWidth < 768) setIsSidebarCollapsed(true);
    };
    syncSidebarToViewport();
    window.addEventListener('resize', syncSidebarToViewport);
    return () => window.removeEventListener('resize', syncSidebarToViewport);
  }, []);

  // Workspaces State
  const [currentWorkspaceId, setCurrentWorkspaceId] = useState<string | null>(() => {
    try {
      const queryParams = new URLSearchParams(window.location.search);
      const urlWs = queryParams.get('ws');
      if (urlWs) return urlWs;
      const saved = localStorage.getItem('portgrid_active_workspace');
      if (saved) return saved;
    } catch {}
    return 'personal';
  });

  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>(() => {
    const defaultPersonal: WorkspaceItem = {
      id: 'personal',
      name: 'Personal Sandbox',
      type: 'personal',
      region: 'local-loopback',
      tier: 'Local Enclave',
      servicesCount: 0,
      description: 'Single-tenant developer enclave running directly on your workstation loopback.',
      createdAt: '2026-10-25',
    };
    try {
      const queryParams = new URLSearchParams(window.location.search);
      const urlWs = queryParams.get('ws');
      const saved = localStorage.getItem('portgrid_workspaces');
      let list = [defaultPersonal];
      if (saved) {
        const parsed: WorkspaceItem[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed.filter(
            (w) =>
              w.id === 'personal' ||
              (w.id && !['fintech-production', 'ai-mesh-sandbox', 'enterprise-backbone'].includes(w.id))
          );
          if (!list.some((w) => w.id === 'personal')) {
            list.unshift(defaultPersonal);
          }
        }
      }
      if (urlWs && urlWs !== 'personal' && !list.some((w) => w.id === urlWs)) {
        list.push({
          id: urlWs,
          name: urlWs
            .replace(/^ws-/, '')
            .replace(/-\d{4}$/, '')
            .replace(/-/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase()),
          type: 'team',
          region: 'us-east-1',
          tier: 'Bank-Grade Strict',
          servicesCount: 0,
          description: 'Production Enclave',
          createdAt: new Date().toISOString().slice(0, 10),
        });
      }
      return list;
    } catch {}
    return [defaultPersonal];
  });

  // Core Real Product Data
  const [blueprints, setBlueprints] = useState<ServiceBlueprint[]>(DEFAULT_OFFICIAL_BLUEPRINTS);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('portgrid_active_project');
    } catch {
      return null;
    }
  });
  const [services, setServices] = useState<InstalledServiceInstance[]>([]);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [terminalServiceId, setTerminalServiceId] = useState<string | null>(null);

  // Search & Filter State for Catalog
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<string>('All');

  // Governance & Dual-Control State
  const [governanceSettings, setGovernanceSettings] = useState<GovernanceSettings>({
    makerCheckerEnabled: true,
    cryptoShreddingEnabled: true,
    securityProfile: 'BANK_GRADE_STRICT',
  });
  const [pendingTicketsCount, setPendingTicketsCount] = useState<number>(0);
  const [createdApprovalTicket, setCreatedApprovalTicket] = useState<ApprovalTicket | null>(null);

  // Modals State
  const [selectedBlueprintForInstall, setSelectedBlueprintForInstall] = useState<ServiceBlueprint | null>(null);
  const [isWorkflowEditorOpen, setIsWorkflowEditorOpen] = useState(false);
  const [editingCustomBlueprint, setEditingCustomBlueprint] = useState<ServiceBlueprint | null>(null);
  const [credentialsService, setCredentialsService] = useState<InstalledServiceInstance | null>(null);
  const [logsService, setLogsService] = useState<InstalledServiceInstance | null>(null);
  const [uninstallTarget, setUninstallTarget] = useState<InstalledServiceInstance | null>(null);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [isUninstalling, setIsUninstalling] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  }, []);

  useEffect(() => {
    try {
      if (activeProjectId) localStorage.setItem('portgrid_active_project', activeProjectId);
      else localStorage.removeItem('portgrid_active_project');
    } catch {}
  }, [activeProjectId]);

  // API Ingestion
  const fetchCatalog = async () => {
    try {
      const res = await fetch('/api/catalog');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setBlueprints(data);
        }
      }
    } catch (err) {
      console.error('Error fetching catalog:', err);
    }
  };

  const fetchProjects = async (targetWs?: string) => {
    const ws = targetWs !== undefined ? targetWs : (currentWorkspaceId || 'personal');
    try {
      const res = await fetch(`/api/projects?workspaceId=${encodeURIComponent(ws)}`);
      if (res.ok) {
        const data: ProjectItem[] = await res.json();
        setProjects(Array.isArray(data) ? data : []);
        setActiveProjectId((prev) => {
          if (prev && data.some((p) => p.id === prev)) return prev;
          return data[0]?.id || null;
        });
      }
    } catch (err) {
      console.error('Error fetching projects:', err);
    }
  };

  const fetchServices = async (targetWs?: string) => {
    const ws = targetWs !== undefined ? targetWs : (currentWorkspaceId || 'personal');
    try {
      const res = await fetch(`/api/services?workspaceId=${encodeURIComponent(ws)}`);
      if (res.ok) {
        const data: InstalledServiceInstance[] = await res.json();
        const isolated = data.filter((s) => (s.workspaceId || 'personal') === ws);
        setServices(isolated);
      }
    } catch (err) {
      console.error('Error fetching services:', err);
    }
  };

  const fetchAllWorkspaceCounts = async () => {
    try {
      const res = await fetch('/api/services?all=true');
      if (res.ok) {
        const all: InstalledServiceInstance[] = await res.json();
        setWorkspaces((prev) => {
          const updated = prev.map((w) => {
            const count = all.filter((s) => (s.workspaceId || 'personal') === w.id).length;
            return { ...w, servicesCount: count };
          });
          try {
            localStorage.setItem('portgrid_workspaces', JSON.stringify(updated));
          } catch {}
          return updated;
        });
      }
    } catch (err) {}
  };

  const fetchGovernance = async () => {
    try {
      const [settingsRes, pendingRes] = await Promise.all([
        fetch('/api/governance/settings'),
        fetch('/api/governance/tickets/pending'),
      ]);
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        setGovernanceSettings(data);
      }
      if (pendingRes.ok) {
        const pending = await pendingRes.json();
        setPendingTicketsCount(pending.length);
      }
    } catch (err) {
      console.error('Error fetching governance:', err);
    }
  };

  // Synchronize live backend lifecycle events (including CLI compose deploys)
  usePortGridEvents(
    useCallback(
      (event: PortGridEvent) => {
        if (
          event.type === 'SERVICE_UNINSTALLED' ||
          event.type === 'PROJECT_DELETED' ||
          event.type === 'SERVICE_STATUS_CHANGED'
        ) {
          const ws = currentWorkspaceId || 'personal';
          fetchProjects(ws);
          fetchServices(ws);
          fetchAllWorkspaceCounts();
        }
      },
      [currentWorkspaceId]
    )
  );

  // Enclave Isolation Switcher & Polling Cycle
  useEffect(() => {
    const activeWs = currentWorkspaceId || 'personal';
    setServices([]);
    fetchCatalog();
    fetchProjects(activeWs);
    fetchServices(activeWs);
    fetchAllWorkspaceCounts();
    fetchGovernance();
    const interval = setInterval(() => {
      fetchCatalog();
      fetchProjects(activeWs);
      fetchServices(activeWs);
      fetchAllWorkspaceCounts();
      fetchGovernance();
    }, 4000);
    return () => clearInterval(interval);
  }, [currentWorkspaceId]);

  // Synchronize Root HTML/Body Theme Classes for Global Light/Dark Support
  useEffect(() => {
    if (currentTheme === 'light') {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('theme-light');
      document.body.classList.remove('dark');
      document.body.classList.add('theme-light');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('theme-light');
      document.body.classList.add('dark');
      document.body.classList.remove('theme-light');
    }
    try {
      localStorage.setItem('portgrid_theme', currentTheme);
    } catch {}
  }, [currentTheme]);

  // Persist Active Workspace & View Tab
  useEffect(() => {
    try {
      if (currentWorkspaceId) {
        localStorage.setItem('portgrid_active_workspace', currentWorkspaceId);
      } else {
        localStorage.removeItem('portgrid_active_workspace');
      }
    } catch {}
  }, [currentWorkspaceId]);

  useEffect(() => {
    try {
      localStorage.setItem('portgrid_workspace_tab', workspaceTab);
    } catch {}
  }, [workspaceTab]);

  // Workspace Deletion & Enclave Teardown
  const handleDeleteWorkspace = async (wsId: string) => {
    if (wsId === 'personal') return;
    const targetWs = workspaces.find((w) => w.id === wsId);
    if (
      !confirm(
        `Are you sure you want to permanently delete workspace "${targetWs?.name || wsId}" and destroy its isolated enclaves?`
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/projects?workspaceId=${encodeURIComponent(wsId)}`);
      if (res.ok) {
        const wsProjects: ProjectItem[] = await res.json();
        for (const p of wsProjects) {
          await fetch(`/api/projects/${encodeURIComponent(p.id)}?workspaceId=${encodeURIComponent(wsId)}`, {
            method: 'DELETE',
          }).catch(() => {});
        }
      }
    } catch (err) {
      console.error('Error cleaning up workspace projects:', err);
    }

    setWorkspaces((prev) => {
      const updated = prev.filter((w) => w.id !== wsId);
      try {
        localStorage.setItem('portgrid_workspaces', JSON.stringify(updated));
      } catch {}
      return updated;
    });

    if (currentWorkspaceId === wsId) {
      setCurrentWorkspaceId(null);
    }

    showToast(`Deleted workspace "${targetWs?.name || wsId}" and purged all isolated resources.`);
  };

  // First-Class Project Handlers
  const handleCreateProject = async (dto: {
    name: string;
    description?: string;
    environment?: string;
  }): Promise<ProjectItem> => {
    const ws = currentWorkspaceId || 'personal';
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...dto,
        workspaceId: ws,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to create project');
    }
    const created: ProjectItem = await res.json();
    await fetchProjects(ws);
    setActiveProjectId(created.id);
    showToast(`Created project "${created.name}" (Docker group: ${created.id})`);
    return created;
  };

  const handleDeleteProject = async (projectId: string, projectName: string) => {
    const ws = currentWorkspaceId || 'personal';
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}?workspaceId=${encodeURIComponent(ws)}&removeVolumes=true`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to delete project');
      }
      await fetchProjects(ws);
      await fetchServices(ws);
      await fetchAllWorkspaceCounts();
      await fetchGovernance();
      showToast(`Project "${projectName}" and all Docker containers cleanly purged.`);
    } catch (err: any) {
      alert(`Failed to delete project: ${err.message}`);
    }
  };

  // Service Management Handlers
  const handleInstall = async (options: {
    blueprintId: string;
    customName?: string;
    customEnginePort?: number;
    customUiPort?: number;
    customPorts?: Array<{ containerPort: number; hostPort: number; name?: string; isUi?: boolean; protocol?: 'tcp' | 'udp' }>;
    projectName?: string;
    projectId?: string;
    workspaceId?: string;
  }): Promise<InstalledServiceInstance | null> => {
    const resolvedProjectId = options.projectId?.trim() || activeProjectObj?.id || '';
    const matchedProject = projects.find((p) => p.id === resolvedProjectId);
    if (!resolvedProjectId || !matchedProject) {
      const msg = 'Project is required. Create and select a project before deploying resources.';
      showToast(msg);
      throw new Error(msg);
    }

    setInstallingId(options.blueprintId);
    const targetWs = options.workspaceId || currentWorkspaceId || 'personal';
    try {
      const res = await fetch('/api/services/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...options,
          projectId: matchedProject.id,
          projectName: matchedProject.name,
          workspaceId: targetWs,
        }),
      });

      if (res.ok) {
        const newInstance: InstalledServiceInstance = await res.json();
        if (newInstance.projectId) setActiveProjectId(newInstance.projectId);
        await fetchProjects(targetWs);
        await fetchServices(targetWs);
        await fetchAllWorkspaceCounts();
        showToast(DASHBOARD_STRINGS.toastDeployed(newInstance.name));
        return newInstance;
      } else {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || res.statusText);
      }
    } catch (err: any) {
      throw err;
    } finally {
      setInstallingId(null);
    }
  };

  const handleOpenTerminalLogs = (service: InstalledServiceInstance) => {
    setTerminalServiceId(service.id);
    setWorkspaceTab('logs');
  };

  const handleSaveCustomBlueprint = async (blueprint: ServiceBlueprint, isEdit: boolean) => {
    const url = isEdit ? `/api/catalog/custom/${blueprint.id}` : '/api/catalog/custom';
    const method = isEdit ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(blueprint),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || DASHBOARD_STRINGS.failedToSaveBlueprint);
    }

    await fetchCatalog();
    setWorkspaceTab('catalog');
    setCatalogCategory('Custom');
    setCatalogSearch('');
    showToast(DASHBOARD_STRINGS.toastOnboarded(blueprint.name));
  };

  const handleDeleteCustomBlueprint = async (blueprintId: string) => {
    if (!confirm(DASHBOARD_STRINGS.confirmRemoveBlueprint)) {
      return;
    }

    try {
      const res = await fetch(`/api/catalog/custom/${blueprintId}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchCatalog();
        showToast(DASHBOARD_STRINGS.toastBlueprintRemoved);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(`${DASHBOARD_STRINGS.deleteFailedPrefix} ${err.message}`);
      }
    } catch (err: any) {
      alert(`${DASHBOARD_STRINGS.deleteErrorPrefix} ${err.message}`);
    }
  };

  const handleUninstall = async (serviceId: string, removeVolumes: boolean) => {
    if (!activeProjectObj) {
      alert('Select an active project first before removing services.');
      return;
    }
    setIsUninstalling(true);
    try {
      const res = await fetch(`/api/services/${serviceId}?removeVolumes=${removeVolumes}&force=true`, {
        method: 'DELETE',
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setUninstallTarget(null);
        setCreatedApprovalTicket(null);
        await fetchProjects();
        await fetchServices();
        await fetchAllWorkspaceCounts();
        await fetchGovernance();
        showToast(DASHBOARD_STRINGS.toastSanitized);
      } else {
        alert(`${DASHBOARD_STRINGS.uninstallErrorPrefix} ${data.message || res.statusText}`);
      }
    } catch (err: any) {
      alert(`${DASHBOARD_STRINGS.uninstallErrorPrefix} ${err.message}`);
    } finally {
      setIsUninstalling(false);
    }
  };

  const handleStop = async (serviceId: string) => {
    if (!activeProjectObj) {
      alert('Select an active project first before stopping services.');
      return;
    }
    try {
      const res = await fetch(`/api/services/${serviceId}/stop`, { method: 'POST' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || res.statusText);
      await fetchServices();
      await fetchProjects();
      showToast(DASHBOARD_STRINGS.toastStopped);
    } catch (err: any) {
      alert(`${DASHBOARD_STRINGS.stopErrorPrefix} ${err.message}`);
    }
  };

  const handleStart = async (serviceId: string) => {
    if (!activeProjectObj) {
      alert('Select an active project first before starting services.');
      return;
    }
    try {
      const res = await fetch(`/api/services/${serviceId}/start`, { method: 'POST' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || res.statusText);
      await fetchServices();
      await fetchProjects();
      showToast(DASHBOARD_STRINGS.toastStarted);
    } catch (err: any) {
      alert(`${DASHBOARD_STRINGS.startErrorPrefix} ${err.message}`);
    }
  };

  const runningCount = services.filter((s) => s.status === 'RUNNING').length;

  const filteredBlueprints = blueprints.filter((bp) => {
    const matchesSearch =
      bp.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
      bp.description.toLowerCase().includes(catalogSearch.toLowerCase()) ||
      bp.engine.image.toLowerCase().includes(catalogSearch.toLowerCase());

    const matchesCategory =
      catalogCategory === 'All'
        ? true
        : catalogCategory === 'Custom'
        ? bp.isOfficial === false
        : bp.category === catalogCategory;

    return matchesSearch && matchesCategory;
  });

  const categories = DASHBOARD_STRINGS.categories;
  const activeWorkspaceObj = workspaces.find((w) => w.id === currentWorkspaceId);
  const activeProjectObj = projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  // Strict GCP-style Project Isolation: only services belonging to the active project are visible
  const activeProjectServices = useMemo(() => {
    if (!activeProjectObj) return [];
    return services.filter((s) => (s.projectId || 'default-project') === activeProjectObj.id);
  }, [services, activeProjectObj]);

  const activeProjectRunningCount = useMemo(
    () => activeProjectServices.filter((s) => s.status === 'RUNNING').length,
    [activeProjectServices],
  );

  const handleSelectActiveProject = useCallback((projectId: string) => {
    setActiveProjectId(projectId);
    setDashboardProjectId(projectId);
    setCredentialsService(null);
    setLogsService(null);
    setTerminalServiceId(null);
    setUninstallTarget(null);
  }, []);

  // 1. FIRST TIME / WORKSPACE SELECTOR VIEW
  if (!currentWorkspaceId) {
    return (
      <WorkspaceSelector
        workspaces={workspaces}
        onCreateWorkspace={(newWs) => {
          const created: WorkspaceItem = {
            ...newWs,
            id: `ws-${newWs.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString().slice(-4)}`,
            servicesCount: 0,
            createdAt: new Date().toISOString().split('T')[0],
          };
          setWorkspaces((prev) => {
            const nextList = [...prev, created];
            try {
              localStorage.setItem('portgrid_workspaces', JSON.stringify(nextList));
            } catch {}
            return nextList;
          });
          setCurrentWorkspaceId(created.id);
          showToast(`Created & initialized isolated workspace "${created.name}"!`);
        }}
        onSelectWorkspace={(wsId) => {
          setCurrentWorkspaceId(wsId);
          const ws = workspaces.find((w) => w.id === wsId);
          showToast(`Switched to ${ws ? ws.name : 'Personal Sandbox'}`);
        }}
        onDeleteWorkspace={handleDeleteWorkspace}
      />
    );
  }

  return (
    <div
      className={`workspace-console h-screen max-h-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-main)] flex flex-col font-['Inter',sans-serif] ${
        currentTheme === 'light' ? 'theme-light' : ''
      }`}
    >
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 glass-card border border-emerald-500/30 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center space-x-2.5 text-xs font-medium animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 54px Top Control Bar */}
      <TopBar
        currentWorkspaceId={currentWorkspaceId || 'personal'}
        currentWorkspaceName={activeWorkspaceObj?.name}
        workspaces={workspaces}
        onSwitchWorkspace={(wsId) => setCurrentWorkspaceId(wsId)}
        onOpenWorkspaceSelector={() => setCurrentWorkspaceId(null)}
        projects={projects}
        activeProjectId={activeProjectObj?.id || activeProjectId}
        onSelectProject={handleSelectActiveProject}
        onCreateProject={handleCreateProject}
        currentTheme={currentTheme}
        onToggleTheme={() => setCurrentTheme(currentTheme === 'dark' ? 'light' : 'dark')}
      />

      {/* Main Layout */}
      <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          activeTab={workspaceTab}
          onSelectTab={setWorkspaceTab}
          collapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          projectsCount={projects.length}
          activeProjectName={activeProjectObj?.name}
          servicesCount={activeProjectServices.length}
          runningCount={activeProjectRunningCount}
          blueprintsCount={blueprints.length}
          pendingTicketsCount={pendingTicketsCount}
          workspaceName={activeWorkspaceObj ? activeWorkspaceObj.name : 'Workspace'}
        />

        {/* Dynamic Viewport */}
        <main
          className={`flex-1 min-w-0 min-h-0 bg-[var(--bg-canvas)] flex flex-col ${
            workspaceTab === 'editor' ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden'
          }`}
        >
          <Suspense
            fallback={
              <div className="flex min-h-[240px] flex-1 items-center justify-center text-sm text-[var(--text-secondary)]">
                Loading workspace view…
              </div>
            }
          >
            {/* TAB 1: OVERVIEW */}
            {workspaceTab === 'home' && (
              <div className="flex-1 w-full max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 py-6 sm:py-8">
                <HomePage
                  workspaceName={activeProjectObj ? `${activeWorkspaceObj ? activeWorkspaceObj.name : 'Workspace'} / ${activeProjectObj.name}` : (activeWorkspaceObj ? activeWorkspaceObj.name : 'Workspace Enclave')}
                  workspaceType={activeWorkspaceObj ? activeWorkspaceObj.type : 'team'}
                  region={activeWorkspaceObj ? activeWorkspaceObj.region : 'us-east-1'}
                  blueprints={blueprints}
                  services={activeProjectServices}
                  onNavigateServices={() => setWorkspaceTab('services')}
                  onNavigateCatalog={() => setWorkspaceTab('catalog')}
                  onOpenAudit={() => setIsAuditModalOpen(true)}
                  onDeployBlueprint={(blueprintId) => {
                    const bp = blueprints.find((b) => b.id === blueprintId) || null;
                    if (bp) setSelectedBlueprintForInstall(bp);
                  }}
                />
              </div>
            )}

            {/* TAB 2: PROJECTS & SERVICES */}
            {workspaceTab === 'services' && (
              <ProjectEnclaveView
                projects={projects}
                services={activeProjectServices}
                runningCount={activeProjectRunningCount}
                workspaceName={activeWorkspaceObj ? activeWorkspaceObj.name : 'Workspace'}
                activeProjectId={activeProjectObj?.id || activeProjectId}
                onSelectProject={handleSelectActiveProject}
                onCreateProject={handleCreateProject}
                onDeployServiceToProject={(projectId) => {
                  if (projectId) handleSelectActiveProject(projectId);
                  setWorkspaceTab('catalog');
                }}
                onNavigateCodeSynthesis={(projectId) => {
                  handleSelectActiveProject(projectId);
                  setWorkspaceTab('editor');
                }}
                onNavigateVault={(projectId) => {
                  handleSelectActiveProject(projectId);
                  setWorkspaceTab('vault');
                }}
                onOpenAudit={() => setIsAuditModalOpen(true)}
                pendingTicketsCount={pendingTicketsCount}
                onOpenCredentials={setCredentialsService}
                onOpenLogs={setLogsService}
                onOpenTerminalLogs={handleOpenTerminalLogs}
                onUninstall={setUninstallTarget}
                onStop={handleStop}
                onStart={handleStart}
                onDeleteProject={handleDeleteProject}
                onNavigateDashboard={(projectId) => {
                  setDashboardProjectId(projectId || activeProjectObj?.id || '');
                  setWorkspaceTab('dashboard');
                }}
              />
            )}

            {/* TAB 3: SERVICE CATALOG */}
            {workspaceTab === 'catalog' && (
              <div className="workspace-catalog flex-1 w-full max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 py-6 sm:py-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {CATALOG_STRINGS.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-400 mt-1">
                      {CATALOG_STRINGS.subtitle}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {projects.length > 0 ? (
                      <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs">
                        <FolderGit2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="text-zinc-400">Target Project:</span>
                        <select
                          value={activeProjectObj?.id || ''}
                          onChange={(e) => setActiveProjectId(e.target.value)}
                          className="bg-transparent text-emerald-400 font-semibold focus:outline-none cursor-pointer"
                        >
                          {projects.map((p) => (
                            <option key={p.id} value={p.id} className="bg-zinc-900 text-white">
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('services')}
                        className="px-3.5 py-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all"
                      >
                        <FolderGit2 className="w-3.5 h-3.5" />
                        <span>Create Project First to Deploy</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setEditingCustomBlueprint(null);
                        setIsWorkflowEditorOpen(true);
                      }}
                      className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all self-start sm:self-auto"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Onboard Blueprint</span>
                    </button>
                  </div>
                </div>

                {/* Filters & Search */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setCatalogCategory(cat)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 ${
                          catalogCategory === cat
                            ? 'bg-emerald-500 text-slate-950 font-semibold'
                            : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={catalogSearch}
                      onChange={(e) => setCatalogSearch(e.target.value)}
                      placeholder={CATALOG_STRINGS.searchPlaceholder}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-emerald-500/50"
                    />
                  </div>
                </div>

                {/* Catalog Grid */}
                {filteredBlueprints.length === 0 ? (
                  <div className="glass-card rounded-xl p-8 text-center max-w-md mx-auto my-8 border border-zinc-800">
                    <p className="text-xs text-zinc-400 mb-3">No blueprints match current search or filter.</p>
                    <button
                      onClick={() => {
                        setCatalogSearch('');
                        setCatalogCategory('All');
                      }}
                      className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold rounded-lg transition-colors"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredBlueprints.map((bp) => (
                      <CatalogCard
                        key={bp.id}
                        blueprint={bp}
                        isInstalling={installingId === bp.id}
                        isInstalled={activeProjectServices.some((s) => s.blueprintId === bp.id)}
                        onSelect={setSelectedBlueprintForInstall}
                        onEdit={(customBp) => {
                          setEditingCustomBlueprint(customBp);
                          setIsWorkflowEditorOpen(true);
                        }}
                        onDelete={handleDeleteCustomBlueprint}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: TERMINAL LOGS */}
            {workspaceTab === 'logs' && (
              <TerminalLogsPage
                services={activeProjectServices}
                initialServiceId={terminalServiceId}
                onBack={() => setWorkspaceTab('services')}
              />
            )}

            {/* TAB 5: PROJECT-SCOPED ISOLATED VAULT */}
            {workspaceTab === 'vault' && (
              <VaultManager
                workspaceId={currentWorkspaceId || 'personal'}
                projects={projects}
                services={activeProjectServices}
                activeProjectId={activeProjectObj?.id || activeProjectId}
                onSelectProject={handleSelectActiveProject}
                onCreateProject={handleCreateProject}
                onNavigateProjects={() => setWorkspaceTab('services')}
                onShowToast={showToast}
              />
            )}

            {/* TAB 6: PROJECT-SCOPED CODE & SYNTHESIS */}
            {workspaceTab === 'editor' && (
              <CodeEditorView
                workspaceId={currentWorkspaceId || 'personal'}
                projects={projects}
                services={activeProjectServices}
                activeProjectId={activeProjectObj?.id || activeProjectId}
                onSelectProject={handleSelectActiveProject}
                onNavigateProjects={() => setWorkspaceTab('services')}
                onShowToast={showToast}
                onRefreshServices={async () => {
                  const ws = currentWorkspaceId || 'personal';
                  await fetchProjects(ws);
                  await fetchServices(ws);
                  await fetchAllWorkspaceCounts();
                }}
              />
            )}

            {/* TAB 7: AUDIT LEDGER */}
            {workspaceTab === 'audit' && <AuditLedgerView onShowToast={showToast} />}

            {/* TAB 8: WORKSPACE OPERATIONS & TELEMETRY DASHBOARD */}
            {workspaceTab === 'dashboard' && (
              <OperationsDashboard
                onShowToast={showToast}
                services={activeProjectServices}
                workspaceId={currentWorkspaceId || 'personal'}
                workspaceName={activeProjectObj?.name || activeWorkspaceObj?.name || 'Workspace'}
                initialProjectId={activeProjectObj?.id || dashboardProjectId}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* MODALS */}
      <WorkflowEditorModal
        isOpen={isWorkflowEditorOpen}
        editingBlueprint={editingCustomBlueprint}
        onClose={() => {
          setIsWorkflowEditorOpen(false);
          setEditingCustomBlueprint(null);
        }}
        onSave={handleSaveCustomBlueprint}
      />

      <InstallModal
        blueprint={selectedBlueprintForInstall}
        isOpen={!!selectedBlueprintForInstall}
        isInstalling={!!installingId}
        projects={projects}
        defaultProjectId={activeProjectId}
        onCreateProject={handleCreateProject}
        onClose={() => setSelectedBlueprintForInstall(null)}
        onDeploy={handleInstall}
        onViewCredentials={(newInstance) => {
          setSelectedBlueprintForInstall(null);
          setCredentialsService(newInstance);
        }}
        onOpenTerminalLogs={(newInstance) => {
          setSelectedBlueprintForInstall(null);
          handleOpenTerminalLogs(newInstance);
        }}
        onDone={() => {
          setSelectedBlueprintForInstall(null);
          setWorkspaceTab('services');
        }}
      />

      <CredentialsModal service={credentialsService} onClose={() => setCredentialsService(null)} />
      <LogsModal service={logsService} onClose={() => setLogsService(null)} />
      <UninstallModal
        service={uninstallTarget}
        isOpen={!!uninstallTarget}
        isUninstalling={isUninstalling}
        makerCheckerEnabled={governanceSettings.makerCheckerEnabled}
        createdTicket={createdApprovalTicket}
        onClose={() => {
          if (!isUninstalling) {
            setUninstallTarget(null);
            setCreatedApprovalTicket(null);
          }
        }}
        onConfirm={handleUninstall}
        onOpenGovernance={() => {
          setUninstallTarget(null);
          setCreatedApprovalTicket(null);
          setIsAuditModalOpen(true);
        }}
      />
      <AuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        onTicketExecuted={async () => {
          await fetchProjects();
          await fetchServices();
          await fetchGovernance();
        }}
      />
    </div>
  );
};
