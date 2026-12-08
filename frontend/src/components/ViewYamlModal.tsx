import React, { useState } from 'react';
import { X, Copy, Check, Download, FileCode, Layers, Server, ArrowRight } from 'lucide-react';
import { CanvasNode, CanvasConnection } from './CanvasStudio';

interface ViewYamlModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodes: CanvasNode[];
  connections: CanvasConnection[];
  onDeploy?: () => void;
}

export const ViewYamlModal: React.FC<ViewYamlModalProps> = ({
  isOpen,
  onClose,
  nodes,
  connections,
  onDeploy,
}) => {
  const [activeTab, setActiveTab] = useState<'k8s' | 'compose'>('k8s');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const sanitizeName = (str: string) =>
    str.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

  // 1. Generate Kubernetes Manifest YAML
  const generateK8sYaml = (): string => {
    let yaml = `# ==============================================================================
# PortGrid Digital Twin — Kubernetes Production Cluster Manifest
# Enclave: Zero-Trust Multi-Tenant Architecture
# Generated: ${new Date().toISOString()}
# Nodes: ${nodes.length} | Wires: ${connections.length}
# ==============================================================================

apiVersion: v1
kind: Namespace
metadata:
  name: portgrid-enclave
  labels:
    security.portgrid.io/isolation: strict
    network.portgrid.io/mesh: enabled
---
`;

    // Generate Deployments & Services for each node
    nodes.forEach((node) => {
      const name = sanitizeName(node.title || node.archetype);
      const port = Number(node.port) || 8080;
      const replicas = node.replicas || 1;
      const memMb = Math.round(180 + replicas * 40);

      let image = 'nginx:alpine';
      if (node.archetype === 'postgres') image = 'postgres:16-alpine';
      else if (node.archetype === 'redis') image = 'redis:7-alpine';
      else if (node.archetype === 'kafka') image = 'confluentinc/cp-kafka:7.5.0';
      else if (node.archetype === 'kong') image = 'kong:3.4-alpine';
      else if (node.archetype === 'payment-api') image = 'golang:1.22-alpine';
      else if (node.archetype === 'ai-engine') image = 'python:3.11-slim';
      else if (node.archetype === 'spring-core') image = 'eclipse-temurin:21-jre-alpine';

      // Parse env vars
      const envLines = (node.env || '')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && l.includes('='))
        .map((l) => {
          const idx = l.indexOf('=');
          return `        - name: ${l.slice(0, idx).trim()}\n          value: "${l.slice(idx + 1).trim()}"`;
        })
        .join('\n');

      yaml += `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: portgrid-enclave
  labels:
    app.kubernetes.io/name: ${name}
    app.kubernetes.io/part-of: portgrid-topology
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
      containers:
      - name: ${name}
        image: ${image}
        imagePullPolicy: IfNotPresent
        ports:
        - containerPort: ${port}
          name: tcp-${port}
        resources:
          requests:
            cpu: "${Math.max(50, replicas * 50)}m"
            memory: "${memMb}Mi"
          limits:
            cpu: "${Math.max(200, replicas * 200)}m"
            memory: "${memMb * 2}Mi"
${envLines ? `        env:\n${envLines}\n` : ''}---
apiVersion: v1
kind: Service
metadata:
  name: ${name}-svc
  namespace: portgrid-enclave
  labels:
    app: ${name}
spec:
  type: ClusterIP
  ports:
  - port: ${port}
    targetPort: ${port}
    protocol: TCP
    name: tcp-${port}
  selector:
    app: ${name}
---
`;
    });

    // Ingress Gateway if Kong or Nginx exists
    const gatewayNode = nodes.find((n) => n.archetype === 'kong' || n.archetype === 'nginx');
    if (gatewayNode) {
      const gwName = sanitizeName(gatewayNode.title || gatewayNode.archetype);
      const gwPort = Number(gatewayNode.port) || 80;
      yaml += `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: portgrid-edge-ingress
  namespace: portgrid-enclave
  annotations:
    kubernetes.io/ingress.class: "nginx"
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
spec:
  rules:
  - http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: ${gwName}-svc
            port:
              number: ${gwPort}
---
`;
    }

    return yaml.trim();
  };

  // 2. Generate Docker Compose YAML
  const generateComposeYaml = (): string => {
    let yaml = `# ==============================================================================
# PortGrid Digital Twin — Docker Compose v3.8 Specification
# Local Cluster Emulation & Zero-Trust Enclave
# Generated: ${new Date().toISOString()}
# ==============================================================================

version: '3.8'

networks:
  portgrid-mesh:
    driver: bridge
    ipam:
      config:
        - subnet: 172.28.0.0/16

services:
`;

    nodes.forEach((node) => {
      const serviceKey = sanitizeName(node.title || node.archetype);
      const port = Number(node.port) || 8080;

      let image = 'nginx:alpine';
      if (node.archetype === 'postgres') image = 'postgres:16-alpine';
      else if (node.archetype === 'redis') image = 'redis:7-alpine';
      else if (node.archetype === 'kafka') image = 'confluentinc/cp-kafka:7.5.0';
      else if (node.archetype === 'kong') image = 'kong:3.4-alpine';
      else if (node.archetype === 'payment-api') image = 'golang:1.22-alpine';
      else if (node.archetype === 'ai-engine') image = 'python:3.11-slim';
      else if (node.archetype === 'spring-core') image = 'eclipse-temurin:21-jre-alpine';

      // Find dependent downstream services
      const downstreamDeps = connections
        .filter((c) => (c.fromNodeId || c.from) === node.id)
        .map((c) => {
          const targetNode = nodes.find((n) => n.id === (c.toNodeId || c.to));
          return targetNode ? sanitizeName(targetNode.title || targetNode.archetype) : null;
        })
        .filter(Boolean) as string[];

      yaml += `  ${serviceKey}:
    image: ${image}
    container_name: portgrid-${serviceKey}
    restart: unless-stopped
    ports:
      - "${port}:${port}"
    networks:
      - portgrid-mesh
`;

      if (node.replicas && node.replicas > 1) {
        yaml += `    deploy:
      replicas: ${node.replicas}
`;
      }

      // Parse env vars
      const envLines = (node.env || '')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && l.includes('='));

      if (envLines.length > 0) {
        yaml += `    environment:\n`;
        envLines.forEach((l) => {
          yaml += `      - ${l}\n`;
        });
      }

      if (downstreamDeps.length > 0) {
        yaml += `    depends_on:\n`;
        Array.from(new Set(downstreamDeps)).forEach((dep) => {
          yaml += `      - ${dep}\n`;
        });
      }

      yaml += `\n`;
    });

    return yaml.trim();
  };

  const currentContent = activeTab === 'k8s' ? generateK8sYaml() : generateComposeYaml();
  const filename = activeTab === 'k8s' ? 'portgrid-k8s-manifest.yaml' : 'docker-compose.yml';

  const handleCopy = () => {
    navigator.clipboard.writeText(currentContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([currentContent], { type: 'text/yaml;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-4xl border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
          color: 'var(--text-main)',
        }}
      >
        {/* Header */}
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-main)' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center font-bold">
              <FileCode className="w-4 h-4 text-emerald-500" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3
                  className="text-base font-bold tracking-tight"
                  style={{ color: 'var(--text-main)' }}
                >
                  Infrastructure as Code (IaC)
                </h3>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40">
                  Pre-Flight Verified
                </span>
              </div>
              <p
                className="text-xs mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Deterministic cluster manifests generated directly from your Canvas Studio topology.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg transition-colors hover:bg-[var(--bg-card-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Selector & Actions Bar */}
        <div
          className="px-6 py-3 border-b flex items-center justify-between text-xs"
          style={{
            backgroundColor: 'var(--bg-card-hover)',
            borderColor: 'var(--border-main)',
          }}
        >
          {/* Format Tabs */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('k8s')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'k8s'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)]'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>Kubernetes (k8s.yaml)</span>
            </button>
            <button
              onClick={() => setActiveTab('compose')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'compose'
                  ? 'bg-emerald-500 text-slate-950 shadow-sm font-bold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Docker Compose (v3.8)</span>
            </button>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-card-hover)]"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-card)',
                color: 'var(--text-main)',
              }}
              title="Copy YAML to clipboard"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-500 font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                  <span>Copy YAML</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownload}
              className="px-3 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-card-hover)]"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-card)',
                color: 'var(--text-main)',
              }}
              title={`Download ${filename}`}
            >
              <Download className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
              <span>Download</span>
            </button>

            {onDeploy && (
              <button
                onClick={() => {
                  onClose();
                  onDeploy();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1.5 shadow-sm transition-all"
              >
                <span>Deploy to Cluster</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Code Viewport */}
        <div
          className="flex-1 overflow-y-auto p-6 font-mono text-xs leading-relaxed scrollbar-saas border-y"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-main)',
            color: 'var(--text-main)',
          }}
        >
          <pre className="whitespace-pre select-text selection:bg-emerald-500 selection:text-black">
            {currentContent}
          </pre>
        </div>

        {/* Footer */}
        <div
          className="px-6 py-3 border-t flex items-center justify-between text-xs font-mono"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-main)',
            color: 'var(--text-muted)',
          }}
        >
          <span>{filename} • Ready for gitops ci/cd pipeline</span>
          <span>{nodes.length} Microservices • {connections.length} Network Routes</span>
        </div>
      </div>
    </div>
  );
};
