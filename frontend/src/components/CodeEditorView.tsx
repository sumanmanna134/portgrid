import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Check,
  Loader2,
  Download,
  AlertTriangle,
  X,
  FolderGit2,
  RotateCcw,
  Plus,
} from 'lucide-react';
import type { InstalledServiceInstance, ProjectItem } from '../types';

export interface CodeEditorViewProps {
  workspaceId?: string;
  projects?: ProjectItem[];
  services?: InstalledServiceInstance[];
  activeProjectId?: string | null;
  onSelectProject?: (projectId: string) => void;
  onNavigateProjects?: () => void;
  onShowToast?: (msg: string) => void;
  onRefreshServices?: () => Promise<void> | void;
}

export type ManifestFileType = 'compose' | 'k8s' | 'hcl' | 'vault';

interface ManifestFileMeta {
  id: ManifestFileType;
  name: string;
  badge: string;
  badgeType: 'sync' | 'yaml' | 'hcl' | 'locked';
  iconType: 'k8s' | 'docker' | 'hcl' | 'vault';
}

const MANIFEST_FILES: ManifestFileMeta[] = [
  { id: 'compose', name: 'docker-compose.yml', badge: 'Sync', badgeType: 'sync', iconType: 'docker' },
  { id: 'k8s', name: 'k8s-deployment.yaml', badge: 'YAML', badgeType: 'yaml', iconType: 'k8s' },
  { id: 'hcl', name: 'portgrid-topology.hcl', badge: 'HCL', badgeType: 'hcl', iconType: 'hcl' },
  { id: 'vault', name: 'env.vault', badge: 'Locked', badgeType: 'locked', iconType: 'vault' },
];

