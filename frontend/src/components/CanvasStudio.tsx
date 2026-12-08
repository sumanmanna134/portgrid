import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MousePointer,
  Hand,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  Plus,
  Trash2,
  Edit2,
  Layers,
  Zap,
  Play,
  Pause,
  ArrowRight,
  Database,
  Cpu,
  Server,
  Shield,
  Activity,
  Box,
  Flame,
  Radio,
  PanelRightClose,
  PanelRightOpen,
  Search,
  CheckCircle2,
  RefreshCw,
  Grid,
  Hash,
  Square,
  Circle,
  Type,
  PenTool,
  BookmarkPlus,
  MoreVertical,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  Upload,
  ChevronUp,
  XCircle,
  HelpCircle,
  Check,
  Sliders,
  Gauge,
  X,
  AlertTriangle,
  Terminal,
  TrendingUp,
  GitCommit,
  HardDrive,
  Users,
  FileCode,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  List,
  GripHorizontal,
} from 'lucide-react';
import { QuickConfigModal } from './QuickConfigModal';
import { ViewYamlModal } from './ViewYamlModal';
import { CreateComponentModal, CustomComponentDefinition } from './CreateComponentModal';
import { CreateChaosModal, CustomChaosDefinition } from './CreateChaosModal';
import { SaveTemplateModal, CanvasShape, SystemDesignTemplate } from './SaveTemplateModal';
import { OFFICIAL_SYSTEM_TEMPLATES } from '../constants/defaultTemplates';
import { CanvasBottomMetricsPanel } from './CanvasBottomMetricsPanel';
import { usePortGridEvents } from '../hooks/usePortGridEvents';

export type { CanvasShape, SystemDesignTemplate };

export interface CanvasNode {
  id: string;
  archetype:
    | 'kong'
    | 'nginx'
    | 'envoy'
    | 'traefik'
    | 'payment-api'
    | 'ai-engine'
    | 'spring-core'
    | 'graphql-api'
    | 'rust-worker'
    | 'redis'
    | 'memcached'
    | 'dragonfly'
    | 'postgres'
    | 'mongodb'
    | 'clickhouse'
    | 'qdrant'
    | 'minio'
    | 'kafka'
    | 'rabbitmq'
    | 'nats'
    | string;
  title: string;
  port: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rps: number;
  latency: number;
  replicas: number;
  env: string;
  status?: 'running' | 'crashed' | 'throttled' | 'draft';
  isDeployed?: boolean;
}

export interface CanvasConnection {
  id?: string;
  from?: string;
  to?: string;
  fromNodeId?: string;
  toNodeId?: string;
  wireColor?: string;
  wireType?: string;
  status?: 'normal' | 'congested' | 'chaos';
  active?: boolean;
}

interface CanvasStudioProps {
  nodes: CanvasNode[];
  setNodes?: React.Dispatch<React.SetStateAction<CanvasNode[]>>;
  onNodesChange?: (nodes: CanvasNode[]) => void;
  connections: CanvasConnection[];
  setConnections?: React.Dispatch<React.SetStateAction<CanvasConnection[]>>;
  onConnectionsChange?: (connections: CanvasConnection[]) => void;
  onDeployTopology?: () => void;
  isDeploying?: boolean;
  onLoadBlueprint?: (type: 'fintech' | 'ai' | 'enterprise') => void;
  onNavigateToServices?: () => void;
  workspaceId?: string;
}

// ARCHITECTURAL GRAPH VALIDATION (GRAPHIFY RULES)
export type ArchetypeTier = 'gateway' | 'compute' | 'database' | 'cache' | 'message_bus';

export const getArchetypeTier = (archetype: string): ArchetypeTier => {
  const a = archetype.toLowerCase();
  if (['kong', 'nginx', 'envoy', 'traefik'].includes(a)) return 'gateway';
  if (['postgres', 'postgresql', 'clickhouse', 'mongodb', 'qdrant', 'minio'].includes(a)) return 'database';
  if (['redis', 'memcached', 'dragonfly'].includes(a)) return 'cache';
  if (['kafka', 'rabbitmq', 'nats'].includes(a)) return 'message_bus';
  return 'compute'; // payment-api, ai-engine, spring-core, graphql-api, rust-worker, custom
};

export interface ConnectionValidationResult {
  valid: boolean;
  reason: string;
  wireColor: string;
  wireType: string;
}

export const validateConnection = (
  fromArchetype: string,
  toArchetype: string
): ConnectionValidationResult => {
  const fromTier = getArchetypeTier(fromArchetype);
  const toTier = getArchetypeTier(toArchetype);

  // Rule 1: Passive Storage (Database / Cache) cannot initiate outbound connections
  if (fromTier === 'database' || fromTier === 'cache') {
    return {
      valid: false,
      reason: `Security rule: Databases & Caches are passive stores and cannot initiate outbound requests to ${toArchetype}.`,
      wireColor: '#f43f5e',
      wireType: 'invalid',
    };
  }

  // Rule 2: Gateways cannot connect directly to databases (Tier bypass violation)
  if (fromTier === 'gateway' && toTier === 'database') {
    return {
      valid: false,
      reason: `Direct connection from Ingress Gateway (${fromArchetype}) to Database (${toArchetype}) is forbidden. Must pass through an API/Compute layer.`,
      wireColor: '#f43f5e',
      wireType: 'invalid',
    };
  }

  // Rule 3: Gateways cannot connect directly to caches
  if (fromTier === 'gateway' && toTier === 'cache') {
    return {
      valid: false,
      reason: `Ingress Gateway cannot write directly to Cache (${toArchetype}) without application orchestration.`,
      wireColor: '#f43f5e',
      wireType: 'invalid',
    };
  }

  // Rule 4: Gateway -> Compute is VALID
  if (fromTier === 'gateway' && toTier === 'compute') {
    return {
      valid: true,
      reason: `Ingress routing to Microservice via HTTP/gRPC.`,
      wireColor: '#00e599',
      wireType: 'http',
    };
  }

  // Rule 5: Compute -> Database is VALID
  if (fromTier === 'compute' && toTier === 'database') {
    return {
      valid: true,
      reason: `Microservice querying database via PostgreSQL protocol.`,
      wireColor: '#00e599',
      wireType: 'sql',
    };
  }

  // Rule 6: Compute -> Cache is VALID
  if (fromTier === 'compute' && toTier === 'cache') {
    return {
      valid: true,
      reason: `Microservice querying low-latency cache via Redis RESP protocol.`,
      wireColor: '#10b981',
      wireType: 'cache',
    };
  }

  // Rule 7: Compute -> Message Bus is VALID
  if (fromTier === 'compute' && toTier === 'message_bus') {
    return {
      valid: true,
      reason: `Microservice streaming events via Apache Kafka protocol.`,
      wireColor: '#f59e0b',
      wireType: 'event',
    };
  }

  // Rule 8: Message Bus -> Compute is VALID
  if (fromTier === 'message_bus' && toTier === 'compute') {
    return {
      valid: true,
      reason: `Event consumer subscription.`,
      wireColor: '#f59e0b',
      wireType: 'event',
    };
  }

  // Rule 9: Compute -> Compute is VALID (Inter-service RPC)
  if (fromTier === 'compute' && toTier === 'compute') {
    return {
      valid: true,
      reason: `Internal service-to-service RPC over mTLS.`,
      wireColor: '#00e599',
      wireType: 'rpc',
    };
  }

  // Default fallback
  return {
    valid: true,
    reason: `Standard TCP link between services.`,
    wireColor: '#00e599',
    wireType: 'tcp',
  };
};

