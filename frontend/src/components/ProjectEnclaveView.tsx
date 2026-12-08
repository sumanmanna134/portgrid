import React, { useState, useMemo } from 'react';
import {
  FolderGit2,
  Layers,
  Play,
  Square,
  Network,
  Plus,
  Server,
  ShieldCheck,
  Boxes,
  X,
  Activity,
  Trash2,
  AlertTriangle,
  Loader2,
  Code2,
  KeyRound,
} from 'lucide-react';
import { InstalledServiceInstance, ProjectItem } from '../types';
import { ServiceCard } from './ServiceCard';

interface ProjectEnclaveViewProps {
  projects: ProjectItem[];
  services: InstalledServiceInstance[];
  runningCount: number;
  workspaceName: string;
  activeProjectId?: string | null;
  onSelectProject?: (projectId: string) => void;
  onCreateProject: (dto: { name: string; description?: string; environment?: string }) => Promise<ProjectItem>;
  onDeployServiceToProject: (projectId: string) => void;
  onNavigateCodeSynthesis: (projectId: string) => void;
  onNavigateVault: (projectId: string) => void;
  onOpenAudit: () => void;
  pendingTicketsCount: number;
  onOpenCredentials: (service: InstalledServiceInstance) => void;
  onOpenLogs: (service: InstalledServiceInstance) => void;
  onOpenTerminalLogs: (service: InstalledServiceInstance) => void;
  onUninstall: (service: InstalledServiceInstance) => void;
  onStop: (serviceId: string) => void;
  onStart: (serviceId: string) => void;
  onDeleteProject?: (projectId: string, projectName: string) => Promise<void>;
  onNavigateDashboard?: (projectId?: string) => void;
}

