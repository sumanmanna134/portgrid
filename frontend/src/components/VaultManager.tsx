import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  Plus,
  RefreshCw,
  X,
  FolderGit2,
  Folder,
  FolderPlus,
  Loader2,
  ShieldCheck,
  Download,
  Pencil,
  Search,
  Layers,
  Box,
  FileText,
} from 'lucide-react';
import type { InstalledServiceInstance, ProjectItem } from '../types';

export interface VaultSecret {
  key: string;
  projectId: string;
  workspaceId: string;
  folder: string;
  masked: boolean;
  value?: string;
  ciphertext?: string;
  token: string;
  scope: string;
  sourceServiceId?: string | null;
  isAuto?: boolean;
  updatedAt?: string;
}

export interface VaultFolder {
  id: string;
  name: string;
  path: string;
  parentPath: string;
  sourceServiceId?: string | null;
  isAuto: boolean;
  secretCount: number;
  totalSecretCount: number;
  createdAt?: string;
  updatedAt?: string;
}

interface VaultManagerProps {
  workspaceId?: string;
  projects?: ProjectItem[];
  services?: InstalledServiceInstance[];
  activeProjectId?: string | null;
  onSelectProject?: (projectId: string) => void;
  onCreateProject?: (dto: { name: string; description?: string; environment?: string }) => Promise<ProjectItem>;
  onNavigateProjects?: () => void;
  onShowToast?: (msg: string) => void;
}

