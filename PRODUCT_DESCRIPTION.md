# PortGrid v2.5: Comprehensive Product Specification & Feature Catalog

> **The Local Cloud Infrastructure Operating System, Ephemeral Service Orchestrator & Bank-Grade Security Control Plane**
> 
> *Version:* 2.5 Enterprise & Developer Edition  
> *Target Architecture:* Universal Localhost & Enterprise BYOC (macOS, Linux, Windows, AWS ECS/Fargate)  
> *Compliance & Security Standards:* FIPS 140-2 Level 3, NIST SP 800-88 Rev 1, PCI-DSS v4.0 (Req 1.3, 3.4, 10.2), SOC 2 Type II (CC6.1, CC6.6, CC7.2), CIS Docker Benchmark v1.6, MAS TRM (Dual Control).

---

## Table of Contents

1. [Executive Summary & Vision](#1-executive-summary--vision)
2. [Core Architectural Philosophy](#2-core-architectural-philosophy)
3. [End-to-End System Architecture](#3-end-to-end-system-architecture)
4. [Exhaustive Feature Breakdown by Subsystem](#4-exhaustive-feature-breakdown-by-subsystem)
   - [4.1 Spatial Architecture & Canvas Studio](#41-spatial-architecture--canvas-studio)
   - [4.2 Real-Time Traffic & Infrastructure Simulator (Digital Twin)](#42-real-time-traffic--infrastructure-simulator-digital-twin)
   - [4.3 Chaos Engineering & Fault Injection Engine](#43-chaos-engineering--fault-injection-engine)
   - [4.4 Automated Docker Topology Discovery Engine](#44-automated-docker-topology-discovery-engine)
   - [4.5 1-Click Live Deploy & Infrastructure as Code (IaC) Synthesis](#45-1-click-live-deploy--infrastructure-as-code-iac-synthesis)
   - [4.6 System Design Template Engine & Enterprise Library](#46-system-design-template-engine--enterprise-library)
   - [4.7 Paired Service Orchestrator (Engine + Companion Web UI)](#47-paired-service-orchestrator-engine--companion-web-ui)
   - [4.8 Project Enclaves & Multi-Container Stack Lifecycle](#48-project-enclaves--multi-container-stack-lifecycle)
   - [4.9 Composable Polyglot Stacks (Dev Stacks & DAGs)](#49-composable-polyglot-stacks-dev-stacks--dags)
   - [4.10 Official Blueprint Catalog & Custom Workflow Designer](#410-official-blueprint-catalog--custom-workflow-designer)
   - [4.11 FIPS 140-2 Cryptographic Vault & Secret Management](#411-fips-140-2-cryptographic-vault--secret-management)
   - [4.12 Maker-Checker Dual-Control Governance (Four-Eyes Principle)](#412-maker-checker-dual-control-governance-four-eyes-principle)
   - [4.13 Tamper-Evident SHA-256 Merkle Chained Audit Ledger](#413-tamper-evident-sha-256-merkle-chained-audit-ledger)
   - [4.14 AWS-Compatible JSON IAM Policy Engine & RBAC](#414-aws-compatible-json-iam-policy-engine--rbac)
   - [4.15 Embedded Code & Manifest Editor (Bidirectional Sync)](#415-embedded-code--manifest-editor-bidirectional-sync)
   - [4.16 Operations Dashboard & Telemetry Collector](#416-operations-dashboard--telemetry-collector)
   - [4.17 Health Intelligence & Diagnostic Pattern Recognition](#417-health-intelligence--diagnostic-pattern-recognition)
   - [4.18 Full-Screen Terminal Streaming Log Center](#418-full-screen-terminal-streaming-log-center)
   - [4.19 Multi-Tenant Workspaces & Environment Management](#419-multi-tenant-workspaces--environment-management)
   - [4.20 Bank-Grade Security & Linux Container Hardening](#420-bank-grade-security--linux-container-hardening)
   - [4.21 Official Cross-Platform CLI (`@portgrid/cli`)](#421-official-cross-platform-cli-portgridcli)
   - [4.22 Enterprise Bring Your Own Cloud (BYOC) Architecture](#422-enterprise-bring-your-own-cloud-byoc-architecture)
5. [Storage Architecture & Data Layer (SQLite WAL Engine)](#5-storage-architecture--data-layer-sqlite-wal-engine)
6. [Complete REST & Real-Time SSE API Reference](#6-complete-rest--real-time-sse-api-reference)
7. [Comprehensive Feature Matrix](#7-comprehensive-feature-matrix)
8. [Installation & Deployment Quick Start](#8-installation--deployment-quick-start)

---

## 1. Executive Summary & Vision

**PortGrid** is a self-hosted developer platform, spatial infrastructure canvas, and local cloud operating system designed to eliminate the friction, complexity, and security hazards of running cloud-native infrastructure.

In modern software development, engineers waste hours orchestrating Docker Compose files, debugging port collisions, fighting memory leaks, leaking plaintext database passwords, and struggling to visualize complex microservice interactions. When moving to production, infrastructure specifications diverge from local environments, causing configuration drift, outages, and security compliance failures.

PortGrid resolves this by bridging **interactive visual system design**, **real-time traffic simulation**, **automated Docker runtime orchestration**, and **bank-grade Zero-Trust security** into a unified, single-port platform running locally on the developer's workstation or within an enterprise VPC.

With PortGrid, engineers can:
1. **Draw** their cloud architecture visually on an infinite canvas with boundary enclaves, VPCs, and typed connection wires.
2. **Simulate** real-time traffic (RPS, P99 latency, cache hit ratios, cache stampedes, and CPU bottlenecks) before deploying.
3. **Deploy** the entire architecture into real Docker containers with 1 click.
4. **Auto-Discover** running Docker containers and topology dependencies into a live, interactive diagram.
5. **Secure** all credentials with FIPS 140-2 AES-256-GCM envelope encryption, NIST SP 800-88 cryptographic shredding, and Maker-Checker dual control.
6. **Audit** all infrastructure changes through an immutable, tamper-evident SHA-256 Merkle audit trail.

---

## 2. Core Architectural Philosophy

PortGrid is built upon five non-negotiable architectural tenets:

1. **Zero-Trust & Loopback Isolation:** Every containerized database and backend service binds strictly to `127.0.0.1` (loopback). PortGrid prohibits default `0.0.0.0` bindings, ensuring databases are never exposed to corporate Wi-Fi or local area networks (LAN).
2. **Pairing Engines with Observability:** Database engines are never deployed in isolation. PortGrid deploys backend engines paired with matched companion administrative UIs (e.g., PostgreSQL with pgAdmin 4, Kafka with Kafka UI, Redis with Redis Commander) on dynamically negotiated ports.
3. **What You See Is What Runs (WYSIWYR):** Architecture diagrams in Canvas Studio are not static sketches. They are live representations synchronized bidirectionally with the underlying Docker daemon and Kubernetes manifests.
4. **Maker-Checker Dual Control:** Destructive actions (dropping databases, de-provisioning stacks) cannot be executed unilaterally by a single credentialed engineer. Destructive workflows generate dual-authorization tickets (`#TKT-XXXX`) requiring approval from a designated Security Officer.
5. **Cryptographic Provability:** Audit trails are not plain text files subject to silent manipulation. Every event is hashed, Merkle-chained, and verifiable via cryptographic proofs. Decommissioned data is sanitized using NIST SP 800-88 Rev 1 in-memory zeroing and key shredding.

---

## 3. End-to-End System Architecture

```mermaid
flowchart TD
    subgraph ClientLayer ["Client & Interaction Tier (Port 3000)"]
        TopNav["Top Navigation Bar (Workspaces, Enclave Status, Theme)"]
        SidebarNav["Collapsible Left Navigation (11 Dynamic Viewports)"]
        CanvasUI["Spatial Canvas Studio (Eraser.io / Excalidraw Experience)"]
        MonacoEditor["Bidirectional Code & Manifest Editor"]
        AuditUI["Merkle Audit Ledger & Integrity Verifier"]
        IAMUI["AWS-Style JSON IAM Console"]
    end

    subgraph ControlPlane ["PortGrid Backend Control Plane (NestJS - Port 4000)"]
        HttpGateway["Express / Helmet Security Gateway (HSTS, CSP, Headers)"]
        SSEHub["Real-Time SSE Event Stream Hub (/api/events/stream)"]
        
        subgraph CoreServices ["Core Control Services"]
            CanvasService["Canvas & Topology Engine"]
            ServicesService["Service Lifecycle Orchestrator"]
            DockerService["Dockerode API Client & Port Allocator"]
            HealthIntel["AI Health Intelligence Engine"]
            MetricsCollector["Historical Telemetry Collector (5s Poller)"]
        end

        subgraph SecurityVaultZone ["Security & Compliance Zone"]
            VaultService["FIPS 140-2 Envelope Vault (AES-256-GCM)"]
            GovernanceService["Maker-Checker Dual Control (#TKT-XXXX)"]
            AuditService["SHA-256 Merkle Chained Ledger Engine"]
            IAMService["JSON IAM Engine & RBAC Evaluator"]
        end

        subgraph StorageTier ["Persistence Subsystem"]
            SQLite["Node 24 Native SQLite (DatabaseSync + WAL Mode)"]
            AuditLog["Immutable Flat-File Log (data/audit.log)"]
            TicketsStore["Governance Store (data/tickets.json)"]
        end
    end

    subgraph RuntimeInfrastructure ["Runtime Infrastructure (Host Docker Engine)"]
        DockerDaemon["Docker Daemon (/var/run/docker.sock)"]
        BridgeNet["Isolated Bridge Network (portgrid-net)"]
        
        subgraph ContainerPairs ["Provisioned Paired Containers (Strict 127.0.0.1)"]
            PostgresPair["PostgreSQL 16 :5432 <---> pgAdmin 4 :5050"]
            KafkaPair["Apache Kafka (KRaft) :9092 <---> Kafka UI :8080"]
            RedisPair["Redis 7 :6379 <---> Redis Commander :8081"]
            CustomContainers["Polyglot Custom Containers & Microservices"]
        end
    end

    ClientLayer -->|REST / SSE Streaming| ControlPlane
    DockerService -->|Unix Domain Socket| DockerDaemon
    DockerDaemon -->|Manage Containers & Networks| BridgeNet
    BridgeNet --> ContainerPairs
    CoreServices --> StorageTier
    SecurityVaultZone --> StorageTier
```

---

## 4. Exhaustive Feature Breakdown by Subsystem

### 4.1 Spatial Architecture & Canvas Studio
* **Interactive Infinite Workspace:** Built-in high-performance spatial whiteboard supporting pan, smooth zoom (10% to 300%), fit-to-screen, 100% reset, and dual canvas grid backgrounds (clean dot grid and engineering blueprint line grid).
* **Segmented Canvas Tools:** Instant switching between **Select & Move** mode (`V`) and **Hand / Pan** mode (`H`) with keyboard shortcuts.
* **System Design Shape Primitives:**
  * **Text Annotations (`T`):** Click anywhere on canvas to drop editable markdown-styled architecture notes, titles, and team instructions.
  * **Rectangle / Boundary Enclaves (`Square`):** Place customizable boundary containers to represent VPCs, Private Subnets, DMZ perimeters, and PCI-DSS compliance boundaries. Features resizable handles, custom background tints, and dynamic titles.
  * **Circular Security Zones (`Circle`):** Render circular enclave zones for micro-segmentation, edge barriers, and authentication perimeters.
  * **Wire Pencil Tool:** Click-and-drag wiring tool between component ports with automatic orthogonal or curved bezier line routing.
  * **Trash / Bulk Delete:** 1-click deletion of selected shapes, components, or active wires with keyboard `Delete` / `Backspace` binding.
* **Component Library Drawer:** Collapsible right-hand drawer categorizing 20+ cloud and infrastructure component archetypes:
  * *Edge & Gateways:* Kong API Gateway, NGINX Reverse Proxy, Envoy Mesh, Traefik Ingress.
  * *Compute & Services:* Go Payment Core, Spring Boot Core, Node.js Microservice, Python AI Engine, Rust Low-Latency Worker.
  * *Databases:* PostgreSQL 16, MySQL 8, MongoDB, CockroachDB, ClickHouse.
  * *Caches & In-Memory:* Redis 7 L1 Cache, Memcached, Dragonfly.
  * *Streaming & Queues:* Apache Kafka (KRaft), RabbitMQ, AWS SQS Mock.
  * *Storage & Identity:* MinIO S3 Object Storage, Keycloak Identity Provider, HashiCorp Vault.
* **Interactive Node Inspector Panel:** Clicking any component opens an inspector displaying:
  * Port configurations and live host mappings.
  * Replicas and scaling controls.
  * Environment variable overrides.
  * Live runtime telemetry (RPS, latency, memory utilization).
  * Direct chaos injection controls.

### 4.2 Real-Time Traffic & Infrastructure Simulator (Digital Twin)
* **Real-Time Traffic Engine:** Interactive digital twin simulation model calculating load dynamics across the entire topology in real time.
* **Traffic Volume Control:** Stepless RPS slider supporting from 100 RPS up to 50,000+ RPS with live tabular formatting.
* **Cache Hit Ratio Simulation:** Adjustable slider from 10% to 99% hit ratio:
  * *99% (Optimal):* Sub-millisecond latency, minimal database load.
  * *75% (Nominal):* Standard production behavior.
  * *10% (Cache Stampede):* Triggers simulated cascading database saturation.
* **P99 Latency Calculation:** Dynamic algorithmic formula factoring upstream gateway latency, database query times, wire hops, and cache miss penalties:
  $$\text{P99} = \text{Base Latency} + \left(1 - \frac{\text{Cache Hit}}{100}\right) \times \text{DB Saturation Factor} + \text{Network Hops}$$
* **Automated Bottleneck Detection:** Real-time visual indicator badges:
  * `Topology Stable` (P99 < 35ms, normal traffic).
  * `High Load` (P99 > 35ms, RPS > 5,000).
  * `CPU Throttled` (Node compute limits saturated).
  * `Cache Stampede` (Cache hit < 50% with elevated RPS).
* **Traffic Presets:** 1-click scenario simulation buttons:
  * *Normal:* 2,500 RPS @ 90% Cache Hit.
  * *High Load:* 6,500 RPS @ 80% Cache Hit.
  * *Stampede:* 10,000 RPS @ 30% Cache Hit.
* **Simulation Speed Multiplier:** Selectable simulation speeds (`1x`, `2x`, `5x`) to accelerate soak testing.
* **Animated Traffic Particles:** Canvas connection wires display moving neon pulse particles whose velocity and color reflect live throughput and protocol status.

### 4.3 Chaos Engineering & Fault Injection Engine
* **Latency Injection (+250ms):** Injects artificial packet delays into designated service nodes to observe downstream timeout propagation and circuit breaker activation.
* **Packet Loss Injection (15%):** Introduces intermittent drop rates to test retry policies and exponential backoff resilience.
* **Cache Drop Simulation:** Flushes the L1/L2 Redis cache immediately during active load, testing database survival under stampede conditions.
* **CPU Throttling:** Simulates noisy neighbor CPU starvation (pinned at 95%+ utilization), causing thread pool exhaustion.
* **Container Termination (Kill Pod):** Simulates abrupt process death to test automated Docker container restart policies (`unless-stopped`).

### 4.4 Automated Docker Topology Discovery Engine
* **Ground-Truth Discovery:** Queries the local Docker daemon via `/var/run/docker.sock` to inspect all running containers, networks, and port bindings.
* **SQLite Cross-Referencing:** Correlates running containers with registered PortGrid database metadata to prevent orphaned processes.
* **Heuristic Dependency Inference:**
  * Analyzes container environment variables (e.g., `DATABASE_URL`, `SPRING_DATASOURCE_URL`, `REDIS_HOST`, `KAFKA_BOOTSTRAP_SERVERS`).
  * Inspects shared Docker bridge networks (`portgrid-net`) and inter-container DNS aliases.
  * Automatically draws typed connection wires (HTTP, SQL, Cache, Event, gRPC) between discovered components.
* **1-Click Auto-Layout:** Discovered nodes are neatly positioned on the spatial canvas with zero overlap, ready for visual inspection and immediate architectural editing.

### 4.5 1-Click Live Deploy & Infrastructure as Code (IaC) Synthesis
* **Live Docker Cluster Deployment:** 1-click **Deploy Topology Live** button converts the visual canvas model into physical running Docker containers on the host.
* **Dynamic Dependency Ordering:** Boots database and cache foundations first, probes readiness health checks, and subsequently launches compute microservices and edge gateways.
* **Network & DNS Provisioning:** Automatically binds all provisioned containers to `portgrid-net` and injects container DNS aliases so microservices communicate seamlessly using service names.
* **Real-Time Progress Tracking:** Floating deployment modal displays stage-by-stage deployment status with animated 3D visual indicators.
* **Dual-Format IaC Generator (View YAML Modal):**
  * *Kubernetes Manifests (`k8s.yaml`):* Generates production-ready Deployments, Services, ConfigMaps, Secret references, and Ingress resources.
  * *Docker Compose (`docker-compose.yml`):* Generates clean compose files with named networks, healthchecks, volume mounts, and environment variables.
  * *1-Click Copy & Download:* Instant clipboard copy and file export.

### 4.6 System Design Template Engine & Enterprise Library
* **Custom Template Creation:** Save entire canvas designs (all components, coordinates, custom wires, environment overrides, and boundary shapes) as reusable templates.
* **Metadata & Tagging:** Add template name, category, description, and tags (e.g., `fintech`, `ai`, `microservices`).
* **Persistent SQLite Storage:** Stored in the native SQLite `canvas_templates` table with workspace scoping.
* **Pre-Built Architectural Templates:**
  * **Fintech High-Throughput Core:** Kong API Gateway + Go Payment Engine + Redis 7 L1 Cache + PostgreSQL 16 ACID Store.
  * **Real-Time GenAI Pipeline:** Next.js Web Client + FastAPI Engine + Qdrant Vector DB + Ray / Ollama Inference Worker.
  * **Event-Driven E-Commerce Mesh:** NGINX Ingress + Spring Core + Apache Kafka (KRaft) + PostgreSQL + Redis.
  * **Zero-Trust Enterprise IAM Enclave:** Kong Gateway + Keycloak 24 OIDC + PostgreSQL + HashiCorp Vault.
* **1-Click Template Application:** Preview card specifications and instantly apply templates to the active canvas with zero layout corruption.

### 4.7 Paired Service Orchestrator (Engine + Companion Web UI)
PortGrid automates the deployment of matched database and administration pairs on dedicated, conflict-free loopback ports:

| Service Blueprint | Engine Image | Companion UI Image | Default Engine Port | Default UI Port | Native Capabilities |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **PostgreSQL 16** | `postgres:16-alpine` | `dpage/pgadmin4:latest` | `5432` | `5050` | Auto-configured pgAdmin server registration, JDBC URL export, Spring `.env` generation. |
| **Apache Kafka** | `apache/kafka:3.7.0` | `provectuslabs/kafka-ui:latest` | `9092` | `8080` | Native KRaft mode (zero Zookeeper overhead), topic creation, consumer lag inspection. |
| **Redis 7** | `redis:7-alpine` | `rediscommander/redis-commander:latest` | `6379` | `8081` | Protected authentication, key-value inspector, real-time memory stats. |
| **Keycloak 24** | `quay.io/keycloak/keycloak:24.0.2` | Native Web Console | `8080` | Embedded | OAuth2 / OIDC dev-mode realm, client management, user federation. |
| **RabbitMQ 3.13** | `rabbitmq:3.13-management-alpine` | Native Web Management | `5672` | `15672` | AMQP 0-9-1 messaging broker, queue routing, message rate telemetry. |
| **Jenkins LTS** | `jenkins/jenkins:lts-jdk17` | Native Web Dashboard | `8080` | Embedded | Local CI/CD pipeline automation, persistent pipeline storage. |

* **Dynamic Port Allocation:** Scans host TCP stack via `net.createServer()` to find open loopback ports if default ports are occupied.
* **Companion UI Auto-Wiring:** Passes engine credentials, hostnames, and ports into companion UI containers via internal network environment variables, providing zero-configuration login.
* **Direct UI Launch Buttons:** Service cards feature direct links to launch the companion administrative interface in a new browser tab.

### 4.8 Project Enclaves & Multi-Container Stack Lifecycle
* **Project & Stack Grouping:** Organizes deployed containers into cohesive functional enclaves (e.g., `Fintech Core`, `Identity Cluster`, `Analytics Pipeline`).
* **Bulk Lifecycle Controls:**
  * **Start All:** Sequentially powers on all stopped containers in a project stack.
  * **Stop All:** Gracefully halts all containers in a stack without data loss.
  * **Delete Stack Group:** Completely tears down all containers, network endpoints, and associated persistent Docker volumes in a single action.
* **Clean Docker Cleanup:** Ensures that deleting a stack cleans up containers, internal bridge network endpoints, and temporary volumes from the host Docker daemon.

### 4.9 Composable Polyglot Stacks (Dev Stacks & DAGs)
* **Declarative Multi-Tier Definitions:** Package full-stack application suites with explicit dependency ordering (e.g., database must become healthy before API starts).
* **Multi-Language Runtime Support:** Node.js, Python, Go, Java Spring Boot, and Rust container definitions.
* **Resource Quota & Cost Footprint Preview:** Previews aggregate RAM requirements, CPU allocation, and estimated equivalent cloud hosting costs before execution.
* **Dual Execution Paths:** Deploy directly to the local Docker engine or load into Canvas Studio for architectural modification.

### 4.10 Official Blueprint Catalog & Custom Workflow Designer
* **Visual Blueprint Catalog:** Clean search and filter interface for discovering, inspecting, and installing official infrastructure blueprints.
* **Custom Service Workflow Designer:** Two-column visual and code builder for authoring custom service blueprints:
  * *Left Column (Visual Form):* Service Name, Engine Docker Image, Container Ports, Host Ports, Environment Key-Value pairs, Persistent Volume Mounts, Companion UI Image, and UI Ports.
  * *Right Column (Bidirectional JSON Editor):* Live raw JSON configuration with syntax highlighting and schema validation.
  * *Real-Time Synchronous Validation:* Edits in the visual form update the JSON editor instantly, and vice versa.
* **Custom Blueprint Persistence:** Custom definitions are saved to `backend/data/custom-blueprints.json` and immediately appear in the installation catalog.

### 4.11 FIPS 140-2 Cryptographic Vault & Secret Management
* **AES-256-GCM Envelope Encryption:** All database passwords, tokens, and sensitive configurations are encrypted at rest using Galois/Counter Mode with 128-bit authentication tags.
* **256-Bit Master Key Isolation:** Master encryption key is derived via SHA-256 from environment variables or stored securely in `data/.master.key` with strict filesystem access permissions (`0600`).
* **NIST SP 800-88 Rev 1 Cryptographic Shredding:**
  * When a service or secret is deleted, encryption keys are wiped and in-memory credential buffers are overwritten with zeros (`Buffer.fill(0)`).
  * Generates verifiable cryptographic shredding receipts with SHA-256 confirmation hashes.
* **Zero-Sprawl Credential Exposure:** Passwords are generated using cryptographically secure pseudorandom number generators (`crypto.randomBytes`) and masked in all UI views by default.
* **Instant Connection String Synthesis:**
  * Java Spring Boot JDBC URLs: `jdbc:postgresql://127.0.0.1:5432/postgres`
  * Node.js / Prisma Connection Strings: `postgresql://user:pass@127.0.0.1:5432/postgres?schema=public`
  * CLI Quick-Connect Commands: `psql -h 127.0.0.1 -p 5432 -U postgres`
  * Formatted `.env` export files ready for 1-click clipboard copy.

### 4.12 Maker-Checker Dual-Control Governance (Four-Eyes Principle)
* **Enforced Separation of Duties:** Adheres to MAS TRM and FFIEC Cat 3 banking regulations. Destructive operations (such as deleting an active database or destroying a project stack) cannot be performed unilaterally.
* **Dual-Authorization Tickets (`#TKT-XXXX`):**
  * When an operator (Maker) initiates service de-provisioning, PortGrid pauses execution and issues an immutable governance ticket.
  * Tickets capture requester identity, role, timestamp, target service, and cryptographic justification.
* **Designated Security Checker Review:** A user authenticated with the `Security Officer` or `Admin` role must review the ticket and provide explicit cryptographic sign-off.
* **Automated Audit Logging:** Ticket creation, approvals, rejections, and execution triggers are permanently recorded in the Merkle audit ledger.
* **Configurable Governance Profile:** Toggled via `governance-settings.json` between `BANK_GRADE_STRICT` (mandatory dual control) and `LOCAL_DEV` (autonomous single-user mode).

### 4.13 Tamper-Evident SHA-256 Merkle Chained Audit Ledger
* **Cryptographic Block Chaining:** Every administrative action is recorded as a structured block in `data/audit.log` containing:
  $$\text{Block Hash} = \text{SHA-256}(\text{ID} + \text{Timestamp} + \text{Action} + \text{Actor} + \text{Resource} + \text{Details} + \text{Previous Hash})$$
* **Genesis Block Anchoring:** The initial block anchors to a predefined genesis hash (`0000000000000000000000000000000000000000000000000000000000000000`).
* **Interactive Integrity Verification:** The Audit Ledger UI includes a **Verify Cryptographic Ledger** button:
  * Iterates across every block in the ledger file from genesis to the current tip.
  * Recomputes the SHA-256 hash of each block and checks the continuity of `prevHash`.
  * Instantly detects any modified, deleted, injected, or out-of-order log entries, flagging the exact broken index.
* **Non-Repudiation Logging:** Captures Actor User ID, Role, Client IP Address, Action Type, Resource ID, and Timestamp in ISO-8601 format.

### 4.14 AWS-Compatible JSON IAM Policy Engine & RBAC
* **Four Pre-Packaged Governance Tiers:**
  * **Individual Developer (Localhost Sandbox):** Full operational access to personal services, local simulator, and local audit verification.
  * **Lead Architect / DevOps:** Multi-workspace creation, pipeline authoring, stack provisioning, and ticket proposing.
  * **Security Officer:** Dual-control ticket approval, vault master secret management, and Merkle audit verification.
  * **Enterprise Org Admin:** Complete administrative sovereignty, quota management, and BYOC cloud account linking.
* **AWS-Style Declarative JSON Policies:** Evaluates statements containing `Effect` (`Allow` / `Deny`), `Principal`, `Action` (e.g., `portgrid:vault:read-secret`, `portgrid:services:uninstall`), and `Resource` ARN patterns (e.g., `arn:portgrid:ws-fintech:service/*`).
* **Interactive IAM Console:** Visual policy simulator, role assignment matrix, and tier switcher for testing privilege boundaries.

### 4.15 Embedded Code & Manifest Editor (Bidirectional Sync)
* **In-Browser Configuration IDE:** Monaco-powered code editor with dark/light theme integration.
* **Bidirectional Canvas Sync:**
  * Edits made to Docker Compose or Kubernetes YAML manifest files synchronize back to the Canvas Studio visual nodes.
  * Visual changes made in Canvas Studio immediately update the code representation in the editor.
* **Syntax Validation & Linting:** Integrated schema validation for YAML, JSON, and environment configuration formats.
* **1-Click Apply to Runtime:** Deploy modified configuration files directly to the local Docker cluster.

### 4.16 Operations Dashboard & Telemetry Collector
* **Real-Time Host Resource Gauges:** Aggregate CPU utilization %, allocated vs. available RAM, total provisioned containers, and active network ports.
* **Historical Time-Series Telemetry:** Background collector service samples container metrics every 5 seconds and records data into the SQLite `metrics_history` table.
* **Performance Charts:** Interactive visual graphs tracking CPU % and Memory (MB) over time with custom time-window filters (Last 15 minutes, 1 hour, 24 hours).
* **Network I/O Telemetry:** Real-time metrics tracking ingress (`rx_bytes`) and egress (`tx_bytes`) across all active services.

### 4.17 Health Intelligence & Diagnostic Pattern Recognition
* **Automated Log Parsing:** Built-in pattern recognition engine continuously monitors container stdout/stderr streams for failure signatures.
* **Diagnostic Classifiers:**
  * `CONNECTION_REFUSED`: Identifies unready dependencies and suggests boot-order adjustments.
  * `OOM_KILLED`: Detects out-of-memory kernel kills and recommends memory limit increases.
  * `PORT_CONFLICT`: Detects host port collisions and triggers dynamic port reallocation.
  * `DB_NOT_INITIALIZED`: Flags missing schemas or unmigrated tables.
  * `NETWORK_UNREACHABLE`: Identifies Docker bridge network isolation failures.
  * `AUTH_FAILED`: Detects credential mismatches between applications and Vault secrets.
  * `DISK_FULL`: Warns of persistent volume exhaustion before data corruption occurs.
* **Actionable Remediation Advice:** Displays human-readable diagnostic cards in the UI with recommended remediation actions.

### 4.18 Full-Screen Terminal Streaming Log Center
* **Real-Time SSE Streaming:** Connects to backend Server-Sent Events (`/api/events/stream`) to stream container logs with low latency.
* **Service Switching:** Instant tabbed switching between any running engine or companion container.
* **Advanced Log Filtering:** Real-time text search, case-sensitive matching, and regular expression log filtering.
* **Terminal Controls:** Auto-scroll lock, line wrapping toggle, log clear, and 1-click raw log export (`.log` file download).

### 4.19 Multi-Tenant Workspaces & Environment Management
* **Workspace Isolation:** Partition infrastructure into strictly isolated workspaces:
  * `Personal Sandbox`: Default local developer environment.
  * `Team Workspaces`: Collaborative enclaves for project teams (e.g., `Fintech Core`, `Staging VPC`).
* **Cryptographic & Data Boundary:** Workspaces maintain separate SQLite records, scoped Vault secrets, dedicated Docker networks, and distinct Merkle audit streams.
* **TopBar Workspace Switcher:** Quick-switch dropdown menu with workspace management modal to create, rename, or archive workspace environments.

### 4.20 Bank-Grade Security & Linux Container Hardening
* **Strict Loopback Binding:** Every container port maps explicitly to `127.0.0.1` (`HostIp: '127.0.0.1'`), preventing external network discovery.
* **Kernel Privilege Escalation Prevention:** Enforces Linux `SecurityOpt: ['no-new-privileges:true']` on all created containers, preventing child processes from gaining elevated permissions via SetUID binaries.
* **Enterprise HTTP Security Headers:** NestJS backend employs Helmet to enforce strict HTTP response headers:
  * `Strict-Transport-Security` (HSTS): `max-age=31536000; includeSubDomains`.
  * `Content-Security-Policy` (CSP): Strict origin restrictions.
  * `X-Frame-Options: DENY`: Complete clickjacking mitigation.
  * `X-Content-Type-Options: nosniff`: Prevents MIME-type confusion attacks.
* **Secure Memory Hygiene:** Sensitive cryptographic variables are scrubbed from runtime memory buffers immediately following encryption/decryption routines.

### 4.21 Official Cross-Platform CLI (`@portgrid/cli`)
* **Zero-Dependency Node.js CLI:** Installable globally via `npm install -g @portgrid/cli` or runnable instantly via `npx @portgrid/cli up`.
* **Universal OS Support:** Runs natively on macOS (Apple Silicon / Intel), Linux (x86_64 / aarch64), and Windows (PowerShell / WSL2).
* **Command Suite:**
  * `portgrid up`: Pulls production images, configures bridge networks, checks Docker sockets, and boots PortGrid.
  * `portgrid down`: Gracefully stops PortGrid and all child services.
  * `portgrid restart`: Reboots control plane and verifies system health.
  * `portgrid status`: Displays real-time operational posture, port mappings, and memory usage.
  * `portgrid logs -f`: Live streaming terminal logs.
  * `portgrid doctor`: Comprehensive pre-flight audit of host OS, Docker socket, RAM, and port availability.
  * `portgrid update`: Seamless in-place upgrades preserving persistent SQLite databases and Vault keys.
  * `portgrid open`: Opens dashboard in the default web browser.

### 4.22 Enterprise Bring Your Own Cloud (BYOC) Architecture
* **Decentralized Data Plane:** Control Plane runs centrally while compute, databases, and persistent storage run inside the customer's private AWS/GCP account.
* **Zero Customer Data Ingress:** Application data, database records, and proprietary models never leave the customer's private VPC.
* **AWS STS AssumeRole Integration:** Authenticates securely via AWS STS AssumeRole with external ID verification, eliminating long-lived IAM keys.
* **Automated Terraform / OpenTofu Execution:** Automatically provisions private subnets, security groups, ECS Fargate clusters, and encrypted Amazon EFS volumes.

---

## 5. Storage Architecture & Data Layer (SQLite WAL Engine)

PortGrid uses the high-performance native SQLite database engine (`node:sqlite` DatabaseSync) in Write-Ahead Logging (`WAL`) mode with foreign key enforcement:

```
infradock/backend/data/
├── portgrid.db              # Primary SQLite database (Services, Metrics, Templates, Topologies)
├── portgrid.db-wal          # Write-Ahead Log for concurrent read/write transactions
├── portgrid.db-shm          # Shared memory file for index coordination
├── audit.log                # Immutable SHA-256 Merkle chained audit ledger
├── tickets.json             # Maker-Checker dual control governance store
├── governance-settings.json # Security profile & dual-control toggles
├── custom-blueprints.json   # User-authored service blueprint catalog
└── .master.key              # 256-bit FIPS master encryption key (0600 permissions)
```

### Database Schema Overview
* `services`: Tracks installed service instances, engine/UI container IDs, allocated ports, status, health states, and workspace scoping.
* `metrics_history`: Time-series table storing 5-second container resource telemetry (CPU, RAM, Network I/O) with automatic 7-day retention pruning.
* `health_events`: Diagnostic log storing detected runtime issues, severity levels, and remediation suggestions.
* `canvas_topology`: Records node wire links, protocol wire types, and user confirmation states.
* `canvas_templates`: Stores reusable system design templates (nodes, connections, and custom boundary shapes).

---

## 6. Complete REST & Real-Time SSE API Reference

The PortGrid Control Plane exposes a typed REST API alongside real-time Server-Sent Events (SSE):

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/services` | List all installed service instances (optionally filtered by `workspaceId`). |
| `POST` | `/api/services/install` | Install a blueprint with custom ports, environment variables, and volume configs. |
| `POST` | `/api/services/:id/start` | Start a stopped container pair. |
| `POST` | `/api/services/:id/stop` | Gracefully halt a running container pair. |
| `DELETE` | `/api/services/:id` | Request service de-provisioning (triggers Maker-Checker ticket if enabled). |
| `GET` | `/api/services/:id/metrics` | Retrieve real-time CPU, RAM, and network telemetry for a service. |
| `GET` | `/api/services/:id/logs` | Fetch tail logs for engine or companion containers. |
| `POST` | `/api/services/deploy-stack` | Atomically deploy an entire multi-tier stack definition. |
| `POST` | `/api/services/project/:id/start` | Bulk-start all services belonging to a project stack. |
| `POST` | `/api/services/project/:id/stop` | Bulk-stop all services belonging to a project stack. |
| `DELETE` | `/api/services/project/:id` | Cascade-delete a project stack, its containers, and Docker volumes. |
| `GET` | `/api/canvas/discover` | Run Docker topology auto-discovery and heuristic dependency analysis. |
| `GET` | `/api/canvas/templates` | List all saved system design templates. |
| `POST` | `/api/canvas/templates` | Save a new custom canvas architecture template. |
| `DELETE` | `/api/canvas/templates/:id`| Delete a canvas architecture template. |
| `GET` | `/api/catalog` | List all official and user-defined service blueprints. |
| `POST` | `/api/catalog/custom` | Create or update a custom service blueprint. |
| `DELETE` | `/api/catalog/custom/:id` | Delete a custom blueprint. |
| `GET` | `/api/vault/credentials/:id`| Retrieve encrypted credentials and connection strings for a service. |
| `GET` | `/api/governance/tickets` | List active Maker-Checker approval tickets. |
| `POST` | `/api/governance/tickets/:id/approve` | Approve a de-provisioning ticket (Security Officer). |
| `POST` | `/api/governance/tickets/:id/reject` | Reject a de-provisioning ticket. |
| `GET` | `/api/audit/logs` | Retrieve recent Merkle audit ledger entries. |
| `POST` | `/api/audit/verify` | Execute full cryptographic verification across the entire audit ledger. |
| `GET` | `/api/events/stream` | Server-Sent Events (SSE) stream for live statuses, logs, and metrics. |
| `GET` | `/api/system/health` | Control plane operational health check. |

---

## 7. Comprehensive Feature Matrix

| Feature Module | Core Capabilities | Regulatory / Technical Standard |
| :--- | :--- | :--- |
| **Spatial Canvas Studio** | Whiteboard UI, Zoom/Pan, System Shapes (Text, Boundary Enclaves, Security Circles), Wire Tool. | Modern C4 Architectural Modeling |
| **Traffic Simulator** | Real-Time RPS, Cache Hit Ratio, P99 Latency, Bottleneck Badges, Presets. | Chaos & Performance Engineering |
| **Docker Auto-Discovery** | Docker Socket inspection, Env & Network analysis, Heuristic dependency wiring. | Dynamic Observability |
| **1-Click Live Deploy** | Direct container deployment, topological dependency ordering, DNS alias binding. | GitOps / Infrastructure as Code |
| **IaC Generator** | Dynamic Kubernetes YAML (`k8s.yaml`) and Docker Compose (`compose.yml`) generation. | Cloud Native Standards (CNCF) |
| **System Templates** | Fintech Core, AI/LLM Pipeline, E-Commerce, Zero-Trust IAM, Custom Template engine. | Architectural Reference Patterns |
| **Paired Orchestration** | PostgreSQL + pgAdmin, Kafka + Kafka UI, Redis + Redis Commander, Keycloak, RabbitMQ. | Developer Productivity Standard |
| **Dynamic Port Allocator**| Loopback TCP port availability scanning, conflict prevention, auto-remapping. | RFC 1122 Loopback Specification |
| **FIPS Cryptographic Vault**| AES-256-GCM Envelope Encryption, 256-bit Master Key, Secret Scoping. | FIPS 140-2 Level 3 |
| **Cryptographic Shredding**| NIST SP 800-88 in-memory zeroing (`Buffer.fill(0)`), key purging, deletion receipts. | NIST SP 800-88 Rev 1 |
| **Maker-Checker Governance**| Dual-control tickets (`#TKT-XXXX`), separation of duties for destructive actions. | MAS TRM / FFIEC Cat 3 |
| **Merkle Audit Ledger** | Immutable SHA-256 chained hash ledger, live cryptographic proof integrity verification. | SOC 2 Type II / PCI-DSS Req 10.2 |
| **JSON IAM Policy Engine** | AWS-compatible IAM declarations, 4 governance tiers, granular action/resource matching. | Least Privilege Standard |
| **Code & Config Editor** | Monaco in-browser IDE, bidirectional canvas synchronization, YAML syntax checking. | Modern Developer Experience |
| **Health Intelligence** | Automated regex pattern diagnostics (OOM, Port Conflicts, Unready DBs, Network). | Predictive Site Reliability Engineering |
| **Terminal Log Center** | Real-time SSE streaming, multi-service switching, regex searching, log download. | Observability Standard |
| **Network Isolation** | Strict `127.0.0.1` binding, isolation from local Wi-Fi / LAN, custom bridge networks. | CIS Docker Benchmark v1.6 |
| **Container Hardening** | `no-new-privileges:true`, unprivileged execution, enterprise HTTP headers (HSTS/CSP). | Linux Kernel SecurityOpt |
| **Cross-Platform CLI** | `@portgrid/cli` (`up`, `down`, `restart`, `status`, `logs`, `doctor`, `update`, `open`). | Universal Package Standard |
| **Enterprise BYOC** | Decentralized compute/storage, customer VPC deployment, AWS STS AssumeRole. | Data Sovereignty / SOC 2 Type II |

---

## 8. Installation & Deployment Quick Start

### Method 1: Official PortGrid CLI (Recommended)
```bash
# Install globally via npm
npm install -g @portgrid/cli

# Start PortGrid with loopback isolation & FIPS vault
portgrid up

# Verify system health and container readiness
portgrid doctor
```

### Method 2: Instant Single-Port Docker Container
Run the unified PortGrid container with host Docker socket forwarding:
```bash
docker run -d \
  --name portgrid \
  --restart unless-stopped \
  -p 3000:3000 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v portgrid_data:/app/data \
  mannasuman134/postgrid:latest
```
Open your browser at **`http://localhost:3000`**.

### Method 3: Running from Source (Developer Mode)
```bash
# 1. Clone repository
git clone https://github.com/portgrid/portgrid.git
cd portgrid

# 2. Start both NestJS Control Plane and Vite Dashboard
./start.sh dev

# Endpoints:
# - Web Dashboard:    http://localhost:3000
# - Control Plane API: http://localhost:4000/api
```

---

*© 2026 PortGrid Systems Inc. All rights reserved. Document generated for PortGrid v2.5 Architecture & Product Verification.*