export const ProjectEnclaveView: React.FC<ProjectEnclaveViewProps> = ({
  projects,
  services,
  runningCount,
  workspaceName,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDeployServiceToProject,
  onNavigateCodeSynthesis,
  onNavigateVault,
  onOpenAudit,
  pendingTicketsCount,
  onOpenCredentials,
  onOpenLogs,
  onOpenTerminalLogs,
  onUninstall,
  onStop,
  onStart,
  onDeleteProject,
  onNavigateDashboard,
}) => {
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectEnv, setNewProjectEnv] = useState<'development' | 'staging' | 'production'>('development');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [projectToDelete, setProjectToDelete] = useState<{
    projectId: string;
    projectName: string;
    services: InstalledServiceInstance[];
  } | null>(null);
  const [isDeletingProject, setIsDeletingProject] = useState(false);

  const currentProjectId =
    (activeProjectId && projects.some((p) => p.id === activeProjectId) ? activeProjectId : '') ||
    projects[0]?.id ||
    '';

  // Strict GCP-style Project Isolation: only show the currently active project and its services
  const projectGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        projectId: string;
        projectName: string;
        environment: string;
        description: string;
        servicesCount: number;
        services: InstalledServiceInstance[];
      }
    >();

    for (const p of projects) {
      groups.set(p.id, {
        projectId: p.id,
        projectName: p.name,
        environment: p.environment || 'development',
        description: p.description || '',
        servicesCount: p.servicesCount ?? 0,
        services: [],
      });
    }

    for (const s of services) {
      const pId = (s.projectId || 'default-project')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'default-project';
      const pName = s.projectName || pId;
      if (!groups.has(pId)) {
        groups.set(pId, {
          projectId: pId,
          projectName: pName,
          environment: 'development',
          description: '',
          servicesCount: 0,
          services: [],
        });
      }
      groups.get(pId)!.services.push(s);
    }

    return Array.from(groups.values());
  }, [projects, services]);

  const displayedGroups = useMemo(() => {
    if (!currentProjectId) return projectGroups.slice(0, 1);
    return projectGroups.filter((g) => g.projectId === currentProjectId);
  }, [projectGroups, currentProjectId]);

  const handleStartAll = async (group: { projectId: string; services: InstalledServiceInstance[] }) => {
    const stopped = group.services.filter((s) => s.status !== 'RUNNING');
    for (const s of stopped) {
      onStart(s.id);
    }
  };

  const handleStopAll = async (group: { projectId: string; services: InstalledServiceInstance[] }) => {
    const running = group.services.filter((s) => s.status === 'RUNNING');
    for (const s of running) {
      onStop(s.id);
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!projectToDelete || !onDeleteProject) return;
    setIsDeletingProject(true);
    try {
      await onDeleteProject(projectToDelete.projectId, projectToDelete.projectName);
      setProjectToDelete(null);
    } finally {
      setIsDeletingProject(false);
    }
  };

  const handleCreateProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newProjectName.trim();
    if (!cleanName) {
      setCreateError('Please enter a project name (e.g. project1)');
      return;
    }
    setCreateError(null);
    setIsSubmitting(true);
    try {
      const created = await onCreateProject({
        name: cleanName,
        environment: newProjectEnv,
        description: newProjectDesc.trim(),
      });
      setIsNewProjectModalOpen(false);
      setNewProjectName('');
      setNewProjectDesc('');
      setNewProjectEnv('development');
      if (onSelectProject) onSelectProject(created.id);
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create project');
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewSlug =
    newProjectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'project1';

  return (
    <div className="workspace-services min-w-0 min-h-0 flex-1 w-full max-w-[1600px] mx-auto overflow-x-hidden px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white tracking-tight">
              Projects &amp; Services
            </h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-medium tabular-nums bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-400 dark:border-emerald-800/60 shadow-2xs">
              {projectGroups.length} Projects • {runningCount} / {services.length} Running
            </span>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1.5">
            Create projects first, then deploy PostgreSQL, Redis, or custom multi-port containers directly under each project Docker group in {workspaceName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            onClick={() => {
              setCreateError(null);
              setIsNewProjectModalOpen(true);
            }}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Project</span>
          </button>
          {onNavigateDashboard && (
            <button
              onClick={() => onNavigateDashboard(currentProjectId)}
              className="px-3.5 py-2 bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5 shadow-2xs"
              title="Open Active Project Telemetry Dashboard"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Operations</span>
            </button>
          )}
          <button
            onClick={() => onDeployServiceToProject(currentProjectId)}
            className="px-3.5 py-2 bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-xl text-xs font-medium border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5 shadow-2xs"
          >
            <Server className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Service Catalog</span>
          </button>
          <button
            onClick={onOpenAudit}
            className="px-3.5 py-2 bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5 shadow-2xs"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>Audit &amp; Dual-Auth</span>
            {pendingTicketsCount > 0 && (
              <span className="text-xs px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-semibold tabular-nums">
                {pendingTicketsCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* GCP-Style Strict Project Switcher Row */}
      {projectGroups.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-saas">
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mr-1 shrink-0 flex items-center gap-1">
            <Boxes className="w-3.5 h-3.5" />
            <span>Switch Project:</span>
          </span>
          {projectGroups.map((group) => {
            const isSelected = currentProjectId === group.projectId;
            const badgeCount = isSelected ? group.services.length : group.servicesCount;
            return (
              <button
                key={group.projectId}
                onClick={() => {
                  if (onSelectProject) onSelectProject(group.projectId);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 ${
                  isSelected
                    ? 'bg-zinc-900 text-white dark:bg-zinc-800 dark:text-emerald-400 border border-zinc-900 dark:border-emerald-500/40 shadow-xs'
                    : 'bg-white text-zinc-600 dark:bg-zinc-900/80 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <FolderGit2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{group.projectName}</span>
                <span className="text-xs font-semibold tabular-nums opacity-75">
                  ({badgeCount})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Empty State when 0 Projects */}
      {projectGroups.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900/50 rounded-2xl p-12 text-center max-w-lg mx-auto my-12 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mx-auto flex items-center justify-center mb-4">
            <FolderGit2 className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-white mb-1.5">Create Your First Project</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-6 leading-relaxed">
            Start by creating a project enclave (e.g. <code className="font-mono text-emerald-400">project1</code>). All deployed services, encrypted Vault secrets, and Docker containers will be cleanly organized inside it.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => {
                setCreateError(null);
                setIsNewProjectModalOpen(true);
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-semibold rounded-xl transition-all shadow-sm flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Project</span>
            </button>
          </div>
        </div>
      ) : (
        /* Project Enclave Cards */
        <div className="min-w-0 space-y-6">
          {displayedGroups.map((group, idx) => {
            const groupRunning = group.services.filter((s) => s.status === 'RUNNING').length;
            const subnet = 10 + (idx % 200);

            return (
              <div
                key={group.projectId}
                className="min-w-0 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-zinc-50/50 dark:bg-zinc-900/40 p-4 sm:p-5 space-y-4 shadow-xs dark:shadow-none transition-all"
              >
                {/* Project Header */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800/80">
                  <div className="flex items-start sm:items-center gap-3.5">
                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 shadow-2xs">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white tracking-tight">
                          {group.projectName}
                        </h3>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-semibold tabular-nums border ${
                            groupRunning > 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-400 dark:border-emerald-800/80'
                              : 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-zinc-700'
                          }`}
                        >
                          {groupRunning} / {group.services.length} Live
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-md font-semibold text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/60 uppercase">
                          {group.environment}
                        </span>
                        <span className="text-xs px-2.5 py-0.5 rounded-md font-mono font-semibold text-cyan-700 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800/60 flex items-center gap-1.5 shadow-2xs">
                          <span>🐳 Docker Group:</span>
                          <span className="underline decoration-cyan-500/40">{group.projectId}</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400 mt-1">
                        <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                          <Network className="w-3.5 h-3.5" />
                          <span>10.244.{subnet}.0/16</span>
                        </span>
                        <span>•</span>
                        <span>{group.description || `Isolated Docker Compose Project "${group.projectId}"`}</span>
                        <span>•</span>
                        <span className="tabular-nums">{group.services.length} Service(s)</span>
                      </div>
                    </div>
                  </div>

                  {/* Project Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
                    <button
                      onClick={() => onDeployServiceToProject(group.projectId)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs"
                      title={`Deploy a new service inside ${group.projectName}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Deploy Service</span>
                    </button>

                    <button
                      onClick={() => onNavigateCodeSynthesis(group.projectId)}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5 shadow-2xs"
                      title="Open project manifests in Code & Synthesis"
                    >
                      <Code2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Code</span>
                    </button>

                    <button
                      onClick={() => onNavigateVault(group.projectId)}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5 shadow-2xs"
                      title="Manage project-scoped Vault secrets"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-amber-500" />
                      <span>Vault</span>
                    </button>

                    {onNavigateDashboard && (
                      <button
                        onClick={() => onNavigateDashboard(group.projectId)}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-50 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5 shadow-2xs"
                        title="Open project telemetry dashboard"
                      >
                        <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Telemetry</span>
                      </button>
                    )}

                    {group.services.length > 0 && (
                      <>
                        <button
                          onClick={() => handleStartAll(group)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-500/25 transition-all flex items-center gap-1.5 shadow-2xs"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Start All</span>
                        </button>
                        <button
                          onClick={() => handleStopAll(group)}
                          className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-semibold border border-zinc-200 dark:border-zinc-700 transition-all flex items-center gap-1.5 shadow-2xs"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>Stop All</span>
                        </button>
                      </>
                    )}

                    {onDeleteProject && (
                      <button
                        onClick={() =>
                          setProjectToDelete({
                            projectId: group.projectId,
                            projectName: group.projectName,
                            services: group.services,
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 text-xs font-semibold border border-rose-200 dark:border-rose-500/30 transition-all flex items-center gap-1.5 shadow-2xs"
                        title="Delete project and purge all Docker containers, volumes, secrets, and manifests"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Project</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-950/40 p-2.5">
                  <ProjectMetric label="Services" value={String(group.services.length)} />
                  <ProjectMetric
                    label="Running"
                    value={`${groupRunning}/${group.services.length}`}
                    tone={group.services.length === 0 ? 'good' : groupRunning === group.services.length ? 'good' : 'warn'}
                  />
                  <ProjectMetric
                    label="Exposed Ports"
                    value={String(
                      group.services.reduce(
                        (acc, svc) => acc + (svc.ports && svc.ports.length > 0 ? svc.ports.length : 1),
                        0
                      )
                    )}
                  />
                  <ProjectMetric
                    label="Docker Group"
                    value={group.projectId}
                    tone="good"
                  />
                </div>

                {/* Empty Project Services Callout OR Service Cards */}
                {group.services.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white/40 dark:bg-zinc-950/30 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-zinc-900 dark:text-white">
                        No containers deployed under {group.projectName} yet
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        Deploy PostgreSQL, Redis, or any custom multi-port service to group containers under Docker project <code className="font-mono text-emerald-400">{group.projectId}</code>.
                      </p>
                    </div>
                    <button
                      onClick={() => onDeployServiceToProject(group.projectId)}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 shadow-sm transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Deploy First Service</span>
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {group.services.map((service) => (
                      <ServiceCard
                        key={service.id}
                        service={service}
                        onOpenCredentials={onOpenCredentials}
                        onOpenLogs={onOpenLogs}
                        onOpenTerminalLogs={onOpenTerminalLogs}
                        onUninstall={onUninstall}
                        onStop={onStop}
                        onStart={onStart}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      {isNewProjectModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg p-6 space-y-5 shadow-2xl text-zinc-900 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400">
                  <FolderGit2 className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold tracking-tight">Create Project</h3>
              </div>
              <button
                onClick={() => setIsNewProjectModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProjectSubmit} className="space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400 font-medium">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Project Name
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="e.g. project1"
                  className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                />
                <p className="text-xs text-zinc-500 mt-1.5 font-mono">
                  Docker Compose Group: <span className="text-emerald-500 font-semibold">{previewSlug}</span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Environment
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['development', 'staging', 'production'] as const).map((env) => (
                    <button
                      key={env}
                      type="button"
                      onClick={() => setNewProjectEnv(env)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold capitalize transition-all ${
                        newProjectEnv === env
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {env}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  placeholder="PostgreSQL + Redis backend stack for checkout service"
                  className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-xl text-xs text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsNewProjectModalOpen(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-xl text-xs font-medium transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white dark:text-slate-950 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                >
                  {isSubmitting ? (
                    <span>Creating Project...</span>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Project</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Project Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150">
          <div className="bg-white dark:bg-zinc-900 border border-rose-500/30 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-rose-500/[0.04]">
              <div className="flex items-center space-x-3.5">
                <div className="p-2.5 bg-rose-500/10 text-rose-500 rounded-xl border border-rose-500/20">
                  <AlertTriangle className="w-5 h-5 text-rose-500" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-zinc-900 dark:text-white tracking-tight">
                    Delete Project Enclave
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                    {projectToDelete.projectName} ({projectToDelete.projectId})
                  </p>
                </div>
              </div>
              <button
                onClick={() => !isDeletingProject && setProjectToDelete(null)}
                disabled={isDeletingProject}
                className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-white rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-zinc-600 dark:text-zinc-300">
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-800 dark:text-rose-300 font-medium leading-relaxed">
                <p>
                  <strong>Warning:</strong> Deleting project <strong>{projectToDelete.projectName}</strong> will permanently purge:
                </p>
                <ul className="list-disc list-inside mt-2 space-y-1 text-xs">
                  <li>All {projectToDelete.services.length} Docker container(s) &amp; persistent storage volumes under <code className="font-mono">{projectToDelete.projectId}</code>.</li>
                  <li>All project-scoped Vault secrets and Code Synthesis manifests.</li>
                </ul>
              </div>

              {projectToDelete.services.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                    Containers to be destroyed:
                  </p>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-2.5 bg-zinc-50 dark:bg-zinc-950/50">
                    {projectToDelete.services.map((svc) => (
                      <div
                        key={svc.id}
                        className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                      >
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">{svc.name}</span>
                        <span className="font-mono text-xs text-zinc-500">
                          :{svc.enginePort} • {svc.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-zinc-50 dark:bg-zinc-950/60 border-t border-zinc-200 dark:border-zinc-800 flex justify-end space-x-2.5">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                disabled={isDeletingProject}
                className="px-4 py-2 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-xl text-xs font-semibold transition-all disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteProject}
                disabled={isDeletingProject}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
              >
                {isDeletingProject ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Purging Project &amp; Docker...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Project &amp; Purge Docker</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const ProjectMetric: React.FC<{ label: string; value: string; tone?: 'good' | 'warn' }> = ({ label, value, tone }) => (
  <div className="min-w-0 px-2 py-1.5">
    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">{label}</p>
    <p className={`mt-0.5 truncate text-sm font-semibold ${tone === 'good' ? 'text-emerald-500 dark:text-emerald-400' : tone === 'warn' ? 'text-amber-600 dark:text-amber-300' : 'text-zinc-900 dark:text-zinc-200'}`}>{value}</p>
  </div>
);