interface ValidationError {
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export const CodeEditorView: React.FC<CodeEditorViewProps> = ({
  workspaceId = 'personal',
  projects = [],
  services = [],
  activeProjectId,
  onSelectProject,
  onNavigateProjects,
  onShowToast,
  onRefreshServices,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => activeProjectId || projects[0]?.id || '');
  const [selectedFile, setSelectedFile] = useState<ManifestFileType>('compose');
  const [fontSize, setFontSize] = useState<number>(13);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'single' | 'split'>('single');
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isValidating, setIsValidating] = useState<boolean>(false);
  const [validationSuccess, setValidationSuccess] = useState<boolean>(false);
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
  const [isSavingRevision, setIsSavingRevision] = useState<boolean>(false);
  const [isCommitted, setIsCommitted] = useState<boolean>(true);
  const [isDeployingManifest, setIsDeployingManifest] = useState<boolean>(false);
  const [cursorPosition, setCursorPosition] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  const [baselineManifests, setBaselineManifests] = useState<Record<ManifestFileType, string>>({
    compose: '',
    k8s: '',
    hcl: '',
    vault: '',
  });
  const [editedManifests, setEditedManifests] = useState<Record<ManifestFileType, string>>({
    compose: '',
    k8s: '',
    hcl: '',
    vault: '',
  });

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const codePreRef = useRef<HTMLPreElement | null>(null);
  const lineNumbersRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const loadProjectManifests = useCallback(async () => {
    if (!selectedProjectId || !projects.some((p) => p.id === selectedProjectId)) return;
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProjectId)}/manifests?workspaceId=${encodeURIComponent(workspaceId)}`,
      );
      if (res.ok) {
        const data = await res.json();
        setBaselineManifests(data.baseline || { compose: '', k8s: '', hcl: '', vault: '' });
        setEditedManifests(data.saved || data.baseline || { compose: '', k8s: '', hcl: '', vault: '' });
        setIsCommitted(true);
      }
    } catch (err: any) {
      if (onShowToast) onShowToast(`Failed to load manifests: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  }, [selectedProjectId, workspaceId, onShowToast]);

  useEffect(() => {
    loadProjectManifests();
  }, [loadProjectManifests, projectServices.length]);

  const currentCode = editedManifests[selectedFile] || '';
  const lines = useMemo(() => currentCode.split('\n'), [currentCode]);

  const updateCurrentCode = (newCode: string) => {
    setEditedManifests((prev) => ({
      ...prev,
      [selectedFile]: newCode,
    }));
    setIsCommitted(false);
  };

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    if (codePreRef.current) {
      codePreRef.current.scrollTop = target.scrollTop;
      codePreRef.current.scrollLeft = target.scrollLeft;
    }
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = target.scrollTop;
    }
  };

  const handleSelectionChange = () => {
    if (!textareaRef.current) return;
    const pos = textareaRef.current.selectionStart;
    const textBefore = currentCode.substring(0, pos);
    const lineList = textBefore.split('\n');
    const currentLineIdx = lineList.length - 1;
    const currentLine = lineList[currentLineIdx] || '';
    setCursorPosition({ line: currentLineIdx + 1, col: currentLine.length + 1 });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = e.currentTarget.selectionStart;
      const end = e.currentTarget.selectionEnd;
      const val = e.currentTarget.value;
      const updated = val.substring(0, start) + '  ' + val.substring(end);
      updateCurrentCode(updated);
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.setSelectionRange(start + 2, start + 2);
        }
      }, 0);
    }
  };

  const handleValidate = () => {
    setIsValidating(true);
    setValidationErrors([]);

    setTimeout(() => {
      const errors: ValidationError[] = [];
      const codeLines = currentCode.split('\n');

      codeLines.forEach((l, idx) => {
        const lineNum = idx + 1;
        const trimmed = l.trim();

        const portMatch = l.match(/(?:containerPort|port|PORT):\s*"?(\d+)"?/i) || l.match(/- "(?:127\.0\.0\.1:)?(\d+):(\d+)/);
        if (portMatch) {
          const port = Number(portMatch[1]);
          if (port < 1 || port > 65535) {
            errors.push({
              line: lineNum,
              message: `Port ${port} is invalid (must be between 1 and 65535).`,
              severity: 'error',
            });
          }
        }

        if (l.includes(':') && !trimmed.startsWith('#') && !trimmed.startsWith('//') && (selectedFile === 'compose' || selectedFile === 'k8s')) {
          const colonIdx = l.indexOf(':');
          const after = l.substring(colonIdx + 1);
          if (
            after.length > 0 &&
            after[0] !== ' ' &&
            after[0] !== '\n' &&
            after[0] !== '\r' &&
            after[0] !== '/' &&
            !trimmed.startsWith('http') &&
            !trimmed.startsWith('-')
          ) {
            errors.push({
              line: lineNum,
              message: `Syntax notice: Missing whitespace after colon '${l.trim().substring(0, 24)}...'.`,
              severity: 'warning',
            });
          }
        }
      });

      if (selectedFile === 'k8s') {
        if (!currentCode.includes('apiVersion:')) {
          errors.push({ line: 1, message: "Missing required root property 'apiVersion'.", severity: 'error' });
        }
        if (!currentCode.includes('kind:')) {
          errors.push({ line: 1, message: "Missing required root property 'kind'.", severity: 'error' });
        }
      } else if (selectedFile === 'compose') {
        if (!currentCode.includes('services:')) {
          errors.push({ line: 1, message: "Missing required root block 'services:'.", severity: 'error' });
        }
      }

      setIsValidating(false);
      if (errors.length === 0) {
        setValidationSuccess(true);
        setTimeout(() => setValidationSuccess(false), 3500);
        if (onShowToast) {
          onShowToast(`Validated ${MANIFEST_FILES.find((f) => f.id === selectedFile)?.name}: 0 errors.`);
        }
      } else {
        setValidationErrors(errors);
        if (onShowToast) onShowToast(`Validation found ${errors.length} issue(s).`);
      }
    }, 250);
  };

  const handleCommit = async () => {
    if (!selectedProjectId || !activeProject) {
      if (onShowToast) onShowToast('Create and select a project before saving manifests.');
      return;
    }
    setIsSavingRevision(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProjectId)}/manifests/${encodeURIComponent(selectedFile)}?workspaceId=${encodeURIComponent(workspaceId)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: currentCode, workspaceId }),
        },
      );
      if (!res.ok) throw new Error('Failed to save manifest revision');
      setIsCommitted(true);
      if (onShowToast) {
        onShowToast(`Saved ${MANIFEST_FILES.find((f) => f.id === selectedFile)?.name} for project "${selectedProjectId}"`);
      }
    } catch (err: any) {
      if (onShowToast) onShowToast(`Save failed: ${err.message}`);
    } finally {
      setIsSavingRevision(false);
    }
  };

  const handleReset = async () => {
    if (!selectedProjectId || !activeProject) return;
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProjectId)}/manifests/reset?workspaceId=${encodeURIComponent(workspaceId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileType: selectedFile, workspaceId }),
        },
      );
      if (res.ok) {
        const data = await res.json();
        setBaselineManifests(data.baseline);
        setEditedManifests(data.saved);
        setIsCommitted(true);
        if (onShowToast) onShowToast(`Regenerated ${selectedFile} from live services in "${selectedProjectId}"`);
      }
    } catch (err: any) {
      if (onShowToast) onShowToast(`Reset error: ${err.message}`);
    }
  };

  const handleDeployManifest = async () => {
    if (!selectedProjectId || !activeProject) {
      if (onShowToast) onShowToast('Create and select a project before deploying manifests.');
      return;
    }
    if (selectedFile !== 'compose' && selectedFile !== 'k8s') {
      if (onShowToast) onShowToast('Switch to docker-compose.yml or k8s-deployment.yaml to deploy containers.');
      return;
    }

    setIsDeployingManifest(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(selectedProjectId)}/manifests/deploy?workspaceId=${encodeURIComponent(workspaceId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileType: selectedFile,
            content: currentCode,
            workspaceId,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Deployment failed');

      setIsCommitted(true);
      if (onRefreshServices) await onRefreshServices();
      await loadProjectManifests();
      if (onShowToast) onShowToast(data.message || `Manifest deployed under project "${selectedProjectId}"`);
    } catch (err: any) {
      if (onShowToast) onShowToast(`Manifest deploy error: ${err.message}`);
    } finally {
      setIsDeployingManifest(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(currentCode);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
    if (onShowToast) onShowToast('Copied manifest to clipboard');
  };

  const handleDownload = () => {
    const filenameMap: Record<ManifestFileType, string> = {
      k8s: `${selectedProjectId || 'project'}-k8s.yaml`,
      compose: `${selectedProjectId || 'project'}-docker-compose.yml`,
      hcl: `${selectedProjectId || 'project'}.hcl`,
      vault: `${selectedProjectId || 'project'}.env.vault`,
    };
    const filename = filenameMap[selectedFile];
    const blob = new Blob([currentCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    if (onShowToast) onShowToast(`Downloaded ${filename}`);
  };

  const deltaLines = useMemo(() => {
    const baseLines = (baselineManifests[selectedFile] || '').split('\n').length;
    const diff = lines.length - baseLines;
    if (currentCode === baselineManifests[selectedFile]) return '0 uncommitted changes';
    if (diff > 0) return `+${diff} lines modified`;
    if (diff < 0) return `${diff} lines modified`;
    return 'Modified in buffer';
  }, [selectedFile, lines.length, baselineManifests, currentCode]);

  const renderHighlightedLine = (line: string) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      return <span className="token-comment">{line}</span>;
    }
    if (trimmed === '---') {
      return <span className="token-comment">{line}</span>;
    }

    if (selectedFile === 'vault' && line.includes('=')) {
      const eqIdx = line.indexOf('=');
      const key = line.substring(0, eqIdx);
      const val = line.substring(eqIdx + 1);
      return (
        <>
          <span className="token-key">{key}</span>
          <span className="token-punct">=</span>
          <span className={val.includes('vault:') ? 'text-amber-400 font-semibold' : 'token-string'}>{val}</span>
        </>
      );
    }

    if (line.includes(':')) {
      const colonIdx = line.indexOf(':');
      const keyPart = line.substring(0, colonIdx);
      const valPart = line.substring(colonIdx + 1);

      const indentMatch = keyPart.match(/^(\s*)(-\s*)?(.*)$/);
      const indent = indentMatch ? indentMatch[1] : '';
      const bullet = indentMatch && indentMatch[2] ? indentMatch[2] : '';
      const actualKey = indentMatch ? indentMatch[3] : keyPart;

      let renderedVal: React.ReactNode = valPart;
      const vTrim = valPart.trim();

      if (vTrim.length === 0) {
        renderedVal = '';
      } else if (!isNaN(Number(vTrim))) {
        renderedVal = <span className="token-number">{valPart}</span>;
      } else if (['true', 'false', 'yes', 'no'].includes(vTrim.toLowerCase())) {
        renderedVal = <span className="token-keyword">{valPart}</span>;
      } else if (['Namespace', 'Deployment', 'Service', 'ClusterIP', 'IfNotPresent', 'Always', 'Never', 'strict'].includes(vTrim)) {
        renderedVal = <span className="token-keyword">{valPart}</span>;
      } else {
        renderedVal = <span className="token-string">{valPart}</span>;
      }

      return (
        <>
          {indent}
          {bullet && <span className="token-punct">{bullet}</span>}
          <span className="token-key">{actualKey}</span>
          <span className="token-punct">:</span>
          {renderedVal}
        </>
      );
    }

    if (line.includes('resource ') || line.includes('provider ') || line.includes('terraform ')) {
      const parts = line.split(/("(?:[^"\\]|\\.)*")/g);
      return (
        <>
          {parts.map((p, pIdx) => {
            if (p.startsWith('"')) {
              return (
                <span key={pIdx} className="token-string">
                  {p}
                </span>
              );
            }
            if (['resource', 'provider', 'terraform'].some((k) => p.includes(k))) {
              return (
                <span key={pIdx} className="token-keyword">
                  {p}
                </span>
              );
            }
            return (
              <span key={pIdx} className="token-punct">
                {p}
              </span>
            );
          })}
        </>
      );
    }

    return <span>{line}</span>;
  };

  const renderFileIcon = (type: 'k8s' | 'docker' | 'hcl' | 'vault', size = 'w-4 h-4') => {
    switch (type) {
      case 'k8s':
        return (
          <svg className={`${size} text-emerald-400 shrink-0`} fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2L2 7v10l10 5 10-5V7L12 2zm0 2.236L19.467 8 12 11.764 4.533 8 12 4.236zM4 9.472l7 3.5v7.292l-7-3.5V9.472zm9 10.792v-7.292l7-3.5v7.292l-7 3.5z" />
          </svg>
        );
      case 'docker':
        return (
          <svg className={`${size} text-blue-400 shrink-0`} fill="currentColor" viewBox="0 0 24 24">
            <path d="M4.5 11h2V9h-2v2zm3 0h2V9h-2v2zm3 0h2V9h-2v2zm-6-3h2V6h-2v2zm3 0h2V6h-2v2zm3 0h2V6h-2v2zm3 3h2V9h-2v2zm3 0h2V9h-2v2zm2.8 1.5C21.7 10 20.3 9.4 19 9.3c-.2-1.7-1.4-2.8-2.6-3.2l-.7.6c.9 1 1 2.3.9 3-1.2.1-2.4.6-3.1 1.3H1.5C.7 11 0 11.7 0 12.5 0 16 3 19 8.5 19c6 0 10.5-3.3 12.5-6.5h1.2c.4 0 .8-.2 1-.5l.8-1.5-.7-.5z" />
          </svg>
        );
      case 'hcl':
        return (
          <svg className={`${size} text-purple-400 shrink-0`} fill="currentColor" viewBox="0 0 24 24">
            <path d="M1.5 4.5l6.5 3.75v7.5l-6.5-3.75v-7.5zm7.5 4.33l6.5-3.75 6.5 3.75-6.5 3.75-6.5-3.75zm7.5 4.92l6.5-3.75v7.5l-6.5 3.75v-7.5z" />
          </svg>
        );
      case 'vault':
        return (
          <svg className={`${size} text-amber-400 shrink-0`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        );
    }
  };

  if (projects.length === 0) {
    return (
      <div className="flex-1 w-full flex flex-col items-center justify-center bg-[#0c0e12] text-slate-200 p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <FolderGit2 className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-white">No Projects Created Yet</h2>
        <p className="text-xs text-slate-400 max-w-md">
          Code &amp; Infrastructure Synthesis synthesizes Docker Compose, Kubernetes, Terraform HCL, and Vault specs specifically for each project. Create a project first to synthesize or edit manifests.
        </p>
        {onNavigateProjects && (
          <button
            onClick={onNavigateProjects}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Project</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 w-full flex flex-col bg-[#0c0e12] text-slate-200 antialiased selection:bg-emerald-500/20 selection:text-emerald-300 font-sans overflow-hidden">
      {/* 1. MAIN HEADER */}
      <header className="w-full border-b border-[#1f2430] bg-[#11141b]/95 backdrop-blur-md sticky top-0 z-40 px-6 py-3.5 transition-colors shrink-0">
        <div className="max-w-[1780px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.15)]">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" strokeLinecap="round" strokeLinejoin="round" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" x2="8" y1="13" y2="13" />
                <line x1="16" x2="8" y1="17" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
            </div>
            <h1 className="text-lg font-semibold tracking-tight text-white flex items-center gap-2.5">
              Code &amp; Infrastructure Synthesis
            </h1>

            {/* Project Selector */}
            <div className="flex items-center gap-2 bg-[#161b26] border border-[#273042] rounded-lg px-2.5 py-1.5">
              <FolderGit2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <select
                value={selectedProjectId}
                onChange={(e) => {
                  setSelectedProjectId(e.target.value);
                  if (onSelectProject) onSelectProject(e.target.value);
                }}
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="bg-zinc-900 text-white">
                    {p.name} ({p.servicesCount ?? 0} services)
                  </option>
                ))}
              </select>
            </div>

            <span className="text-xs font-mono px-2 py-0.5 rounded-full font-semibold bg-emerald-950/60 text-emerald-400 border border-emerald-800">
              Project Sync
            </span>
          </div>

          {/* Header Action Controls */}
          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg text-slate-300 hover:text-white bg-[#1a1f2c] hover:bg-[#22293a] border border-[#273042] transition-all cursor-pointer"
              title="Regenerate manifest from active services in this project"
              type="button"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
              <span>Resync Project</span>
            </button>

            <button
              onClick={handleValidate}
              disabled={isValidating}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer ${
                validationSuccess
                  ? 'text-emerald-300 bg-emerald-900/60 border border-emerald-400'
                  : validationErrors.length > 0
                  ? 'text-amber-400 bg-amber-950/40 border border-amber-500/40'
                  : 'text-emerald-400 bg-emerald-950/40 hover:bg-emerald-900/40 border border-emerald-500/40'
              }`}
              type="button"
            >
              {isValidating ? (
                <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
              ) : validationSuccess ? (
                <Check className="w-4 h-4 text-emerald-300" />
              ) : validationErrors.length > 0 ? (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              ) : (
                <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              <span>{validationSuccess ? 'Verified' : validationErrors.length > 0 ? 'Issues Found' : 'Validate'}</span>
            </button>

            {onNavigateProjects && (
              <button
                onClick={onNavigateProjects}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg text-slate-950 bg-emerald-400 hover:bg-emerald-300 active:bg-emerald-500 transition-all shadow-[0_0_16px_rgba(52,211,153,0.3)] focus:outline-none focus:ring-2 focus:ring-emerald-400/50 cursor-pointer"
                type="button"
              >
                <span>Back to Project</span>
                <svg className="w-3.5 h-3.5 stroke-[2.5]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path d="M14 5l7 7m0 0l-7 7m7-7H3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. SUBHEADER NAVIGATION TABS & SEARCH */}
      <nav className="w-full bg-[#0e1117] border-b border-[#1f2430] px-6 shrink-0">
        <div className="max-w-[1780px] mx-auto flex items-center justify-between overflow-x-auto">
          <div className="flex items-center gap-1 -mb-[1px]">
            {MANIFEST_FILES.map((f) => {
              const isActive = selectedFile === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setSelectedFile(f.id)}
                  className={`group flex items-center gap-2.5 px-4 py-2.5 text-xs font-mono border-b-2 transition-colors cursor-pointer rounded-t-md ${
                    isActive
                      ? 'border-emerald-400 bg-[#12161f] text-emerald-300'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#151922]'
                  }`}
                >
                  {renderFileIcon(f.iconType, 'w-3.5 h-3.5')}
                  <span className={`font-medium ${isActive ? 'text-slate-100' : 'text-slate-400 group-hover:text-slate-200'}`}>
                    {f.name}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:flex items-center gap-3 py-2 text-xs text-slate-400">
            <div className="relative flex items-center">
              <input
                ref={searchInputRef}
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter parameters (/)..."
                className="bg-[#141822] text-xs text-slate-200 placeholder-slate-500 rounded-md border border-[#232938] px-2.5 py-1 pl-7 w-48 focus:w-60 focus:outline-none focus:border-emerald-500/50 transition-all font-mono"
              />
              <svg className="w-3.5 h-3.5 text-slate-500 absolute left-2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
            </div>

            <div className="flex items-center border border-[#232938] rounded-md overflow-hidden bg-[#141822]">
              <button
                onClick={() => setViewMode('single')}
                className={`px-2 py-1 border-r border-[#232938] transition-colors cursor-pointer ${
                  viewMode === 'single' ? 'bg-[#1e2433] text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Single View"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <rect height="18" rx="2" ry="2" width="18" x="3" y="3" />
                </svg>
              </button>
              <button
                onClick={() => setViewMode('split')}
                className={`px-2 py-1 transition-colors cursor-pointer ${
                  viewMode === 'split' ? 'bg-[#1e2433] text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Split Diff View"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <rect height="18" rx="2" ry="2" width="18" x="3" y="3" />
                  <line x1="12" x2="12" y1="3" y2="21" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* 3. BREADCRUMBS BAR */}
      <div className="w-full bg-[#0d1017] border-b border-[#1a202d] px-6 py-1.5 text-xs text-slate-400 font-mono flex items-center justify-between select-none shrink-0">
        <div className="max-w-[1780px] w-full mx-auto flex items-center gap-1.5 text-xs">
          <span className="text-slate-500">portgrid</span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-500">projects</span>
          <span className="text-slate-600">/</span>
          <span className="text-emerald-400 font-semibold">{selectedProjectId}</span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-300 font-medium flex items-center gap-1">
            {renderFileIcon(
              MANIFEST_FILES.find((f) => f.id === selectedFile)?.iconType || 'docker',
              'w-3 h-3',
            )}
            {MANIFEST_FILES.find((f) => f.id === selectedFile)?.name}
          </span>
        </div>
      </div>

      {/* Validation Banner if errors found */}
      {validationErrors.length > 0 && (
        <div className="bg-amber-950/40 border-b border-amber-500/30 px-6 py-2 flex items-center justify-between text-xs text-amber-300 shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Validation Issue:</strong> {validationErrors[0].message} (Line {validationErrors[0].line})
            </span>
          </div>
          <button
            onClick={() => setValidationErrors([])}
            className="p-1 hover:text-white rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4. MAIN WORKSPACE */}
      <main className="flex-1 w-full max-w-[1780px] mx-auto flex overflow-hidden px-4 md:px-6 py-4 gap-4 min-h-0">
        {/* Mini Explorer Sidebar */}
        <aside className="hidden xl:flex flex-col w-60 bg-[#10131b] border border-[#1f2430] rounded-xl overflow-hidden shrink-0">
          <div className="p-3 border-b border-[#1f2430] flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider truncate">
              {activeProject?.name || selectedProjectId}
            </span>
            <span className="text-xs font-mono bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">4 Files</span>
          </div>

          <div className="p-2 space-y-0.5 text-xs font-mono">
            <div className="flex items-center justify-between px-2 py-1.5 text-slate-300 select-none rounded">
              <div className="flex items-center gap-1.5 truncate">
                <FolderGit2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-medium text-slate-200 text-xs truncate">{selectedProjectId}</span>
              </div>
              <span className="text-xs text-slate-500 font-mono">4</span>
            </div>

            <div className="ml-3 pl-2.5 border-l border-slate-800 space-y-0.5">
              {MANIFEST_FILES.map((f) => {
                const isActive = selectedFile === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setSelectedFile(f.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg font-medium group transition-colors text-left cursor-pointer ${
                      isActive
                        ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                        : 'text-slate-400 hover:bg-[#161a24] hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      {renderFileIcon(f.iconType, 'w-4 h-4 shrink-0')}
                      <span className={`truncate text-xs font-mono ${isActive ? 'text-slate-100' : 'text-slate-300 group-hover:text-white'}`}>
                        {f.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-1">
                      <span className="text-xs text-slate-500 font-sans group-hover:text-slate-400">
                        {f.badge}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Project Summary Pill */}
          <div className="mt-auto m-3 p-3 bg-[#131722] border border-[#212737] rounded-lg">
            <div className="flex items-center justify-between mb-2 pb-1 border-b border-[#1f2430]">
              <span className="text-xs font-semibold text-slate-300">Target Project</span>
              <span className="text-xs px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono font-medium">
                {activeProject?.environment || 'development'}
              </span>
            </div>
            <div className="text-xs text-slate-400 space-y-1.5 font-mono">
              <div className="flex items-center justify-between">
                <span>Docker Group</span>
                <span className="text-slate-200 text-xs bg-[#1a202d] px-1.5 py-0.5 rounded truncate max-w-[110px]">
                  {selectedProjectId}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Services</span>
                <span className="text-slate-200 text-xs bg-[#1a202d] px-1.5 py-0.5 rounded">
                  {projectServices.length} Deployed
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Binding</span>
                <span className="text-emerald-400 text-xs bg-emerald-950/60 border border-emerald-500/30 px-1.5 py-0.5 rounded font-semibold">
                  127.0.0.1
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Center/Main Code Editor Card */}
        <section className="flex-1 flex flex-col bg-[#0f1219] border border-[#1f2430] rounded-xl overflow-hidden shadow-2xl relative min-w-0">
          {/* Editor Action Bar */}
          <div className="px-5 py-2.5 bg-[#131722] border-b border-[#1f2430] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-0.5 text-xs font-mono font-bold tracking-wide text-emerald-300 bg-emerald-950/80 border border-emerald-500/30 rounded flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {selectedFile.toUpperCase()}
              </span>
              <span className="text-xs text-slate-400 font-mono flex items-center gap-1.5">
                <span className="text-slate-300 font-medium">{lines.length} lines</span>
                <span className="text-slate-600">•</span>
                <span>{projectServices.length} services</span>
                <span className="text-slate-600">•</span>
                <span>Ln {cursorPosition.line}, Col {cursorPosition.col}</span>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center bg-[#1a1f2c] border border-[#273042] rounded-md px-1.5 py-1 text-xs font-mono text-slate-300 gap-1.5 select-none">
                <span className="flex items-center text-slate-400 text-xs font-sans font-semibold px-1">Aa</span>
                <button
                  onClick={() => setFontSize((prev) => Math.max(12, prev - 1))}
                  className="w-4 h-4 flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-[#22293a] transition-colors focus:outline-none cursor-pointer"
                  title="Decrease font size"
                  type="button"
                >
                  <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <line x1="5" x2="19" y1="12" y2="12" />
                  </svg>
                </button>
                <span className="text-xs font-medium text-emerald-300 px-0.5">{fontSize}px</span>
                <button
                  onClick={() => setFontSize((prev) => Math.min(18, prev + 1))}
                  className="w-4 h-4 flex items-center justify-center rounded text-slate-400 hover:text-white hover:bg-[#22293a] transition-colors focus:outline-none cursor-pointer"
                  title="Increase font size"
                  type="button"
                >
                  <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <line x1="12" x2="12" y1="5" y2="19" />
                    <line x1="5" x2="19" y1="12" y2="12" />
                  </svg>
                </button>
              </div>

              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#1a1f2c] hover:bg-[#22293a] border border-[#273042] rounded-md transition-colors cursor-pointer"
                type="button"
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Copied!</span>
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <rect height="13" rx="2" ry="2" width="13" x="9" y="9" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                    <span>Copy</span>
                  </>
                )}
              </button>

              <button
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 bg-[#1a1f2c] hover:bg-[#22293a] border border-[#273042] rounded-md transition-colors cursor-pointer"
                title="Download Manifest"
                type="button"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>

              <button
                onClick={() => setViewMode((prev) => (prev === 'single' ? 'split' : 'single'))}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#273042] rounded-md transition-colors cursor-pointer ${
                  viewMode === 'split' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'text-slate-400 hover:text-slate-200 bg-[#1a1f2c] hover:bg-[#22293a]'
                }`}
                type="button"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
                </svg>
                <span>Diff</span>
              </button>
            </div>
          </div>

          {/* Editor Content */}
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Synthesizing manifests for {selectedProjectId}...</span>
            </div>
          ) : (
            <div
              className="flex-1 flex overflow-hidden relative leading-relaxed bg-[#0b0e14] font-mono-code"
              style={{ fontSize: `${fontSize}px` }}
            >
              {/* Line Numbers Column */}
              <div
                ref={lineNumbersRef}
                className="py-4 select-none bg-[#0e1118] border-r border-[#1a202d] text-xs font-mono shrink-0 flex flex-col space-y-0 relative text-slate-600 overflow-hidden w-14"
              >
                {lines.map((_, i) => {
                  const lineNum = i + 1;
                  const isCursor = lineNum === cursorPosition.line;
                  return (
                    <div
                      key={lineNum}
                      className={`flex items-center pl-2 pr-2.5 justify-end gap-1.5 ${
                        isCursor ? 'bg-emerald-500/10' : ''
                      }`}
                      style={{ height: `${fontSize * 1.55}px` }}
                    >
                      <span className={`text-xs ${isCursor ? 'text-emerald-300 font-semibold' : ''}`}>
                        {lineNum}
                      </span>
                      <span className={`w-1 h-3.5 ${isCursor ? 'bg-emerald-400 rounded-full' : ''}`} />
                    </div>
                  );
                })}
              </div>

              {viewMode === 'split' ? (
                <div className="flex-1 flex overflow-auto text-slate-200">
                  <div className="w-1/2 p-4 border-r border-[#1f2430] bg-[#0c0f16] overflow-auto">
                    <div className="text-xs font-mono text-slate-400 mb-2 pb-1 border-b border-[#1f2430] flex items-center justify-between">
                      <span>Live Project Baseline</span>
                      <span className="text-slate-500">synthesized</span>
                    </div>
                    <pre className="text-xs whitespace-pre leading-relaxed text-slate-400">
                      {baselineManifests[selectedFile]}
                    </pre>
                  </div>
                  <div className="w-1/2 p-4 bg-[#0a0d13] overflow-auto">
                    <div className="text-xs font-mono text-emerald-400 mb-2 pb-1 border-b border-[#1f2430] flex items-center justify-between">
                      <span>Edited Project Buffer</span>
                      <span className="text-emerald-400/80 font-bold">{deltaLines}</span>
                    </div>
                    <pre className="text-xs whitespace-pre leading-relaxed text-slate-100">
                      {currentCode}
                    </pre>
                  </div>
                </div>
              ) : (
                <div className="flex-1 relative overflow-hidden flex min-w-0">
                  <textarea
                    ref={textareaRef}
                    value={currentCode}
                    onChange={(e) => updateCurrentCode(e.target.value)}
                    onSelect={handleSelectionChange}
                    onKeyUp={handleSelectionChange}
                    onClick={handleSelectionChange}
                    onScroll={handleScroll}
                    onKeyDown={handleKeyDown}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    style={{
                      fontSize: `${fontSize}px`,
                      lineHeight: `${fontSize * 1.55}px`,
                    }}
                    className="absolute inset-0 w-full h-full py-4 px-5 resize-none bg-transparent text-transparent caret-emerald-400 font-mono-code focus:outline-none whitespace-pre z-10 leading-relaxed overflow-auto"
                  />

                  <pre
                    ref={codePreRef}
                    style={{
                      fontSize: `${fontSize}px`,
                      lineHeight: `${fontSize * 1.55}px`,
                    }}
                    className="absolute inset-0 w-full h-full py-4 px-5 pointer-events-none font-mono-code whitespace-pre z-0 leading-relaxed text-slate-200 overflow-hidden"
                  >
                    {lines.map((line, idx) => {
                      const lineNum = idx + 1;
                      const matchesFilter = filterQuery && line.toLowerCase().includes(filterQuery.toLowerCase());
                      const isCursor = lineNum === cursorPosition.line;
                      return (
                        <div
                          key={idx}
                          style={{ height: `${fontSize * 1.55}px` }}
                          className={`relative ${
                            matchesFilter ? 'active-line-highlight' : isCursor ? 'bg-emerald-500/[0.04]' : ''
                          }`}
                        >
                          {renderHighlightedLine(line)}
                        </div>
                      );
                    })}
                  </pre>
                </div>
              )}

              {/* Minimap Gutter */}
              <div className="hidden 2xl:flex w-28 bg-[#0a0c10]/80 border-l border-[#191d28] p-2 flex-col gap-1 select-none opacity-60 relative shrink-0 overflow-hidden">
                <div
                  style={{
                    top: `${Math.min((cursorPosition.line / Math.max(lines.length, 1)) * 100, 75)}%`,
                  }}
                  className="absolute left-1 right-1 h-16 bg-emerald-500/10 border border-emerald-500/30 rounded pointer-events-none transition-all duration-100"
                />
                {lines.slice(0, 48).map((l, lIdx) => {
                  const trimmed = l.trim();
                  let barColor = 'bg-slate-600';
                  if (trimmed.startsWith('#') || trimmed.startsWith('//')) barColor = 'bg-slate-700';
                  else if (trimmed.includes('image:')) barColor = 'bg-yellow-400';
                  else if (trimmed.includes('kind:') || trimmed.includes('services:')) barColor = 'bg-emerald-400';
                  else if (trimmed.includes('ports:') || trimmed.includes('name:')) barColor = 'bg-blue-400';
                  const widthClass = trimmed.length > 30 ? 'w-20' : trimmed.length > 15 ? 'w-14' : 'w-8';

                  return (
                    <div
                      key={lIdx}
                      onClick={() => {
                        if (textareaRef.current) {
                          const targetChar = lines.slice(0, lIdx).join('\n').length;
                          textareaRef.current.focus();
                          textareaRef.current.setSelectionRange(targetChar, targetChar);
                        }
                      }}
                      className={`h-1 ${barColor} rounded ${widthClass} cursor-pointer hover:opacity-100 transition-opacity`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* 5. BOTTOM STATUS BAR */}
      <footer className="w-full bg-[#0d1017] border-t border-[#1f2430] px-6 py-2.5 mt-auto shrink-0 select-none">
        <div className="max-w-[1780px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center flex-wrap gap-4 text-slate-400">
            <div className="flex items-center gap-1.5 text-slate-300">
              <FolderGit2 className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-white">{selectedProjectId}</span>
              <span className="text-xs px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-sans">
                {activeProject?.environment || 'development'}
              </span>
            </div>
            <span className="text-slate-700">•</span>
            <span className="text-emerald-400 font-medium">
              {isCommitted ? 'Saved to SQLite' : deltaLines}
            </span>
            <span className="text-slate-700">•</span>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
              </span>
              <span className="text-slate-300">
                Docker Group: <strong className="text-emerald-400 font-normal">{selectedProjectId}</strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleCommit}
              disabled={isSavingRevision}
              className="px-3 py-1.5 rounded-lg border border-[#273042] text-slate-300 hover:text-white bg-[#151924] hover:bg-[#1e2333] transition-colors text-xs font-sans font-medium cursor-pointer disabled:opacity-50"
              type="button"
            >
              {isSavingRevision ? 'Saving...' : 'Save Revision'}
            </button>
            <button
              onClick={handleDeployManifest}
              disabled={isDeployingManifest}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-slate-950 font-semibold bg-emerald-400 hover:bg-emerald-300 active:bg-emerald-500 transition-all text-xs font-sans shadow-[0_0_12px_rgba(52,211,153,0.35)] cursor-pointer disabled:opacity-60"
              type="button"
            >
              {isDeployingManifest ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Deploying to {selectedProjectId}...</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                    <path d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  <span>Deploy Manifest</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