export const VaultManager: React.FC<VaultManagerProps> = ({
  workspaceId = 'personal',
  projects = [],
  services = [],
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onNavigateProjects,
  onShowToast,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => activeProjectId || projects[0]?.id || '');
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL'); // 'ALL' | '' (root) | 'folder/path'
  const [folders, setFolders] = useState<VaultFolder[]>([]);
  const [secrets, setSecrets] = useState<VaultSecret[]>([]);
  const [revealedValues, setRevealedValues] = useState<Record<string, string>>({});
  const [keyFingerprint, setKeyFingerprint] = useState<string>('loading...');
  const [isLoading, setIsLoading] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Add / Edit Secret Modal State
  const [isSecretModalOpen, setIsSecretModalOpen] = useState(false);
  const [editingSecret, setEditingSecret] = useState<VaultSecret | null>(null);
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newScope, setNewScope] = useState('*');
  const [newSecretFolder, setNewSecretFolder] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Create Folder Modal State
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [newFolderPath, setNewFolderPath] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  // Create Project Vault Modal State
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectEnv, setNewProjectEnv] = useState('development');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  // Export .env Modal State
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'current' | 'all'>('current');
  const [exportPreview, setExportPreview] = useState<{ filename: string; content: string; count: number } | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (activeProjectId && projects.some((p) => p.id === activeProjectId)) {
      setSelectedProjectId(activeProjectId);
    } else if (!projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(projects[0]?.id || '');
    }
  }, [activeProjectId, projects, selectedProjectId]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId],
  );

  const projectServices = useMemo(
    () => (selectedProjectId ? services.filter((s) => s.projectId === selectedProjectId) : []),
    [services, selectedProjectId],
  );

  const secretUniqueId = (sec: Pick<VaultSecret, 'folder' | 'key'>) => `${sec.folder || ''}::${sec.key}`;

  const fetchVaultStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/vault/status');
      if (res.ok) {
        const data = await res.json();
        if (data.keyFingerprint) setKeyFingerprint(data.keyFingerprint);
      }
    } catch {}
  }, []);

  const fetchVaultData = useCallback(async () => {
    if (!selectedProjectId || !projects.some((p) => p.id === selectedProjectId)) {
      setFolders([]);
      setSecrets([]);
      return;
    }
    setIsLoading(true);
    try {
      const [foldersRes, secretsRes] = await Promise.all([
        fetch(
          `/api/vault/folders?workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(selectedProjectId)}`,
        ),
        fetch(
          `/api/vault/secrets?workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(selectedProjectId)}&folder=ALL`,
        ),
      ]);
      if (foldersRes.ok) {
        const fData: VaultFolder[] = await foldersRes.json();
        setFolders(Array.isArray(fData) ? fData : []);
      }
      if (secretsRes.ok) {
        const sData: VaultSecret[] = await secretsRes.json();
        setSecrets(Array.isArray(sData) ? sData : []);
      }
    } catch (err: any) {
      if (onShowToast) onShowToast(`Failed to load project vault: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId, selectedProjectId, onShowToast]);

  useEffect(() => {
    fetchVaultStatus();
  }, [fetchVaultStatus]);

  useEffect(() => {
    setRevealedValues({});
    setSelectedFolder('ALL');
    fetchVaultData();
  }, [selectedProjectId, fetchVaultData]);

  // Separate custom folders vs auto-captured service folders
  const customFolders = useMemo(
    () => folders.filter((f) => !f.isAuto && f.path !== 'services'),
    [folders],
  );

  const autoServiceFolders = useMemo(
    () => folders.filter((f) => f.isAuto),
    [folders],
  );

  const rootSecretCount = useMemo(
    () => secrets.filter((s) => !s.folder).length,
    [secrets],
  );

  const visibleSecrets = useMemo(() => {
    let list = secrets;
    if (selectedFolder === '') {
      list = list.filter((s) => !s.folder);
    } else if (selectedFolder !== 'ALL') {
      list = list.filter((s) => s.folder === selectedFolder || s.folder.startsWith(`${selectedFolder}/`));
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.key.toLowerCase().includes(q) ||
          (s.folder || '').toLowerCase().includes(q) ||
          (s.scope || '').toLowerCase().includes(q),
      );
    }
    return list;
  }, [secrets, selectedFolder, searchQuery]);

  const toggleMask = async (sec: VaultSecret) => {
    const uid = secretUniqueId(sec);
    if (revealedValues[uid] !== undefined) {
      setRevealedValues((prev) => {
        const copy = { ...prev };
        delete copy[uid];
        return copy;
      });
      return;
    }

    try {
      const res = await fetch(
        `/api/vault/secrets/${encodeURIComponent(sec.key)}/reveal?workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(selectedProjectId)}&folder=${encodeURIComponent(sec.folder || '')}`,
      );
      if (!res.ok) throw new Error('Failed to decrypt secret');
      const data = await res.json();
      setRevealedValues((prev) => ({ ...prev, [uid]: data.value }));
    } catch (err: any) {
      if (onShowToast) onShowToast(`Decryption error: ${err.message}`);
    }
  };

  const copyToken = (token: string) => {
    navigator.clipboard.writeText(token);
    if (onShowToast) onShowToast(`Copied interpolation token ${token}`);
  };

  const copyDecryptedValue = async (sec: VaultSecret) => {
    const uid = secretUniqueId(sec);
    let val = revealedValues[uid];
    if (val === undefined) {
      try {
        const res = await fetch(
          `/api/vault/secrets/${encodeURIComponent(sec.key)}/reveal?workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(selectedProjectId)}&folder=${encodeURIComponent(sec.folder || '')}`,
        );
        if (!res.ok) throw new Error('Failed to decrypt secret');
        const data = await res.json();
        val = data.value;
      } catch (err: any) {
        if (onShowToast) onShowToast(`Copy failed: ${err.message}`);
        return;
      }
    }
    navigator.clipboard.writeText(val);
    if (onShowToast) onShowToast(`Copied decrypted value for ${sec.key}`);
  };

  const deleteSecret = async (sec: VaultSecret) => {
    try {
      const res = await fetch(
        `/api/vault/secrets/${encodeURIComponent(sec.key)}?workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(selectedProjectId)}&folder=${encodeURIComponent(sec.folder || '')}`,
        { method: 'DELETE' },
      );
      if (!res.ok) throw new Error('Delete failed');
      const uid = secretUniqueId(sec);
      setRevealedValues((prev) => {
        const copy = { ...prev };
        delete copy[uid];
        return copy;
      });
      await fetchVaultData();
      if (onShowToast) onShowToast(`Deleted secret ${sec.key}`);
    } catch (err: any) {
      if (onShowToast) onShowToast(`Error deleting secret: ${err.message}`);
    }
  };

  const openAddSecretModal = () => {
    setEditingSecret(null);
    setNewKey('');
    setNewValue('');
    setNewScope('*');
    setNewSecretFolder(selectedFolder === 'ALL' ? '' : selectedFolder);
    setIsSecretModalOpen(true);
  };

  const openEditSecretModal = (sec: VaultSecret) => {
    setEditingSecret(sec);
    setNewKey(sec.key);
    setNewValue('');
    setNewScope(sec.scope || '*');
    setNewSecretFolder(sec.folder || '');
    setIsSecretModalOpen(true);
  };

  const handleSaveSecret = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;

    if (!editingSecret && (!newKey.trim() || !newValue)) {
      if (onShowToast) onShowToast('Please provide both key name and secret value');
      return;
    }
    if (editingSecret && !newKey.trim()) {
      if (onShowToast) onShowToast('Secret key name cannot be empty');
      return;
    }

    setIsSaving(true);
    try {
      if (editingSecret) {
        const res = await fetch(
          `/api/vault/secrets/${encodeURIComponent(editingSecret.key)}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              workspaceId,
              projectId: selectedProjectId,
              originalFolder: editingSecret.folder || '',
              key: newKey.trim(),
              value: newValue || undefined,
              scope: newScope,
              folder: newSecretFolder,
            }),
          },
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'Failed to update secret');
        }
        if (onShowToast) onShowToast(`Updated secret ${newKey.trim().toUpperCase()}`);
      } else {
        const res = await fetch('/api/vault/secrets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId,
            projectId: selectedProjectId,
            folder: newSecretFolder,
            key: newKey.trim(),
            value: newValue,
            scope: newScope,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'Failed to save secret');
        }
        if (onShowToast) {
          onShowToast(
            `Secret encrypted & stored in ${activeProject?.name || selectedProjectId}${newSecretFolder ? `/${newSecretFolder}` : ''}`,
          );
        }
      }

      setIsSecretModalOpen(false);
      setEditingSecret(null);
      setRevealedValues({});
      await fetchVaultData();
    } catch (err: any) {
      if (onShowToast) onShowToast(`Error saving secret: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !newFolderPath.trim()) return;
    setIsCreatingFolder(true);
    try {
      const res = await fetch('/api/vault/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          projectId: selectedProjectId,
          path: newFolderPath.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Failed to create folder');
      }
      const created = await res.json();
      setIsFolderModalOpen(false);
      setNewFolderPath('');
      await fetchVaultData();
      if (created.path) setSelectedFolder(created.path);
      if (onShowToast) onShowToast(`Created vault folder "${created.path}"`);
    } catch (err: any) {
      if (onShowToast) onShowToast(`Folder error: ${err.message}`);
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleDeleteFolder = async (folder: VaultFolder, e: React.MouseEvent) => {
    e.stopPropagation();
    if (
      !window.confirm(
        `Delete folder "${folder.path}" and all ${folder.totalSecretCount} secret(s) inside it?`,
      )
    ) {
      return;
    }
    try {
      const res = await fetch(
        `/api/vault/folders?workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(selectedProjectId)}&path=${encodeURIComponent(folder.path)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) throw new Error('Failed to delete folder');
      if (selectedFolder === folder.path || selectedFolder.startsWith(`${folder.path}/`)) {
        setSelectedFolder('ALL');
      }
      await fetchVaultData();
      if (onShowToast) onShowToast(`Deleted folder "${folder.path}"`);
    } catch (err: any) {
      if (onShowToast) onShowToast(`Error deleting folder: ${err.message}`);
    }
  };

  const handleCreateProjectVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim() || !onCreateProject) return;
    setIsCreatingProject(true);
    try {
      const created = await onCreateProject({
        name: newProjectName.trim(),
        environment: newProjectEnv,
        description: newProjectDesc.trim(),
      });
      setSelectedProjectId(created.id);
      if (onSelectProject) onSelectProject(created.id);
      setIsProjectModalOpen(false);
      setNewProjectName('');
      setNewProjectDesc('');
    } catch (err: any) {
      if (onShowToast) onShowToast(`Could not create project vault: ${err.message}`);
    } finally {
      setIsCreatingProject(false);
    }
  };

  const loadExportPreview = useCallback(
    async (scope: 'current' | 'all') => {
      if (!selectedProjectId) return;
      setIsExporting(true);
      try {
        const folderParam = scope === 'all' ? 'ALL' : selectedFolder;
        const res = await fetch(
          `/api/vault/export?workspaceId=${encodeURIComponent(workspaceId)}&projectId=${encodeURIComponent(selectedProjectId)}&folder=${encodeURIComponent(folderParam)}`,
        );
        if (!res.ok) throw new Error('Failed to export .env');
        const data = await res.json();
        setExportPreview(data);
      } catch (err: any) {
        if (onShowToast) onShowToast(`Export error: ${err.message}`);
      } finally {
        setIsExporting(false);
      }
    },
    [workspaceId, selectedProjectId, selectedFolder, onShowToast],
  );

  const openExportModal = () => {
    const defaultScope: 'current' | 'all' = selectedFolder === 'ALL' ? 'all' : 'current';
    setExportScope(defaultScope);
    setIsExportModalOpen(true);
    loadExportPreview(defaultScope);
  };

  const downloadEnvFile = () => {
    if (!exportPreview) return;
    const blob = new Blob([exportPreview.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = exportPreview.filename || `${selectedProjectId}.env`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (onShowToast) onShowToast(`Exported ${exportPreview.filename} (${exportPreview.count} secrets)`);
  };

  const handleRotateKey = async () => {
    setIsRotating(true);
    try {
      const res = await fetch('/api/vault/rotate', { method: 'POST' });
      if (!res.ok) throw new Error('Rotation failed');
      const data = await res.json();
      if (data.keyFingerprint) setKeyFingerprint(data.keyFingerprint);
      setRevealedValues({});
      await fetchVaultData();
      if (onShowToast) {
        onShowToast(
          `Master key rotated (${data.keyFingerprint}). Re-encrypted ${data.secretsReEncrypted} secret(s).`,
        );
      }
    } catch (err: any) {
      if (onShowToast) onShowToast(`Key rotation error: ${err.message}`);
    } finally {
      setIsRotating(false);
    }
  };

  const activeFolderLabel =
    selectedFolder === 'ALL'
      ? 'All Vault Secrets'
      : selectedFolder === ''
        ? 'Root (/)'
        : selectedFolder;

  return (
    <div className="flex-1 overflow-y-auto p-6 scrollbar-saas">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Top Header */}
        <div
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b"
          style={{ borderColor: 'var(--border-main)' }}
        >
          <div>
            <h2 style={{ color: 'var(--text-main)' }} className="text-lg font-bold flex items-center gap-2">
              <span>Project-Scoped Isolated Vault</span>
              {activeProject && (
                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                  {activeProject.name}
                </span>
              )}
            </h2>
            <p style={{ color: 'var(--text-secondary)' }} className="text-xs mt-0.5">
              Service credentials are encrypted &amp; stored automatically on deploy. Organize into folders, edit keys, or export as <code className="font-mono text-emerald-400">.env</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Project Vault Switcher */}
            {projects.length > 0 && (
              <div className="flex items-center gap-2 bg-[var(--bg-input)] border border-[var(--border-card)] rounded-lg px-2.5 py-1.5">
                <FolderGit2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <select
                  value={selectedProjectId}
                  onChange={(e) => {
                    setSelectedProjectId(e.target.value);
                    if (onSelectProject) onSelectProject(e.target.value);
                  }}
                  className="bg-transparent text-xs font-semibold text-[var(--text-main)] focus:outline-none cursor-pointer"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id} className="bg-zinc-900 text-white">
                      Vault: {p.name} ({p.id})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {onCreateProject && (
              <button
                onClick={() => setIsProjectModalOpen(true)}
                className="px-3 py-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 font-semibold text-xs flex items-center gap-1.5 transition-colors"
              >
                <FolderGit2 className="w-3.5 h-3.5" />
                <span>New Project Vault</span>
              </button>
            )}

            <button
              onClick={() => {
                setNewFolderPath(
                  selectedFolder !== 'ALL' && selectedFolder !== '' && !selectedFolder.startsWith('services/')
                    ? `${selectedFolder}/`
                    : '',
                );
                setIsFolderModalOpen(true);
              }}
              disabled={!selectedProjectId}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-card)] bg-[var(--bg-input)] text-[var(--text-main)] hover:border-emerald-500/40 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-40 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
              <span>New Folder</span>
            </button>

            <button
              onClick={openExportModal}
              disabled={!selectedProjectId || secrets.length === 0}
              className="px-3 py-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-40 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .env</span>
            </button>

            <button
              onClick={handleRotateKey}
              disabled={isRotating}
              className="px-3 py-1.5 rounded-lg border border-amber-800/80 bg-amber-950/60 text-amber-300 font-semibold text-xs hover:bg-amber-900/60 flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRotating ? 'animate-spin' : ''}`} />
              <span>Rotate Key</span>
            </button>

            <button
              onClick={openAddSecretModal}
              disabled={!selectedProjectId}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-sm flex items-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Secret</span>
            </button>
          </div>
        </div>

        {/* Empty Projects Warning */}
        {projects.length === 0 ? (
          <div
            className="p-10 rounded-xl border text-center space-y-3"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
          >
            <FolderGit2 className="w-10 h-10 text-emerald-400 mx-auto opacity-80" />
            <h3 style={{ color: 'var(--text-main)' }} className="text-base font-bold">
              No Project Vaults Created Yet
            </h3>
            <p style={{ color: 'var(--text-secondary)' }} className="text-xs max-w-md mx-auto">
              Each project maintains its own cryptographically isolated AES-256-GCM secret vault and folders. Create a project vault to begin.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {onCreateProject && (
                <button
                  onClick={() => setIsProjectModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Project Vault</span>
                </button>
              )}
              {onNavigateProjects && (
                <button
                  onClick={onNavigateProjects}
                  className="px-4 py-2 rounded-xl border border-[var(--border-card)] text-[var(--text-main)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Go to Projects</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Master Key Status Strip */}
            <div
              className="p-3.5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-card)',
              }}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-950 text-amber-400 border border-amber-800 flex items-center justify-center font-bold">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <div style={{ color: 'var(--text-main)' }} className="font-bold">
                    Hardware Enclave Key:{' '}
                    <span className="font-mono text-amber-400 font-normal">{keyFingerprint}</span>
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }} className="text-xs">
                    Isolated Project: <span className="font-mono text-emerald-400">{selectedProjectId}</span> • {folders.length} Folder(s) • AES-256-GCM SQLite
                  </div>
                </div>
              </div>
              <div className="text-xs text-zinc-400 font-medium flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>
                  <span className="text-emerald-400 font-semibold tabular-nums">{secrets.length}</span> Encrypted Secret(s)
                </span>
              </div>
            </div>

            {/* 2-Pane Vault Explorer */}
            <div className="flex flex-col lg:flex-row gap-5 items-start">
              {/* Left Sidebar: Folder Tree */}
              <aside
                className="w-full lg:w-64 shrink-0 rounded-xl border p-3 space-y-4"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Vault Folders
                  </span>
                  <button
                    onClick={() => {
                      setNewFolderPath('');
                      setIsFolderModalOpen(true);
                    }}
                    className="p-1 rounded hover:bg-white/[0.06] text-emerald-400"
                    title="Create New Folder"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* All & Root */}
                <div className="space-y-1">
                  <button
                    onClick={() => setSelectedFolder('ALL')}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                      selectedFolder === 'ALL'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">All Project Secrets</span>
                    </span>
                    <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-black/30">{secrets.length}</span>
                  </button>

                  <button
                    onClick={() => setSelectedFolder('')}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                      selectedFolder === ''
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Folder className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">Root ( / )</span>
                    </span>
                    <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-black/30">{rootSecretCount}</span>
                  </button>
                </div>

                {/* Custom User Folders */}
                <div className="space-y-1.5">
                  <div className="px-1 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Custom Folders
                  </div>
                  {customFolders.length === 0 ? (
                    <p className="px-2 text-xs text-zinc-500 italic">No custom folders yet</p>
                  ) : (
                    customFolders.map((folder) => {
                      const depth = folder.path.split('/').length - 1;
                      const isActive = selectedFolder === folder.path;
                      return (
                        <div
                          key={folder.path}
                          onClick={() => setSelectedFolder(folder.path)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === 'Enter' && setSelectedFolder(folder.path)}
                          style={{ paddingLeft: `${10 + depth * 12}px` }}
                          className={`group w-full flex items-center justify-between pr-2 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span className="truncate">{folder.name}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-black/30">
                              {folder.totalSecretCount}
                            </span>
                            <button
                              onClick={(e) => handleDeleteFolder(folder, e)}
                              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-rose-400 transition-opacity"
                              title="Delete folder"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Auto-Captured Deployed Service Folders */}
                <div className="space-y-1.5">
                  <div className="px-1 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-zinc-500">
                    <span>Deployed Services</span>
                    <span className="text-xs font-mono text-emerald-400">AUTO</span>
                  </div>
                  {autoServiceFolders.length === 0 ? (
                    <p className="px-2 text-xs text-zinc-500 italic">
                      Deploy a service to auto-store its secrets here
                    </p>
                  ) : (
                    autoServiceFolders.map((folder) => {
                      const isActive = selectedFolder === folder.path;
                      return (
                        <div
                          key={folder.path}
                          onClick={() => setSelectedFolder(folder.path)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === 'Enter' && setSelectedFolder(folder.path)}
                          className={`group w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'text-[var(--text-secondary)] hover:bg-white/[0.04]'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Box className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="truncate" title={folder.path}>
                              {folder.name}
                            </span>
                          </span>
                          <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-black/30 shrink-0">
                            {folder.totalSecretCount}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Right Panel: Secrets Table */}
              <div
                className="flex-1 w-full rounded-xl border overflow-hidden"
                style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-card)' }}
              >
                {/* Panel Toolbar */}
                <div
                  className="p-3.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-input)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-main)' }}>
                    <Folder className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-mono">{activeFolderLabel}</span>
                    <span className="text-xs font-mono text-zinc-400">
                      ({visibleSecrets.length} {visibleSecrets.length === 1 ? 'key' : 'keys'})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-56">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter secrets..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs bg-[var(--bg-card)] border-[var(--border-card)] text-[var(--text-main)] focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>

                {isLoading ? (
                  <div className="p-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                    <span>Loading encrypted project vault...</span>
                  </div>
                ) : visibleSecrets.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <KeyRound className="w-8 h-8 text-amber-400/70 mx-auto" />
                    <p style={{ color: 'var(--text-main)' }} className="text-sm font-semibold">
                      {searchQuery
                        ? `No secrets match "${searchQuery}"`
                        : `No secrets stored in ${activeFolderLabel}`}
                    </p>
                    <p style={{ color: 'var(--text-secondary)' }} className="text-xs max-w-md mx-auto">
                      Deploy a service into this project to automatically capture credentials here, or add custom project secrets manually.
                    </p>
                    {!searchQuery && (
                      <button
                        onClick={openAddSecretModal}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Secret</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--border-main)',
                        }}
                        className="border-b text-xs uppercase font-bold text-zinc-400"
                      >
                        <tr>
                          <th className="p-3">Secret Key</th>
                          <th className="p-3">Vault Token</th>
                          <th className="p-3">Decrypted Value</th>
                          <th className="p-3">Origin / Scope</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {visibleSecrets.map((sec) => {
                          const uid = secretUniqueId(sec);
                          const isRevealed = revealedValues[uid] !== undefined;
                          return (
                            <tr key={uid} className="hover:bg-zinc-800/30 transition-colors">
                              <td className="p-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold text-xs" style={{ color: 'var(--text-main)' }}>
                                    {sec.key}
                                  </span>
                                  {sec.isAuto && (
                                    <span className="px-1.5 py-0.5 rounded text-xs font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                                      AUTO
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-zinc-500 font-mono mt-0.5">
                                  /{sec.folder || ''}
                                </div>
                              </td>
                              <td className="p-3">
                                <button
                                  onClick={() => copyToken(sec.token)}
                                  className="px-2 py-1 rounded-md bg-zinc-800/90 hover:bg-zinc-700 text-amber-300 font-mono text-xs font-medium inline-flex items-center gap-1.5 transition-colors max-w-[260px]"
                                  title="Copy Interpolation Token"
                                >
                                  <span className="truncate">{sec.token}</span>
                                  <Copy className="w-3 h-3 text-zinc-400 shrink-0" />
                                </button>
                              </td>
                              <td className="p-3 font-mono text-xs text-zinc-400 max-w-[240px]">
                                <div className="flex items-center gap-2">
                                  {isRevealed ? (
                                    <span className="text-emerald-400 font-semibold break-all">
                                      {revealedValues[uid]}
                                    </span>
                                  ) : (
                                    <span>••••••••••••••••</span>
                                  )}
                                </div>
                              </td>
                              <td className="p-3">
                                <span className="px-2 py-0.5 rounded text-xs font-medium bg-zinc-800 text-zinc-300 border border-zinc-700/50">
                                  {sec.scope === '*' ? `${selectedProjectId}/*` : sec.scope}
                                </span>
                              </td>
                              <td className="p-3 text-right whitespace-nowrap">
                                <button
                                  onClick={() => toggleMask(sec)}
                                  className="p-1.5 rounded text-zinc-400 hover:text-emerald-400"
                                  title={isRevealed ? 'Hide Value' : 'Decrypt & Reveal'}
                                >
                                  {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  onClick={() => copyDecryptedValue(sec)}
                                  className="p-1.5 rounded text-zinc-400 hover:text-sky-400"
                                  title="Copy Decrypted Value"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => openEditSecretModal(sec)}
                                  className="p-1.5 rounded text-zinc-400 hover:text-amber-400"
                                  title="Edit / Move Secret"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => deleteSecret(sec)}
                                  className="p-1.5 rounded text-zinc-400 hover:text-rose-400"
                                  title="Delete Secret"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Secret Modal */}
      {isSecretModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleSaveSecret}
            className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden motion-smooth"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-card)',
            }}
          >
            <div
              className="p-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-main)' }}
            >
              <h3 style={{ color: 'var(--text-main)' }} className="text-sm font-bold">
                {editingSecret
                  ? `Edit Secret: ${editingSecret.key}`
                  : `Add Secret to ${activeProject?.name || selectedProjectId}`}
              </h3>
              <button
                type="button"
                onClick={() => setIsSecretModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label
                  style={{ color: 'var(--text-muted)' }}
                  className="block text-xs uppercase font-bold mb-1"
                >
                  Target Folder
                </label>
                <select
                  value={newSecretFolder}
                  onChange={(e) => setNewSecretFolder(e.target.value)}
                  className="w-full p-2 rounded-lg border text-xs font-mono"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-main)',
                  }}
                >
                  <option value="">/ (Project Root)</option>
                  {folders.map((f) => (
                    <option key={f.path} value={f.path}>
                      /{f.path}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  style={{ color: 'var(--text-muted)' }}
                  className="block text-xs uppercase font-bold mb-1"
                >
                  Secret Key Name
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. STRIPE_SECRET_KEY"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  className="w-full p-2 rounded-lg border font-mono uppercase focus:outline-none focus:border-emerald-500"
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
                  {editingSecret
                    ? 'New Secret Value (Leave blank to keep existing encrypted value)'
                    : 'Secret Value (Encrypted via AES-256-GCM)'}
                </label>
                <input
                  type="password"
                  placeholder={editingSecret ? 'Leave empty to preserve current value...' : 'Enter secret value...'}
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  className="w-full p-2 rounded-lg border font-mono focus:outline-none focus:border-emerald-500"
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
                  Service Scope
                </label>
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value)}
                  className="w-full p-2 rounded-lg border text-xs"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-main)',
                  }}
                >
                  <option value="*">All Services in {selectedProjectId} (*)</option>
                  {projectServices.map((svc) => (
                    <option key={svc.id} value={svc.blueprintId}>
                      {svc.name} ({svc.blueprintId})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div
              className="p-3 border-t flex justify-end gap-2"
              style={{
                borderColor: 'var(--border-main)',
                backgroundColor: 'var(--bg-input)',
              }}
            >
              <button
                type="button"
                onClick={() => setIsSecretModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs disabled:opacity-50"
              >
                {isSaving ? 'Encrypting...' : editingSecret ? 'Update Secret' : 'Save & Encrypt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Folder Modal */}
      {isFolderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleCreateFolder}
            className="w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
          >
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-main)' }}>
              <h3 style={{ color: 'var(--text-main)' }} className="text-sm font-bold flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-amber-400" />
                <span>Create Vault Folder</span>
              </h3>
              <button type="button" onClick={() => setIsFolderModalOpen(false)} className="text-zinc-400 hover:text-zinc-200 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label style={{ color: 'var(--text-muted)' }} className="block text-xs uppercase font-bold mb-1">
                  Folder Path (supports nested e.g. production/api)
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. production or app/payments"
                  value={newFolderPath}
                  onChange={(e) => setNewFolderPath(e.target.value)}
                  className="w-full p-2 rounded-lg border font-mono focus:outline-none focus:border-emerald-500"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-main)',
                  }}
                />
              </div>
            </div>
            <div className="p-3 border-t flex justify-end gap-2" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-input)' }}>
              <button
                type="button"
                onClick={() => setIsFolderModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreatingFolder || !newFolderPath.trim()}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs disabled:opacity-50"
              >
                {isCreatingFolder ? 'Creating...' : 'Create Folder'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Project Vault Modal */}
      {isProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <form
            onSubmit={handleCreateProjectVault}
            className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
          >
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-main)' }}>
              <h3 style={{ color: 'var(--text-main)' }} className="text-sm font-bold flex items-center gap-2">
                <FolderGit2 className="w-4 h-4 text-emerald-400" />
                <span>Create Project-Specific Vault</span>
              </h3>
              <button type="button" onClick={() => setIsProjectModalOpen(false)} className="text-zinc-400 hover:text-zinc-200 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label style={{ color: 'var(--text-muted)' }} className="block text-xs uppercase font-bold mb-1">
                  Project Vault Name
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="e.g. billing-platform"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full p-2 rounded-lg border focus:outline-none focus:border-emerald-500"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-main)',
                  }}
                />
              </div>
              <div>
                <label style={{ color: 'var(--text-muted)' }} className="block text-xs uppercase font-bold mb-1">
                  Environment
                </label>
                <select
                  value={newProjectEnv}
                  onChange={(e) => setNewProjectEnv(e.target.value)}
                  className="w-full p-2 rounded-lg border text-xs"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-main)',
                  }}
                >
                  <option value="development">Development</option>
                  <option value="staging">Staging</option>
                  <option value="production">Production</option>
                </select>
              </div>
              <div>
                <label style={{ color: 'var(--text-muted)' }} className="block text-xs uppercase font-bold mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Isolated secrets & containers for this project"
                  value={newProjectDesc}
                  onChange={(e) => setNewProjectDesc(e.target.value)}
                  className="w-full p-2 rounded-lg border focus:outline-none focus:border-emerald-500"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-main)',
                  }}
                />
              </div>
            </div>
            <div className="p-3 border-t flex justify-end gap-2" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-input)' }}>
              <button
                type="button"
                onClick={() => setIsProjectModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreatingProject || !newProjectName.trim()}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs disabled:opacity-50"
              >
                {isCreatingProject ? 'Creating...' : 'Create Isolated Vault'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Export .env Modal */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
          >
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-main)' }}>
              <h3 style={{ color: 'var(--text-main)' }} className="text-sm font-bold flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-400" />
                <span>Export Decrypted .env File</span>
              </h3>
              <button type="button" onClick={() => setIsExportModalOpen(false)} className="text-zinc-400 hover:text-zinc-200 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto text-xs flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExportScope('current');
                      loadExportPreview('current');
                    }}
                    disabled={selectedFolder === 'ALL'}
                    className={`px-3 py-1.5 rounded-lg font-semibold text-xs border transition-colors disabled:opacity-40 ${
                      exportScope === 'current'
                        ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                        : 'border-[var(--border-card)] text-zinc-400'
                    }`}
                  >
                    Current Folder ({activeFolderLabel})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportScope('all');
                      loadExportPreview('all');
                    }}
                    className={`px-3 py-1.5 rounded-lg font-semibold text-xs border transition-colors ${
                      exportScope === 'all'
                        ? 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                        : 'border-[var(--border-card)] text-zinc-400'
                    }`}
                  >
                    Entire Project Vault ({secrets.length})
                  </button>
                </div>
                {exportPreview && (
                  <span className="font-mono text-zinc-400">{exportPreview.filename}</span>
                )}
              </div>

              {isExporting ? (
                <div className="p-8 flex items-center justify-center gap-2 text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                  <span>Decrypting &amp; formatting .env...</span>
                </div>
              ) : (
                <pre className="p-3.5 rounded-xl bg-[#050811] border border-white/[0.08] font-mono text-xs text-emerald-300 overflow-x-auto max-h-80 leading-relaxed select-all">
                  {exportPreview?.content || '# No secrets in selection'}
                </pre>
              )}
            </div>

            <div className="p-3 border-t flex justify-end gap-2" style={{ borderColor: 'var(--border-main)', backgroundColor: 'var(--bg-input)' }}>
              <button
                type="button"
                onClick={() => {
                  if (exportPreview?.content) {
                    navigator.clipboard.writeText(exportPreview.content);
                    if (onShowToast) onShowToast('Copied .env content to clipboard');
                  }
                }}
                disabled={!exportPreview?.content}
                className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-200 hover:bg-zinc-800 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy .env</span>
              </button>
              <button
                type="button"
                onClick={downloadEnvFile}
                disabled={!exportPreview || exportPreview.count === 0}
                className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {exportPreview?.filename || '.env'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