export const CanvasStudio: React.FC<CanvasStudioProps> = ({
  nodes,
  setNodes,
  onNodesChange,
  connections,
  setConnections,
  onConnectionsChange,
  onDeployTopology,
  isDeploying = false,
  onLoadBlueprint,
  onNavigateToServices,
  workspaceId,
}) => {
  // Navigation & Transformation State
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [activeTool, setActiveTool] = useState<'select' | 'hand' | 'text' | 'rect' | 'circle' | 'draw'>('select');
  const [gridType, setGridType] = useState<'dot' | 'line' | 'none'>('dot');
  const [isSimulating, setIsSimulating] = useState(() => nodes.length > 0);

  // System Design Shapes & Boundary Containers State
  const [shapes, setShapes] = useState<CanvasShape[]>(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const ws = workspaceId || q.get('ws') || q.get('workspace') || 'personal';
      const saved = localStorage.getItem(`portgrid_canvas_shapes_${ws}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false);

  // Sync shapes to localStorage per workspace enclave
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const ws = workspaceId || q.get('ws') || q.get('workspace') || 'personal';
      localStorage.setItem(`portgrid_canvas_shapes_${ws}`, JSON.stringify(shapes));
    } catch {}
  }, [shapes, workspaceId]);

  // System Design Templates State
  const [savedTemplates, setSavedTemplates] = useState<SystemDesignTemplate[]>(() => {
    try {
      const saved = localStorage.getItem('portgrid_system_templates');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [templateSearch, setTemplateSearch] = useState('');
  const [selectedTemplateCategory, setSelectedTemplateCategory] = useState<string>('all');

  // Load Templates from API on mount
  const fetchTemplates = useCallback(async () => {
    try {
      const res = await fetch(`/api/canvas/templates?workspaceId=${encodeURIComponent(workspaceId || 'personal')}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setSavedTemplates((prev) => {
            const map = new Map<string, SystemDesignTemplate>();
            data.forEach((t) => map.set(t.id, t));
            prev.forEach((t) => map.set(t.id, t));
            return Array.from(map.values());
          });
        }
      }
    } catch {}
  }, [workspaceId]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  // Digital Twin Real-World Simulation Parameters (SPEC Section 7.1)
  const [trafficRps, setTrafficRps] = useState<number>(2500);
  const [cacheHitRate, setCacheHitRate] = useState<number>(90);
  const [simulationTick, setSimulationTick] = useState<number>(0);
  const [isSimParamsOpen, setIsSimParamsOpen] = useState(false);

  // Multi-Selection State & Node Inspector
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      return q.get('inspect') || null;
    } catch {
      return null;
    }
  });
  const [inspectorPos, setInspectorPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [isMarqueeSelecting, setIsMarqueeSelecting] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);

  // Wire Connection State with Live Tentative Wire & Graph Validation
  const [connectingSourceId, setConnectingSourceId] = useState<string | null>(null);
  const [cursorCanvasPos, setCursorCanvasPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredTargetNodeId, setHoveredTargetNodeId] = useState<string | null>(null);
  const [validationTooltip, setValidationTooltip] = useState<{
    text: string;
    valid: boolean;
  } | null>(null);

  // Quick Config & Creation Modals
  const [configModalNode, setConfigModalNode] = useState<CanvasNode | null>(null);
  const [isYamlModalOpen, setIsYamlModalOpen] = useState(false);
  const [isCreateComponentOpen, setIsCreateComponentOpen] = useState(false);
  const [isCreateChaosOpen, setIsCreateChaosOpen] = useState(false);
  const [simulationSpeed, setSimulationSpeed] = useState<1 | 2 | 5>(1);

  // Custom Components Persistence (LocalStorage)
  const [customComponents, setCustomComponents] = useState<CustomComponentDefinition[]>(() => {
    try {
      const saved = localStorage.getItem('portgrid_custom_components');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Custom Chaos Experiments Persistence (LocalStorage)
  const [customChaosList, setCustomChaosList] = useState<CustomChaosDefinition[]>(() => {
    try {
      const saved = localStorage.getItem('portgrid_custom_chaos');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [activeCustomChaosIds, setActiveCustomChaosIds] = useState<Set<string>>(new Set());

  // Additional Built-in Chaos States
  const [isMemoryLeakActive, setIsMemoryLeakActive] = useState(false);
  const [isPacketLossActive, setIsPacketLossActive] = useState(false);
  const [isDiskPressureActive, setIsDiskPressureActive] = useState(false);
  const [isDnsFailureActive, setIsDnsFailureActive] = useState(false);
  const [isRetryStormActive, setIsRetryStormActive] = useState(false);

  // Right-Side Collapsible Drawer: Components vs Chaos Items
  const [isRightDrawerOpen, setIsRightDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'components' | 'chaos' | 'templates'>('components');
  const [componentSearch, setComponentSearch] = useState('');
  const [selectedPaletteCategory, setSelectedPaletteCategory] = useState<string>('All');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [paletteDensity, setPaletteDensity] = useState<'normal' | 'compact'>('normal');

  // Chaos Engineering State
  const [isPartitionActive, setIsPartitionActive] = useState(false);
  const [isLatencySpikeActive, setIsLatencySpikeActive] = useState(false);
  const [isCpuThrottled, setIsCpuThrottled] = useState(false);
  const [crashedNodeIds, setCrashedNodeIds] = useState<Set<string>>(new Set());
  const [chaosEvents, setChaosEvents] = useState<string[]>([
    'Chaos Engine Ready • 0 Faults Injected',
  ]);

  // Toast / Alert banner
  const [toastAlert, setToastAlert] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Live Real Docker Metrics & Discovery
  const [liveDockerMetrics, setLiveDockerMetrics] = useState<
    Record<string, { cpuPercent: number; memoryMb: number; netRx: number; netTx: number }>
  >({});
  const [isDiscovering, setIsDiscovering] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  const showStudioToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastAlert({ message, type });
    setTimeout(() => setToastAlert(null), 3800);
  };

  const addChaosLog = (event: string) => {
    const time = new Date().toLocaleTimeString();
    setChaosEvents((prev) => [`[${time}] ${event}`, ...prev.slice(0, 14)]);
  };

  // Heartbeat simulation ticker for realistic jitter and live logs
  useEffect(() => {
    if (!isSimulating || nodes.length === 0) return;
    const interval = setInterval(() => {
      setSimulationTick((t) => (t + 1) % 1000);
    }, 1200);
    return () => clearInterval(interval);
  }, [isSimulating, nodes.length]);

  // Turn off simulation automatically if canvas is empty
  useEffect(() => {
    if (nodes.length === 0 && isSimulating) {
      setIsSimulating(false);
    }
  }, [nodes.length, isSimulating]);

  // Update Nodes Helper
  const updateNodes = useCallback(
    (newNodes: CanvasNode[]) => {
      if (setNodes) setNodes(newNodes);
      if (onNodesChange) onNodesChange(newNodes);
    },
    [setNodes, onNodesChange]
  );

  // Update Connections Helper
  const updateConnections = useCallback(
    (newConns: CanvasConnection[]) => {
      if (setConnections) setConnections(newConns);
      if (onConnectionsChange) onConnectionsChange(newConns);
    },
    [setConnections, onConnectionsChange]
  );

  // Real-Time Server-Sent Events Listener (Docker status & metrics)
  usePortGridEvents(
    useCallback(
      (event) => {
        if (event.type === 'METRICS_UPDATE' && event.serviceId) {
          setLiveDockerMetrics((prev) => ({
            ...prev,
            [event.serviceId!]: {
              cpuPercent: event.payload.cpuPercent || 0,
              memoryMb: Math.round((event.payload.memoryUsageBytes || 0) / 1024 / 1024),
              netRx: event.payload.networkRxBytes || 0,
              netTx: event.payload.networkTxBytes || 0,
            },
          }));
        } else if (event.type === 'SERVICE_STATUS_CHANGED' && event.serviceId) {
          const isRunning = event.payload.status === 'RUNNING';
          updateNodes(
            nodes.map((n) =>
              n.id === event.serviceId
                ? { ...n, status: (isRunning ? 'running' : 'draft') as any, isDeployed: isRunning }
                : n
            )
          );
        } else if (event.type === 'SERVICE_UNINSTALLED' && event.payload?.id) {
          const removedId = event.payload.id;
          updateNodes(nodes.filter((n) => n.id !== removedId));
          updateConnections(
            connections.filter((c) => (c.fromNodeId || c.from) !== removedId && (c.toNodeId || c.to) !== removedId)
          );
        } else if (event.type === 'PROJECT_DELETED' && event.payload?.deletedServiceIds) {
          const deletedIds = new Set(event.payload.deletedServiceIds);
          updateNodes(nodes.filter((n) => !deletedIds.has(n.id)));
          updateConnections(
            connections.filter(
              (c) => !deletedIds.has(c.fromNodeId || c.from || '') && !deletedIds.has(c.toNodeId || c.to || '')
            )
          );
        } else if (event.type === 'HEALTH_EVENT' && event.payload?.message) {
          showStudioToast(`Health issue detected: ${event.payload.message}`, 'error');
        }
      },
      [nodes, updateNodes]
    )
  );

  // Auto-Discover Topology from Docker Engine & Networks
  const handleAutoDiscoverTopology = async () => {
    setIsDiscovering(true);
    try {
      const q = new URLSearchParams(window.location.search);
      const ws = workspaceId || q.get('ws') || q.get('workspace') || 'personal';
      const res = await fetch(`/api/canvas/topology?workspaceId=${encodeURIComponent(ws)}`);
      if (!res.ok) throw new Error('Topology endpoint error');
      const data = await res.json();

      if (Array.isArray(data.nodes) && data.nodes.length > 0) {
        // Classify discovered nodes by architectural tier for clean enterprise layout
        const tierGateways: any[] = [];
        const tierCompute: any[] = [];
        const tierCacheAndBus: any[] = [];
        const tierDatabases: any[] = [];

        for (const n of data.nodes) {
          const arch = (n.blueprintId === 'postgresql' ? 'postgres' : n.blueprintId) || 'compute';
          const tier = getArchetypeTier(arch);
          const item = { ...n, normalizedArch: arch };
          if (tier === 'gateway') tierGateways.push(item);
          else if (tier === 'compute') tierCompute.push(item);
          else if (tier === 'cache' || tier === 'message_bus') tierCacheAndBus.push(item);
          else tierDatabases.push(item);
        }

        const positionedNodes: CanvasNode[] = [];
        const layoutTier = (tierNodes: any[], yPos: number) => {
          const count = tierNodes.length;
          const startX = Math.max(80, 500 - (count * 300) / 2);
          tierNodes.forEach((n, idx) => {
            positionedNodes.push({
              id: n.id,
              archetype: n.normalizedArch,
              title: n.name || n.normalizedArch,
              port: String(n.enginePort || 8000),
              x: startX + idx * 300,
              y: yPos,
              width: 260,
              height: 94,
              rps: n.status === 'RUNNING' ? 850 : 0,
              latency: n.status === 'RUNNING' ? 1.4 : 0,
              replicas: 1,
              env: `PORT=${n.enginePort || 8000}`,
              status: n.status === 'RUNNING' ? 'running' : n.status === 'ERROR' ? 'crashed' : 'draft',
              isDeployed: !!n.engineContainerId,
            });
          });
        };

        let currentY = 80;
        if (tierGateways.length > 0) {
          layoutTier(tierGateways, currentY);
          currentY += 180;
        }
        if (tierCompute.length > 0) {
          layoutTier(tierCompute, currentY);
          currentY += 180;
        }
        if (tierCacheAndBus.length > 0) {
          layoutTier(tierCacheAndBus, currentY);
          currentY += 180;
        }
        if (tierDatabases.length > 0) {
          layoutTier(tierDatabases, currentY);
        }

        if (positionedNodes.length === 0 && data.nodes.length > 0) {
          layoutTier(
            data.nodes.map((n: any) => ({
              ...n,
              normalizedArch: (n.blueprintId === 'postgresql' ? 'postgres' : n.blueprintId) || 'compute',
            })),
            120,
          );
        }

        const newConnections: CanvasConnection[] = (data.edges || []).map((e: any, idx: number) => ({
          id: `discovered-${idx}-${Date.now()}`,
          from: e.fromServiceId,
          to: e.toServiceId,
          fromNodeId: e.fromServiceId,
          toNodeId: e.toServiceId,
          wireColor:
            e.wireType === 'sql'
              ? '#10b981'
              : e.wireType === 'cache'
              ? '#f43f5e'
              : e.wireType === 'event'
              ? '#a855f7'
              : '#00e599',
          wireType: e.wireType || 'tcp',
          status: 'normal',
          active: true,
        }));

        setIsSimulating(true);
        updateNodes(positionedNodes);
        updateConnections(newConnections);
        showStudioToast(
          `Auto-discovered ${data.nodes.length} services & ${newConnections.length} network wires from Docker!`,
          'success',
        );
      } else {
        showStudioToast('No active Docker containers or services detected on host.', 'info');
      }
    } catch (err: any) {
      showStudioToast(`Discovery notice: ${err.message}`, 'error');
    } finally {
      setIsDiscovering(false);
    }
  };

  // REALISTIC TOPOLOGICAL SIMULATION ENGINE (DISCRETE QUEUEING MODEL)
  // Calculates real per-node traffic, CPU, memory, connection pools, queue depth, and latencies
  const computeNodeMetrics = useCallback(
    (node: CanvasNode) => {
      const tier = getArchetypeTier(node.archetype);
      const isCrashed = crashedNodeIds.has(node.id);
      if (isCrashed) {
        return {
          rps: 0,
          latency: 0,
          cpuPercent: 0,
          memoryMb: 0,
          queueDepth: 0,
          errorRate: 100,
          poolActive: 0,
          poolMax: 100,
          statusLabel: 'CRASHED',
          isOverloaded: true,
        };
      }

      // Check if real Docker telemetry exists for this node
      if (liveDockerMetrics[node.id]) {
        const live = liveDockerMetrics[node.id];
        const activityRate = Math.round((live.netRx + live.netTx) / 1024);
        return {
          rps: activityRate > 0 ? activityRate : 8,
          latency: Number((live.cpuPercent > 80 ? 42.0 : 1.8).toFixed(1)),
          cpuPercent: Math.min(100, Math.round(live.cpuPercent)),
          memoryMb: live.memoryMb,
          queueDepth: 0,
          errorRate: 0,
          poolActive: 10,
          poolMax: 100,
          statusLabel: 'DOCKER LIVE',
          isOverloaded: live.cpuPercent > 85,
        };
      }

      // 1. Calculate Inbound RPS based on topology
      const gateways = nodes.filter((n) => getArchetypeTier(n.archetype) === 'gateway');
      const computeServices = nodes.filter((n) => getArchetypeTier(n.archetype) === 'compute');
      const databases = nodes.filter((n) => getArchetypeTier(n.archetype) === 'database');
      const caches = nodes.filter((n) => getArchetypeTier(n.archetype) === 'cache');

      let inboundRps = 0;
      if (tier === 'gateway') {
        inboundRps = Math.round(trafficRps / Math.max(1, gateways.length));
      } else if (tier === 'compute') {
        inboundRps = Math.round(trafficRps / Math.max(1, computeServices.length));
      } else if (tier === 'cache') {
        // Cache lookups are ~1.25x API traffic
        inboundRps = Math.round((trafficRps * 1.25) / Math.max(1, caches.length));
      } else if (tier === 'database') {
        // Database queries = Cache Misses (traffic * (1 - hitRate)) + fallback
        const misses = Math.round(trafficRps * (1 - cacheHitRate / 100));
        inboundRps = Math.round(misses / Math.max(1, databases.length));
      } else if (tier === 'message_bus') {
        inboundRps = Math.round((trafficRps * 0.45) / Math.max(1, nodes.filter((n) => getArchetypeTier(n.archetype) === 'message_bus').length));
      }

      // Add ±2.5% realistic jitter
      const jitter = ((simulationTick % 5) - 2) * 0.015;
      inboundRps = Math.max(0, Math.round(inboundRps * (1 + jitter)));

      // 2. Compute Node Capacity & Load Ratio
      const replicas = Math.max(1, node.replicas || 1);
      const capacityPerReplica = tier === 'compute' ? 1400 : tier === 'gateway' ? 5000 : 2500;
      const totalCapacity = replicas * capacityPerReplica;
      const loadRatio = isCpuThrottled ? 1.4 : inboundRps / totalCapacity;

      // 3. CPU & RAM
      let cpuPercent = Math.min(
        99,
        Math.max(8, Math.round(loadRatio * (tier === 'compute' ? 82 : 45) + (isCpuThrottled ? 55 : 6)))
      );
      if (isCpuThrottled) cpuPercent = 98;

      const memoryMb = Math.min(
        1024,
        Math.round(140 + (inboundRps / 10) * (tier === 'compute' ? 1.6 : 0.8) + replicas * 45)
      );

      // 4. Queue Depth & Connection Pool
      let queueDepth = 0;
      let poolActive = 0;
      const poolMax = 100;
      let errorRate = 0;

      if (tier === 'database') {
        // Database pool saturation when cache hit is low
        poolActive = Math.min(100, Math.max(4, Math.round((inboundRps / 20))));
        if (poolActive >= 95 || cacheHitRate < 45) {
          queueDepth = Math.round((50 - Math.min(50, cacheHitRate)) * 1.8 + (trafficRps > 5000 ? 25 : 0));
        }
      } else if (tier === 'compute' && loadRatio > 0.85) {
        queueDepth = Math.round((loadRatio - 0.85) * 60);
      }

      // 5. Latency calculations (P99)
      let baseLatency =
        tier === 'cache'
          ? 0.7
          : tier === 'gateway'
          ? 1.4
          : tier === 'compute'
          ? 3.2
          : 12.0;

      if (isLatencySpikeActive) baseLatency += 250;

      // Exponential queue delay formula W = 1 / (mu - lambda)
      let latency = baseLatency;
      if (tier === 'database' && poolActive >= 95) {
        latency += 120 + queueDepth * 2.8; // Stampede latency explosion
      } else if (loadRatio > 0.85) {
        latency += Math.round((loadRatio - 0.85) * 80);
      }

      // 6. Error Rate (5xx)
      if (isPartitionActive && tier === 'gateway') {
        errorRate = 42.5; // Partition causes 504 timeouts at ingress
      } else if (poolActive >= 100) {
        errorRate = 14.8; // DB stampede drops transactions
      } else if (loadRatio > 1.1) {
        errorRate = Math.min(35, Math.round((loadRatio - 1.0) * 45));
      }

      // Status Label
      let statusLabel = 'NOMINAL';
      const isOverloaded = loadRatio > 0.95 || poolActive >= 95 || isCpuThrottled;
      if (poolActive >= 95 && tier === 'database') {
        statusLabel = 'DB STAMPEDE';
      } else if (isCpuThrottled) {
        statusLabel = 'CPU THROTTLED';
      } else if (loadRatio > 0.95) {
        statusLabel = 'SATURATED';
      }

      return {
        rps: inboundRps,
        latency: Number(latency.toFixed(1)),
        cpuPercent,
        memoryMb,
        queueDepth,
        errorRate: Number(errorRate.toFixed(2)),
        poolActive,
        poolMax,
        statusLabel,
        isOverloaded,
      };
    },
    [trafficRps, cacheHitRate, simulationTick, isLatencySpikeActive, isCpuThrottled, isPartitionActive, crashedNodeIds, nodes]
  );

  // Overall Cluster Health Metrics
  const isCacheStampede = cacheHitRate < 50;
  const isHighLoadSaturation = trafficRps > 6500;
  const isBottleneckDetected = isCacheStampede || isHighLoadSaturation || isPartitionActive || isCpuThrottled;

  // Global End-to-End P99 Latency
  const calculatedP99 = Math.round(
    8 +
      (trafficRps / 1000) * 1.5 +
      (100 - cacheHitRate) * 0.42 +
      (isLatencySpikeActive ? 250 : 0) +
      (isCpuThrottled ? 95 : 0) +
      (isPartitionActive ? 55 : 0)
  );

  // Packet Flow Animation Duration (Faster with high RPS & Speed multiplier)
  const baseDurationSec = isLatencySpikeActive
    ? 3.5
    : Math.max(0.4, 2.4 - (trafficRps / 10000) * 1.8);
  const effectiveDurationSec = Math.max(0.2, baseDurationSec / simulationSpeed);
  const packetAnimationDuration = `${effectiveDurationSec.toFixed(2)}s`;

  // Dynamic Root Cause Architectural Explanation
  const getArchitecturalHUDMessage = () => {
    if (isPartitionActive) {
      return {
        type: 'error',
        title: 'CHAOS ACTIVE: Network Partition',
        desc: 'Edge Gateway ingress traffic split from database storage. Downstream calls timing out with 504 Gateway Timeout. Packet drop active.',
      };
    }
    if (isLatencySpikeActive) {
      return {
        type: 'warning',
        title: 'CHAOS ACTIVE: +250ms Synthetic Latency',
        desc: 'Cross-region network jitter injected on all service-to-service RPC and DB sockets. End-to-end P99 exceeds 270ms.',
      };
    }
    if (isCpuThrottled) {
      return {
        type: 'error',
        title: 'BOTTLENECK DETECTED: CFS CPU Quota Saturation (98%)',
        desc: 'Container kernel CPU quota exhausted. Worker threads starved. Scaling replicas or clearing throttle required.',
      };
    }
    if (isCacheStampede) {
      return {
        type: 'error',
        title: 'CRITICAL BOTTLENECK: Cache Stampede on PostgreSQL',
        desc: `Low cache hit ratio (${cacheHitRate}%) forced ${Math.round(trafficRps * (1 - cacheHitRate / 100))} queries/s to hit PostgreSQL. Connection pool (100/100) exhausted! P99 latency degraded to ${calculatedP99}ms.`,
      };
    }
    if (isHighLoadSaturation) {
      return {
        type: 'warning',
        title: 'HIGH LOAD WARNING: Compute Cluster Near Saturation',
        desc: `Traffic load (${trafficRps.toLocaleString()} RPS) is testing service thread pools. Click compute microservices to scale replicas with zero downtime.`,
      };
    }
    return {
      type: 'nominal',
      title: 'CLUSTER NOMINAL: Distributed Systems Balanced',
      desc: `${trafficRps.toLocaleString()} RPS balanced across ${nodes.length} nodes. Cache hit (${cacheHitRate}%) successfully offloading ${Math.round(trafficRps * (cacheHitRate / 100)).toLocaleString()} queries/s from database tier. P99: ${calculatedP99}ms.`,
    };
  };

  const hudMessage = getArchitecturalHUDMessage();

  // SCALE REPLICAS HELPER (INSPECTOR AUTOSCALER)
  const handleScaleReplicas = (nodeId: string, delta: number) => {
    updateNodes(
      nodes.map((n) => {
        if (n.id === nodeId) {
          const next = Math.max(1, Math.min(10, (n.replicas || 1) + delta));
          showStudioToast(`Scaled ${n.title} to ${next} replica(s)`, 'success');
          return { ...n, replicas: next };
        }
        return n;
      })
    );
  };

  // DRAGGABLE APM NODE INSPECTOR HANDLER
  const handleInspectorDragStart = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input')) {
      return;
    }
    e.stopPropagation();
    e.preventDefault();

    if (!containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const panel = (e.currentTarget as HTMLElement).closest('.inspector-panel') as HTMLElement;
    if (!panel) return;
    const panelRect = panel.getBoundingClientRect();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialLeft = panelRect.left - containerRect.left;
    const initialTop = panelRect.top - containerRect.top;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startClientX;
      const deltaY = moveEvent.clientY - startClientY;

      const maxLeft = Math.max(20, containerRect.width - 440);
      const maxTop = Math.max(20, containerRect.height - 180);

      const newX = Math.max(12, Math.min(maxLeft, initialLeft + deltaX));
      const newY = Math.max(12, Math.min(maxTop, initialTop + deltaY));

      setInspectorPos({ x: Math.round(newX), y: Math.round(newY) });
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // DELETE SELECTED SHAPE, WIRE, OR NODES
  const handleDeleteSelected = useCallback(() => {
    // 0. Delete selected shape if any
    if (selectedShapeId) {
      setShapes((prev) => prev.filter((s) => s.id !== selectedShapeId));
      setSelectedShapeId(null);
      showStudioToast('System design shape removed', 'info');
      return;
    }

    // 1. Delete selected wire if any
    if (selectedWireId) {
      const remainingConns = connections.filter((c) => (c.id || `${c.fromNodeId}-${c.toNodeId}`) !== selectedWireId);
      updateConnections(remainingConns);
      setSelectedWireId(null);
      showStudioToast('Connection wire removed', 'info');
      return;
    }

    // 2. Delete selected nodes
    if (selectedNodeIds.size === 0) return;

    // Purge backing Docker containers and storage for any deployed nodes
    let purgedDockerCount = 0;
    for (const nodeId of selectedNodeIds) {
      const node = nodes.find((n) => n.id === nodeId);
      if (node?.isDeployed) {
        purgedDockerCount++;
        fetch(`/api/services/${encodeURIComponent(nodeId)}?removeVolumes=true&force=true`, {
          method: 'DELETE',
        }).catch(() => {});
      }
    }

    const remainingNodes = nodes.filter((n) => !selectedNodeIds.has(n.id));
    const remainingConns = connections.filter((c) => {
      const f = c.fromNodeId || c.from;
      const t = c.toNodeId || c.to;
      return !selectedNodeIds.has(f!) && !selectedNodeIds.has(t!);
    });

    updateNodes(remainingNodes);
    updateConnections(remainingConns);
    if (inspectedNodeId && selectedNodeIds.has(inspectedNodeId)) {
      setInspectedNodeId(null);
    }
    showStudioToast(
      purgedDockerCount > 0
        ? `Deleted ${selectedNodeIds.size} component(s) & purged ${purgedDockerCount} Docker container(s)`
        : `Deleted ${selectedNodeIds.size} component(s) from canvas`,
      'info',
    );
    setSelectedNodeIds(new Set());
  }, [selectedShapeId, selectedWireId, selectedNodeIds, nodes, connections, inspectedNodeId, updateNodes, updateConnections]);

  // Shape Manipulation Helpers
  const handleShapeMouseDown = (e: React.MouseEvent, shapeId: string) => {
    e.stopPropagation();
    setSelectedShapeId(shapeId);
    setSelectedNodeIds(new Set());
    setSelectedWireId(null);

    const shape = shapes.find((s) => s.id === shapeId);
    if (!shape) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialPos = { x: shape.x, y: shape.y };

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = (moveEvent.clientX - startClientX) / zoom;
      const deltaY = (moveEvent.clientY - startClientY) / zoom;

      setShapes((prev) =>
        prev.map((s) => {
          if (s.id === shapeId) {
            return {
              ...s,
              x: Math.round(initialPos.x + deltaX),
              y: Math.round(initialPos.y + deltaY),
            };
          }
          return s;
        })
      );
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleResizeMouseDown = (
    e: React.MouseEvent,
    shapeId: string,
    currentWidth: number,
    currentHeight: number
  ) => {
    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = (moveEvent.clientX - startClientX) / zoom;
      const deltaY = (moveEvent.clientY - startClientY) / zoom;

      setShapes((prev) =>
        prev.map((s) => {
          if (s.id === shapeId) {
            return {
              ...s,
              width: Math.max(120, Math.round(currentWidth + deltaX)),
              height: Math.max(60, Math.round(currentHeight + deltaY)),
            };
          }
          return s;
        })
      );
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const updateShapeTitle = (shapeId: string, title: string) => {
    setShapes((prev) => prev.map((s) => (s.id === shapeId ? { ...s, title } : s)));
  };

  const updateShapeColor = (shapeId: string, color: string) => {
    setShapes((prev) => prev.map((s) => (s.id === shapeId ? { ...s, color } : s)));
  };

  const updateShapeBorderStyle = (shapeId: string, borderStyle: 'solid' | 'dashed') => {
    setShapes((prev) => prev.map((s) => (s.id === shapeId ? { ...s, borderStyle } : s)));
  };

  const deleteShape = (shapeId: string) => {
    setShapes((prev) => prev.filter((s) => s.id !== shapeId));
    if (selectedShapeId === shapeId) setSelectedShapeId(null);
  };

  // Template Lifecycle Handlers
  const handleApplyTemplate = (tpl: SystemDesignTemplate) => {
    updateNodes(tpl.nodes || []);
    updateConnections(tpl.connections || []);
    setShapes(tpl.shapes || []);
    setIsSimulating(true);
    showStudioToast(`Loaded template: "${tpl.name}" (${(tpl.nodes || []).length} nodes, ${(tpl.connections || []).length} wires)`, 'success');
  };

  const handleDeleteTemplate = async (templateId: string) => {
    try {
      await fetch(`/api/canvas/templates/${encodeURIComponent(templateId)}`, { method: 'DELETE' });
    } catch {}
    setSavedTemplates((prev) => {
      const next = prev.filter((t) => t.id !== templateId);
      try {
        localStorage.setItem('portgrid_system_templates', JSON.stringify(next));
      } catch {}
      return next;
    });
    showStudioToast('Template removed from library', 'info');
  };

  const handleExportTemplate = (tpl: SystemDesignTemplate) => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(tpl, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `template-${tpl.name.toLowerCase().replace(/\s+/g, '-')}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showStudioToast(`Exported "${tpl.name}" as JSON`, 'info');
  };

  const handleImportTemplate = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed: SystemDesignTemplate = JSON.parse(e.target?.result as string);
        if (!parsed.name || !Array.isArray(parsed.nodes)) {
          throw new Error('Invalid template format');
        }
        const importedTpl: SystemDesignTemplate = {
          ...parsed,
          id: `tpl-import-${Date.now()}`,
          createdAt: new Date().toISOString(),
        };
        setSavedTemplates((prev) => {
          const next = [importedTpl, ...prev];
          try {
            localStorage.setItem('portgrid_system_templates', JSON.stringify(next));
          } catch {}
          return next;
        });
        showStudioToast(`Successfully imported "${importedTpl.name}"!`, 'success');
      } catch (err: any) {
        showStudioToast(`Failed to import template: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file);
  };

  // DELETE SINGLE WIRE EXPLICITLY
  const handleDeleteSingleWire = (e: React.MouseEvent, wireId: string) => {
    e.stopPropagation();
    const remainingConns = connections.filter((c) => (c.id || `${c.fromNodeId}-${c.toNodeId}`) !== wireId);
    updateConnections(remainingConns);
    if (selectedWireId === wireId) setSelectedWireId(null);
    showStudioToast('Connection wire deleted', 'info');
  };

  // DELETE SINGLE NODE QUICKLY
  const handleDeleteSingleNode = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    const targetNode = nodes.find((n) => n.id === nodeId);
    if (targetNode?.isDeployed) {
      // Purge backing Docker container and volumes on backend
      fetch(`/api/services/${encodeURIComponent(nodeId)}?removeVolumes=true&force=true`, {
        method: 'DELETE',
      }).catch(() => {});
    }

    const remainingNodes = nodes.filter((n) => n.id !== nodeId);
    const remainingConns = connections.filter((c) => {
      const f = c.fromNodeId || c.from;
      const t = c.toNodeId || c.to;
      return f !== nodeId && t !== nodeId;
    });

    updateNodes(remainingNodes);
    updateConnections(remainingConns);
    setSelectedNodeIds((prev) => {
      const next = new Set(prev);
      next.delete(nodeId);
      return next;
    });
    if (inspectedNodeId === nodeId) setInspectedNodeId(null);
    showStudioToast(
      targetNode?.isDeployed
        ? `Component & backing Docker container purged`
        : `Component removed from canvas`,
      'info',
    );
  };

  // COMPLETE CONNECTION CORE LOGIC (CALLED FROM PORT OR CARD CLICK)
  const handleCompleteConnection = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) {
        showStudioToast('Cannot connect a component to itself', 'error');
        setConnectingSourceId(null);
        setHoveredTargetNodeId(null);
        setValidationTooltip(null);
        setCursorCanvasPos(null);
        return;
      }

      const fromNode = nodes.find((n) => n.id === fromId);
      const toNode = nodes.find((n) => n.id === toId);
      if (!fromNode || !toNode) {
        setConnectingSourceId(null);
        setCursorCanvasPos(null);
        return;
      }

      // Graphify Architecture Verification
      const validation = validateConnection(fromNode.archetype, toNode.archetype);

      if (!validation.valid) {
        showStudioToast(`Connection Ineligible: ${validation.reason}`, 'error');
        setConnectingSourceId(null);
        setHoveredTargetNodeId(null);
        setValidationTooltip(null);
        setCursorCanvasPos(null);
        return;
      }

      // Check duplicate
      const exists = connections.some(
        (c) => (c.fromNodeId === fromId || c.from === fromId) && (c.toNodeId === toId || c.to === toId)
      );

      if (exists) {
        showStudioToast(`Connection already exists between ${fromNode.title} and ${toNode.title}`, 'info');
      } else {
        const newConnection: CanvasConnection = {
          id: `conn-${Date.now()}`,
          from: fromId,
          to: toId,
          fromNodeId: fromId,
          toNodeId: toId,
          wireColor: validation.wireColor || '#00e599',
          wireType: validation.wireType || 'tcp',
          status: 'normal',
          active: true,
        };
        updateConnections([...connections, newConnection]);
        showStudioToast(`Connected: ${fromNode.title} -> ${toNode.title} (${validation.wireType.toUpperCase()})`, 'success');
      }

      setConnectingSourceId(null);
      setHoveredTargetNodeId(null);
      setValidationTooltip(null);
      setCursorCanvasPos(null);
    },
    [nodes, connections, updateConnections]
  );

  // Keyboard Shortcuts: Cmd+A (Select Whole System) & Delete / Backspace & Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedNodeIds(new Set(nodes.map((n) => n.id)));
      } else if (e.key === 'Escape') {
        setSelectedNodeIds(new Set());
        setSelectedWireId(null);
        setConnectingSourceId(null);
        setValidationTooltip(null);
        setCursorCanvasPos(null);
        setInspectedNodeId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (
          (selectedNodeIds.size > 0 || selectedWireId) &&
          !(document.activeElement instanceof HTMLInputElement)
        ) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nodes, selectedNodeIds, selectedWireId, handleDeleteSelected]);

  // Zoom Controls
  const adjustZoom = (delta: number) => {
    setZoom((prev) => Math.min(2.0, Math.max(0.3, Number((prev + delta).toFixed(2)))));
  };

  const handleResetView = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  };

  const handleFitToScreen = () => {
    if (nodes.length === 0 || !containerRef.current) return;
    const minX = Math.min(...nodes.map((n) => n.x));
    const maxX = Math.max(...nodes.map((n) => n.x + n.width));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxY = Math.max(...nodes.map((n) => n.y + n.height));

    const contentWidth = maxX - minX + 200;
    const contentHeight = maxY - minY + 200;
    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;

    const scale = Math.min(1.2, Math.max(0.4, Math.min(containerWidth / contentWidth, containerHeight / contentHeight)));
    setZoom(Number(scale.toFixed(2)));
    setPan({
      x: (containerWidth - (maxX + minX) * scale) / 2,
      y: (containerHeight - (maxY + minY) * scale) / 2,
    });
  };

  // Drag-and-Drop: Multi-Node (Whole System) Move in Lockstep
  const handleNodeMouseDown = (e: React.MouseEvent, clickedNodeId: string) => {
    e.stopPropagation();

    // IF WE ARE IN CONNECTING MODE, CLICKING THIS NODE COMPLETES THE CONNECTION!
    if (connectingSourceId) {
      if (connectingSourceId !== clickedNodeId) {
        handleCompleteConnection(connectingSourceId, clickedNodeId);
      }
      return;
    }

    // Prevent dragging when clicking inner buttons or ports
    if (
      (e.target as HTMLElement).closest('button') ||
      (e.target as HTMLElement).closest('.port-pin')
    ) {
      return;
    }

    setSelectedWireId(null);
    setInspectedNodeId(clickedNodeId);

    const isMultiModifier = e.shiftKey || e.metaKey || e.ctrlKey;
    let targetSelectedIds: Set<string>;

    if (isMultiModifier) {
      targetSelectedIds = new Set(selectedNodeIds);
      if (targetSelectedIds.has(clickedNodeId)) {
        targetSelectedIds.delete(clickedNodeId);
      } else {
        targetSelectedIds.add(clickedNodeId);
      }
      setSelectedNodeIds(targetSelectedIds);
      if (!targetSelectedIds.has(clickedNodeId)) return;
    } else {
      if (selectedNodeIds.has(clickedNodeId)) {
        targetSelectedIds = selectedNodeIds;
      } else {
        targetSelectedIds = new Set([clickedNodeId]);
        setSelectedNodeIds(targetSelectedIds);
      }
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialPositions = new Map<string, { x: number; y: number }>();

    nodes.forEach((n) => {
      if (targetSelectedIds.has(n.id)) {
        initialPositions.set(n.id, { x: n.x, y: n.y });
      }
    });

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = (moveEvent.clientX - startClientX) / zoom;
      const deltaY = (moveEvent.clientY - startClientY) / zoom;

      updateNodes(
        nodes.map((n) => {
          if (targetSelectedIds.has(n.id)) {
            const initPos = initialPositions.get(n.id)!;
            return {
              ...n,
              x: Math.round(initPos.x + deltaX),
              y: Math.round(initPos.y + deltaY),
            };
          }
          return n;
        })
      );
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Canvas Mouse Down: Pan, Shape Placement, or Marquee Box Select
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (!containerRef.current) return;

    // CRITICAL: Ignore clicks originating from nodes, port pins, buttons, wires, or shapes!
    if (
      (e.target as HTMLElement).closest('.canvas-node') ||
      (e.target as HTMLElement).closest('.port-pin') ||
      (e.target as HTMLElement).closest('button') ||
      (e.target as HTMLElement).closest('.wire-interactive') ||
      (e.target as HTMLElement).closest('.shape-interactive')
    ) {
      return;
    }

    const rect = containerRef.current.getBoundingClientRect();
    const startX = (e.clientX - rect.left - pan.x) / zoom;
    const startY = (e.clientY - rect.top - pan.y) / zoom;

    // Shape Placement Mode: text, rect, circle
    if (activeTool === 'text' || activeTool === 'rect' || activeTool === 'circle') {
      const newShapeId = `shape_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      let newShape: CanvasShape;
      if (activeTool === 'text') {
        newShape = {
          id: newShapeId,
          type: 'text',
          x: Math.round(startX),
          y: Math.round(startY),
          width: 220,
          height: 60,
          title: 'Text Annotation',
          subtitle: 'Click to edit label',
          color: '#38bdf8',
          borderStyle: 'solid',
        };
      } else if (activeTool === 'circle') {
        newShape = {
          id: newShapeId,
          type: 'circle',
          x: Math.round(startX - 120),
          y: Math.round(startY - 120),
          width: 240,
          height: 240,
          title: 'Security Zone',
          subtitle: 'DMZ / VPC Boundary',
          color: '#10b981',
          borderStyle: 'dashed',
        };
      } else {
        newShape = {
          id: newShapeId,
          type: 'rect',
          x: Math.round(startX - 160),
          y: Math.round(startY - 110),
          width: 340,
          height: 230,
          title: 'PCI-DSS Enclave',
          subtitle: 'Isolated Subnet 10.0.1.0/24',
          color: '#3b82f6',
          borderStyle: 'dashed',
        };
      }

      setShapes((prev) => [...prev, newShape]);
      setSelectedShapeId(newShapeId);
      setActiveTool('select');
      showStudioToast(`Placed ${newShape.title} on canvas`, 'success');
      return;
    }

    // Pan Mode
    if (activeTool === 'hand' || e.button === 1 || e.spaceKey) {
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const initialPan = { ...pan };

      const onMouseMove = (moveEvent: MouseEvent) => {
        setPan({
          x: initialPan.x + (moveEvent.clientX - startClientX),
          y: initialPan.y + (moveEvent.clientY - startClientY),
        });
      };

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      return;
    }

    // Deselect wires, nodes, shapes, and close inspector on empty canvas click
    setSelectedWireId(null);
    setSelectedShapeId(null);
    setInspectedNodeId(null);
    if (!e.shiftKey && !e.metaKey) {
      setSelectedNodeIds(new Set());
    }

    // If connecting, cancel on empty canvas click
    if (connectingSourceId) {
      setConnectingSourceId(null);
      setValidationTooltip(null);
      setCursorCanvasPos(null);
      return;
    }

    // Select Mode: start Marquee Box
    setIsMarqueeSelecting(true);
    setMarqueeBox({
      startX,
      startY,
      currentX: startX,
      currentY: startY,
    });

    const onMouseMove = (moveEvent: MouseEvent) => {
      const currentCanvasX = (moveEvent.clientX - rect.left - pan.x) / zoom;
      const currentCanvasY = (moveEvent.clientY - rect.top - pan.y) / zoom;

      setMarqueeBox((prev) => (prev ? { ...prev, currentX: currentCanvasX, currentY: currentCanvasY } : null));

      const boxLeft = Math.min(startX, currentCanvasX);
      const boxRight = Math.max(startX, currentCanvasX);
      const boxTop = Math.min(startY, currentCanvasY);
      const boxBottom = Math.max(startY, currentCanvasY);

      const newlySelected = new Set<string>(e.shiftKey ? selectedNodeIds : []);
      nodes.forEach((n) => {
        const nodeRight = n.x + n.width;
        const nodeBottom = n.y + n.height;
        const intersects = !(n.x > boxRight || nodeRight < boxLeft || n.y > boxBottom || nodeBottom < boxTop);
        if (intersects) {
          newlySelected.add(n.id);
        }
      });

      setSelectedNodeIds(newlySelected);
    };

    const onMouseUp = () => {
      setIsMarqueeSelecting(false);
      setMarqueeBox(null);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Canvas Mouse Move (Tracks cursor for rubberband tentative wire)
  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (connectingSourceId && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCursorCanvasPos({
        x: (e.clientX - rect.left - pan.x) / zoom,
        y: (e.clientY - rect.top - pan.y) / zoom,
      });
    }
  };

  // DRAG COMPONENT TO CANVAS HANDLERS (HTML5 NATIVE DRAG & DROP)
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/json');
    if (!raw || !containerRef.current) return;

    try {
      const data = JSON.parse(raw);
      const rect = containerRef.current.getBoundingClientRect();
      const dropX = (e.clientX - rect.left - pan.x) / zoom;
      const dropY = (e.clientY - rect.top - pan.y) / zoom;

      // Handle chaos drop onto canvas
      if (data.type === 'chaos') {
        if (data.scenario === 'kill') killSelectedNode();
        else if (data.scenario === 'partition') toggleNetworkPartition();
        else if (data.scenario === 'latency') toggleLatencySpike();
        else if (data.scenario === 'throttle') toggleCpuThrottling();
        return;
      }

      handleAddComponentAtPosition(
        data.archetype,
        data.title,
        data.port,
        Math.round(dropX - 110),
        Math.round(dropY - 43)
      );
    } catch (err) {
      console.error('Failed to parse dropped payload:', err);
    }
  };

  // Add Component helper
  const handleAddComponentAtPosition = (
    archetype: CanvasNode['archetype'],
    title: string,
    port: string,
    x: number,
    y: number
  ) => {
    const newNode: CanvasNode = {
      id: `node-${Date.now().toString().slice(-5)}`,
      archetype,
      title,
      port,
      x: Math.max(20, x),
      y: Math.max(20, y),
      width: 260,
      height: 94,
      rps: 520,
      latency: 2.1,
      replicas: 1,
      env: `PORT=${port}\nWORKSPACE_ISOLATION=strict`,
      status: 'draft',
      isDeployed: false,
    };
    updateNodes([...nodes, newNode]);
    setSelectedNodeIds(new Set([newNode.id]));
    setInspectedNodeId(newNode.id);
    showStudioToast(`Added ${title} to canvas`, 'success');
  };

  // Click-to-Add from Drawer
  const handleAddComponentFromDrawer = (archetype: CanvasNode['archetype'], title: string, port: string) => {
    const offset = (nodes.length % 5) * 40;
    const x = 180 + offset - pan.x / zoom;
    const y = 120 + offset - pan.y / zoom;
    handleAddComponentAtPosition(archetype, title, port, x, y);
  };

  // WIRE CONNECTION WITH ARCHITECTURAL GRAPH VALIDATION
  const handlePortClick = (e: React.MouseEvent, nodeId: string, portType: 'in' | 'out') => {
    e.stopPropagation();

    if (portType === 'out') {
      const sourceNode = nodes.find((n) => n.id === nodeId);
      if (!sourceNode) return;

      const sourceTier = getArchetypeTier(sourceNode.archetype);
      if (sourceTier === 'database' || sourceTier === 'cache') {
        showStudioToast(
          `Validation Blocked: Databases and Caches cannot initiate outbound connections (passive stores). Connect from an API or Gateway.`,
          'error'
        );
        return;
      }

      setConnectingSourceId(nodeId);
      showStudioToast(`Out-port selected on ${sourceNode.title}. Now click destination service or In-port.`, 'info');
    } else if (portType === 'in') {
      if (connectingSourceId) {
        handleCompleteConnection(connectingSourceId, nodeId);
      } else {
        showStudioToast(`Click an Out-port (right dot) first to begin wiring from a service.`, 'info');
      }
    }
  };

  // Hover over In-Port during connection to pre-validate
  const handlePortHover = (nodeId: string, portType: 'in' | 'out') => {
    if (connectingSourceId && portType === 'in') {
      const fromNode = nodes.find((n) => n.id === connectingSourceId);
      const toNode = nodes.find((n) => n.id === nodeId);
      if (fromNode && toNode) {
        setHoveredTargetNodeId(nodeId);
        const check = validateConnection(fromNode.archetype, toNode.archetype);
        setValidationTooltip({
          text: check.reason,
          valid: check.valid,
        });
      }
    }
  };

  const handlePortLeave = () => {
    setHoveredTargetNodeId(null);
    setValidationTooltip(null);
  };

  // CHAOS INJECTION HANDLERS
  const toggleNetworkPartition = () => {
    const next = !isPartitionActive;
    setIsPartitionActive(next);
    addChaosLog(
      next
        ? 'CHAOS INJECTED: Network Partition between Ingress Edge & Storage tier'
        : 'CHAOS RESOLVED: Network Partition healed • Traffic nominal'
    );
  };

  const toggleLatencySpike = () => {
    const next = !isLatencySpikeActive;
    setIsLatencySpikeActive(next);
    addChaosLog(
      next
        ? 'CHAOS INJECTED: +250ms Synthetic P99 latency injected on all RPC wires'
        : 'CHAOS RESOLVED: Latency injection disabled • Sub-5ms latency resumed'
    );
  };

  const toggleCpuThrottling = () => {
    const next = !isCpuThrottled;
    setIsCpuThrottled(next);
    addChaosLog(
      next
        ? 'CHAOS INJECTED: CPU saturated to 98% (CFS quota throttled)'
        : 'CHAOS RESOLVED: CPU throttling cleared • Compute nominal'
    );
  };

  const killSelectedNode = () => {
    if (selectedNodeIds.size === 0) {
      showStudioToast('Please select a component on the canvas to crash', 'error');
      return;
    }
    const nextCrashed = new Set(crashedNodeIds);
    selectedNodeIds.forEach((id) => {
      if (nextCrashed.has(id)) {
        nextCrashed.delete(id);
        addChaosLog(`CHAOS RECOVERED: Node [${id}] rebooted and leader elected`);
      } else {
        nextCrashed.add(id);
        addChaosLog(`CHAOS INJECTED: SIGKILL sent to Node [${id}] (Crash pod)`);
      }
    });
    setCrashedNodeIds(nextCrashed);
  };

  const toggleMemoryLeak = () => {
    setIsMemoryLeakActive(!isMemoryLeakActive);
    addChaosLog(
      !isMemoryLeakActive
        ? 'CHAOS INJECTED: Progressive RAM leak on compute tier (OOM eviction pending)'
        : 'CHAOS RESOLVED: Memory leak scrubbed • Cgroups stabilized'
    );
  };

  const togglePacketLoss = () => {
    setIsPacketLossActive(!isPacketLossActive);
    addChaosLog(
      !isPacketLossActive
        ? 'CHAOS INJECTED: 25% random packet corruption & drops (HTTP 502/504 errors)'
        : 'CHAOS RESOLVED: Packet integrity restored • 0% drop rate'
    );
  };

  const toggleDiskPressure = () => {
    setIsDiskPressureActive(!isDiskPressureActive);
    addChaosLog(
      !isDiskPressureActive
        ? 'CHAOS INJECTED: Database disk I/O saturation (Read-only lockup triggered)'
        : 'CHAOS RESOLVED: Disk write queue flushed • ACID journal normalized'
    );
  };

  const toggleDnsFailure = () => {
    setIsDnsFailureActive(!isDnsFailureActive);
    addChaosLog(
      !isDnsFailureActive
        ? 'CHAOS INJECTED: CoreDNS resolution failure (NXDOMAIN upstream errors)'
        : 'CHAOS RESOLVED: DNS resolution restored • Hostnames reachable'
    );
  };

  const toggleRetryStorm = () => {
    setIsRetryStormActive(!isRetryStormActive);
    addChaosLog(
      !isRetryStormActive
        ? 'CHAOS INJECTED: Exponential retry storm (Edge ingress load x4)'
        : 'CHAOS RESOLVED: Circuit breakers tripped • Retry storm abated'
    );
  };

  const toggleCustomChaos = (id: string, name: string) => {
    setActiveCustomChaosIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        addChaosLog(`CHAOS RESOLVED: Custom experiment [${name}] stopped`);
      } else {
        next.add(id);
        addChaosLog(`CHAOS INJECTED: Custom experiment [${name}] activated`);
      }
      return next;
    });
  };

  const handleSaveCustomComponent = (comp: CustomComponentDefinition) => {
    setCustomComponents((prev) => {
      const next = [...prev, comp];
      try {
        localStorage.setItem('portgrid_custom_components', JSON.stringify(next));
      } catch {}
      return next;
    });
    showStudioToast(`Added custom component "${comp.title}" to catalog`, 'success');
  };

  const handleDeleteCustomComponent = (id: string) => {
    setCustomComponents((prev) => {
      const next = prev.filter((c) => c.id !== id);
      try {
        localStorage.setItem('portgrid_custom_components', JSON.stringify(next));
      } catch {}
      return next;
    });
    showStudioToast('Removed custom component from catalog', 'info');
  };

  const handleSaveCustomChaos = (chaos: CustomChaosDefinition) => {
    setCustomChaosList((prev) => {
      const next = [...prev, chaos];
      try {
        localStorage.setItem('portgrid_custom_chaos', JSON.stringify(next));
      } catch {}
      return next;
    });
    showStudioToast(`Created chaos experiment "${chaos.name}"`, 'success');
  };

  const handleDeleteCustomChaos = (id: string) => {
    setCustomChaosList((prev) => {
      const next = prev.filter((c) => c.id !== id);
      try {
        localStorage.setItem('portgrid_custom_chaos', JSON.stringify(next));
      } catch {}
      return next;
    });
    showStudioToast('Removed custom chaos experiment', 'info');
  };

  const restoreAllNominal = () => {
    setIsPartitionActive(false);
    setIsLatencySpikeActive(false);
    setIsCpuThrottled(false);
    setIsMemoryLeakActive(false);
    setIsPacketLossActive(false);
    setIsDiskPressureActive(false);
    setIsDnsFailureActive(false);
    setIsRetryStormActive(false);
    setActiveCustomChaosIds(new Set());
    setCrashedNodeIds(new Set());
    addChaosLog('SYSTEM RESTORED: All chaos simulations stopped. Cluster 100% nominal.');
    showStudioToast('All chaos simulations cleared • Cluster nominal', 'success');
  };

  const isAnyChaosActive =
    isPartitionActive ||
    isLatencySpikeActive ||
    isCpuThrottled ||
    isMemoryLeakActive ||
    isPacketLossActive ||
    isDiskPressureActive ||
    isDnsFailureActive ||
    isRetryStormActive ||
    activeCustomChaosIds.size > 0 ||
    crashedNodeIds.size > 0;

  // Archetype icon helper
  const getArchetypeIcon = (archetype: string) => {
    const a = archetype.toLowerCase();
    if (['postgres', 'postgresql', 'mongodb', 'clickhouse', 'qdrant', 'minio'].includes(a)) {
      return <Database className="w-4 h-4 text-emerald-400" />;
    }
    if (['redis', 'memcached', 'dragonfly'].includes(a)) {
      return <Zap className="w-4 h-4 text-rose-400" />;
    }
    if (['kafka', 'rabbitmq', 'nats'].includes(a)) {
      return <Layers className="w-4 h-4 text-emerald-400" />;
    }
    if (['payment-api', 'graphql-api', 'rust-worker'].includes(a)) {
      return <Server className="w-4 h-4 text-amber-400" />;
    }
    if (['spring-core', 'ai-engine'].includes(a)) {
      return <Cpu className="w-4 h-4 text-emerald-400" />;
    }
    if (['kong', 'nginx', 'envoy', 'traefik'].includes(a)) {
      return <Shield className="w-4 h-4 text-emerald-400" />;
    }
    return <Box className="w-4 h-4 text-emerald-400" />;
  };

  // Expanded Built-in & Custom Component Catalog List
  const catalogList = [
    // Edge & Ingress
    { archetype: 'kong', title: 'Kong API Gateway', port: '8000', category: 'Edge & Ingress', desc: 'Zero-trust ingress proxy & rate limiter' },
    { archetype: 'nginx', title: 'Nginx Ingress Edge', port: '80', category: 'Edge & Ingress', desc: 'Reverse proxy & TLS termination' },
    { archetype: 'envoy', title: 'Envoy Cloud Proxy', port: '10000', category: 'Edge & Ingress', desc: 'L7 mesh sidecar & gRPC proxy' },
    { archetype: 'traefik', title: 'Traefik Edge Router', port: '8080', category: 'Edge & Ingress', desc: 'Auto-discovery cloud edge proxy' },

    // Compute & APIs
    { archetype: 'payment-api', title: 'Go Payment Core', port: '8080', category: 'Compute & APIs', desc: 'Low-latency ledger & settlement' },
    { archetype: 'ai-engine', title: 'FastAPI AI Engine', port: '8000', category: 'Compute & APIs', desc: 'LLM Embeddings, PyTorch & Vector' },
    { archetype: 'spring-core', title: 'Spring Boot 3.3', port: '8081', category: 'Compute & APIs', desc: 'Cloud IAM & OAuth2 business service' },
    { archetype: 'graphql-api', title: 'Node.js GraphQL API', port: '4000', category: 'Compute & APIs', desc: 'Federated Apollo GraphQL gateway' },
    { archetype: 'rust-worker', title: 'Rust Stream Worker', port: '9000', category: 'Compute & APIs', desc: 'Zero-cost memory async stream task' },

    // In-Memory & Cache
    { archetype: 'redis', title: 'Redis 7 L1 Cache', port: '6379', category: 'In-Memory & Cache', desc: 'In-memory KV cache & Pub/Sub' },
    { archetype: 'memcached', title: 'Memcached Cluster', port: '11211', category: 'In-Memory & Cache', desc: 'Multithreaded distributed key-value' },
    { archetype: 'dragonfly', title: 'Dragonfly In-Memory', port: '6380', category: 'In-Memory & Cache', desc: 'High-throughput memory store' },

    // Databases & Storage
    { archetype: 'postgres', title: 'PostgreSQL 16', port: '5432', category: 'Databases & Storage', desc: 'ACID Relational SQL with WAL' },
    { archetype: 'mongodb', title: 'MongoDB 7 Document', port: '27017', category: 'Databases & Storage', desc: 'High-scale schemaless document store' },
    { archetype: 'clickhouse', title: 'ClickHouse OLAP', port: '8123', category: 'Databases & Storage', desc: 'Columnar real-time analytical DB' },
    { archetype: 'qdrant', title: 'Qdrant Vector DB', port: '6333', category: 'Databases & Storage', desc: 'Vector similarity search for AI agents' },
    { archetype: 'minio', title: 'MinIO S3 Object Store', port: '9000', category: 'Databases & Storage', desc: 'S3-compatible distributed blob storage' },

    // Streaming & Messaging
    { archetype: 'kafka', title: 'Apache Kafka KRaft', port: '9092', category: 'Streaming & Messaging', desc: 'Distributed partitioned event log' },
    { archetype: 'rabbitmq', title: 'RabbitMQ AMQP', port: '5672', category: 'Streaming & Messaging', desc: 'Topic routing & message broker' },
    { archetype: 'nats', title: 'NATS JetStream', port: '4222', category: 'Streaming & Messaging', desc: 'Lightweight cloud-native pub/sub' },
  ];

  const combinedCatalog = [
    ...catalogList,
    ...customComponents.map((c) => ({
      archetype: c.archetype,
      title: c.title,
      port: c.port,
      category: c.category,
      desc: c.desc,
      isCustom: true,
      customId: c.id,
    })),
  ];

  const paletteCategories = [
    'All',
    'Edge & Ingress',
    'Compute & APIs',
    'Databases & Storage',
    'In-Memory & Cache',
    'Streaming & Messaging',
    ...(customComponents.length > 0 ? ['Custom Services'] : []),
  ];

  const filteredCatalog = combinedCatalog.filter((c) => {
    const q = componentSearch.toLowerCase().trim();
    return (
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.desc.toLowerCase().includes(q) ||
      c.port.includes(q)
    );
  });

  // Group filtered catalog items by category for structured collapsible accordion view
  const groupedCatalog = filteredCatalog.reduce<Record<string, typeof combinedCatalog>>((acc, item) => {
    const cat = item.category || 'General';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(item);
    return acc;
  }, {});

  const toggleCategoryCollapse = (cat: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [cat]: !prev[cat],
    }));
  };

  // Inspected node object and live metrics
  const inspectedNode = inspectedNodeId ? nodes.find((n) => n.id === inspectedNodeId) : null;
  const inspectedMetrics = inspectedNode ? computeNodeMetrics(inspectedNode) : null;

  // Source node coords for tentative wire
  const connectingSourceNode = connectingSourceId ? nodes.find((n) => n.id === connectingSourceId) : null;
  const tentativeStartX = connectingSourceNode ? connectingSourceNode.x + connectingSourceNode.width : 0;
  const tentativeStartY = connectingSourceNode ? connectingSourceNode.y + connectingSourceNode.height / 2 : 0;

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden select-none bg-[var(--bg-canvas)] flex flex-col">
      {/* 1. CLEAN COMPACT TOP CONTROL RIBBON */}
      <div
        className="h-13 border-b px-3 sm:px-4 flex items-center justify-between gap-3 text-xs shrink-0 z-20 backdrop-blur-md overflow-x-auto scrollbar-none"
        style={{
          backgroundColor: 'var(--bg-header)',
          borderColor: 'var(--border-main)',
        }}
      >
        {/* Left: Branding Icon, Title, and Metrics Badge */}
        <div className="flex items-center gap-2.5 shrink-0 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0 shadow-sm">
            <LayoutGrid className="w-3.5 h-3.5" />
          </div>

          <div className="shrink-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight whitespace-nowrap" style={{ color: 'var(--text-main)' }}>
                Topology
              </span>
              {nodes.length > 0 && (
                <div
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap ${
                    isBottleneckDetected
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isBottleneckDetected ? 'bg-rose-500' : 'bg-emerald-400'
                    }`}
                  />
                  <span>
                    {isBottleneckDetected
                      ? isCacheStampede
                        ? 'Cache Stampede'
                        : isCpuThrottled
                        ? 'CPU Throttled'
                        : 'High Load'
                      : 'Stable'}
                  </span>
                </div>
              )}
            </div>
            <p className="hidden 2xl:block text-[11px] text-[var(--text-muted)] truncate max-w-[200px]">
              Live infrastructure view
            </p>
          </div>

          {nodes.length > 0 && (
            <div className="hidden xl:flex items-center gap-1.5 text-[var(--text-secondary)] text-xs font-semibold tabular-nums pl-2.5 border-l border-[var(--border-main)] shrink-0 whitespace-nowrap">
              <span className="text-[var(--text-muted)]">P99:</span>
              <span
                className={`font-semibold ${
                  calculatedP99 > 80 ? 'text-rose-400' : calculatedP99 > 35 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {calculatedP99}ms
              </span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-main)] whitespace-nowrap">
                {nodes.length} Nodes, {connections.length} Wires
              </span>
            </div>
          )}
        </div>

        {/* Center: LIVE REAL-TIME TRAFFIC SIMULATION CONTROLLER (ONLY WHEN NODES EXIST) */}
        {nodes.length > 0 ? (
          <div className="flex items-center gap-1.5 select-none shrink-0 whitespace-nowrap">
            {/* Simulation Toggle Button */}
            <button
              onClick={() => setIsSimulating(!isSimulating)}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap ${
                isSimulating
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold'
                  : 'bg-[var(--bg-input)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)] border border-[var(--border-main)]'
              }`}
              title={isSimulating ? 'Pause Traffic Simulation' : 'Resume Traffic Simulation'}
            >
              {isSimulating ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse" />
                  <span>Simulating</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 text-emerald-400 fill-emerald-400" />
                  <span>Simulate</span>
                </>
              )}
            </button>

            {/* Speed Selector (1x / 2x / 5x) */}
            <div
              className="flex items-center rounded-lg p-0.5 text-xs font-semibold tabular-nums border shrink-0"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-main)',
              }}
            >
              {([1, 2, 5] as const).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setSimulationSpeed(spd)}
                  className={`px-2 py-0.5 rounded transition-all font-semibold ${
                    simulationSpeed === spd
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <div className="h-4 w-px shrink-0" style={{ backgroundColor: 'var(--border-main)' }} />

            {/* Traffic Parameters Popover Trigger */}
            <div className="relative shrink-0">
              <button
                onClick={() => setIsSimParamsOpen(!isSimParamsOpen)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums flex items-center gap-1.5 transition-all border shrink-0 whitespace-nowrap ${
                  isSimParamsOpen
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-main)] hover:border-emerald-500/50'
                }`}
                title="Configure traffic volume and cache hit ratio"
              >
                <Gauge className="w-3 h-3 text-emerald-400" />
                <span>{trafficRps.toLocaleString()} RPS</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className={cacheHitRate < 50 ? 'text-rose-400' : 'text-emerald-400'}>
                  {cacheHitRate}% Hit
                </span>
                <Sliders className="w-2.5 h-2.5 text-[var(--text-muted)]" />
              </button>

              {/* Floating Parameters Popover (Opens downwards from the top bar) */}
              {isSimParamsOpen && (
                <div
                  className="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-80 rounded-2xl border p-4 shadow-2xl backdrop-blur-2xl space-y-4 animate-in fade-in slide-in-from-top-2 text-xs z-50"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-card)',
                    color: 'var(--text-main)',
                  }}
                >
                  <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: 'var(--border-main)' }}>
                    <div className="flex items-center gap-2 font-semibold text-sm">
                      <Sliders className="w-4 h-4 text-emerald-400" />
                      <span>Traffic & Load Controls</span>
                    </div>
                    <button
                      onClick={() => setIsSimParamsOpen(false)}
                      className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Traffic Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                      <span className="text-[var(--text-secondary)]">Traffic Volume:</span>
                      <span className="font-semibold text-emerald-400">{trafficRps.toLocaleString()} RPS</span>
                    </div>
                    <input
                      type="range"
                      min="500"
                      max="10000"
                      step="250"
                      value={trafficRps}
                      onChange={(e) => setTrafficRps(Number(e.target.value))}
                      className="w-full h-1.5 bg-[var(--bg-input)] rounded-lg appearance-none cursor-pointer accent-emerald-500 border"
                      style={{ borderColor: 'var(--border-main)' }}
                    />
                    <div className="flex justify-between text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                      <span>500 RPS</span>
                      <span>5,000 RPS</span>
                      <span>10,000 RPS</span>
                    </div>
                  </div>

                  {/* Cache Hit Rate Slider */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                      <span className="text-[var(--text-secondary)]">Cache Hit Ratio:</span>
                      <span className={`font-semibold ${cacheHitRate < 50 ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {cacheHitRate}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="99"
                      step="1"
                      value={cacheHitRate}
                      onChange={(e) => setCacheHitRate(Number(e.target.value))}
                      className="w-full h-1.5 bg-[var(--bg-input)] rounded-lg appearance-none cursor-pointer accent-emerald-500 border"
                      style={{ borderColor: 'var(--border-main)' }}
                    />
                    <div className="flex justify-between text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                      <span className="text-rose-400">10% (Stampede)</span>
                      <span className="text-zinc-400">75%</span>
                      <span className="text-emerald-400">99% (Optimal)</span>
                    </div>
                  </div>

                  {/* Quick Presets */}
                  <div className="pt-2 border-t grid grid-cols-3 gap-1.5" style={{ borderColor: 'var(--border-main)' }}>
                    <button
                      onClick={() => {
                        setTrafficRps(2500);
                        setCacheHitRate(90);
                      }}
                      className="px-2 py-1 rounded-lg bg-[var(--bg-input)] hover:bg-[var(--bg-card-hover)] border text-xs font-semibold transition-colors"
                      style={{ borderColor: 'var(--border-main)' }}
                    >
                      Normal
                    </button>
                    <button
                      onClick={() => {
                        setTrafficRps(6500);
                        setCacheHitRate(80);
                      }}
                      className="px-2 py-1 rounded-lg bg-[var(--bg-input)] hover:bg-[var(--bg-card-hover)] border text-xs font-semibold transition-colors"
                      style={{ borderColor: 'var(--border-main)' }}
                    >
                      High Load
                    </button>
                    <button
                      onClick={() => {
                        setTrafficRps(10000);
                        setCacheHitRate(30);
                      }}
                      className="px-2 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-semibold transition-colors"
                    >
                      Stampede
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* Right: Actions — Auto-Discover, View YAML, Save Template, Services shortcut, Deploy CTA, and Drawer Toggle */}
        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          {/* Auto-Discover Live Topology from Docker Engine */}
          <button
            onClick={handleAutoDiscoverTopology}
            disabled={isDiscovering}
            className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 whitespace-nowrap"
            title="Auto-discover running containers and network links directly from Docker"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`} />
            <span>{isDiscovering ? 'Discovering...' : 'Auto-Discover'}</span>
          </button>

          {/* View IaC / YAML Manifest Button */}
          <button
            onClick={() => setIsYamlModalOpen(true)}
            disabled={nodes.length === 0}
            className={`px-2.5 py-1 rounded-lg border font-medium flex items-center gap-1.5 transition-all text-xs shrink-0 whitespace-nowrap ${
              nodes.length === 0
                ? 'border-[var(--border-main)] bg-[var(--bg-card)]/40 text-[var(--text-muted)] cursor-not-allowed'
                : 'border-[var(--border-card)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-hover)] text-[var(--text-main)] hover:border-emerald-500/40'
            }`}
            title="Inspect generated Kubernetes & Docker Compose manifests"
          >
            <FileCode className="w-3.5 h-3.5 text-emerald-400" />
            <span>View YAML</span>
          </button>

          {/* Save Template Button */}
          <button
            onClick={() => setIsSaveTemplateOpen(true)}
            className="px-2.5 py-1 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 whitespace-nowrap"
            title="Save current canvas system design (components, wires, and boundary containers) as a reusable template"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-sky-400" />
            <span>Save Template</span>
          </button>

          {/* View in Services Quick Nav */}
          {onNavigateToServices && nodes.some((n) => n.isDeployed) && (
            <button
              onClick={onNavigateToServices}
              className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 whitespace-nowrap"
              title="View deployed cluster instances in Installed Services"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Services ({nodes.filter((n) => n.isDeployed).length})</span>
            </button>
          )}

          {/* 1-CLICK LIVE DEPLOY TO BACKEND DOCKER CLUSTER */}
          <button
            onClick={() => {
              if (onDeployTopology) onDeployTopology();
            }}
            disabled={isDeploying || nodes.length === 0}
            className={`px-3 py-1 rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-md active:scale-95 transition-all shrink-0 whitespace-nowrap ${
              nodes.length === 0
                ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            }`}
          >
            {isDeploying ? (
              <>
                <span className="w-3 h-3 rounded-full border-2 border-slate-950 border-t-transparent animate-spin" />
                <span>Deploying...</span>
              </>
            ) : (
              <>
                <span>
                  {nodes.length > 0 && nodes.every((n) => n.isDeployed)
                    ? 'Redeploy Topology'
                    : 'Deploy Topology Live'}
                </span>
                <ArrowRight className="w-3 h-3" />
              </>
            )}
          </button>

          {/* Palette Drawer Toggle */}
          <button
            onClick={() => setIsRightDrawerOpen(!isRightDrawerOpen)}
            className="p-1.5 rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)] transition-colors"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-card)',
            }}
            title={isRightDrawerOpen ? 'Collapse Studio Palette' : 'Expand Studio Palette'}
          >
            {isRightDrawerOpen ? (
              <PanelRightClose className="w-4 h-4 text-emerald-400" />
            ) : (
              <PanelRightOpen className="w-4 h-4 text-[var(--text-secondary)]" />
            )}
          </button>
        </div>
      </div>

      {/* 2. MAIN STUDIO WORKSPACE BODY */}
      <div className="relative flex-1 w-full overflow-hidden flex">
        {/* CENTRAL SPATIAL CANVAS STAGE */}
        {/* CENTRAL SPATIAL CANVAS STAGE */}
        <div
          ref={containerRef}
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleCanvasMouseMove}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className={`relative flex-1 h-full overflow-hidden ${
            activeTool === 'hand' ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          }`}
        >
          {/* Dynamic Background Grid with Icon Toggle */}
          {gridType === 'dot' && (
            <div
              className="absolute inset-0 pointer-events-none opacity-30"
              style={{
                backgroundImage: `radial-gradient(#3f3f46 1.2px, transparent 1.2px)`,
                backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
                backgroundPosition: `${pan.x}px ${pan.y}px`,
              }}
            />
          )}
          {gridType === 'line' && (
            <div
              className="absolute inset-0 pointer-events-none opacity-20"
              style={{
                backgroundImage: `linear-gradient(to right, #27272a 1px, transparent 1px), linear-gradient(to bottom, #27272a 1px, transparent 1px)`,
                backgroundSize: `${32 * zoom}px ${32 * zoom}px`,
                backgroundPosition: `${pan.x}px ${pan.y}px`,
              }}
            />
          )}

          {/* COMPACT & MEANINGFUL FLOATING DOCK TOOLBAR (WITH RED-BOXED SYSTEM DESIGN TOOLS) */}
          <div className="absolute top-4 left-6 z-20 flex items-center gap-1.5 p-1 rounded-xl bg-[#121215]/95 border border-zinc-800 shadow-2xl backdrop-blur-md text-xs">
            {/* Segmented Tool: Pointer vs Hand */}
            <div className="flex items-center bg-zinc-900/90 rounded-lg p-0.5 border border-zinc-800">
              <button
                onClick={() => setActiveTool('select')}
                className={`p-1.5 rounded-md transition-all ${
                  activeTool === 'select'
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="Select & Move (V)"
              >
                <MousePointer className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setActiveTool('hand')}
                className={`p-1.5 rounded-md transition-all ${
                  activeTool === 'hand'
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="Pan Canvas (H)"
              >
                <Hand className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Reset View */}
            <button
              onClick={handleResetView}
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
              title="Reset View (100% Zoom & Centered)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div className="h-4 w-px bg-zinc-800" />

            {/* Zoom Controls */}
            <div className="flex items-center gap-0.5 px-0.5">
              <button onClick={() => adjustZoom(-0.1)} className="p-1 text-zinc-400 hover:text-white rounded hover:bg-zinc-800" title="Zoom Out (-)">
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="text-xs font-medium tabular-nums text-zinc-400 hover:text-white px-1 py-0.5 rounded hover:bg-zinc-800 min-w-[38px] text-center"
                title="Set Zoom to 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button onClick={() => adjustZoom(0.1)} className="p-1 text-zinc-400 hover:text-white rounded hover:bg-zinc-800" title="Zoom In (+)">
                <ZoomIn className="w-3 h-3" />
              </button>
              <button onClick={handleFitToScreen} className="p-1 text-zinc-400 hover:text-white rounded hover:bg-zinc-800" title="Fit to Screen">
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>

            <div className="h-4 w-px bg-zinc-800" />

            {/* SYSTEM DESIGN ARCHITECTURE TOOLS (RED BOX: T, RECT, CIRCLE, WIRE, TRASH) */}
            <div className="flex items-center gap-0.5 bg-zinc-900/90 rounded-lg p-0.5 border border-zinc-700/80 ring-1 ring-sky-500/20">
              {/* Text Annotation Tool */}
              <button
                onClick={() => {
                  setActiveTool(activeTool === 'text' ? 'select' : 'text');
                  if (activeTool !== 'text') {
                    showStudioToast('Click anywhere on canvas to place Text Annotation', 'info');
                  }
                }}
                className={`p-1.5 rounded-md transition-all ${
                  activeTool === 'text'
                    ? 'bg-sky-500 text-white font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-sky-400 hover:bg-zinc-800'
                }`}
                title="Text Annotation Tool (T) - Click canvas to place"
              >
                <Type className="w-3.5 h-3.5" />
              </button>

              {/* Rectangle / Boundary Enclave Tool */}
              <button
                onClick={() => {
                  setActiveTool(activeTool === 'rect' ? 'select' : 'rect');
                  if (activeTool !== 'rect') {
                    showStudioToast('Click anywhere on canvas to place Boundary Enclave', 'info');
                  }
                }}
                className={`p-1.5 rounded-md transition-all ${
                  activeTool === 'rect'
                    ? 'bg-sky-500 text-white font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-sky-400 hover:bg-zinc-800'
                }`}
                title="Rectangle Boundary Enclave (PCI-DSS / Subnet / VPC)"
              >
                <Square className="w-3.5 h-3.5" />
              </button>

              {/* Circle / Security Zone Tool */}
              <button
                onClick={() => {
                  setActiveTool(activeTool === 'circle' ? 'select' : 'circle');
                  if (activeTool !== 'circle') {
                    showStudioToast('Click anywhere on canvas to place Security Zone', 'info');
                  }
                }}
                className={`p-1.5 rounded-md transition-all ${
                  activeTool === 'circle'
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-emerald-400 hover:bg-zinc-800'
                }`}
                title="Circular Security Zone / DMZ"
              >
                <Circle className="w-3.5 h-3.5" />
              </button>

              {/* Wire Pencil Tool */}
              <button
                onClick={() => {
                  showStudioToast('Click on any component port (green pin) to draw wire connection', 'info');
                }}
                className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all"
                title="Wire Connection Tool (Click green pin on any component)"
              >
                <PenTool className="w-3.5 h-3.5" />
              </button>

              {/* Contextual Delete Tool */}
              <button
                onClick={handleDeleteSelected}
                disabled={selectedNodeIds.size === 0 && !selectedWireId && !selectedShapeId}
                className={`p-1.5 rounded-md transition-all ${
                  selectedNodeIds.size > 0 || selectedWireId || selectedShapeId
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500 hover:text-white cursor-pointer shadow-sm animate-pulse'
                    : 'text-zinc-600 cursor-not-allowed opacity-40'
                }`}
                title={
                  selectedShapeId
                    ? 'Delete selected shape boundary'
                    : selectedWireId
                    ? 'Delete selected wire'
                    : selectedNodeIds.size > 0
                    ? `Delete ${selectedNodeIds.size} selected node(s)`
                    : 'Select node, wire, or shape to delete'
                }
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="h-4 w-px bg-zinc-800" />

            {/* Select Whole System Button */}
            <button
              onClick={() => {
                if (selectedNodeIds.size === nodes.length && nodes.length > 0) {
                  setSelectedNodeIds(new Set());
                } else {
                  setSelectedNodeIds(new Set(nodes.map((n) => n.id)));
                }
                setSelectedWireId(null);
                setSelectedShapeId(null);
              }}
              className={`px-2 py-1 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
                selectedNodeIds.size === nodes.length && nodes.length > 0
                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
              title="Select all nodes (Cmd+A)"
            >
              <Layers className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-xs font-semibold">System</span>
              <span className="text-xs font-semibold tabular-nums text-zinc-500">
                ({selectedNodeIds.size}/{nodes.length})
              </span>
            </button>

            <div className="h-4 w-px bg-zinc-800" />

            {/* GRID ICON TOGGLE */}
            <button
              onClick={() =>
                setGridType((prev) => (prev === 'dot' ? 'line' : prev === 'line' ? 'none' : 'dot'))
              }
              className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
              title={`Grid: ${gridType.toUpperCase()}`}
            >
              {gridType === 'dot' ? (
                <Grid className="w-3.5 h-3.5 text-emerald-400" />
              ) : gridType === 'line' ? (
                <Hash className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Square className="w-3.5 h-3.5 text-zinc-500" />
              )}
            </button>
          </div>

          {/* FLOATING TOAST NOTIFICATION */}
          {toastAlert && (
            <div
              className={`absolute top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl text-xs font-semibold shadow-2xl flex items-center gap-2 border animate-in fade-in slide-in-from-top-2 ${
                toastAlert.type === 'error'
                  ? 'bg-rose-950/90 text-rose-200 border-rose-800'
                  : toastAlert.type === 'success'
                  ? 'bg-emerald-950/90 text-emerald-200 border-emerald-800'
                  : 'bg-zinc-900/90 text-zinc-200 border-zinc-700'
              }`}
            >
              {toastAlert.type === 'error' && <XCircle className="w-4 h-4 text-rose-400" />}
              {toastAlert.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
              {toastAlert.type === 'info' && <Activity className="w-4 h-4 text-zinc-400" />}
              <span>{toastAlert.message}</span>
            </div>
          )}

          {/* CONNECTION ELIGIBILITY PREVIEW TOOLTIP */}
          {connectingSourceId && validationTooltip && (
            <div
              className={`absolute top-20 right-1/2 translate-x-1/2 z-40 px-3.5 py-1.5 rounded-xl text-xs font-medium border shadow-2xl flex items-center gap-2 backdrop-blur-md ${
                validationTooltip.valid
                  ? 'bg-emerald-950/90 text-emerald-300 border-emerald-700'
                  : 'bg-rose-950/90 text-rose-300 border-rose-700'
              }`}
            >
              {validationTooltip.valid ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-400" />
              )}
              <span>{validationTooltip.text}</span>
            </div>
          )}

          {/* CLEAN WATERMARK HINT (ONLY WHEN CANVAS HAS 0 NODES AND 0 SHAPES) */}
          {nodes.length === 0 && shapes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-10">
              <div className="text-center space-y-2 opacity-40">
                <div className="w-10 h-10 rounded-xl bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center mx-auto text-zinc-400">
                  <Box className="w-5 h-5" />
                </div>
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Canvas is empty • Drag components or load a template
                </p>
              </div>
            </div>
          )}

          {/* TRANSFORMABLE CANVAS STAGE */}
          <div
            className="absolute inset-0 origin-top-left transition-transform duration-75"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            {/* SVG LAYER: DYNAMIC BEZIER WIRES & FLOWING PACKETS */}
            <svg className="absolute inset-0 w-[5000px] h-[5000px] pointer-events-none overflow-visible">
              <defs>
                <linearGradient id="wireNominal" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#00e599" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.85" />
                </linearGradient>
                <linearGradient id="wirePartition" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#e11d48" stopOpacity="0.9" />
                </linearGradient>
                <linearGradient id="wireLatency" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#d97706" stopOpacity="0.9" />
                </linearGradient>
              </defs>

              {/* TENTATIVE RUBBERBAND WIRE FOLLOWING CURSOR */}
              {connectingSourceNode && cursorCanvasPos && (
                <g>
                  {(() => {
                    const x1 = tentativeStartX;
                    const y1 = tentativeStartY;
                    const x2 = cursorCanvasPos.x;
                    const y2 = cursorCanvasPos.y;
                    const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
                    const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                    const isHoverValid = validationTooltip ? validationTooltip.valid : true;
                    return (
                      <path
                        d={path}
                        stroke={validationTooltip && !isHoverValid ? '#f43f5e' : '#00e599'}
                        strokeWidth="2.5"
                        strokeDasharray="5 5"
                        fill="none"
                        className="animate-pulse"
                      />
                    );
                  })()}
                </g>
              )}

              {/* RENDER ACTIVE CONNECTIONS WITH HOVER/SELECT/DELETE HITBOX */}
              {connections.map((conn) => {
                const wireId = conn.id || `${conn.fromNodeId || conn.from}-${conn.toNodeId || conn.to}`;
                const fromId = conn.fromNodeId || conn.from;
                const toId = conn.toNodeId || conn.to;
                const fromNode = nodes.find((n) => n.id === fromId);
                const toNode = nodes.find((n) => n.id === toId);
                if (!fromNode || !toNode) return null;

                const fromWidth = Math.max(fromNode.width || 240, 240);
                const x1 = fromNode.x + fromWidth;
                const y1 = fromNode.y + fromNode.height / 2;
                const x2 = toNode.x;
                const y2 = toNode.y + toNode.height / 2;

                // Subtle vertical branching offset for nodes with multiple outgoing connections
                const outgoingWires = connections.filter((c) => (c.fromNodeId || c.from) === fromId);
                const wireIndex = outgoingWires.findIndex(
                  (c) => (c.id || `${c.fromNodeId || c.from}-${c.toNodeId || c.to}`) === wireId
                );
                const branchOffset = outgoingWires.length > 1
                  ? (wireIndex - (outgoingWires.length - 1) / 2) * 8
                  : 0;

                const effectiveY1 = y1 + branchOffset;
                const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
                const pathData = `M ${x1} ${effectiveY1} C ${x1 + dx} ${effectiveY1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

                const isPartitioned = isPartitionActive;
                const isHighLatency = isLatencySpikeActive;
                const isSelected = selectedWireId === wireId;
                const isHovered = hoveredWireId === wireId;

                const wireStroke = isPartitioned
                  ? 'url(#wirePartition)'
                  : isHighLatency
                  ? 'url(#wireLatency)'
                  : isSelected
                  ? '#00e599'
                  : 'url(#wireNominal)';

                // Midpoint for delete badge
                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;

                return (
                  <g
                    key={wireId}
                    className="wire-interactive pointer-events-auto"
                    onMouseEnter={() => setHoveredWireId(wireId)}
                    onMouseLeave={() => setHoveredWireId(null)}
                  >
                    {/* Transparent Clickable Hitbox */}
                    <path
                      d={pathData}
                      stroke="transparent"
                      strokeWidth="24"
                      fill="none"
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedWireId(wireId);
                        setSelectedNodeIds(new Set());
                      }}
                    />

                    {/* Dark Shadow Backdrop */}
                    <path d={pathData} stroke="#09090b" strokeWidth="6" fill="none" />

                    {/* Main Colored Wire */}
                    <path
                      d={pathData}
                      stroke={wireStroke}
                      strokeWidth={isSelected ? '3.5' : '2.5'}
                      strokeDasharray={isPartitioned ? '6 6' : undefined}
                      fill="none"
                    />

                    {/* Animated Flowing Packet Stream */}
                    {!isPartitioned && isSimulating && (
                      <g className="pointer-events-none">
                        <path
                          d={pathData}
                          stroke="#00e599"
                          strokeWidth="2.5"
                          strokeDasharray="6 24"
                          fill="none"
                          className="wire-flow"
                          style={{
                            animationDuration: packetAnimationDuration,
                          }}
                        />
                        <circle r="3.5" fill="#00e599" className="packet-glow">
                          <animateMotion
                            path={pathData}
                            dur={packetAnimationDuration}
                            repeatCount="indefinite"
                          />
                        </circle>
                        <circle r="3" fill="#34d399" opacity="0.85" className="packet-glow">
                          <animateMotion
                            path={pathData}
                            dur={packetAnimationDuration}
                            begin={`${(effectiveDurationSec / 2).toFixed(2)}s`}
                            repeatCount="indefinite"
                          />
                        </circle>
                      </g>
                    )}

                    {/* Wire Midpoint Badge: Type & Quick Delete on Hover/Select */}
                    {(isSelected || isHovered) && (
                      <g
                        transform={`translate(${midX}, ${midY})`}
                        className="cursor-pointer"
                        onClick={(e) => handleDeleteSingleWire(e, wireId)}
                      >
                        <rect
                          x="-36"
                          y="-11"
                          width="72"
                          height="22"
                          rx="6"
                          fill="#18181b"
                          stroke={isSelected ? '#00e599' : '#f43f5e'}
                          strokeWidth="1.2"
                        />
                        <text
                          x="-14"
                          y="4"
                          fill="#e4e4e7"
                          fontSize="9"
                          fontFamily="monospace"
                          fontWeight="bold"
                        >
                          {(conn.wireType || 'TCP').toUpperCase()}
                        </text>
                        <circle cx="24" cy="0" r="6" fill="#f43f5e" />
                        <line x1="21.5" y1="-2.5" x2="26.5" y2="2.5" stroke="#ffffff" strokeWidth="1.2" />
                        <line x1="26.5" y1="-2.5" x2="21.5" y2="2.5" stroke="#ffffff" strokeWidth="1.2" />
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* SHAPES LAYER (BOUNDARIES, ENCLAVES, ZONES, AND TEXT ANNOTATIONS) */}
            {shapes.map((shape) => {
              const isSelected = selectedShapeId === shape.id;
              const borderColor = shape.color || '#3b82f6';
              const isCircle = shape.type === 'circle';

              if (shape.type === 'text') {
                return (
                  <div
                    key={shape.id}
                    className={`shape-interactive absolute rounded-xl p-2.5 transition-all select-none z-10 ${
                      isSelected ? 'ring-2 ring-sky-400 shadow-xl' : 'hover:ring-1 hover:ring-sky-400/40 shadow-md'
                    }`}
                    style={{
                      left: `${shape.x}px`,
                      top: `${shape.y}px`,
                      minWidth: `${shape.width || 200}px`,
                      backgroundColor: 'rgba(15, 23, 42, 0.88)',
                      border: `1.5px solid ${borderColor}`,
                      backdropFilter: 'blur(8px)',
                    }}
                    onMouseDown={(e) => handleShapeMouseDown(e, shape.id)}
                  >
                    <div className="flex items-center justify-between gap-2 pb-1 border-b border-zinc-700/60">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 flex-1 min-w-0">
                        <Type className="w-3.5 h-3.5 shrink-0" />
                        <input
                          type="text"
                          value={shape.title}
                          onChange={(e) => updateShapeTitle(shape.id, e.target.value)}
                          onMouseDown={(e) => e.stopPropagation()}
                          className="bg-transparent text-xs font-bold text-white focus:outline-none focus:border-b focus:border-sky-400 w-full"
                        />
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteShape(shape.id);
                        }}
                        className="p-0.5 text-zinc-500 hover:text-rose-400 rounded shrink-0"
                        title="Delete text annotation"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="pt-1.5 text-xs text-zinc-300">
                      <input
                        type="text"
                        value={shape.subtitle || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setShapes((prev) => prev.map((s) => (s.id === shape.id ? { ...s, subtitle: val } : s)));
                        }}
                        placeholder="Type notes or label..."
                        onMouseDown={(e) => e.stopPropagation()}
                        className="w-full bg-transparent text-xs text-zinc-300 focus:outline-none focus:border-b focus:border-sky-400/60"
                      />
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={shape.id}
                  className={`shape-interactive absolute transition-all select-none z-[5] ${
                    isCircle ? 'rounded-full' : 'rounded-2xl'
                  } ${isSelected ? 'ring-2 ring-emerald-400 shadow-xl' : 'hover:ring-1 hover:ring-zinc-400/40'}`}
                  style={{
                    left: `${shape.x}px`,
                    top: `${shape.y}px`,
                    width: `${shape.width}px`,
                    height: `${shape.height}px`,
                    border: `2px ${shape.borderStyle || 'dashed'} ${borderColor}`,
                    backgroundColor: `${borderColor}0a`,
                  }}
                  onMouseDown={(e) => handleShapeMouseDown(e, shape.id)}
                >
                  {/* Boundary Header Pill */}
                  <div
                    className={`absolute top-2 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-lg backdrop-blur-md border shadow-md ${
                      isCircle ? 'left-1/2 -translate-x-1/2 top-4' : ''
                    }`}
                    style={{
                      backgroundColor: 'rgba(15, 23, 42, 0.92)',
                      borderColor: borderColor,
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: borderColor }}
                    />
                    <input
                      type="text"
                      value={shape.title}
                      onChange={(e) => updateShapeTitle(shape.id, e.target.value)}
                      className="bg-transparent text-xs font-bold text-white focus:outline-none focus:border-b focus:border-emerald-400 min-w-[90px] max-w-[180px]"
                      title="Click to rename enclave / zone"
                    />

                    {/* Color Dots */}
                    <div className="flex items-center gap-1 pl-1 border-l border-zinc-700">
                      {['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#64748b'].map((c) => (
                        <button
                          key={c}
                          onClick={() => updateShapeColor(shape.id, c)}
                          className={`w-2.5 h-2.5 rounded-full transition-transform ${
                            shape.color === c ? 'scale-125 ring-1 ring-white' : 'hover:scale-110 opacity-70 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c }}
                          title={`Color ${c}`}
                        />
                      ))}
                    </div>

                    {/* Border Style Toggle */}
                    <button
                      onClick={() =>
                        updateShapeBorderStyle(shape.id, shape.borderStyle === 'solid' ? 'dashed' : 'solid')
                      }
                      className="px-1 text-[10px] font-bold uppercase rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                      title={`Toggle style: ${shape.borderStyle || 'dashed'}`}
                    >
                      {shape.borderStyle === 'solid' ? 'Solid' : 'Dash'}
                    </button>

                    {/* Delete button */}
                    <button
                      onClick={() => deleteShape(shape.id)}
                      className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors ml-0.5"
                      title="Delete enclave boundary"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Resize Handle at Bottom-Right */}
                  <div
                    className="absolute bottom-1 right-1 w-5 h-5 flex items-center justify-center cursor-nwse-resize text-zinc-500 hover:text-emerald-400 transition-colors z-20"
                    onMouseDown={(e) => handleResizeMouseDown(e, shape.id, shape.width, shape.height)}
                    title="Drag to resize boundary"
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
                      <circle cx="8" cy="8" r="1.5" />
                      <circle cx="8" cy="4" r="1.5" />
                      <circle cx="4" cy="8" r="1.5" />
                    </svg>
                  </div>
                </div>
              );
            })}

            {/* NODES LAYER */}
            {nodes.map((node) => {
              const isSelected = selectedNodeIds.has(node.id) || inspectedNodeId === node.id;
              const isCrashed = crashedNodeIds.has(node.id);
              const isTargetCandidate = connectingSourceId && connectingSourceId !== node.id;
              const isHoveredTarget = hoveredTargetNodeId === node.id;

              // Compute real live metrics
              const metrics = computeNodeMetrics(node);
              const isOverloaded = metrics.isOverloaded;

              const getArchetypeMeta = (archetype: string) => {
                const a = archetype.toLowerCase();
                if (['postgres', 'postgresql', 'clickhouse', 'mongodb'].includes(a)) {
                  return {
                    icon: <Database className="w-3.5 h-3.5 text-sky-400" />,
                    bg: 'bg-sky-500/15 border-sky-500/30',
                    tag: 'postgres:16-alpine',
                  };
                }
                if (['redis', 'memcached', 'dragonfly'].includes(a)) {
                  return {
                    icon: <Zap className="w-3.5 h-3.5 text-rose-400" />,
                    bg: 'bg-rose-500/15 border-rose-500/30',
                    tag: 'redis:7.2-alpine',
                  };
                }
                if (['kafka', 'rabbitmq', 'nats'].includes(a)) {
                  return {
                    icon: <Layers className="w-3.5 h-3.5 text-purple-400" />,
                    bg: 'bg-purple-500/15 border-purple-500/30',
                    tag: 'apache/kafka:3.7',
                  };
                }
                if (['ai-engine', 'fastapi'].includes(a)) {
                  return {
                    icon: <Cpu className="w-3.5 h-3.5 text-teal-400" />,
                    bg: 'bg-teal-500/15 border-teal-500/30',
                    tag: 'fastapi-ai:latest',
                  };
                }
                if (['nginx', 'kong', 'envoy', 'traefik'].includes(a)) {
                  return {
                    icon: <Shield className="w-3.5 h-3.5 text-emerald-400" />,
                    bg: 'bg-emerald-500/15 border-emerald-500/30',
                    tag: `${a}:latest`,
                  };
                }
                if (['payment-api'].includes(a)) {
                  return {
                    icon: <Server className="w-3.5 h-3.5 text-amber-400" />,
                    bg: 'bg-amber-500/15 border-amber-500/30',
                    tag: 'go-payment:v1.4',
                  };
                }
                return {
                  icon: <Box className="w-3.5 h-3.5 text-indigo-400" />,
                  bg: 'bg-indigo-500/15 border-indigo-500/30',
                  tag: `${archetype}:latest`,
                };
              };

              const archetypeMeta = getArchetypeMeta(node.archetype);

              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node.id)}
                  style={{
                    transform: `translate(${node.x}px, ${node.y}px)`,
                    width: `${Math.max(node.width || 270, 270)}px`,
                    height: `${(node.replicas || 1) > 1 ? Math.max(node.height, 126) : Math.max(node.height, 116)}px`,
                    backgroundColor: isCrashed ? undefined : 'var(--bg-card)',
                  }}
                  className={`canvas-node group absolute rounded-xl select-none transition-all cursor-move border ${
                    isCrashed
                      ? 'bg-rose-500/10 border-rose-500/60 shadow-sm z-20'
                      : isOverloaded
                      ? 'border-amber-500/60 shadow-sm z-20'
                      : isSelected
                      ? 'border-emerald-500 ring-1 ring-emerald-500/50 shadow-md z-20'
                      : isHoveredTarget
                      ? 'border-emerald-500/60 shadow-sm z-20'
                      : isTargetCandidate
                      ? 'border-emerald-500/40 shadow-sm z-20'
                      : 'border-[var(--border-card)] hover:border-[var(--border-card-hover)] shadow-sm z-10'
                  }`}
                >
                  {/* In-Port Magnet Pin with Generous Click Hitbox */}
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePortClick(e, node.id, 'in');
                    }}
                    onMouseEnter={() => handlePortHover(node.id, 'in')}
                    onMouseLeave={handlePortLeave}
                    className="port-pin absolute -left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center cursor-pointer z-30"
                    title="In-Port (Click to attach incoming wire)"
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                        isTargetCandidate
                          ? 'bg-emerald-400 border-white scale-110 ring-2 ring-emerald-500/40'
                          : 'border-emerald-500 hover:scale-110 hover:bg-emerald-400'
                      }`}
                      style={{
                        backgroundColor: isTargetCandidate ? undefined : 'var(--bg-card)',
                      }}
                    />
                  </div>

                  {/* Out-Port Magnet Pin with Generous Click Hitbox */}
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePortClick(e, node.id, 'out');
                    }}
                    className="port-pin absolute -right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center cursor-pointer z-30"
                    title="Out-Port (Click to initiate wire connection)"
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full border-2 transition-all ${
                        connectingSourceId === node.id
                          ? 'bg-emerald-400 border-white scale-110 ring-2 ring-emerald-500/40'
                          : 'border-emerald-500 hover:scale-110 hover:bg-emerald-400'
                      }`}
                      style={{
                        backgroundColor: connectingSourceId === node.id ? undefined : 'var(--bg-card)',
                      }}
                    />
                  </div>

                  {/* Content Container */}
                  <div className="p-2.5 flex flex-col justify-between h-full">
                    {/* Top Row: Icon, Title + Subtitle, Status & Actions */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 overflow-hidden flex-1 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg shrink-0 border flex items-center justify-center shadow-xs ${archetypeMeta.bg}`}
                        >
                          {archetypeMeta.icon}
                        </div>
                        <div className="overflow-hidden min-w-0 flex-1">
                          <div
                            className="font-bold text-xs truncate leading-tight"
                            style={{ color: 'var(--text-main)' }}
                            title={node.title}
                          >
                            {node.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate font-mono mt-0.5">
                            {(node as any).image || archetypeMeta.tag}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        {isCrashed ? (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/25">
                            Crashed
                          </span>
                        ) : isOverloaded ? (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/25">
                            {metrics.statusLabel}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            Running
                          </span>
                        )}

                        {/* Node Menu / Config Trigger */}
                        <button
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfigModalNode(node);
                          }}
                          className="p-1 rounded text-zinc-400 hover:text-white hover:bg-[var(--bg-card-hover)] transition-colors"
                          title="Node Options"
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Middle Row: Dual Side-by-Side CPU & MEM Horizontal Progress Gauges */}
                    <div className="grid grid-cols-2 gap-2 text-xs font-semibold tabular-nums text-[var(--text-secondary)] pt-1">
                      <div>
                        <div className="flex justify-between pb-0.5 text-[11px]">
                          <span className="text-[var(--text-muted)]">CPU</span>
                          <span className={metrics.cpuPercent > 80 ? 'text-rose-400' : 'text-[var(--text-main)]'}>
                            {metrics.cpuPercent}%
                          </span>
                        </div>
                        <div
                          className="w-full h-1 rounded-full overflow-hidden border"
                          style={{
                            backgroundColor: 'var(--bg-input)',
                            borderColor: 'var(--border-main)',
                          }}
                        >
                          <div
                            className={`h-full transition-all duration-300 ${
                              metrics.cpuPercent > 85 ? 'bg-rose-500' : metrics.cpuPercent > 65 ? 'bg-amber-400' : 'bg-emerald-400'
                            }`}
                            style={{ width: `${Math.min(100, metrics.cpuPercent)}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between pb-0.5 text-[11px]">
                          <span className="text-[var(--text-muted)]">MEM</span>
                          <span className="text-[var(--text-main)]">{metrics.memoryMb}MB</span>
                        </div>
                        <div
                          className="w-full h-1 rounded-full overflow-hidden border"
                          style={{
                            backgroundColor: 'var(--bg-input)',
                            borderColor: 'var(--border-main)',
                          }}
                        >
                          <div
                            className="h-full bg-sky-400 transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.round(metrics.memoryMb / 10))}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Bottom Row: Realistic RPS, Latency, and Replicas */}
                    <div
                      className="pt-1.5 border-t flex items-center justify-between text-xs font-semibold tabular-nums text-[var(--text-secondary)]"
                      style={{ borderColor: 'var(--border-main)' }}
                    >
                      <div className="flex items-center gap-1">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isCrashed
                              ? 'bg-rose-500'
                              : isOverloaded
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                          }`}
                        />
                        <span>{metrics.rps.toLocaleString()} req/s</span>
                      </div>

                      {node.archetype === 'postgres' ? (
                        <span className={metrics.poolActive >= 95 ? 'text-amber-500 font-bold' : ''}>
                          Pool: {metrics.poolActive}/{metrics.poolMax}
                        </span>
                      ) : (
                        <span>{metrics.latency} ms</span>
                      )}

                      <span className="text-[var(--text-muted)]">{node.replicas || 1} rep</span>
                    </div>

                    {/* Small Replica Containers Pod Strip */}
                    {(node.replicas || 1) > 1 && (
                      <div
                        className="pt-1 border-t flex items-center justify-between"
                        style={{ borderColor: 'var(--border-main)' }}
                      >
                        <span className="text-[11px] font-semibold text-[var(--text-muted)]">Pods:</span>
                        <div className="flex items-center gap-1 flex-wrap justify-end">
                          {Array.from({ length: Math.min(node.replicas || 1, 6) }).map((_, rIdx) => (
                            <div
                              key={rIdx}
                              className="flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-semibold tabular-nums"
                              style={{
                                backgroundColor: 'var(--bg-input)',
                                borderColor: 'var(--border-main)',
                                color: 'var(--text-secondary)',
                              }}
                              title={`Pod Container #${rIdx + 1} (${node.title})`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isCrashed
                                    ? 'bg-rose-400'
                                    : isOverloaded
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-400'
                                }`}
                              />
                              <span>c{rIdx + 1}</span>
                            </div>
                          ))}
                          {(node.replicas || 1) > 6 && (
                            <span className="text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
                              +{(node.replicas || 1) - 6}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* MARQUEE SELECTION BOX */}
            {isMarqueeSelecting && marqueeBox && (
              <div
                className="absolute border border-emerald-400/80 bg-emerald-500/10 pointer-events-none rounded-lg"
                style={{
                  left: `${Math.min(marqueeBox.startX, marqueeBox.currentX)}px`,
                  top: `${Math.min(marqueeBox.startY, marqueeBox.currentY)}px`,
                  width: `${Math.abs(marqueeBox.currentX - marqueeBox.startX)}px`,
                  height: `${Math.abs(marqueeBox.currentY - marqueeBox.startY)}px`,
                }}
              />
            )}
          </div>

          {/* 4. REAL-TIME APM TELEMETRY & DIAGNOSTICS INSPECTOR (WHEN NODE SELECTED - DRAGGABLE) */}
          {inspectedNode && inspectedMetrics && (
            <div
              className="inspector-panel absolute z-30 w-[420px] max-w-[calc(100vw-400px)] rounded-2xl bg-[#121215]/95 border border-zinc-700/80 shadow-2xl backdrop-blur-md p-4 text-xs space-y-3 animate-in fade-in select-none"
              style={
                inspectorPos
                  ? { left: `${inspectorPos.x}px`, top: `${inspectorPos.y}px` }
                  : { bottom: '24px', left: '24px' }
              }
            >
              {/* Draggable Header */}
              <div
                onMouseDown={handleInspectorDragStart}
                className="flex items-center justify-between pb-2 border-b border-zinc-800 cursor-grab active:cursor-grabbing select-none"
                title="Click and drag to reposition inspector anywhere on canvas"
              >
                <div className="flex items-center gap-2">
                  <GripHorizontal className="w-3.5 h-3.5 text-zinc-500 hover:text-zinc-300 mr-0.5 shrink-0" />
                  <div className="p-1.5 rounded-lg bg-zinc-800 text-emerald-400 shrink-0">
                    {getArchetypeIcon(inspectedNode.archetype)}
                  </div>
                  <div>
                    <div className="font-bold text-white text-sm flex items-center gap-2">
                      <span>{inspectedNode.title}</span>
                      <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                        :{inspectedNode.port}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 font-medium">
                      Archetype: {inspectedNode.archetype} • ID: <span className="font-mono text-zinc-300">{inspectedNode.id}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => setInspectedNodeId(null)}
                    className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Replica Autoscaler Controls */}
              <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Horizontal Pod Autoscaler (HPA)</span>
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    Scale replicas to distribute load and relieve bottlenecks
                  </div>
                </div>

                <div className="flex items-center gap-2 tabular-nums">
                  <button
                    onClick={() => handleScaleReplicas(inspectedNode.id, -1)}
                    disabled={(inspectedNode.replicas || 1) <= 1}
                    className="w-6 h-6 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white font-semibold flex items-center justify-center transition-colors text-xs"
                  >
                    -
                  </button>
                  <span className="text-xs font-semibold text-emerald-400 px-1">
                    {inspectedNode.replicas || 1}
                  </span>
                  <button
                    onClick={() => handleScaleReplicas(inspectedNode.id, 1)}
                    disabled={(inspectedNode.replicas || 1) >= 10}
                    className="w-6 h-6 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-white font-semibold flex items-center justify-center transition-colors text-xs"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Telemetry Metric Grid */}
              <div className="grid grid-cols-4 gap-2">
                <div className="p-2.5 rounded-xl bg-black/40 border border-zinc-800/80">
                  <div className="text-xs text-zinc-500 uppercase font-semibold tracking-wider">Throughput</div>
                  <div className="text-sm font-semibold text-white mt-0.5 tabular-nums">
                    {inspectedMetrics.rps.toLocaleString()} <span className="text-xs font-normal text-zinc-400">RPS</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-black/40 border border-zinc-800/80">
                  <div className="text-xs text-zinc-500 uppercase font-semibold tracking-wider">P99 Latency</div>
                  <div
                    className={`text-sm font-semibold mt-0.5 tabular-nums ${
                      inspectedMetrics.latency > 80 ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {inspectedMetrics.latency} <span className="text-xs font-normal text-zinc-400">ms</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-black/40 border border-zinc-800/80">
                  <div className="text-xs text-zinc-500 uppercase font-semibold tracking-wider">CPU Usage</div>
                  <div
                    className={`text-sm font-semibold mt-0.5 tabular-nums ${
                      inspectedMetrics.cpuPercent > 90 ? 'text-rose-400' : 'text-zinc-200'
                    }`}
                  >
                    {inspectedMetrics.cpuPercent}%
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-black/40 border border-zinc-800/80">
                  <div className="text-xs text-zinc-500 uppercase font-semibold tracking-wider">Error Rate</div>
                  <div
                    className={`text-sm font-semibold mt-0.5 tabular-nums ${
                      inspectedMetrics.errorRate > 0 ? 'text-rose-400' : 'text-zinc-200'
                    }`}
                  >
                    {inspectedMetrics.errorRate}%
                  </div>
                </div>
              </div>

              {/* Database Connection Pool / Queue Monitor */}
              {inspectedNode.archetype === 'postgres' && (
                <div className="p-2.5 rounded-xl bg-black/40 border border-zinc-800/80 space-y-1.5 text-xs font-medium">
                  <div className="flex items-center justify-between text-zinc-400 font-semibold tabular-nums">
                    <span>Active Connection Pool:</span>
                    <span className={inspectedMetrics.poolActive >= 95 ? 'text-rose-400 font-bold' : 'text-zinc-200'}>
                      {inspectedMetrics.poolActive} / {inspectedMetrics.poolMax} Conns
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        inspectedMetrics.poolActive >= 95
                          ? 'bg-rose-500'
                          : inspectedMetrics.poolActive > 70
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                      }`}
                      style={{ width: `${inspectedMetrics.poolActive}%` }}
                    />
                  </div>
                  {inspectedMetrics.queueDepth > 0 && (
                    <div className="text-xs font-semibold text-amber-400 pt-0.5">
                      ⚠️ Database query queue accumulating: {inspectedMetrics.queueDepth} waiting queries
                    </div>
                  )}
                </div>
              )}

              {/* Live Production Request Stream Logs */}
              <div className="p-2.5 rounded-xl bg-black/70 border border-zinc-800/90 text-xs space-y-1 font-medium">
                <div className="text-zinc-500 flex items-center justify-between uppercase tracking-wider font-semibold">
                  <div className="flex items-center gap-1.5">
                    <Terminal className="w-3 h-3 text-emerald-400" />
                    <span>Live Request Log Stream</span>
                  </div>
                  <span className="text-xs font-semibold text-emerald-400">● LIVE</span>
                </div>
                <div className="max-h-20 overflow-y-auto scrollbar-saas space-y-1 text-zinc-400 pt-1">
                  <div>
                    [{new Date(Date.now() - 1500).toISOString().slice(11, 23)}] HTTP POST /v1/charges 200 OK (3.2ms)
                  </div>
                  {inspectedNode.archetype === 'postgres' && (
                    <div>
                      [{new Date(Date.now() - 1000).toISOString().slice(11, 23)}] SQL SELECT * FROM accounts WHERE id = $1 ({inspectedMetrics.latency}ms)
                    </div>
                  )}
                  {inspectedMetrics.isOverloaded && (
                    <div className="text-amber-400">
                      [{new Date(Date.now() - 500).toISOString().slice(11, 23)}] WARN: worker thread load saturation ({inspectedMetrics.cpuPercent}%)
                    </div>
                  )}
                  {crashedNodeIds.has(inspectedNode.id) && (
                    <div className="text-rose-400">
                      [{new Date().toISOString().slice(11, 23)}] CRITICAL: SIGKILL received. Process exited with code 137.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5. REAL-TIME COLLAPSIBLE TELEMETRY & OBSERVABILITY BOTTOM DRAWER */}
          {nodes.length > 0 && (
            <CanvasBottomMetricsPanel
              nodes={nodes}
              isSimulating={isSimulating}
              simulationTick={simulationTick}
              trafficRps={trafficRps}
              calculatedP99={calculatedP99}
              chaosEvents={chaosEvents}
            />
          )}
        </div>

        {/* RIGHT-SIDE COLLAPSIBLE DRAWER: COMPONENTS & CHAOS ITEMS */}
        <div
          className={`border-l flex flex-col z-30 transition-all duration-200 shrink-0 ${
            isRightDrawerOpen ? 'w-[320px]' : 'w-10'
          }`}
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-main)',
          }}
        >
          {/* Drawer Header & Toggle */}
          <div
            className="p-3 border-b flex items-center justify-between"
            style={{ borderColor: 'var(--border-main)' }}
          >
            {isRightDrawerOpen ? (
              <div className="flex items-center gap-2">
                <span
                  className="font-bold text-xs uppercase tracking-wider"
                  style={{ color: 'var(--text-main)' }}
                >
                  Studio Palette
                </span>
                {isAnyChaosActive && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/30">
                    Chaos Active
                  </span>
                )}
              </div>
            ) : (
              <span
                className="w-full text-center text-xs font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
                P
              </span>
            )}

            <button
              onClick={() => setIsRightDrawerOpen(!isRightDrawerOpen)}
              className="p-1 rounded-lg transition-colors hover:bg-[var(--bg-card-hover)]"
              style={{ color: 'var(--text-secondary)' }}
              title={isRightDrawerOpen ? 'Collapse Palette' : 'Expand Palette'}
            >
              {isRightDrawerOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4 text-emerald-500" />
              )}
            </button>
          </div>

          {/* Drawer Body (When Expanded) */}
          {isRightDrawerOpen && (
            <div className="flex-1 flex flex-col overflow-hidden text-xs">
              {/* Triple Tabs: Components | Chaos Items | Templates */}
              <div
                className="grid grid-cols-3 p-1.5 gap-1 border-b"
                style={{
                  borderColor: 'var(--border-main)',
                  backgroundColor: 'var(--bg-card)',
                }}
              >
                <button
                  onClick={() => setDrawerTab('components')}
                  className={`py-1.5 px-1 rounded-lg font-semibold flex items-center justify-center gap-1 transition-all text-xs ${
                    drawerTab === 'components'
                      ? 'bg-emerald-500 text-slate-950 shadow-sm font-bold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]'
                  }`}
                >
                  <Box className="w-3.5 h-3.5 shrink-0" />
                  <span>Components</span>
                </button>

                <button
                  onClick={() => setDrawerTab('chaos')}
                  className={`py-1.5 px-1 rounded-lg font-semibold flex items-center justify-center gap-1 transition-all text-xs ${
                    drawerTab === 'chaos'
                      ? 'bg-rose-500 text-white shadow-sm font-bold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>Chaos</span>
                </button>

                <button
                  onClick={() => setDrawerTab('templates')}
                  className={`py-1.5 px-1 rounded-lg font-semibold flex items-center justify-center gap-1 transition-all text-xs ${
                    drawerTab === 'templates'
                      ? 'bg-sky-500 text-white shadow-sm font-bold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card-hover)]'
                  }`}
                >
                  <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>Templates</span>
                </button>
              </div>

              {/* TAB 1: COMPONENTS PALETTE (DRAGGABLE & CLICKABLE) */}
              {drawerTab === 'components' && (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                  {/* PINNED TOP CONTROLS: NEVER SCROLLS AWAY */}
                  <div
                    className="p-3 border-b space-y-2.5 shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-main)',
                    }}
                  >
                    {/* Create Custom Component Action */}
                    <button
                      onClick={() => setIsCreateComponentOpen(true)}
                      className="w-full py-2 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm group"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-500 group-hover:scale-125 transition-transform" />
                      <span>Create Custom Component</span>
                    </button>

                    {/* Search Filter with Clear Action */}
                    <div className="relative">
                      <Search
                        className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
                      />
                      <input
                        type="text"
                        value={componentSearch}
                        onChange={(e) => setComponentSearch(e.target.value)}
                        placeholder="Search components or ports..."
                        className="w-full border rounded-lg pl-7 pr-7 py-1.5 text-xs focus:outline-none focus:border-emerald-500 transition-colors"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--border-card)',
                          color: 'var(--text-main)',
                        }}
                      />
                      {componentSearch && (
                        <button
                          onClick={() => setComponentSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 p-0.5"
                          title="Clear search"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Sub-bar: Help Hint & Density Switcher */}
                    <div className="flex items-center justify-between text-xs font-semibold pt-0.5 border-t border-[var(--border-main)]/50">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {filteredCatalog.length} components
                      </span>

                      {/* Density Toggle: Normal (Cards) vs Compact (Dense Rows) */}
                      <div className="flex items-center gap-0.5 rounded p-0.5 bg-[var(--bg-input)] border border-[var(--border-card)]">
                        <button
                          onClick={() => setPaletteDensity('normal')}
                          className={`p-1 rounded transition-colors ${
                            paletteDensity === 'normal'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                          title="Detailed Card View"
                        >
                          <LayoutGrid className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => setPaletteDensity('compact')}
                          className={`p-1 rounded transition-colors ${
                            paletteDensity === 'compact'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                          title="Compact High-Density Row View"
                        >
                          <List className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* ISOLATED SCROLLABLE CARDS CONTAINER: NEVER OVERFLOWS PAGE */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 scrollbar-saas">
                    {filteredCatalog.length === 0 ? (
                      <div className="p-6 text-center space-y-2 border border-dashed rounded-xl border-[var(--border-card)]">
                        <p className="text-xs font-medium text-[var(--text-muted)]">No components match your search filter.</p>
                        <button
                          onClick={() => {
                            setComponentSearch('');
                            setSelectedPaletteCategory('All');
                          }}
                          className="px-2.5 py-1 text-xs rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 font-semibold transition-colors"
                        >
                          Reset Filters
                        </button>
                      </div>
                    ) : (
                      Object.entries(groupedCatalog).map(([categoryName, items]) => {
                        const isCollapsed = !!collapsedCategories[categoryName];
                        return (
                          <div key={categoryName} className="space-y-1.5">
                            {/* Accordion Category Header */}
                            <button
                              onClick={() => toggleCategoryCollapse(categoryName)}
                              className="w-full flex items-center justify-between px-1.5 py-1 text-xs font-semibold uppercase tracking-wider rounded hover:bg-[var(--bg-card-hover)] transition-colors select-none group"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <div className="flex items-center gap-1.5">
                                {isCollapsed ? (
                                  <ChevronRight className="w-3.5 h-3.5 text-emerald-500 transition-transform" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-emerald-500 transition-transform" />
                                )}
                                <span className="group-hover:text-[var(--text-main)] transition-colors">{categoryName}</span>
                              </div>
                              <span
                                className="text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded border"
                                style={{
                                  backgroundColor: 'var(--bg-card-hover)',
                                  borderColor: 'var(--border-card)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {items.length}
                              </span>
                            </button>

                            {/* Section Items */}
                            {!isCollapsed && (
                              <div className="space-y-1.5">
                                {items.map((item) =>
                                  paletteDensity === 'normal' ? (
                                    /* Normal Detailed Card */
                                    <div
                                      key={`${item.archetype}-${item.title}`}
                                      draggable={true}
                                      onDragStart={(e) => {
                                        e.dataTransfer.setData(
                                          'application/json',
                                          JSON.stringify({ archetype: item.archetype, title: item.title, port: item.port })
                                        );
                                        e.dataTransfer.effectAllowed = 'copy';
                                      }}
                                      onClick={() => handleAddComponentFromDrawer(item.archetype, item.title, item.port)}
                                      className="p-2.5 rounded-xl border hover:border-emerald-500/50 cursor-grab active:cursor-grabbing transition-all flex items-center justify-between group shadow-sm hover:bg-[var(--bg-card-hover)]"
                                      style={{
                                        backgroundColor: 'var(--bg-card)',
                                        borderColor: 'var(--border-card)',
                                      }}
                                    >
                                      <div className="flex items-center gap-2.5 overflow-hidden">
                                        <div
                                          className="p-1.5 rounded-lg shrink-0"
                                          style={{
                                            backgroundColor: 'var(--bg-card-hover)',
                                            color: 'var(--text-main)',
                                          }}
                                        >
                                          {getArchetypeIcon(item.archetype)}
                                        </div>
                                        <div className="truncate">
                                          <div
                                            className="font-semibold group-hover:text-emerald-500 transition-colors flex items-center gap-1.5 truncate text-xs"
                                            style={{ color: 'var(--text-main)' }}
                                          >
                                            <span className="truncate">{item.title}</span>
                                            {(item as any).isCustom && (
                                              <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shrink-0">
                                                Custom
                                              </span>
                                            )}
                                          </div>
                                          <div
                                            className="text-xs truncate font-medium"
                                            style={{ color: 'var(--text-muted)' }}
                                          >
                                            {item.desc} • <span className="font-semibold">:{item.port}</span>
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0">
                                        {(item as any).isCustom && (item as any).customId && (
                                          <button
                                            onMouseDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleDeleteCustomComponent((item as any).customId);
                                            }}
                                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                            title="Delete custom component"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        )}
                                        <button
                                          onMouseDown={(e) => e.stopPropagation()}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleAddComponentFromDrawer(item.archetype, item.title, item.port);
                                          }}
                                          className="p-1 rounded border transition-colors group-hover:bg-emerald-500 group-hover:text-slate-950 group-hover:border-emerald-500"
                                          style={{
                                            backgroundColor: 'var(--bg-card-hover)',
                                            borderColor: 'var(--border-card)',
                                            color: 'var(--text-secondary)',
                                          }}
                                          title="Add to Canvas"
                                        >
                                          <Plus className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    /* High-Density Compact Single-Row View */
                                    <div
                                      key={`${item.archetype}-${item.title}`}
                                      draggable={true}
                                      onDragStart={(e) => {
                                        e.dataTransfer.setData(
                                          'application/json',
                                          JSON.stringify({ archetype: item.archetype, title: item.title, port: item.port })
                                        );
                                        e.dataTransfer.effectAllowed = 'copy';
                                      }}
                                      onClick={() => handleAddComponentFromDrawer(item.archetype, item.title, item.port)}
                                      className="px-2.5 py-1.5 rounded-lg border hover:border-emerald-500/50 cursor-grab active:cursor-grabbing transition-all flex items-center justify-between group shadow-sm hover:bg-[var(--bg-card-hover)]"
                                      style={{
                                        backgroundColor: 'var(--bg-card)',
                                        borderColor: 'var(--border-card)',
                                      }}
                                    >
                                      <div className="flex items-center gap-2 overflow-hidden">
                                        <div
                                          className="w-5 h-5 rounded flex items-center justify-center shrink-0"
                                          style={{
                                            backgroundColor: 'var(--bg-card-hover)',
                                            color: 'var(--text-main)',
                                          }}
                                        >
                                          {getArchetypeIcon(item.archetype)}
                                        </div>
                                        <span
                                          className="font-semibold text-xs truncate group-hover:text-emerald-500 transition-colors"
                                          style={{ color: 'var(--text-main)' }}
                                        >
                                          {item.title}
                                        </span>
                                        <span
                                          className="text-xs font-semibold px-1 py-0.5 rounded border shrink-0"
                                          style={{
                                            backgroundColor: 'var(--bg-input)',
                                            borderColor: 'var(--border-card)',
                                            color: 'var(--text-muted)',
                                          }}
                                        >
                                          :{item.port}
                                        </span>
                                        {(item as any).isCustom && (
                                          <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shrink-0">
                                            Custom
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0">
                                        {(item as any).isCustom && (item as any).customId && (
                                          <button
                                            onMouseDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleDeleteCustomComponent((item as any).customId);
                                            }}
                                            className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                                            title="Delete custom component"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        )}
                                        <button
                                          onMouseDown={(e) => e.stopPropagation()}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleAddComponentFromDrawer(item.archetype, item.title, item.port);
                                          }}
                                          className="p-1 rounded border transition-colors group-hover:bg-emerald-500 group-hover:text-slate-950 group-hover:border-emerald-500"
                                          style={{
                                            backgroundColor: 'var(--bg-card-hover)',
                                            borderColor: 'var(--border-card)',
                                            color: 'var(--text-secondary)',
                                          }}
                                          title="Add to Canvas"
                                        >
                                          <Plus className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: CHAOS ITEMS PALETTE */}
              {drawerTab === 'chaos' && (
                <div className="flex-1 overflow-y-auto p-3 space-y-3 scrollbar-saas">
                  {/* Create Custom Chaos Action */}
                  <button
                    onClick={() => setIsCreateChaosOpen(true)}
                    className="w-full py-2 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm group"
                  >
                    <Plus className="w-3.5 h-3.5 text-rose-500 group-hover:scale-125 transition-transform" />
                    <span>Create Custom Chaos</span>
                  </button>

                  <div
                    className="p-3 rounded-xl border space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-card)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="font-semibold"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Cluster Resilience:
                      </span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-md ${
                          isAnyChaosActive
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/40 animate-pulse'
                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                        }`}
                      >
                        {isAnyChaosActive ? 'Faults Injected' : 'Healthy (100%)'}
                      </span>
                    </div>

                    <button
                      onClick={restoreAllNominal}
                      className="w-full py-1.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors hover:bg-[var(--bg-card-hover)]"
                      style={{
                        backgroundColor: 'var(--bg-card-hover)',
                        borderColor: 'var(--border-card)',
                        color: 'var(--text-main)',
                      }}
                    >
                      <RefreshCw className="w-3 h-3 text-emerald-500" />
                      <span>Restore All Nominal</span>
                    </button>
                  </div>

                  {/* Chaos Scenarios */}
                  <div className="space-y-2">
                    {/* Built-in 1: Network Partition */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Radio className="w-4 h-4 text-rose-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            Network Partition
                          </span>
                        </div>
                        <button
                          onClick={toggleNetworkPartition}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isPartitionActive
                              ? 'bg-rose-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isPartitionActive ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Splits RPC traffic between API edge and storage. Packets dropped; wires turn red dashed.
                      </p>
                    </div>

                    {/* Built-in 2: Latency Spike */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-amber-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            Latency Spike (+250ms)
                          </span>
                        </div>
                        <button
                          onClick={toggleLatencySpike}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isLatencySpikeActive
                              ? 'bg-amber-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isLatencySpikeActive ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Injects synthetic cross-region latency into service-to-service wires. Packets travel slowly.
                      </p>
                    </div>

                    {/* Built-in 3: Kill Selected Node */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Flame className="w-4 h-4 text-rose-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            Kill Selected Node
                          </span>
                        </div>
                        <button
                          onClick={killSelectedNode}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:bg-rose-500/20 hover:text-rose-500 border border-[var(--border-card)] transition-colors shadow-sm"
                        >
                          Crash Pod
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Simulates sudden OOM or kernel panic on selected node ({selectedNodeIds.size} selected).
                      </p>
                    </div>

                    {/* Built-in 4: CPU Throttling */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Cpu className="w-4 h-4 text-amber-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            CPU Throttling (98%)
                          </span>
                        </div>
                        <button
                          onClick={toggleCpuThrottling}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isCpuThrottled
                              ? 'bg-amber-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isCpuThrottled ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Hits container CFS CPU quota limits, starving worker threads and queuing requests.
                      </p>
                    </div>

                    {/* Built-in 5: Memory Leak */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-rose-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            Memory Leak (OOM)
                          </span>
                        </div>
                        <button
                          onClick={toggleMemoryLeak}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isMemoryLeakActive
                              ? 'bg-rose-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isMemoryLeakActive ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Progressively consumes worker RAM until container is evicted by the Linux kernel OOM killer.
                      </p>
                    </div>

                    {/* Built-in 6: Packet Loss */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Radio className="w-4 h-4 text-rose-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            Packet Loss (25%)
                          </span>
                        </div>
                        <button
                          onClick={togglePacketLoss}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isPacketLossActive
                              ? 'bg-rose-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isPacketLossActive ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Corrupts 1 in 4 RPC payloads, generating intermittent HTTP 502 Bad Gateway errors.
                      </p>
                    </div>

                    {/* Built-in 7: Disk Pressure */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <HardDrive className="w-4 h-4 text-amber-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            Disk I/O Saturation
                          </span>
                        </div>
                        <button
                          onClick={toggleDiskPressure}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isDiskPressureActive
                              ? 'bg-amber-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isDiskPressureActive ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Freezes write transactions on database storage tier and locks open transaction pools.
                      </p>
                    </div>

                    {/* Built-in 8: DNS Resolution Failure */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-rose-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            DNS Failure (NXDOMAIN)
                          </span>
                        </div>
                        <button
                          onClick={toggleDnsFailure}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isDnsFailureActive
                              ? 'bg-rose-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isDnsFailureActive ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Simulates CoreDNS lookup timeouts causing upstream host resolution dropouts.
                      </p>
                    </div>

                    {/* Built-in 9: Cascading Retry Storm */}
                    <div
                      className="p-2.5 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Flame className="w-4 h-4 text-amber-500" />
                          <span
                            className="font-semibold"
                            style={{ color: 'var(--text-main)' }}
                          >
                            Retry Storm (x4 Load)
                          </span>
                        </div>
                        <button
                          onClick={toggleRetryStorm}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                            isRetryStormActive
                              ? 'bg-amber-600 text-white'
                              : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                          }`}
                        >
                          {isRetryStormActive ? 'Active' : 'Inject'}
                        </button>
                      </div>
                      <p
                        className="text-xs leading-relaxed font-normal"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Amplifies ingress traffic through aggressive exponential retries with zero jitter.
                      </p>
                    </div>

                    {/* User-Defined Custom Chaos Experiments */}
                    {customChaosList.map((custom) => {
                      const isActive = activeCustomChaosIds.has(custom.id);
                      return (
                        <div
                          key={custom.id}
                          className="p-2.5 rounded-xl border space-y-2 group"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            borderColor: 'var(--border-card)',
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Flame className="w-4 h-4 text-rose-500" />
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="font-semibold"
                                  style={{ color: 'var(--text-main)' }}
                                >
                                  {custom.name}
                                </span>
                                <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/30">
                                  Custom
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => toggleCustomChaos(custom.id, custom.name)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shadow-sm ${
                                  isActive
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-[var(--bg-card-hover)] text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-[var(--border-card)]'
                                }`}
                              >
                                {isActive ? 'Active' : 'Inject'}
                              </button>
                              <button
                                onClick={() => handleDeleteCustomChaos(custom.id)}
                                className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors opacity-0 group-hover:opacity-100"
                                title="Delete experiment"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <p
                            className="text-xs leading-relaxed font-normal"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {custom.desc} • Target: <span className="font-mono text-[var(--text-main)]">{custom.targetTier}</span> ({custom.magnitude})
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Chaos Event Stream Log */}
                  <div
                    className="p-2.5 rounded-xl border space-y-1.5 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-card)',
                    }}
                  >
                    <div
                      className="uppercase tracking-wider font-bold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Chaos Ticker
                    </div>
                    <div
                      className="space-y-1 max-h-28 overflow-y-auto scrollbar-saas"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {chaosEvents.map((ev, i) => (
                        <div key={i} className="truncate">
                          {ev}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: SYSTEM DESIGN TEMPLATES & BLUEPRINTS */}
              {drawerTab === 'templates' && (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                  {/* Top Pinned Controls */}
                  <div
                    className="p-3 border-b space-y-2.5 shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-main)',
                    }}
                  >
                    {/* Primary CTA: Save Current Canvas as Template */}
                    <button
                      onClick={() => setIsSaveTemplateOpen(true)}
                      className="w-full py-2 px-3 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-400 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-sm group"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5 text-sky-400 group-hover:scale-125 transition-transform" />
                      <span>Save Current Canvas as Template</span>
                    </button>

                    {/* Search Template Input */}
                    <div className="relative">
                      <Search
                        className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
                      />
                      <input
                        type="text"
                        value={templateSearch}
                        onChange={(e) => setTemplateSearch(e.target.value)}
                        placeholder="Search architecture templates..."
                        className="w-full border rounded-lg pl-7 pr-7 py-1.5 text-xs focus:outline-none focus:border-sky-500 transition-colors"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--border-card)',
                          color: 'var(--text-main)',
                        }}
                      />
                      {templateSearch && (
                        <button
                          onClick={() => setTemplateSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Category Filter Pills & Import Action */}
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      <div className="flex items-center gap-1 overflow-x-auto scrollbar-none py-0.5">
                        {['all', 'fintech', 'ai', 'streaming', 'microservices'].map((cat) => (
                          <button
                            key={cat}
                            onClick={() => setSelectedTemplateCategory(cat)}
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize transition-colors ${
                              selectedTemplateCategory === cat
                                ? 'bg-sky-500 text-white font-bold'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-input)]'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      <label
                        className="p-1 rounded text-zinc-400 hover:text-white hover:bg-[var(--bg-input)] cursor-pointer shrink-0 transition-colors"
                        title="Import Template from JSON file"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleImportTemplate(file);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Scrollable Templates List */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-4 scrollbar-saas">
                    {/* User Saved Templates Section */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        My Saved Templates ({savedTemplates.length})
                      </div>

                      {savedTemplates.length === 0 ? (
                        <div
                          className="py-2.5 px-3 text-center text-[11px] border border-dashed rounded-lg"
                          style={{
                            borderColor: 'var(--border-card)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          No saved templates yet · Design and click Save above
                        </div>
                      ) : (
                        savedTemplates
                          .filter((t) => {
                            const q = templateSearch.toLowerCase();
                            const matchSearch =
                              !q ||
                              t.name.toLowerCase().includes(q) ||
                              t.description?.toLowerCase().includes(q) ||
                              t.category?.toLowerCase().includes(q);
                            const matchCategory =
                              selectedTemplateCategory === 'all' ||
                              t.category?.toLowerCase() === selectedTemplateCategory;
                            return matchSearch && matchCategory;
                          })
                          .map((tpl) => (
                            <div
                              key={tpl.id}
                              className="p-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 group hover:border-sky-500/50"
                              style={{
                                backgroundColor: 'var(--bg-card)',
                                borderColor: 'var(--border-card)',
                              }}
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                                    {tpl.name}
                                  </span>
                                  <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 capitalize shrink-0">
                                    {tpl.category}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 pt-0.5">
                                  <span>{tpl.nodes.length} nodes</span>
                                  <span>·</span>
                                  <span>{tpl.connections.length} wires</span>
                                  {(tpl.shapes || []).length > 0 && (
                                    <>
                                      <span>·</span>
                                      <span>{tpl.shapes.length} boundaries</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={() => handleExportTemplate(tpl)}
                                  className="p-1 rounded text-zinc-400 hover:text-white hover:bg-[var(--bg-card-hover)] transition-colors opacity-0 group-hover:opacity-100"
                                  title="Export JSON"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteTemplate(tpl.id)}
                                  className="p-1 rounded text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors opacity-0 group-hover:opacity-100"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleApplyTemplate(tpl)}
                                  className="px-2.5 py-1 rounded-md text-xs font-semibold border border-[var(--border-card)] bg-[var(--bg-input)] hover:bg-sky-500 hover:text-white hover:border-sky-500 text-[var(--text-secondary)] transition-all ml-0.5"
                                >
                                  Apply
                                </button>
                              </div>
                            </div>
                          ))
                      )}
                    </div>

                    {/* Prebuilt Production Architecture Blueprints */}
                    <div className="space-y-2 pt-2 border-t border-[var(--border-main)]">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Production Blueprints
                      </div>

                      {OFFICIAL_SYSTEM_TEMPLATES.filter((b) => {
                        const q = templateSearch.toLowerCase();
                        const matchSearch =
                          !q ||
                          b.name.toLowerCase().includes(q) ||
                          b.description?.toLowerCase().includes(q) ||
                          b.category?.toLowerCase().includes(q);
                        const matchCategory =
                          selectedTemplateCategory === 'all' ||
                          b.category?.toLowerCase() === selectedTemplateCategory;
                        return matchSearch && matchCategory;
                      }).map((blueprint) => (
                        <div
                          key={blueprint.id}
                          className="p-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 group hover:border-emerald-500/50"
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            borderColor: 'var(--border-card)',
                          }}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                                {blueprint.name}
                              </span>
                              <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-300 border border-zinc-700/60 capitalize shrink-0">
                                {blueprint.category}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 pt-0.5 font-mono">
                              <span>{blueprint.nodes.length} nodes</span>
                              <span>·</span>
                              <span>{blueprint.connections.length} wires</span>
                              {blueprint.shapes && blueprint.shapes.length > 0 && (
                                <>
                                  <span>·</span>
                                  <span>{blueprint.shapes.length} enclaves</span>
                                </>
                              )}
                            </div>
                          </div>

                          <button
                            onClick={() => handleApplyTemplate(blueprint)}
                            className="px-2.5 py-1 rounded-md text-xs font-semibold border border-[var(--border-card)] bg-[var(--bg-input)] hover:bg-emerald-500 hover:text-slate-950 hover:border-emerald-500 text-[var(--text-secondary)] transition-all shrink-0"
                          >
                            Apply
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* QUICK CONFIG MODAL */}
      {configModalNode && (
        <QuickConfigModal
          node={configModalNode}
          isOpen={!!configModalNode}
          onClose={() => setConfigModalNode(null)}
          onSave={(updatedNode) => {
            updateNodes(nodes.map((n) => (n.id === updatedNode.id ? updatedNode : n)));
            setConfigModalNode(null);
          }}
        />
      )}

      {/* VIEW IAC / YAML MANIFEST MODAL */}
      <ViewYamlModal
        isOpen={isYamlModalOpen}
        onClose={() => setIsYamlModalOpen(false)}
        nodes={nodes}
        connections={connections}
        onDeploy={onDeployTopology}
      />

      {/* CREATE CUSTOM COMPONENT MODAL */}
      <CreateComponentModal
        isOpen={isCreateComponentOpen}
        onClose={() => setIsCreateComponentOpen(false)}
        onSave={handleSaveCustomComponent}
      />

      {/* CREATE CUSTOM CHAOS EXPERIMENT MODAL */}
      <CreateChaosModal
        isOpen={isCreateChaosOpen}
        onClose={() => setIsCreateChaosOpen(false)}
        onSave={handleSaveCustomChaos}
      />

      {/* SAVE SYSTEM DESIGN TEMPLATE MODAL */}
      <SaveTemplateModal
        isOpen={isSaveTemplateOpen}
        onClose={() => setIsSaveTemplateOpen(false)}
        nodes={nodes}
        connections={connections}
        shapes={shapes}
        workspaceId={workspaceId}
        onTemplateSaved={(newTpl) => {
          setSavedTemplates((prev) => [newTpl, ...prev.filter((t) => t.id !== newTpl.id)]);
          showStudioToast(`Template "${newTpl.name}" saved to library!`, 'success');
        }}
      />
    </div>
  );
};
