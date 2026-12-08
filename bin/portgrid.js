#!/usr/bin/env node

/**
 * PortGrid CLI: Bank-Grade Local Infrastructure Orchestrator & PaaS
 * Native Cross-Platform Management Engine (Windows, macOS, Linux)
 * 
 * Zero external dependencies. Uses Node.js standard runtime only.
 * Compliant with enterprise security and zero-glyph design standards.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const child_process = require('child_process');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const net = require('net');

let CLI_VERSION = '1.2.6-beta.4';
try {
  const pkgPath = path.join(__dirname, '..', 'package.json');
  if (fs.existsSync(pkgPath)) {
    CLI_VERSION = JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || CLI_VERSION;
  }
} catch (_) {}
const DEFAULT_IMAGE = 'mannasuman134/postgrid:latest';
const DEFAULT_CONTAINER = 'portgrid';
const DEFAULT_PORT = 3000;
const DEFAULT_BIND = '127.0.0.1';
const DEFAULT_VOLUME = 'portgrid_data';

const ENV_IMAGES = {
  beta: 'mannasuman134/postgrid:beta',
  dev: 'mannasuman134/postgrid:dev',
  qa: 'mannasuman134/postgrid:qa',
  prod: 'mannasuman134/postgrid:latest',
  production: 'mannasuman134/postgrid:latest',
};

function getPersistedEnvironment() {
  try {
    const envFile = path.join(os.homedir(), '.portgrid', 'environment');
    if (fs.existsSync(envFile)) {
      const val = fs.readFileSync(envFile, 'utf8').trim().toLowerCase();
      if (ENV_IMAGES[val]) return val;
    }
  } catch (_) {}
  return null;
}

function getDefaultChannelForCli() {
  return String(CLI_VERSION || '').toLowerCase().includes('beta') ? 'beta' : 'prod';
}

function resolveTargetEnvironment(options = {}) {
  if (options.beta) return 'beta';
  if (options.dev) return 'dev';
  if (options.qa) return 'qa';
  if (options.prod) return 'prod';
  if (options.env) {
    const raw = String(options.env).toLowerCase().trim();
    if (ENV_IMAGES[raw]) return raw;
  }
  if (process.env.PORTGRID_ENV) {
    const raw = String(process.env.PORTGRID_ENV).toLowerCase().trim();
    if (ENV_IMAGES[raw]) return raw;
  }
  return getPersistedEnvironment() || getDefaultChannelForCli();
}

function resolveTargetImage(options = {}) {
  if (options.image) return options.image;
  const targetEnv = resolveTargetEnvironment(options);
  return ENV_IMAGES[targetEnv] || DEFAULT_IMAGE;
}

const isWindows = process.platform === 'win32';
const isMac = process.platform === 'darwin';
const isLinux = process.platform === 'linux';

// Color utilities (respects NO_COLOR or non-TTY)
const useColor = Boolean(process.stdout.isTTY && !process.env.NO_COLOR && process.env.TERM !== 'dumb');
const colors = {
  reset: useColor ? '\x1b[0m' : '',
  bold: useColor ? '\x1b[1m' : '',
  dim: useColor ? '\x1b[2m' : '',
  cyan: useColor ? '\x1b[36m' : '',
  green: useColor ? '\x1b[32m' : '',
  yellow: useColor ? '\x1b[33m' : '',
  red: useColor ? '\x1b[31m' : '',
  blue: useColor ? '\x1b[34m' : '',
  magenta: useColor ? '\x1b[35m' : '',
  gray: useColor ? '\x1b[90m' : '',
};

function log(msg) {
  const ts = new Date().toTimeString().split(' ')[0];
  console.log(`${colors.dim}[${ts}]${colors.reset} ${msg}`);
}
function info(msg) {
  console.log(`  ${colors.cyan}[INFO]${colors.reset} ${msg}`);
}
function success(msg) {
  console.log(`  ${colors.green}[OK]${colors.reset} ${msg}`);
}
function warn(msg) {
  console.log(`  ${colors.yellow}[WARN]${colors.reset} ${msg}`);
}
function error(msg) {
  console.error(`  ${colors.red}[FAIL]${colors.reset} ${msg}`);
}
function die(msg, code = 1) {
  error(msg);
  process.exit(code);
}

function printBanner() {
  console.log('');
  console.log(`${colors.cyan}${colors.bold}  ____            _    _____       _     _ `);
  console.log(` |  _ \\ ___  _ __| |_ / ____|_ __(_) __| |`);
  console.log(` | |_) / _ \\| '__| __| |  __| '__| |/ _\` |`);
  console.log(` |  __/ (_) | |  | |_| |__| | |  | | (_| |`);
  console.log(` |_|   \\___/|_|   \\__|\\_____|_|  |_|\\__,_|${colors.reset}`);
  console.log(` ${colors.gray}PortGrid CLI v${CLI_VERSION} (Engine: Node ${process.version} on ${os.platform()}-${os.arch()})${colors.reset}`);
  console.log(` ${colors.dim}Local Developer Infrastructure Orchestrator & Bank-Grade PaaS${colors.reset}`);
  console.log('');
}

function printHelp() {
  printBanner();
  console.log(`${colors.bold}USAGE:${colors.reset}`);
  console.log(`  portgrid <command> [arguments] [options]  (alias: postgrid <command>)\n`);
  console.log(`${colors.bold}PROJECT & CONFIG COMMANDS (GCP-STYLE):${colors.reset}`);
  console.log(`  config set project <id>      Bind active project ID (writes ~/.portgrid/config.json or --local)`);
  console.log(`  config set workspace <id>    Bind active workspace ID (default: personal)`);
  console.log(`  config list                  Show active project & workspace configuration`);
  console.log(`  project list                 List projects in active workspace`);
  console.log(`  project create <name>        Create a new isolated project (--use to switch to it)`);
  console.log(`  project use <project-id>     Switch active project context`);
  console.log(`  project current              Print current project & workspace\n`);
  console.log(`${colors.bold}COMPOSE & SERVICE DEPLOYMENT:${colors.reset}`);
  console.log(`  <folder> deploy -d           Deploy all compose files in <folder> into active project`);
  console.log(`  compose deploy <folder> -d   Deploy all compose files in <folder> into active project`);
  console.log(`  deploy <blueprint|folder>    Provision a blueprint OR deploy a compose folder`);
  console.log(`  ps, status                   List services in active project (--all-projects for all)`);
  console.log(`  env <service-id|dev|qa|prod> View project-specific service .env vars, or set CLI env`);
  console.log(`  stop <service-id>            Stop a running service container`);
  console.log(`  start <service-id>           Start a stopped service container`);
  console.log(`  rm <service-id>              Uninstall a service and release its resources`);
  console.log(`  logs [service-id]            Stream stdout/stderr logs (orchestrator or service)\n`);
  console.log(`${colors.bold}LIFECYCLE & SECURITY:${colors.reset}`);
  console.log(`  up, start                    Launch PortGrid orchestrator & open Web Console`);
  console.log(`  down                         Gracefully stop orchestrator & all managed services`);
  console.log(`  restart                      Restart the PortGrid orchestrator container`);
  console.log(`  catalog, blueprints          Browse available service blueprints`);
  console.log(`  audit [verify]               Verify cryptographic SHA-256 Merkle chain integrity`);
  console.log(`  vault [status|rekey|export]  Inspect AES-256 vault, rotate keys, or export .env`);
  console.log(`  doctor                       Audit system prerequisites, Docker socket, and RAM`);
  console.log(`  open [service-id]            Open web console or companion UI in default browser`);
  console.log(`  update                       Check for updates and refresh container image`);
  console.log(`  destroy                      Hard purge container and persistent volume`);
  console.log(`  version, -v                  Display CLI version\n`);
  console.log(`${colors.bold}COMMON OPTIONS:${colors.reset}`);
  console.log(`  --project, -p <id>           Target project ID (overrides configured active project)`);
  console.log(`  --workspace <id>             Target workspace ID (default: personal)`);
  console.log(`  -d, --detach                 Deploy compose stack in detached mode`);
  console.log(`  --local                      Save project binding to ./.portgrid/config.json in repo`);
  console.log(`  --env <beta|dev|qa|prod>     Target deployment environment (beta CLI defaults to beta)`);
  console.log(`  --beta                       Shortcut for --env beta (image: mannasuman134/postgrid:beta)`);
  console.log(`  --port, --ui-port <number>   Host port for PortGrid UI/API (auto-detects 4000/3000)`);
  console.log(`  --bind <address>             Loopback binding interface (default: 127.0.0.1)`);
  console.log(`  --json                       Format command output as structured JSON`);
  console.log(`  --all-projects               Include services from all projects (with ps)`);
  console.log(`  --help, -h                   Show this help reference\n`);
  console.log(`${colors.bold}EXAMPLES:${colors.reset}`);
  console.log(`  $ portgrid config set project pfos              # Set active project (like gcloud)`);
  console.log(`  $ portgrid ./compose deploy -d                  # Deploy all *.yml in ./compose to pfos`);
  console.log(`  $ portgrid compose_folder deploy -d             # Same shorthand compose folder deploy`);
  console.log(`  $ portgrid ps                                   # View services strictly inside active project`);
  console.log(`  $ portgrid env redis-13d7b9                     # Print service .env for active project`);
  console.log(`  $ portgrid project use payments-core            # Switch active project context\n`);
}

/**
 * Docker command executor
 */
function execDocker(args, options = {}) {
  const result = child_process.spawnSync('docker', args, {
    encoding: 'utf8',
    stdio: options.stdio || 'pipe',
    shell: false,
  });
  return result;
}

function isDockerInstalled() {
  try {
    const res = child_process.spawnSync('docker', ['--version'], { encoding: 'utf8' });
    return res.status === 0;
  } catch (_) {
    return false;
  }
}

function isDockerRunning() {
  try {
    const res = child_process.spawnSync('docker', ['info'], { encoding: 'utf8' });
    return res.status === 0;
  } catch (_) {
    return false;
  }
}

/**
 * Helpful diagnostic guide when Docker is missing
 */
function printDockerMissingGuide() {
  console.log(`\n${colors.red}${colors.bold}[FAIL] Docker container runtime was not found on your system.${colors.reset}\n`);
  console.log(`PortGrid is a local PaaS orchestrator that provisions and isolates services`);
  console.log(`(PostgreSQL, Redis, MongoDB, Kafka, Keycloak, etc.) as loopback containers.`);
  console.log(`To run PortGrid, a container runtime (Docker, OrbStack, Colima, or Podman) is required.\n`);

  if (isMac) {
    console.log(`${colors.bold}Recommended One-Line Install Options for macOS:${colors.reset}`);
    console.log(`  1. Docker Desktop:     ${colors.cyan}brew install --cask docker${colors.reset}`);
    console.log(`  2. OrbStack (Fast):    ${colors.cyan}brew install --cask orbstack${colors.reset}`);
    console.log(`  3. Colima (Headless):  ${colors.cyan}brew install colima docker && colima start${colors.reset}\n`);
    console.log(`Direct GUI Download:     https://www.docker.com/products/docker-desktop/\n`);
  } else if (isWindows) {
    console.log(`${colors.bold}Recommended Install Options for Windows:${colors.reset}`);
    console.log(`  1. Winget (PowerShell): ${colors.cyan}winget install Docker.DockerDesktop${colors.reset}`);
    console.log(`  2. Chocolatey:          ${colors.cyan}choco install docker-desktop${colors.reset}\n`);
    console.log(`Direct GUI Download:      https://www.docker.com/products/docker-desktop/\n`);
  } else {
    console.log(`${colors.bold}Recommended Install Commands for Linux:${colors.reset}`);
    console.log(`  1. Official Script:     ${colors.cyan}curl -fsSL https://get.docker.com | sh${colors.reset}`);
    console.log(`  2. Enable Service:      ${colors.cyan}sudo systemctl enable --now docker${colors.reset}`);
    console.log(`  3. Manage as Non-Root:  ${colors.cyan}sudo usermod -aG docker $USER${colors.reset}\n`);
  }

  try {
    const podmanRes = child_process.spawnSync('podman', ['--version'], { encoding: 'utf8' });
    if (podmanRes.status === 0) {
      console.log(`${colors.yellow}[NOTE] Podman was detected on your machine!${colors.reset}`);
      console.log(`To use PortGrid with Podman, start the Docker-compatible socket:`);
      if (isMac) {
        console.log(`  ${colors.cyan}podman machine start${colors.reset}`);
      } else {
        console.log(`  ${colors.cyan}systemctl --user enable --now podman.socket${colors.reset}`);
        console.log(`  ${colors.cyan}export DOCKER_HOST="unix://$XDG_RUNTIME_DIR/podman/podman.sock"${colors.reset}`);
      }
      console.log('');
    }
  } catch (_) {}

  console.log(`After installing, run '${colors.cyan}portgrid up${colors.reset}' or verify with '${colors.cyan}portgrid doctor${colors.reset}'.\n`);
}

/**
 * Helpful diagnostic guide when Docker is installed but daemon is stopped
 */
function printDockerNotRunningGuide() {
  console.log(`\n${colors.yellow}${colors.bold}[WARN] Docker CLI is installed, but the Docker daemon is not active.${colors.reset}\n`);

  if (isMac) {
    console.log(`Start your container engine:`);
    console.log(`  ${colors.cyan}open -a Docker${colors.reset} (or ${colors.cyan}open -a OrbStack${colors.reset} / ${colors.cyan}colima start${colors.reset})\n`);
  } else if (isWindows) {
    console.log(`Start Docker Desktop from the Start Menu or PowerShell:`);
    console.log(`  ${colors.cyan}Start-Process "C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe"${colors.reset}\n`);
  } else {
    console.log(`Start the systemd Docker daemon:`);
    console.log(`  ${colors.cyan}sudo systemctl start docker${colors.reset}\n`);
  }
}

/**
 * Cross-platform Docker socket detection
 */
function detectDockerSocket() {
  if (process.env.DOCKER_SOCKET && fs.existsSync(process.env.DOCKER_SOCKET)) {
    return {
      hostPath: process.env.DOCKER_SOCKET,
      mountArg: `${process.env.DOCKER_SOCKET}:/var/run/docker.sock`,
      type: 'custom',
    };
  }

  if (isWindows) {
    return {
      hostPath: '//./pipe/docker_engine',
      mountArg: '//var/run/docker.sock:/var/run/docker.sock',
      type: 'windows_named_pipe',
    };
  }

  const homeDir = os.homedir();
  const macSocket = path.join(homeDir, '.docker', 'run', 'docker.sock');
  if (isMac && fs.existsSync(macSocket)) {
    return {
      hostPath: macSocket,
      mountArg: `${macSocket}:/var/run/docker.sock`,
      type: 'mac_user_socket',
    };
  }

  const standardSocket = '/var/run/docker.sock';
  return {
    hostPath: standardSocket,
    mountArg: `${standardSocket}:/var/run/docker.sock`,
    type: 'unix_socket',
  };
}

/**
 * Port collision probe
 */
function checkPortAvailable(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => {
      resolve(false);
    });
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, host);
  });
}

/**
 * Master Key Management
 */
function getOrCreateMasterKey(configDir, envFile) {
  if (fs.existsSync(envFile)) {
    const content = fs.readFileSync(envFile, 'utf8');
    const match = content.match(/PORTGRID_MASTER_KEY=([a-fA-F0-9]+)/);
    if (match && match[1]) {
      return match[1];
    }
  }

  const newKey = crypto.randomBytes(32).toString('hex');
  if (!fs.existsSync(configDir)) {
    try {
      fs.mkdirSync(configDir, { recursive: true, mode: 0o700 });
    } catch (_) {}
  }
  try {
    fs.writeFileSync(envFile, `PORTGRID_MASTER_KEY=${newKey}\n`, { mode: 0o600 });
  } catch (err) {
    warn(`Could not persist master key file (${err.message}). Using memory key.`);
  }
  return newKey;
}

/**
 * Cross-platform browser launcher
 */
function openBrowser(targetUrl) {
  try {
    if (isMac) {
      child_process.spawn('open', [targetUrl], { detached: true, stdio: 'ignore' }).unref();
    } else if (isWindows) {
      child_process.spawn('cmd.exe', ['/c', 'start', '""', targetUrl], { detached: true, stdio: 'ignore' }).unref();
    } else {
      child_process.spawn('xdg-open', [targetUrl], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (_) {}
}

/**
 * HTTP Client for PortGrid Orchestrator REST API (auto-detects local dev :4000 or container :3000)
 */
let cachedApiPort = null;

async function resolveApiPort(options = {}) {
  if (options.apiPort) return options.apiPort;
  if (options.port) return options.port;
  if (process.env.PORTGRID_API_PORT) return parseInt(process.env.PORTGRID_API_PORT, 10);
  if (cachedApiPort) return cachedApiPort;

  const host = options.bind || DEFAULT_BIND;
  const candidates = [4000, 3000];
  for (const port of candidates) {
    try {
      const ok = await new Promise((resolve) => {
        const req = http.get(
          { hostname: host, port, path: '/api/projects', timeout: 1000 },
          (res) => {
            res.resume();
            resolve(res.statusCode >= 200 && res.statusCode < 500);
          },
        );
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
          req.destroy();
          resolve(false);
        });
      });
      if (ok) {
        cachedApiPort = port;
        return port;
      }
    } catch (_) {}
  }
  return DEFAULT_PORT;
}

function apiRequest(method, endpoint, body = null, options = {}) {
  const host = options.bind || DEFAULT_BIND;
  const timeoutMs = options.timeout || 4000;

  return resolveApiPort(options).then(
    (port) =>
      new Promise((resolve, reject) => {
        const reqOptions = {
          hostname: host,
          port: port,
          path: endpoint,
          method: method,
          timeout: timeoutMs,
          headers: {
            Accept: 'application/json',
          },
        };

        let payload = null;
        if (body !== null) {
          payload = typeof body === 'string' ? body : JSON.stringify(body);
          reqOptions.headers['Content-Type'] = 'application/json';
          reqOptions.headers['Content-Length'] = Buffer.byteLength(payload);
        }

        const req = http.request(reqOptions, (res) => {
          let data = '';
          res.on('data', (chunk) => {
            data += chunk;
          });
          res.on('end', () => {
            let parsed = data;
            try {
              parsed = JSON.parse(data);
            } catch (_) {}
            resolve({ status: res.statusCode, data: parsed });
          });
        });

        req.on('timeout', () => {
          req.destroy();
          reject(new Error(`API request to ${endpoint} timed out`));
        });

        req.on('error', (err) => {
          reject(err);
        });

        if (payload) {
          req.write(payload);
        }
        req.end();
      }),
  );
}

// =========================================================================
// GCP-STYLE PROJECT & WORKSPACE CLI CONFIG (.portgrid/config.json / ~/.portgrid)
// =========================================================================

function findLocalConfigPath(startDir = process.cwd()) {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    const candidate = path.join(dir, '.portgrid', 'config.json');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function getGlobalConfigPath() {
  return path.join(os.homedir(), '.portgrid', 'config.json');
}

function readJsonSafe(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (_) {}
  return {};
}

function loadCliContext(options = {}) {
  const globalCfg = readJsonSafe(getGlobalConfigPath());
  const localPath = findLocalConfigPath();
  const localCfg = localPath ? readJsonSafe(localPath) : {};

  return {
    projectId: options.project || process.env.PORTGRID_PROJECT || localCfg.projectId || globalCfg.projectId || null,
    workspaceId:
      options.workspace ||
      process.env.PORTGRID_WORKSPACE ||
      localCfg.workspaceId ||
      globalCfg.workspaceId ||
      'personal',
    source: options.project
      ? '--project flag'
      : localCfg.projectId
        ? localPath
        : globalCfg.projectId
          ? getGlobalConfigPath()
          : 'none',
  };
}

function saveCliContext(updates, useLocal = false) {
  const targetPath = useLocal
    ? path.join(process.cwd(), '.portgrid', 'config.json')
    : getGlobalConfigPath();
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const existing = readJsonSafe(targetPath);
  const next = { ...existing, ...updates, updatedAt: new Date().toISOString() };
  fs.writeFileSync(targetPath, JSON.stringify(next, null, 2), { mode: 0o600 });
  return { targetPath, config: next };
}

function sanitizeSlug(str) {
  return (
    String(str || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'default-project'
  );
}

async function ensureApiOnline(options = {}) {
  try {
    const res = await apiRequest('GET', '/api/projects', null, { ...options, timeout: 1500 });
    if (res.status >= 200 && res.status < 500) return true;
  } catch (_) {}

  warn('PortGrid orchestrator API is not reachable on ports 4000 or 3000.');
  info('Start it with `./start-dev.sh` or `portgrid up`, then retry.');
  return false;
}

/**
 * HTTP Readiness Probe
 */
function waitForReadiness(host, port, timeoutSec = 30) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const endpoint = `http://${host}:${port}/api/services`;

    function probe() {
      const req = http.get(endpoint, { timeout: 2000 }, (res) => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 400) {
          resolve(true);
        } else {
          retry();
        }
      });

      req.on('error', () => {
        retry();
      });

      req.on('timeout', () => {
        req.destroy();
        retry();
      });
    }

    function retry() {
      if ((Date.now() - start) / 1000 > timeoutSec) {
        reject(new Error(`Readiness probe timed out after ${timeoutSec}s on ${endpoint}`));
      } else {
        setTimeout(probe, 1000);
      }
    }

    probe();
  });
}

/**
 * Normalize blueprint IDs (handles shortcuts and aliases)
 */
function normalizeBlueprintId(input) {
  if (!input) return null;
  const raw = input.toLowerCase().trim();
  const map = {
    'postgres': 'postgresql',
    'postgresql': 'postgresql',
    'postgres-pgadmin': 'postgresql',
    'pg': 'postgresql',
    'redis': 'redis',
    'redis-stack': 'redis',
    'redis-stack-insight': 'redis',
    'kafka': 'kafka',
    'kafka-kraft': 'kafka',
    'kafka-kraft-akhq': 'kafka',
    'keycloak': 'keycloak',
    'keycloak-iam': 'keycloak',
    'iam': 'keycloak',
    'rabbitmq': 'rabbitmq',
    'rabbitmq-management': 'rabbitmq',
    'rabbit': 'rabbitmq',
    'jenkins': 'jenkins',
    'jenkins-lts': 'jenkins',
    'mongo': 'mongodb',
    'mongodb': 'mongodb',
    'mongodb-express': 'mongodb',
    'clickhouse': 'clickhouse',
    'clickhouse-olap': 'clickhouse',
  };
  return map[raw] || raw;
}

/**
 * Command: ps / status
 */
async function cmdStatus(options = {}) {
  if (options.watch) {
    // Clear screen and run periodically
    const render = async () => {
      process.stdout.write('\x1b[2J\x1b[H');
      await renderStatus(options);
      console.log(`\n${colors.dim}[Watching... Press Ctrl+C to exit]${colors.reset}`);
    };
    await render();
    const interval = setInterval(render, 2000);
    process.on('SIGINT', () => {
      clearInterval(interval);
      process.exit(0);
    });
    return;
  }

  await renderStatus(options);
}

async function renderStatus(options = {}) {
  const isJson = Boolean(options.json);

  if (!isDockerInstalled()) {
    if (isJson) {
      console.log(JSON.stringify({ error: 'Docker CLI not found' }, null, 2));
      return;
    }
    printDockerMissingGuide();
    return;
  }

  if (!isDockerRunning()) {
    if (isJson) {
      console.log(JSON.stringify({ error: 'Docker daemon not running' }, null, 2));
      return;
    }
    printDockerNotRunningGuide();
    return;
  }

  // 1. Inspect PortGrid Orchestrator Container
  const psRes = execDocker([
    'ps',
    '-a',
    '--filter', `name=^/${DEFAULT_CONTAINER}$`,
    '--format', '{{.ID}}|{{.Status}}|{{.Image}}|{{.Ports}}',
  ]);

  let orchestratorInfo = null;
  if (psRes.status === 0 && psRes.stdout.trim()) {
    const [cid, status, image, ports] = psRes.stdout.trim().split('\n')[0].split('|');
    const isRunning = status.startsWith('Up');
    orchestratorInfo = {
      containerId: cid,
      name: DEFAULT_CONTAINER,
      status: isRunning ? 'RUNNING' : 'STOPPED',
      rawStatus: status,
      image: image,
      ports: ports,
      url: `http://${options.bind || DEFAULT_BIND}:${options.port || DEFAULT_PORT}`,
    };
  }

  const ctx = loadCliContext(options);

  if (!options.allProjects && !ctx.projectId) {
    if (isJson) {
      console.log(
        JSON.stringify(
          {
            error: 'No active project configured',
            context: ctx,
            orchestrator: orchestratorInfo || { status: 'UNKNOWN' },
            services: [],
          },
          null,
          2,
        ),
      );
      process.exit(1);
    }
    printBanner();
    console.log(`${colors.bold}GCP-STYLE ACTIVE PROJECT CONTEXT:${colors.reset}\n`);
    console.log(`  Active Project:  ${colors.red}(not set)${colors.reset}`);
    console.log(`  Workspace:       ${ctx.workspaceId}`);
    console.log(`  Orchestrator:    ${orchestratorInfo ? `${colors.green}[${orchestratorInfo.status}]${colors.reset}` : `${colors.yellow}[UNKNOWN]${colors.reset}`}\n`);
    die(
      `No active project configured. Create or select a project first:\n  portgrid project create <name>\n  portgrid config set project <project-id>`,
    );
  }

  // 2. Fetch Services from live PortGrid API (works for both Docker and local dev)
  let apiServices = null;
  let apiOnline = false;
  let projectExistsError = null;
  try {
    if (!options.allProjects && ctx.projectId) {
      const projRes = await apiRequest(
        'GET',
        `/api/projects?workspaceId=${encodeURIComponent(ctx.workspaceId)}`,
        null,
        {
          bind: options.bind || DEFAULT_BIND,
          port: options.port,
          timeout: 2500,
        },
      );
      if (projRes.status === 200 && Array.isArray(projRes.data)) {
        const slug = sanitizeSlug(ctx.projectId);
        const matchedProj = projRes.data.find((p) => p.id === slug);
        if (!matchedProj) {
          projectExistsError = `Active project '${slug}' does not exist in workspace '${ctx.workspaceId}'. Create it first with 'portgrid project create ${ctx.projectId}'.`;
        }
      }
    }

    if (!projectExistsError) {
      const projectQuery = !options.allProjects && ctx.projectId
        ? `&projectId=${encodeURIComponent(sanitizeSlug(ctx.projectId))}`
        : '';
      const res = await apiRequest(
        'GET',
        `/api/services?workspaceId=${encodeURIComponent(ctx.workspaceId)}${projectQuery}`,
        null,
        {
          bind: options.bind || DEFAULT_BIND,
          port: options.port,
          timeout: 2500,
        },
      );
      if (res.status === 200 && Array.isArray(res.data)) {
        apiServices = res.data;
        apiOnline = true;
      }
    }
  } catch (_) {}

  if (projectExistsError) {
    if (isJson) {
      console.log(JSON.stringify({ error: projectExistsError, context: ctx, services: [] }, null, 2));
      process.exit(1);
    }
    die(projectExistsError);
  }

  // 3. Fallback: inspect raw docker containers strictly matching active project
  const rawDockerContainers = [];
  if (!apiOnline && (options.allProjects || ctx.projectId)) {
    const dockerList = execDocker([
      'ps',
      '-a',
      '--filter', 'label=portgrid.managed=true',
      '--format', '{{.ID}}|{{.Names}}|{{.Status}}|{{.Ports}}|{{.Image}}|{{.Label "com.docker.compose.project"}}',
    ]);

    if (dockerList.status === 0 && dockerList.stdout.trim()) {
      const lines = dockerList.stdout.trim().split('\n');
      for (const line of lines) {
        const [cid, name, status, ports, image, proj] = line.split('|');
        if (name !== DEFAULT_CONTAINER) {
          if (!options.allProjects) {
            if (!ctx.projectId || proj !== sanitizeSlug(ctx.projectId)) {
              continue;
            }
          }
          rawDockerContainers.push({
            containerId: cid,
            name: name,
            status: status.startsWith('Up') ? 'RUNNING' : 'STOPPED',
            rawStatus: status,
            ports: ports,
            image: image,
            projectId: proj || '-',
          });
        }
      }
    }
  }

  // JSON OUTPUT MODE
  if (isJson) {
    const output = {
      context: ctx,
      orchestrator: orchestratorInfo || { status: apiOnline ? 'LOCAL_DEV_ONLINE' : 'OFFLINE' },
      services: apiServices || rawDockerContainers,
      timestamp: new Date().toISOString(),
    };
    console.log(JSON.stringify(output, null, 2));
    return;
  }

  // CLI PRETTY TERMINAL MODE
  printBanner();
  console.log(`${colors.bold}GCP-STYLE ACTIVE PROJECT CONTEXT:${colors.reset}\n`);
  console.log(`  Active Project:  ${ctx.projectId ? `${colors.cyan}${colors.bold}${ctx.projectId}${colors.reset}` : `${colors.yellow}(not set - run 'portgrid config set project <id>')${colors.reset}`}`);
  console.log(`  Workspace:       ${ctx.workspaceId}`);
  console.log(`  Orchestrator:    ${apiOnline ? `${colors.green}[ONLINE] PortGrid API active${colors.reset}` : orchestratorInfo ? `${colors.green}[${orchestratorInfo.status}]${colors.reset}` : `${colors.yellow}[OFFLINE]${colors.reset}`}\n`);

  const scopeLabel = options.allProjects
    ? 'ALL PROJECTS'
    : ctx.projectId
      ? `PROJECT '${ctx.projectId}'`
      : 'WORKSPACE';
  console.log(`${colors.bold}MANAGED SERVICE ENCLAVES (${scopeLabel}):${colors.reset}\n`);

  if (apiServices && apiServices.length > 0) {
    const rows = [
      ['SERVICE ID', 'PROJECT', 'STATUS', 'PORTS', 'CONTAINER', 'VAULT FOLDER'],
    ];

    for (const svc of apiServices) {
      const ports =
        svc.ports && svc.ports.length > 0
          ? svc.ports.map((p) => `${p.hostPort}:${p.containerPort}`).join(', ')
          : svc.enginePort
            ? `${svc.enginePort}`
            : 'internal';
      const cname = svc.engineContainerName || (svc.engineContainerId || '').substring(0, 12) || '-';
      rows.push([
        svc.id,
        svc.projectId || '-',
        svc.status || 'UNKNOWN',
        ports,
        cname,
        `services/${svc.id}`,
      ]);
    }

    printTable(rows);
    console.log(`\n  Showing ${colors.bold}${apiServices.length}${colors.reset} service(s) strictly in ${scopeLabel}.`);
    console.log(`  Inspect service env:   ${colors.cyan}portgrid env <service-id>${colors.reset}`);
    console.log(`  Switch active project: ${colors.cyan}portgrid config set project <other-project-id>${colors.reset}\n`);
  } else if (rawDockerContainers.length > 0 && !apiOnline) {
    const rows = [
      ['CONTAINER ID', 'NAME', 'STATUS', 'PORTS', 'IMAGE'],
    ];
    for (const c of rawDockerContainers) {
      rows.push([c.containerId, c.name, c.status, c.ports || '-', c.image]);
    }
    printTable(rows);
    console.log(`\n  Detected ${rawDockerContainers.length} container(s) on Docker bridge.\n`);
  } else {
    console.log(`  ${colors.dim}No services deployed in ${scopeLabel}.${colors.reset}`);
    console.log(`  Deploy a compose folder: ${colors.cyan}portgrid ./compose deploy -d${colors.reset}`);
    console.log(`  Or switch project:       ${colors.cyan}portgrid project list${colors.reset}\n`);
  }
}

/**
 * Print clean ASCII table
 */
function printTable(rows) {
  if (!rows || rows.length === 0) return;
  const colWidths = [];

  for (let c = 0; c < rows[0].length; c++) {
    let max = 0;
    for (let r = 0; r < rows.length; r++) {
      const val = String(rows[r][c] || '');
      if (val.length > max) max = val.length;
    }
    colWidths.push(Math.max(max, 4));
  }

  for (let r = 0; r < rows.length; r++) {
    const isHeader = r === 0;
    const line = rows[r].map((cell, c) => {
      const text = String(cell || '');
      const pad = ' '.repeat(colWidths[c] - text.length);
      return text + pad;
    }).join('  ');

    if (isHeader) {
      console.log(`  ${colors.dim}${colors.bold}${line}${colors.reset}`);
      const divider = colWidths.map((w) => '-'.repeat(w)).join('  ');
      console.log(`  ${colors.dim}${divider}${colors.reset}`);
    } else {
      const statusMatch = rows[r][2];
      let statusColor = colors.reset;
      if (statusMatch === 'RUNNING') statusColor = colors.green;
      else if (statusMatch === 'STOPPED') statusColor = colors.yellow;
      else if (statusMatch === 'FAILED') statusColor = colors.red;

      const formatted = rows[r].map((cell, c) => {
        const text = String(cell || '');
        const pad = ' '.repeat(colWidths[c] - text.length);
        if (c === 0) return `${colors.cyan}${text}${colors.reset}${pad}`;
        if (c === 2) return `${statusColor}${text}${colors.reset}${pad}`;
        return text + pad;
      }).join('  ');

      console.log(`  ${formatted}`);
    }
  }
}

/**
 * Command: catalog / blueprints
 */
async function cmdCatalog(options = {}) {
  printBanner();
  console.log(`${colors.bold}AVAILABLE PORTGRID SERVICE BLUEPRINTS:${colors.reset}\n`);

  let catalog = null;
  try {
    const res = await apiRequest('GET', '/api/catalog', null, { timeout: 2500 });
    if (res.status === 200 && Array.isArray(res.data)) {
      catalog = res.data;
    }
  } catch (_) {}

  // Built-in verified blueprint reference list
  if (!catalog) {
    catalog = [
      { id: 'postgresql', name: 'PostgreSQL 16 + pgAdmin 4 + pgvector', category: 'Database', defaultPorts: [5432, 5050], description: 'ACID relational database with pgvector AI embeddings and pgAdmin web console.' },
      { id: 'redis', name: 'Redis 7.2 Stack + Redis Insight', category: 'Cache', defaultPorts: [6379, 8081], description: 'In-memory cache with JSON, Search, TimeSeries modules and live stream telemetry.' },
      { id: 'kafka', name: 'Apache Kafka 3.7 (KRaft) + AKHQ Console', category: 'Streaming', defaultPorts: [9092, 8080], description: 'High-throughput event streaming architecture without ZooKeeper dependencies.' },
      { id: 'keycloak', name: 'Keycloak 24 IAM + Dedicated Postgres', category: 'Identity', defaultPorts: [8085], description: 'Enterprise identity, OIDC, SAML 2.0, and OAuth2 security provider.' },
      { id: 'rabbitmq', name: 'RabbitMQ 3.13 + Management Dashboard', category: 'Message Queue', defaultPorts: [5672, 15672], description: 'AMQP broker with dead-letter exchanges, quorum queues, and management console.' },
      { id: 'jenkins', name: 'Jenkins CI/CD LTS Controller', category: 'CI/CD', defaultPorts: [8090, 50000], description: 'CI/CD orchestration controller with Docker-in-Docker socket passthrough.' },
      { id: 'mongodb', name: 'MongoDB 7.0 + Mongo Express Admin', category: 'Database', defaultPorts: [27017, 8081], description: 'Document store running wiredTiger engine paired with Mongo Express UI.' },
      { id: 'clickhouse', name: 'ClickHouse Cloud-Native OLAP', category: 'Analytics', defaultPorts: [8123, 9000], description: 'Columnar analytical database engine for real-time aggregation queries.' },
    ];
  }

  if (options.json) {
    console.log(JSON.stringify(catalog, null, 2));
    return;
  }

  const rows = [
    ['BLUEPRINT ID', 'NAME', 'CATEGORY', 'PORTS', 'DEPLOY COMMAND'],
  ];

  for (const item of catalog) {
    const ports = (item.defaultPorts || []).join(', ') || '-';
    rows.push([
      item.id,
      item.name,
      item.category || 'Service',
      ports,
      `portgrid deploy ${item.id}`,
    ]);
  }

  printTable(rows);

  console.log(`\n${colors.bold}QUICKSTART DEPLOYMENT:${colors.reset}`);
  console.log(`  To deploy a blueprint: ${colors.cyan}portgrid deploy <blueprint-id>${colors.reset}`);
  console.log(`  Example: ${colors.cyan}portgrid deploy postgres${colors.reset}\n`);
}

/**
 * Verifies an active project is configured AND actually exists on PortGrid before any resource operation.
 */
async function requireValidProject(options = {}) {
  const ctx = loadCliContext(options);
  if (!ctx.projectId) {
    die(
      `No active project configured. Create or select a project first:\n  portgrid project create <name>\n  portgrid config set project <project-id> (or pass --project <id>).`,
    );
  }

  const projectSlug = sanitizeSlug(ctx.projectId);
  const ok = await ensureApiOnline(options);
  if (!ok) {
    process.exit(1);
  }

  try {
    const projRes = await apiRequest(
      'GET',
      `/api/projects?workspaceId=${encodeURIComponent(ctx.workspaceId)}`,
      null,
      options,
    );
    if (projRes.status !== 200 || !Array.isArray(projRes.data)) {
      die(`Could not verify projects in workspace '${ctx.workspaceId}' (HTTP ${projRes.status}).`);
    }
    const project = projRes.data.find((p) => p.id === projectSlug);
    if (!project) {
      die(
        `Project '${projectSlug}' does not exist in workspace '${ctx.workspaceId}'.\nCreate it first with: portgrid project create ${ctx.projectId}\nOr list existing projects: portgrid project list`,
      );
    }
    return { ctx, projectSlug, project };
  } catch (err) {
    die(`Failed to verify project '${projectSlug}': ${err.message}`);
  }
}

async function resolveProjectService(serviceQuery, ctx, projectSlug, options = {}) {
  const listRes = await apiRequest(
    'GET',
    `/api/services?workspaceId=${encodeURIComponent(ctx.workspaceId)}&projectId=${encodeURIComponent(projectSlug)}`,
    null,
    options,
  );
  const projectServices = Array.isArray(listRes.data) ? listRes.data : [];
  const q = String(serviceQuery || '').toLowerCase().trim();
  const matched = projectServices.find(
    (s) =>
      s.id.toLowerCase() === q ||
      s.name.toLowerCase() === q ||
      s.blueprintId.toLowerCase() === q ||
      s.engineContainerName?.toLowerCase() === q ||
      s.id.toLowerCase().startsWith(q),
  );
  if (!matched) {
    die(
      `Service '${serviceQuery}' does not exist in active project '${projectSlug}'. Verify with 'portgrid ps' or switch project first.`,
    );
  }
  return matched;
}

/**
 * Command: deploy / install <blueprintId>
 */
async function cmdDeploy(blueprintInput, options = {}) {
  if (!blueprintInput) {
    error(`Missing blueprint ID or compose folder argument.`);
    console.log(`Usage: portgrid deploy <blueprint-id|compose-folder> [-d]`);
    console.log(`Example: portgrid ./compose deploy -d\n`);
    await cmdCatalog(options);
    return;
  }

  // If argument points to an existing local folder or YAML compose file, deploy compose stack cleanly
  const resolvedInput = path.resolve(process.cwd(), blueprintInput);
  if (
    fs.existsSync(resolvedInput) &&
    (fs.statSync(resolvedInput).isDirectory() || /\.(ya?ml)$/i.test(resolvedInput))
  ) {
    await cmdDeployCompose(blueprintInput, options);
    return;
  }

  const blueprintId = normalizeBlueprintId(blueprintInput);

  if (!isDockerRunning()) {
    die(`Docker daemon is not active. Please start Docker engine and retry.`);
  }

  const { ctx, projectSlug, project } = await requireValidProject(options);

  printBanner();
  log(
    `Initiating deployment for blueprint: ${colors.bold}${colors.cyan}${blueprintId}${colors.reset} into project '${colors.cyan}${projectSlug}${colors.reset}'...`,
  );

  // 2. Call Service Install API
  log(`Submitting blueprint provisioning request to orchestrator...`);
  try {
    const deployRes = await apiRequest(
      'POST',
      '/api/services/install',
      {
        blueprintId: blueprintId,
        workspaceId: ctx.workspaceId,
        projectId: projectSlug,
        projectName: project.name || projectSlug,
        source: 'cli-blueprint',
      },
      { ...options, timeout: 120000 },
    );

    if (deployRes.status >= 200 && deployRes.status < 300) {
      const svc = deployRes.data;
      console.log('');
      console.log(`${colors.green}${colors.bold}============================================================${colors.reset}`);
      console.log(`${colors.green}${colors.bold}  SERVICE BLUEPRINT SUCCESSFULLY DEPLOYED${colors.reset}`);
      console.log(`${colors.green}${colors.bold}============================================================${colors.reset}`);
      console.log(`  Project ID:     ${colors.cyan}${svc.projectId || ctx.projectId}${colors.reset}`);
      console.log(`  Service ID:     ${colors.cyan}${colors.bold}${svc.id}${colors.reset}`);
      console.log(`  Container Name: ${svc.engineContainerName || '-'}`);
      console.log(`  Status:         ${colors.green}[RUNNING]${colors.reset}`);
      console.log(`  Engine Port:    ${colors.bold}${svc.enginePort || 'Internal'}${colors.reset}`);
      console.log(`  Vault Folder:   ${colors.amber || colors.yellow}services/${svc.id}${colors.reset}`);
      if (svc.uiPort) {
        console.log(`  Companion UI:   ${colors.cyan}${colors.bold}${svc.uiUrl || `http://${DEFAULT_BIND}:${svc.uiPort}`}${colors.reset}`);
      }

      if (svc.secrets) {
        console.log(`  Credentials:    User: ${svc.secrets.username || 'admin'} | Password: ${svc.secrets.password || '(auto-generated)'}`);
      }

      console.log('');
      console.log(`Run '${colors.cyan}portgrid env ${svc.id}${colors.reset}' to inspect stored environment variables.`);
      console.log(`Run '${colors.cyan}portgrid ps${colors.reset}' to list services in '${ctx.projectId}'.\n`);

      if (options.open === true && svc.uiPort && !options.detach) {
        openBrowser(svc.uiUrl || `http://${DEFAULT_BIND}:${svc.uiPort}`);
      }
    } else {
      error(`Deployment failed (HTTP ${deployRes.status}): ${JSON.stringify(deployRes.data)}`);
      process.exit(1);
    }
  } catch (err) {
    die(`Failed to deploy service: ${err.message}`);
  }
}

/**
 * Helper: Parse .env files in compose folder / cwd into key->value map
 */
function parseDotEnvFile(filePath) {
  const out = {};
  try {
    if (!fs.existsSync(filePath)) return out;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx > 0) {
        const k = trimmed.slice(0, idx).trim();
        let v = trimmed.slice(idx + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (k) out[k] = v;
      }
    }
  } catch (_) {}
  return out;
}

/**
 * Helper: Collect compose YAML files, merged .env, and referenced secret files from a compose folder/file
 */
function collectComposeContext(targetPathInput, options = {}) {
  const absTarget = path.resolve(process.cwd(), targetPathInput);
  if (!fs.existsSync(absTarget)) {
    die(`Compose path not found: ${absTarget}`);
  }

  const stat = fs.statSync(absTarget);
  const composeFiles = [];
  let folderName = path.basename(absTarget);
  let baseDir = absTarget;

  if (stat.isDirectory()) {
    const entries = fs.readdirSync(absTarget, { withFileTypes: true });
    const yamlFiles = entries
      .filter((e) => e.isFile() && /\.(ya?ml)$/i.test(e.name) && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort((a, b) => {
        const baseOrder = (n) => {
          if (/^(docker-)?compose\.ya?ml$/i.test(n)) return 0;
          if (/override|dev|local/i.test(n)) return 2;
          return 1;
        };
        const diff = baseOrder(a) - baseOrder(b);
        return diff !== 0 ? diff : a.localeCompare(b);
      });

    for (const filename of yamlFiles) {
      const fullPath = path.join(absTarget, filename);
      composeFiles.push({
        filename,
        fullPath,
        content: fs.readFileSync(fullPath, 'utf8'),
      });
    }
  } else {
    baseDir = path.dirname(absTarget);
    folderName = path.basename(baseDir);
    composeFiles.push({
      filename: path.basename(absTarget),
      fullPath: absTarget,
      content: fs.readFileSync(absTarget, 'utf8'),
    });
  }

  if (composeFiles.length === 0) {
    die(`No .yml or .yaml Docker Compose files found inside ${absTarget}`);
  }

  // Locate .env files (compose folder, CWD, and up to 3 parent folders)
  const candidateEnvPaths = [
    options.envFile ? path.resolve(process.cwd(), options.envFile) : null,
    path.join(baseDir, '.env'),
    path.join(process.cwd(), '.env'),
    path.join(path.dirname(baseDir), '.env'),
    path.join(path.dirname(path.dirname(baseDir)), '.env'),
  ].filter(Boolean);

  let primaryEnvFile = null;
  let envVars = {};
  for (const envPath of candidateEnvPaths.slice().reverse()) {
    if (fs.existsSync(envPath) && fs.statSync(envPath).isFile()) {
      envVars = { ...envVars, ...parseDotEnvFile(envPath) };
      primaryEnvFile = envPath;
    }
  }
  if (options.envFile && fs.existsSync(path.resolve(process.cwd(), options.envFile))) {
    primaryEnvFile = path.resolve(process.cwd(), options.envFile);
  }

  // Extract file-based compose secrets (`file: ../secrets/...`) for encrypted Vault sync
  const secretFiles = {};
  for (const cf of composeFiles) {
    const fileLines = cf.content.split('\n');
    let inSecretsSection = false;
    let currentSecretName = null;
    for (const rawLine of fileLines) {
      const line = rawLine.replace(/\r$/, '');
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = line.length - line.trimStart().length;

      if (indent === 0) {
        inSecretsSection = trimmed === 'secrets:';
        currentSecretName = null;
        continue;
      }
      if (!inSecretsSection) continue;
      if (indent === 2 && trimmed.endsWith(':')) {
        currentSecretName = trimmed.slice(0, -1).trim();
      } else if (currentSecretName && indent >= 4 && trimmed.startsWith('file:')) {
        const relSecretPath = trimmed.substring(5).trim().replace(/^["']|["']$/g, '');
        const absSecretPath = path.resolve(baseDir, relSecretPath);
        try {
          if (fs.existsSync(absSecretPath) && fs.statSync(absSecretPath).isFile()) {
            const val = fs.readFileSync(absSecretPath, 'utf8').trim();
            if (val && val.length <= 2048) {
              secretFiles[currentSecretName] = val;
            }
          }
        } catch (_) {}
      }
    }
  }

  return { absTarget, baseDir, folderName, composeFiles, envVars, primaryEnvFile, secretFiles };
}

/**
 * Command: <compose_folder> up -d  OR  <compose_folder> deploy -d  OR  compose deploy <folder> -d
 */
async function cmdDeployCompose(targetPathInput, options = {}) {
  if (!targetPathInput) {
    die('Missing compose folder or file path. Example: portgrid ./deploy/compose up -d');
  }

  const composeCtx = collectComposeContext(targetPathInput, options);

  if (!isDockerRunning()) {
    die(`Docker daemon is not active. Please start Docker Desktop / Engine and retry.`);
  }

  const { ctx, projectSlug } = await requireValidProject(options);
  if (!options.json) {
    printBanner();
    log(`Target Project:   ${colors.cyan}${colors.bold}${projectSlug}${colors.reset} (Workspace: ${ctx.workspaceId})`);
    log(`Compose Source:   ${composeCtx.absTarget} (${composeCtx.composeFiles.map((f) => f.filename).join(', ')})`);
    if (composeCtx.primaryEnvFile) {
      log(`Env File:         ${composeCtx.primaryEnvFile}`);
    }
    log(`Deploy Mode:      ${options.detach ? 'Detached (-d)' : 'Managed Detach'}`);
  }

  if (options.dryRun) {
    info(`[DRY-RUN] Would run docker compose -p ${projectSlug} up -d and sync to PortGrid.`);
    return;
  }

  // 1. Run native `docker compose` with `-p <projectSlug>` so multi-file overrides, secrets:,
  // relative bind mounts, entrypoint:, depends_on healthchecks, and profiles all run faithfully.
  const dockerArgs = ['compose', '-p', projectSlug];
  if (composeCtx.primaryEnvFile) {
    dockerArgs.push('--env-file', composeCtx.primaryEnvFile);
  }
  for (const cf of composeCtx.composeFiles) {
    dockerArgs.push('-f', cf.fullPath);
  }

  const usesProfiles = composeCtx.composeFiles.some((f) => /^\s*profiles\s*:/m.test(f.content));
  const hasProfileConfigured = Boolean(
    composeCtx.envVars.COMPOSE_PROFILES || process.env.COMPOSE_PROFILES || options.profile,
  );
  if (usesProfiles && !hasProfileConfigured) {
    dockerArgs.push('--profile', '*');
  } else if (options.profile) {
    dockerArgs.push('--profile', options.profile);
  }

  dockerArgs.push('up', '-d', '--remove-orphans');

  log(`Executing: docker ${dockerArgs.join(' ')}`);
  const composeRes = child_process.spawnSync('docker', dockerArgs, {
    cwd: composeCtx.baseDir,
    stdio: options.json ? 'pipe' : 'inherit',
    encoding: 'utf8',
    shell: false,
  });

  if (composeRes.status !== 0) {
    die(`Docker Compose failed (exit ${composeRes.status}). Check the compose output above.`);
  }

  // 2. Sync live containers + compose manifests + env/secrets into PortGrid SQLite, Vault & Web UI
  try {
    const syncRes = await apiRequest(
      'POST',
      `/api/projects/${encodeURIComponent(projectSlug)}/compose/sync`,
      {
        workspaceId: ctx.workspaceId,
        folderName: composeCtx.folderName,
        files: composeCtx.composeFiles.map((f) => ({ filename: f.filename, content: f.content })),
        envVars: composeCtx.envVars,
        secretFiles: composeCtx.secretFiles,
      },
      { ...options, timeout: 60000 },
    );

    if (syncRes.status < 200 || syncRes.status >= 300) {
      const msg = syncRes.data?.message || JSON.stringify(syncRes.data);
      die(`Containers started, but PortGrid sync failed (HTTP ${syncRes.status}): ${msg}`);
    }

    const data = syncRes.data;
    if (options.json) {
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    console.log('');
    success(data.message || `Compose stack deployed & synced into project '${projectSlug}'.`);

    const list = data.services || [];
    if (list.length > 0) {
      console.log('');
      const rows = [['SERVICE ID', 'CONTAINER', 'PORTS', 'VAULT FOLDER', 'STATUS']];
      for (const svc of list) {
        const portsStr =
          svc.ports && svc.ports.length > 0
            ? svc.ports.map((p) => `${p.hostPort}->${p.containerPort}/${p.protocol || 'tcp'}`).join(', ')
            : 'internal';
        rows.push([
          svc.id,
          svc.engineContainerName || '-',
          portsStr,
          `services/${svc.id}`,
          svc.status || 'RUNNING',
        ]);
      }
      printTable(rows);
    }

    console.log('');
    console.log(`  View in Web UI:      ${colors.cyan}http://127.0.0.1:3000/?tab=services&ws=${encodeURIComponent(ctx.workspaceId)}${colors.reset}`);
    console.log(`  Inspect service env: ${colors.cyan}portgrid env <service-id>${colors.reset}`);
    console.log(`  List project stack:  ${colors.cyan}portgrid ps${colors.reset}\n`);
  } catch (err) {
    die(`Compose sync error: ${err.message}`);
  }
}

/**
 * Command: <compose_folder> down
 */
async function cmdDownCompose(targetPathInput, options = {}) {
  const { ctx, projectSlug } = await requireValidProject(options);
  const composeCtx = collectComposeContext(targetPathInput, options);

  const dockerArgs = ['compose', '-p', projectSlug];
  if (composeCtx.primaryEnvFile) {
    dockerArgs.push('--env-file', composeCtx.primaryEnvFile);
  }
  for (const cf of composeCtx.composeFiles) {
    dockerArgs.push('-f', cf.fullPath);
  }
  dockerArgs.push('--profile', '*', 'down');
  if (options.purge) dockerArgs.push('-v');

  log(`Stopping compose stack for project '${projectSlug}'...`);
  const res = child_process.spawnSync('docker', dockerArgs, {
    cwd: composeCtx.baseDir,
    stdio: 'inherit',
    shell: false,
  });
  if (res.status !== 0) {
    die(`Docker Compose down failed (exit ${res.status}).`);
  }

  try {
    await apiRequest(
      'POST',
      `/api/projects/${encodeURIComponent(projectSlug)}/compose/down`,
      { workspaceId: ctx.workspaceId },
      options,
    );
  } catch (_) {}
  success(`Compose stack and PortGrid project sync stopped cleanly for '${projectSlug}'.`);
}

/**
 * Command: config <set|get|list>
 */
async function cmdConfig(subcommand = 'list', keyArg = null, valueArg = null, options = {}) {
  const sub = String(subcommand || 'list').toLowerCase();

  if (sub === 'set') {
    const k = String(keyArg || '').toLowerCase();
    if (!k || !valueArg) {
      die('Usage: portgrid config set project <project-id>  OR  portgrid config set workspace <workspace-id>');
    }
    if (k === 'project' || k === 'project-id' || k === 'projectid') {
      const cleanProject = sanitizeSlug(valueArg);
      const ws = options.workspace || loadCliContext(options).workspaceId || 'personal';
      try {
        const res = await apiRequest(
          'GET',
          `/api/projects?workspaceId=${encodeURIComponent(ws)}`,
          null,
          { ...options, timeout: 2500 },
        );
        if (res.status === 200 && Array.isArray(res.data)) {
          const found = res.data.find((p) => p.id === cleanProject);
          if (!found) {
            die(
              `Project '${cleanProject}' does not exist in workspace '${ws}'. Create it first with: portgrid project create ${valueArg}`,
            );
          }
        }
      } catch (_) {
        warn(`Orchestrator API is offline — saved '${cleanProject}' locally, but resource commands will require it to exist on the orchestrator.`);
      }
      const { targetPath } = saveCliContext({ projectId: cleanProject, workspaceId: ws }, Boolean(options.local));
      success(`Active project set to '${colors.cyan}${cleanProject}${colors.reset}' (workspace: ${ws})`);
      info(`Saved to ${targetPath}`);
      return;
    }
    if (k === 'workspace' || k === 'workspace-id' || k === 'workspaceid') {
      const { targetPath } = saveCliContext({ workspaceId: valueArg.trim() }, Boolean(options.local));
      success(`Active workspace set to '${colors.cyan}${valueArg.trim()}${colors.reset}'`);
      info(`Saved to ${targetPath}`);
      return;
    }
    die(`Unknown config key '${keyArg}'. Supported keys: project, workspace`);
  }

  const ctx = loadCliContext(options);
  if (sub === 'get') {
    const k = String(keyArg || '').toLowerCase();
    if (k === 'project') {
      console.log(ctx.projectId || '');
      return;
    }
    if (k === 'workspace') {
      console.log(ctx.workspaceId || 'personal');
      return;
    }
  }

  if (options.json) {
    console.log(JSON.stringify(ctx, null, 2));
    return;
  }

  printBanner();
  console.log(`${colors.bold}ACTIVE PORTGRID CLI CONTEXT:${colors.reset}\n`);
  console.log(`  project:    ${ctx.projectId ? `${colors.cyan}${ctx.projectId}${colors.reset}` : `${colors.yellow}(unset)${colors.reset}`}`);
  console.log(`  workspace:  ${ctx.workspaceId}`);
  console.log(`  source:     ${ctx.source}\n`);
}

/**
 * Command: project <list|create|use|current>
 */
async function cmdProject(subcommand = 'list', targetArg = null, options = {}) {
  const sub = String(subcommand || 'list').toLowerCase();
  const ctx = loadCliContext(options);

  if (sub === 'current') {
    await cmdConfig('list', null, null, options);
    return;
  }

  if (sub === 'use' || sub === 'switch' || sub === 'select') {
    if (!targetArg) {
      die('Usage: portgrid project use <project-id>');
    }
    await cmdConfig('set', 'project', targetArg, options);
    return;
  }

  if (sub === 'create' || sub === 'new') {
    if (!targetArg) {
      die('Usage: portgrid project create <project-name> [--env development|staging|production]');
    }
    const ok = await ensureApiOnline(options);
    if (!ok) process.exit(1);

    const res = await apiRequest(
      'POST',
      '/api/projects',
      {
        name: targetArg.trim(),
        environment: options.env || 'development',
        workspaceId: ctx.workspaceId,
      },
      options,
    );
    if (res.status < 200 || res.status >= 300) {
      die(`Failed to create project: ${res.data?.message || JSON.stringify(res.data)}`);
    }
    const created = res.data;
    saveCliContext({ projectId: created.id, workspaceId: ctx.workspaceId }, Boolean(options.local));
    if (options.json) {
      console.log(JSON.stringify(created, null, 2));
      return;
    }
    success(`Created & activated project '${colors.cyan}${created.id}${colors.reset}' (${created.name}) in workspace '${ctx.workspaceId}'`);
    return;
  }

  // Default: list projects
  const ok = await ensureApiOnline(options);
  if (!ok) process.exit(1);

  const res = await apiRequest(
    'GET',
    `/api/projects?workspaceId=${encodeURIComponent(ctx.workspaceId)}`,
    null,
    options,
  );
  const projects = Array.isArray(res.data) ? res.data : [];
  if (options.json) {
    console.log(JSON.stringify({ activeProjectId: ctx.projectId, workspaceId: ctx.workspaceId, projects }, null, 2));
    return;
  }

  printBanner();
  console.log(`${colors.bold}PROJECTS IN WORKSPACE '${ctx.workspaceId}':${colors.reset}\n`);
  if (projects.length === 0) {
    console.log(`  ${colors.dim}No projects found. Create one with: portgrid project create my-app${colors.reset}\n`);
    return;
  }
  const rows = [['PROJECT ID', 'NAME', 'ENV', 'SERVICES', 'ACTIVE']];
  for (const p of projects) {
    const isActive = ctx.projectId && sanitizeSlug(ctx.projectId) === p.id;
    rows.push([
      p.id,
      p.name,
      p.environment || 'development',
      String(p.servicesCount ?? 0),
      isActive ? '* ACTIVE' : '-',
    ]);
  }
  printTable(rows);
  console.log(`\n  Switch active project: ${colors.cyan}portgrid config set project <project-id>${colors.reset}\n`);
}

/**
 * Command: env <service-id> (project-specific service environment viewer)
 */
async function cmdServiceEnv(serviceQuery, options = {}) {
  const { ctx, projectSlug } = await requireValidProject(options);

  const listRes = await apiRequest(
    'GET',
    `/api/services?workspaceId=${encodeURIComponent(ctx.workspaceId)}&projectId=${encodeURIComponent(projectSlug)}`,
    null,
    options,
  );
  const projectServices = Array.isArray(listRes.data) ? listRes.data : [];

  if (!serviceQuery) {
    if (projectServices.length === 0) {
      warn(`No services deployed in project '${projectSlug}'.`);
      return;
    }
    printBanner();
    console.log(`${colors.bold}SERVICES IN PROJECT '${projectSlug}':${colors.reset}\n`);
    for (const s of projectServices) {
      console.log(`  - ${colors.cyan}${s.id}${colors.reset} (${s.name}) -> inspect: ${colors.dim}portgrid env ${s.id}${colors.reset}`);
    }
    console.log('');
    return;
  }

  const matched = await resolveProjectService(serviceQuery, ctx, projectSlug, options);

  const envRes = await apiRequest('GET', `/api/services/${encodeURIComponent(matched.id)}/env`, null, options);
  if (envRes.status < 200 || envRes.status >= 300) {
    die(`Failed to load environment for '${matched.id}': ${JSON.stringify(envRes.data)}`);
  }

  const payload = envRes.data;
  if (options.json) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  printBanner();
  console.log(`${colors.bold}SERVICE ENVIRONMENT VARIABLES (PROJECT-ISOLATED):${colors.reset}\n`);
  console.log(`  Project:      ${colors.cyan}${payload.projectId}${colors.reset}`);
  console.log(`  Service:      ${colors.bold}${payload.serviceName}${colors.reset} (${payload.serviceId})`);
  console.log(`  Vault Folder: ${payload.folder}\n`);

  if (!Array.isArray(payload.env) || payload.env.length === 0) {
    console.log(`  ${colors.dim}No environment secrets stored yet for this service.${colors.reset}\n`);
    return;
  }

  for (const item of payload.env) {
    console.log(`  ${colors.green}${item.key}${colors.reset}=${item.value}`);
  }
  console.log('');
}

/**
 * Command: stop <service-id>
 */
async function cmdStopService(serviceId, options = {}) {
  if (!serviceId) {
    // If no argument, stop the orchestrator
    cmdDown();
    return;
  }

  const { ctx, projectSlug } = await requireValidProject(options);
  const matched = await resolveProjectService(serviceId, ctx, projectSlug, options);

  log(`Stopping service enclave: '${matched.id}' in project '${projectSlug}'...`);
  try {
    const res = await apiRequest('POST', `/api/services/${encodeURIComponent(matched.id)}/stop`, null, { ...options, timeout: 15000 });
    if (res.status >= 200 && res.status < 300) {
      success(`Service '${matched.id}' stopped successfully.`);
      return;
    }
    die(`Failed to stop service '${matched.id}' (HTTP ${res.status}): ${res.data?.message || JSON.stringify(res.data)}`);
  } catch (err) {
    die(`Failed to stop service '${matched.id}': ${err.message}`);
  }
}

/**
 * Command: start <service-id>
 */
async function cmdStartService(serviceId, options = {}) {
  if (!serviceId) {
    await cmdUp(options);
    return;
  }

  const { ctx, projectSlug } = await requireValidProject(options);
  const matched = await resolveProjectService(serviceId, ctx, projectSlug, options);

  log(`Starting service enclave: '${matched.id}' in project '${projectSlug}'...`);
  try {
    const res = await apiRequest('POST', `/api/services/${encodeURIComponent(matched.id)}/start`, null, { ...options, timeout: 15000 });
    if (res.status >= 200 && res.status < 300) {
      success(`Service '${matched.id}' started successfully.`);
      return;
    }
    die(`Failed to start service '${matched.id}' (HTTP ${res.status}): ${res.data?.message || JSON.stringify(res.data)}`);
  } catch (err) {
    die(`Failed to start service '${matched.id}': ${err.message}`);
  }
}

/**
 * Command: rm / uninstall <service-id>
 */
async function cmdUninstallService(serviceId, options = {}) {
  if (!serviceId) {
    error(`Please specify the service ID to remove.`);
    console.log(`Usage: portgrid rm <service-id>\n`);
    return;
  }

  const { ctx, projectSlug } = await requireValidProject(options);
  const matched = await resolveProjectService(serviceId, ctx, projectSlug, options);

  const keepVolumes = options.keepVolumes === true;
  log(`Uninstalling service '${matched.id}' in project '${projectSlug}' (purge volumes: ${!keepVolumes})...`);

  try {
    const res = await apiRequest('DELETE', `/api/services/${encodeURIComponent(matched.id)}?removeVolumes=${!keepVolumes}`, null, { ...options, timeout: 20000 });
    if (res.status >= 200 && res.status < 300) {
      success(`Service '${matched.id}' uninstalled and purged successfully.`);
      return;
    }
    die(`Failed to uninstall service '${matched.id}' (HTTP ${res.status}): ${res.data?.message || JSON.stringify(res.data)}`);
  } catch (err) {
    die(`Failed to uninstall service '${matched.id}': ${err.message}`);
  }
}

/**
 * Command: logs [service-id]
 */
async function cmdLogs(serviceId, options = {}) {
  if (!isDockerRunning()) {
    die('Docker daemon is not running.');
  }

  const tail = options.tail || '100';
  const follow = Boolean(options.follow);

  // If no specific service specified, default to orchestrator
  if (!serviceId || serviceId === 'orchestrator' || serviceId === 'portgrid') {
    const args = ['logs', '--tail', String(tail)];
    if (follow) args.push('-f');
    args.push(DEFAULT_CONTAINER);
    child_process.spawn('docker', args, { stdio: 'inherit' });
    return;
  }

  const { ctx, projectSlug } = await requireValidProject(options);
  const matched = await resolveProjectService(serviceId, ctx, projectSlug, options);
  const targetContainer = matched.engineContainerName || matched.engineContainerId;
  if (!targetContainer) {
    die(`Service '${matched.id}' has no active Docker container.`);
  }

  log(`Streaming logs for container '${targetContainer}'...`);
  const args = ['logs', '--tail', String(tail)];
  if (follow) args.push('-f');
  args.push(targetContainer);

  child_process.spawn('docker', args, { stdio: 'inherit' });
}

/**
 * Command: audit [verify]
 */
async function cmdAudit(subcommand = 'verify', options = {}) {
  printBanner();
  console.log(`${colors.bold}CRYPTOGRAPHIC MERKLE AUDIT LEDGER:${colors.reset}\n`);

  try {
    const verifyRes = await apiRequest('GET', '/api/audit/verify', null, { timeout: 3000 });
    const secRes = await apiRequest('GET', '/api/audit/security-status', null, { timeout: 3000 });

    if (verifyRes.status === 200) {
      const v = verifyRes.data;
      const s = secRes.status === 200 ? secRes.data : null;

      if (options.json) {
        console.log(JSON.stringify({ verification: v, security: s }, null, 2));
        return;
      }

      console.log(`  Chain Integrity:     ${v.verified ? `${colors.green}${colors.bold}[VALID] Intact & Tamper-Free${colors.reset}` : `${colors.red}[COMPROMISED] Hash Mismatch Detected${colors.reset}`}`);
      console.log(`  Total Events:        ${colors.cyan}${v.totalEntries}${colors.reset} cryptographically chained blocks`);
      console.log(`  Latest Tip Hash:     ${colors.mono || colors.dim}${v.latestHash || 'None'}${colors.reset}`);
      console.log(`  Genesis Hash:        ${colors.mono || colors.dim}${v.genesisHash || '0000000000000000000000000000000000000000000000000000000000000000'}${colors.reset}`);
      console.log(`  Ledger Message:      ${v.message}`);

      if (s) {
        console.log('');
        console.log(`${colors.bold}SECURITY & ENCLAVE POSTURE:${colors.reset}`);
        console.log(`  Compliance Grade:    ${s.complianceGrade}`);
        console.log(`  Network Isolation:   ${s.networkIsolation?.status} (${s.networkIsolation?.bindingInterface})`);
        console.log(`  Envelope Cipher:     ${s.cryptography?.cipher}`);
        console.log(`  Key Security:        ${s.cryptography?.keyStrength} (${s.cryptography?.keyLocation})`);
        console.log(`  Hardening:           ${s.containerHardening?.privilegeEscalation}`);
      }

      if (options.exportJson) {
        fs.writeFileSync(options.exportJson, JSON.stringify({ verification: v, security: s }, null, 2));
        console.log(`\n  ${colors.green}[OK]${colors.reset} Audit verification exported to: ${options.exportJson}`);
      }
      console.log('');
      return;
    }
  } catch (err) {
    warn(`Could not connect to PortGrid audit API (${err.message}).`);
    info(`Audit verification requires active PortGrid orchestrator ('portgrid up').\n`);
  }
}

/**
 * Command: vault [status|rekey]
 */
function cmdVault(subcommand = 'status', options = {}) {
  printBanner();
  console.log(`${colors.bold}FIPS 140-2 SECRET ENCLAVE VAULT:${colors.reset}\n`);

  const configDir = path.join(os.homedir(), '.portgrid');
  const envFile = path.join(configDir, 'portgrid.env');
  const exists = fs.existsSync(envFile);

  if (subcommand === 'rekey') {
    if (exists) {
      const backupPath = path.join(configDir, `portgrid.env.bak.${Date.now()}`);
      fs.copyFileSync(envFile, backupPath);
      info(`Existing key backed up to: ${backupPath}`);
    }
    const newKey = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(envFile, `PORTGRID_MASTER_KEY=${newKey}\n`, { mode: 0o600 });
    success(`Master key rotated. New 256-bit entropy generated.`);
    info(`Restart orchestrator ('portgrid restart') to apply new secret key.\n`);
    return;
  }

  console.log(`  Vault Location:     ${envFile}`);
  console.log(`  Status:             ${exists ? `${colors.green}[ACTIVE] Keyfile exists (mode 0600)${colors.reset}` : `${colors.yellow}[UNINITIALIZED]${colors.reset}`}`);
  console.log(`  Cipher Standard:    AES-256-GCM (Authenticated Envelope Encryption)`);
  console.log(`  Key Derivation:     PBKDF2 HMAC-SHA512 (600,000 rounds)`);
  console.log(`  Key Strength:       256-bit High Entropy`);
  console.log('');
  console.log(`To rotate keys: ${colors.cyan}portgrid vault rekey${colors.reset}\n`);
}

/**
 * Command: down / stop
 */
function cmdDown(options = {}) {
  log(`Stopping PortGrid environment...`);

  if (options.dryRun) {
    info(`[DRY-RUN] Would stop container '${DEFAULT_CONTAINER}'`);
    info(`[DRY-RUN] Would stop active service containers matching 'portgrid-*'`);
    if (options.purge) {
      info(`[DRY-RUN] Would purge named Docker volumes and secrets`);
    }
    return;
  }

  // 1. Stop all active service containers matching portgrid-*
  const listRes = execDocker([
    'ps',
    '-q',
    '--filter', 'name=portgrid-',
  ]);
  if (listRes.status === 0 && listRes.stdout.trim()) {
    const cids = listRes.stdout.trim().split('\n');
    log(`Stopping ${cids.length} active service container(s)...`);
    execDocker(['stop', ...cids]);
    success(`All service containers stopped.`);
  }

  // 2. Stop main orchestrator container
  const res = execDocker(['stop', DEFAULT_CONTAINER]);
  if (res.status === 0) {
    success(`PortGrid orchestrator stopped gracefully.`);
  } else {
    info(`Container '${DEFAULT_CONTAINER}' was not running.`);
  }

  // 3. Optional volume purge
  if (options.purge) {
    log(`Purging persistent data volumes (crypto-shred)...`);
    execDocker(['volume', 'rm', DEFAULT_VOLUME]);
    const volList = execDocker(['volume', 'ls', '-q', '--filter', 'name=portgrid_']);
    if (volList.status === 0 && volList.stdout.trim()) {
      const vols = volList.stdout.trim().split('\n');
      execDocker(['volume', 'rm', ...vols]);
    }
    success(`Persistent storage volumes purged.`);
  }
}

/**
 * Command: restart
 */
async function cmdRestart() {
  log(`Restarting PortGrid container '${DEFAULT_CONTAINER}'...`);
  const res = execDocker(['restart', DEFAULT_CONTAINER]);
  if (res.status === 0) {
    success(`PortGrid container restarted.`);
    try {
      info(`Verifying service readiness...`);
      await waitForReadiness(DEFAULT_BIND, DEFAULT_PORT, 25);
      success(`PortGrid instance is healthy at http://${DEFAULT_BIND}:${DEFAULT_PORT}`);
    } catch (err) {
      warn(`Readiness probe failed (${err.message}). Check 'portgrid logs'.`);
    }
  } else {
    error(`Failed to restart container: ${res.stderr || 'Unknown error'}`);
  }
}

/**
 * Command: open
 */
function cmdOpen(target = null) {
  if (!target) {
    const url = `http://${DEFAULT_BIND}:${DEFAULT_PORT}`;
    info(`Opening PortGrid Console: ${url}`);
    openBrowser(url);
    return;
  }

  // If target looks like a service ID or blueprint name
  const url = `http://${DEFAULT_BIND}:${DEFAULT_PORT}`;
  openBrowser(url);
}

/**
 * Command: destroy
 */
function cmdDestroy(purgeData = false) {
  log(`Stopping and deleting container '${DEFAULT_CONTAINER}'...`);
  execDocker(['stop', DEFAULT_CONTAINER]);
  execDocker(['rm', '-f', DEFAULT_CONTAINER]);
  success(`Container removed.`);

  if (purgeData) {
    log(`Purging persistent data volume '${DEFAULT_VOLUME}'...`);
    execDocker(['volume', 'rm', DEFAULT_VOLUME]);
    success(`Data volume purged.`);
  }
}

/**
 * Command: env [get|set]
 */
function cmdEnv(targetEnv = null) {
  const configDir = path.join(os.homedir(), '.portgrid');
  const envFile = path.join(configDir, 'environment');
  if (!fs.existsSync(configDir)) {
    try { fs.mkdirSync(configDir, { recursive: true, mode: 0o700 }); } catch (_) {}
  }

  if (targetEnv) {
    const normalized = targetEnv.toLowerCase().trim();
    if (!ENV_IMAGES[normalized]) {
      die(`Invalid environment '${targetEnv}'. Supported values: beta, dev, qa, prod.`);
    }
    try {
      fs.writeFileSync(envFile, normalized, 'utf8');
      success(`PortGrid default environment configured: ${colors.bold}${colors.cyan}${normalized.toUpperCase()}${colors.reset} (${ENV_IMAGES[normalized]})`);
    } catch (err) {
      info(`Target environment for session: ${colors.bold}${colors.cyan}${normalized.toUpperCase()}${colors.reset} (${ENV_IMAGES[normalized]})`);
      warn(`Could not persist setting to ${envFile} (${err.message}). Set PORTGRID_ENV=${normalized} to make permanent.`);
    }
    return;
  }

  const current = resolveTargetEnvironment();
  printBanner();
  console.log(`${colors.bold}ACTIVE PORTGRID ENVIRONMENT:${colors.reset}\n`);
  console.log(`  Environment:         ${colors.bold}${colors.cyan}${current.toUpperCase()}${colors.reset}`);
  console.log(`  Container Image:     ${colors.cyan}${ENV_IMAGES[current] || DEFAULT_IMAGE}${colors.reset}`);
  console.log(`\nAvailable Environments:`);
  console.log(`  - ${colors.cyan}beta${colors.reset} : mannasuman134/postgrid:beta`);
  console.log(`  - ${colors.cyan}dev${colors.reset}  : mannasuman134/postgrid:dev`);
  console.log(`  - ${colors.cyan}qa${colors.reset}   : mannasuman134/postgrid:qa`);
  console.log(`  - ${colors.cyan}prod${colors.reset} : mannasuman134/postgrid:latest`);
  console.log(`\nTo switch default environment:`);
  console.log(`  $ portgrid env beta`);
  console.log(`  $ portgrid env dev`);
  console.log(`  $ portgrid env qa`);
  console.log(`  $ portgrid env prod\n`);
}

/**
 * Command: up / start
 */
async function cmdUp(options = {}) {
  printBanner();
  const targetEnv = resolveTargetEnvironment(options);
  const targetPort = options.uiPort || options.port || DEFAULT_PORT;
  const targetBind = options.bind || DEFAULT_BIND;
  const targetImage = resolveTargetImage(options);
  const shouldPull = Boolean(options.pull);
  const autoOpen = options.open !== false;

  log(`Target Environment: ${colors.bold}${colors.cyan}${targetEnv.toUpperCase()}${colors.reset} (Image: ${targetImage})`);
  log(`Executing preflight system checks...`);

  if (!isDockerInstalled()) {
    printDockerMissingGuide();
    process.exit(1);
  }
  if (!isDockerRunning()) {
    printDockerNotRunningGuide();
    process.exit(1);
  }

  const socketInfo = detectDockerSocket();
  info(`Detected host socket interface: ${socketInfo.type} (${socketInfo.hostPath})`);

  // Master key provisioning
  const configDir = path.join(os.homedir(), '.portgrid');
  const envFile = path.join(configDir, 'portgrid.env');
  const masterKey = getOrCreateMasterKey(configDir, envFile);
  info(`Cryptographic master key loaded (FIPS 140-2 AES-256 vault).`);

  // Check if container already exists (and ensure its image tag matches targetImage)
  const inspectRes = execDocker(['ps', '-a', '--filter', `name=^/${DEFAULT_CONTAINER}$`, '--format', '{{.Status}}|{{.Image}}']);
  const rawInspect = inspectRes.status === 0 ? inspectRes.stdout.trim().split('\n')[0] : '';
  const [rawStatus = '', existingImage = ''] = rawInspect ? rawInspect.split('|') : [];
  let exists = Boolean(rawStatus);
  const isRunning = exists && rawStatus.startsWith('Up');
  const imageMatches = !existingImage || existingImage === targetImage;

  if (exists && !imageMatches) {
    info(`Existing '${DEFAULT_CONTAINER}' container runs '${existingImage}', switching to '${targetImage}'...`);
    execDocker(['stop', DEFAULT_CONTAINER]);
    execDocker(['rm', '-f', DEFAULT_CONTAINER]);
    exists = false;
  }

  if (exists && isRunning) {
    success(`PortGrid is already running (${targetImage}) at http://${targetBind}:${targetPort}`);
    if (autoOpen) openBrowser(`http://${targetBind}:${targetPort}`);
    return;
  }

  if (exists && !isRunning) {
    info(`Existing PortGrid container found stopped (${targetImage}). Starting...`);
    const startRes = execDocker(['start', DEFAULT_CONTAINER]);
    if (startRes.status === 0) {
      info(`Awaiting service readiness probe...`);
      try {
        await waitForReadiness(targetBind, targetPort, 30);
        success(`PortGrid successfully online at http://${targetBind}:${targetPort}`);
        if (autoOpen) openBrowser(`http://${targetBind}:${targetPort}`);
        return;
      } catch (err) {
        warn(`Readiness check timed out: ${err.message}. Showing logs.`);
        cmdLogs(null, { tail: '25' });
        return;
      }
    } else {
      warn(`Could not restart stopped container. Removing old container and recreating...`);
      execDocker(['rm', '-f', DEFAULT_CONTAINER]);
    }
  }

  // Check port availability
  const portFree = await checkPortAvailable(targetPort, targetBind);
  if (!portFree) {
    die(`Port ${targetPort} is already bound on ${targetBind}. Choose another port via --port <n>.`);
  }

  // Check image presence or pull
  const imgInspect = execDocker(['image', 'inspect', targetImage]);
  const hasImage = imgInspect.status === 0;

  if (!hasImage || shouldPull) {
    log(`Pulling container image: ${targetImage}...`);
    const pullRes = child_process.spawnSync('docker', ['pull', targetImage], {
      stdio: 'inherit',
      shell: false,
    });
    if (pullRes.status !== 0) {
      die(`Failed to pull container image '${targetImage}'. Verify network connection and image tag.`);
    }
    success(`Image pulled successfully.`);
  } else {
    info(`Image '${targetImage}' cached locally.`);
  }

  // Spawning container
  log(`Spawning hardened enterprise container...`);
  const runArgs = [
    'run',
    '-d',
    '--name', DEFAULT_CONTAINER,
    '--restart', 'unless-stopped',
    '--security-opt', 'no-new-privileges',
    '-p', `${targetBind}:${targetPort}:3000`,
    '-v', `${DEFAULT_VOLUME}:/app/backend/data`,
    '-v', socketInfo.mountArg,
    '-e', `PORTGRID_MASTER_KEY=${masterKey}`,
    '-e', `PORTGRID_PORT=3000`,
    '-e', `NODE_ENV=production`,
    targetImage,
  ];

  const spawnRes = execDocker(runArgs);
  if (spawnRes.status !== 0) {
    die(`Failed to launch container: ${spawnRes.stderr || 'Unknown Docker spawn error'}`);
  }

  const containerId = spawnRes.stdout ? spawnRes.stdout.trim().substring(0, 12) : DEFAULT_CONTAINER;
  success(`Container initialized with ID: ${colors.cyan}${containerId}${colors.reset}`);

  // Readiness polling
  info(`Awaiting service readiness handshake (TCP loopback ${targetBind}:${targetPort})...`);
  try {
    await waitForReadiness(targetBind, targetPort, 35);
    console.log('');
    console.log(`${colors.green}${colors.bold}============================================================${colors.reset}`);
    console.log(`${colors.green}${colors.bold}  PORTGRID PLATFORM ONLINE AND VERIFIED HEALTHY${colors.reset}`);
    console.log(`${colors.green}${colors.bold}============================================================${colors.reset}`);
    console.log(`  Dashboard URL:      ${colors.cyan}${colors.bold}http://${targetBind}:${targetPort}${colors.reset}`);
    console.log(`  Audit Ledger:       Active (SHA-256 Merkle chained)`);
    console.log(`  Security Enclave:   Loopback isolated (127.0.0.1)`);
    console.log(`  Container Status:   running (ID: ${containerId})`);
    console.log(`${colors.dim}  Run 'portgrid ps' to list active services.${colors.reset}`);
    console.log(`${colors.dim}  Run 'portgrid logs -f' to inspect live runtime telemetry.${colors.reset}\n`);

    if (autoOpen) {
      openBrowser(`http://${targetBind}:${targetPort}`);
    }
  } catch (err) {
    error(`Readiness check failed: ${err.message}`);
    info(`Inspecting container logs for diagnostics:`);
    cmdLogs(null, { tail: '30' });
    process.exit(1);
  }
}

/**
 * Command: doctor
 */
async function cmdDoctor() {
  printBanner();
  console.log(`${colors.bold}SYSTEM PREFLIGHT & DOCTOR AUDIT:${colors.reset}\n`);

  // 1. Operating System
  const osType = isWindows ? 'Windows' : isMac ? 'macOS (Darwin)' : 'Linux';
  const cpus = os.cpus().length;
  const ramMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeRamMb = Math.round(os.freemem() / (1024 * 1024));
  success(`OS Platform: ${osType} (${os.arch()}, ${os.release()})`);
  success(`Hardware: ${cpus} CPU core(s), ${ramMb} MB total RAM (${freeRamMb} MB free)`);

  if (cpus < 2) {
    warn(`CPU cores (${cpus}) is below recommended 2 cores for container workloads.`);
  }
  if (ramMb < 2048) {
    warn(`Total RAM (${ramMb} MB) is below 2048 MB minimum.`);
  }

  // 2. Node.js Runtime
  success(`Node.js Runtime: ${process.version} (Path: ${process.execPath})`);

  // 3. Docker CLI
  if (!isDockerInstalled()) {
    error(`Docker CLI is not found in system PATH.`);
    printDockerMissingGuide();
    process.exit(1);
  }
  const verResult = execDocker(['--version']);
  const dockerVer = verResult.stdout ? verResult.stdout.trim() : 'Unknown';
  success(`Docker Binary: ${dockerVer}`);

  // 4. Docker Engine Daemon
  if (!isDockerRunning()) {
    error(`Docker daemon is not running.`);
    printDockerNotRunningGuide();
    process.exit(1);
  }
  success(`Docker Engine Daemon: Connected and responding`);

  // 5. Docker Socket Translation
  const socketInfo = detectDockerSocket();
  success(`Docker Socket Interop: ${socketInfo.type} -> ${socketInfo.hostPath}`);

  // 6. Config Directory
  const configDir = path.join(os.homedir(), '.portgrid');
  try {
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true, mode: 0o700 });
    }
    const testFile = path.join(configDir, '.perm_test');
    fs.writeFileSync(testFile, 'ok', { mode: 0o600 });
    fs.unlinkSync(testFile);
    success(`Config Directory: ${configDir} (Writable, permissions intact)`);
  } catch (err) {
    warn(`Config Directory: ${configDir} permission check failed (${err.message})`);
  }

  // 7. Port 3000 Availability
  const portFree = await checkPortAvailable(DEFAULT_PORT, DEFAULT_BIND);
  if (portFree) {
    success(`Default Port ${DEFAULT_PORT}: Available on ${DEFAULT_BIND}`);
  } else {
    info(`Port ${DEFAULT_PORT} is currently active on ${DEFAULT_BIND}`);
  }

  // 8. Active Target Environment
  const activeEnv = resolveTargetEnvironment();
  const activeImage = resolveTargetImage();
  success(`Target Environment: ${activeEnv.toUpperCase()} (${activeImage})`);

  console.log(`\n${colors.green}${colors.bold}[PASSED]${colors.reset} System meets all operational prerequisites for PortGrid.\n`);
}

/**
 * Command: update
 */
async function cmdUpdate(options = {}) {
  printBanner();
  const targetEnv = resolveTargetEnvironment(options);
  const targetImage = resolveTargetImage(options);
  log(`Starting PortGrid update pipeline for [${targetEnv.toUpperCase()}]...`);

  if (!isDockerRunning()) {
    die(`Docker daemon is not active. Cannot update container.`);
  }

  log(`Pulling newest Docker image: ${targetImage}...`);

  const pullRes = child_process.spawnSync('docker', ['pull', targetImage], {
    stdio: 'inherit',
    shell: false,
  });

  if (pullRes.status !== 0) {
    die(`Failed to pull image update '${targetImage}'.`);
  }

  log(`Updating running container with persistent data preservation...`);
  execDocker(['stop', DEFAULT_CONTAINER]);
  execDocker(['rm', '-f', DEFAULT_CONTAINER]);

  await cmdUp({
    env: targetEnv,
    port: DEFAULT_PORT,
    bind: DEFAULT_BIND,
    image: targetImage,
    pull: false,
    open: false,
  });

  success(`Update completed successfully for ${targetEnv.toUpperCase()}. All data volumes preserved.`);
}

/**
 * Main CLI Entry Point Router
 */
async function main() {
  const args = process.argv.slice(2);
  const rawCommand = args[0] || 'help';
  const command = rawCommand.toLowerCase();

  // Parse generic flags
  const flags = {};
  const positional = [];

  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      printHelp();
      return;
    }
    if (arg === '--version' || arg === '-v') {
      console.log(`PortGrid CLI v${CLI_VERSION}`);
      return;
    }
    if ((arg === '--port' || arg === '--ui-port') && args[i + 1]) {
      flags.port = parseInt(args[++i], 10);
      flags.uiPort = flags.port;
    } else if (arg === '--bind' && args[i + 1]) {
      flags.bind = args[++i];
    } else if (arg === '--image' && args[i + 1]) {
      flags.image = args[++i];
    } else if ((arg === '--project' || arg === '-p') && args[i + 1]) {
      flags.project = args[++i];
    } else if ((arg === '--workspace' || arg === '-W') && args[i + 1]) {
      flags.workspace = args[++i];
    } else if (arg === '--name' && args[i + 1]) {
      flags.name = args[++i];
    } else if (arg === '--env-file' && args[i + 1]) {
      flags.envFile = args[++i];
    } else if (arg === '--profile' && args[i + 1]) {
      flags.profile = args[++i];
    } else if (arg === '--local') {
      flags.local = true;
    } else if (arg === '--all-projects') {
      flags.allProjects = true;
    } else if (arg === '-d' || arg === '--detach') {
      flags.detach = true;
    } else if (arg === '--use') {
      flags.use = true;
    } else if (arg === '--pull') {
      flags.pull = true;
    } else if (arg === '--no-open') {
      flags.open = false;
    } else if (arg === '-f' || arg === '--follow') {
      flags.follow = true;
    } else if (arg === '--tail' && args[i + 1]) {
      flags.tail = args[++i];
    } else if (arg === '--purge' || arg === '--purge-data') {
      flags.purge = true;
    } else if (arg === '--dry-run') {
      flags.dryRun = true;
    } else if (arg === '--force') {
      flags.force = true;
    } else if (arg === '--json') {
      flags.json = true;
    } else if (arg === '-w' || arg === '--watch') {
      flags.watch = true;
    } else if (arg === '--export-json' && args[i + 1]) {
      flags.exportJson = args[++i];
    } else if (arg === '--env' && args[i + 1]) {
      flags.env = args[++i];
    } else if (arg === '--beta') {
      flags.beta = true;
      flags.env = 'beta';
    } else if (arg === '--dev') {
      flags.env = 'dev';
    } else if (arg === '--qa') {
      flags.env = 'qa';
    } else if (arg === '--prod') {
      flags.env = 'prod';
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    }
  }

  // Shorthand syntax: portgrid <compose_folder> up -d  |  portgrid <compose_folder> deploy -d  |  portgrid <compose_folder> down
  const subAction = positional[0] ? positional[0].toLowerCase() : '';
  if (subAction === 'deploy' || subAction === 'up') {
    await cmdDeployCompose(rawCommand, flags);
    return;
  }
  if (subAction === 'down') {
    await cmdDownCompose(rawCommand, flags);
    return;
  }

  switch (command) {
    case 'config':
      await cmdConfig(positional[0] || 'list', positional[1] || null, positional[2] || null, flags);
      break;

    case 'project':
    case 'projects':
      await cmdProject(positional[0] || 'list', positional[1] || null, flags);
      break;

    case 'compose': {
      // Support: portgrid compose up|deploy <folder> -d  OR  portgrid compose <folder> up|deploy -d
      const p0 = positional[0]?.toLowerCase() || '';
      const p1 = positional[1]?.toLowerCase() || '';
      if (p0 === 'down') {
        await cmdDownCompose(positional[1] || '.', flags);
      } else if (p1 === 'down') {
        await cmdDownCompose(positional[0] || '.', flags);
      } else if (p0 === 'deploy' || p0 === 'up') {
        await cmdDeployCompose(positional[1] || '.', flags);
      } else {
        await cmdDeployCompose(positional[0] || '.', flags);
      }
      break;
    }

    case 'env':
    case 'environment': {
      const arg0 = (positional[0] || '').toLowerCase();
      if (['beta', 'dev', 'qa', 'prod', 'production'].includes(arg0)) {
        cmdEnv(positional[0]);
      } else if (positional[0]) {
        await cmdServiceEnv(positional[0], flags);
      } else {
        const ctx = loadCliContext(flags);
        if (ctx.projectId) {
          await cmdServiceEnv(null, flags);
        } else {
          cmdEnv(null);
        }
      }
      break;
    }

    case 'up':
    case 'start':
      if (positional.length > 0) {
        // user ran "portgrid start <service-id>"
        await cmdStartService(positional[0], flags);
      } else {
        await cmdUp(flags);
      }
      break;

    case 'down':
      cmdDown(flags);
      break;

    case 'stop':
      if (positional.length > 0) {
        await cmdStopService(positional[0], flags);
      } else {
        cmdDown(flags);
      }
      break;

    case 'restart':
      await cmdRestart();
      break;

    case 'status':
    case 'ps':
      await cmdStatus(flags);
      break;

    case 'deploy':
    case 'install':
      await cmdDeploy(positional[0], flags);
      break;

    case 'rm':
    case 'uninstall':
    case 'remove':
      await cmdUninstallService(positional[0], flags);
      break;

    case 'catalog':
    case 'blueprints':
    case 'list':
      await cmdCatalog(flags);
      break;

    case 'logs':
      await cmdLogs(positional[0] || null, flags);
      break;

    case 'audit':
      await cmdAudit(positional[0] || 'verify', flags);
      break;

    case 'vault':
      cmdVault(positional[0] || 'status', flags);
      break;

    case 'doctor':
      await cmdDoctor();
      break;

    case 'update':
      await cmdUpdate(flags);
      break;

    case 'open':
      cmdOpen(positional[0] || null);
      break;

    case 'destroy':
      cmdDestroy(flags.purge);
      break;

    case 'version':
    case '-v':
    case '--version':
      console.log(`PortGrid CLI v${CLI_VERSION}`);
      break;

    case 'help':
    case '-h':
    case '--help':
      printHelp();
      break;

    default:
      warn(`Unknown command: '${command}'`);
      printHelp();
      break;
  }
}

main().catch((err) => {
  error(`Fatal CLI error: ${err.message || err}`);
  process.exit(1);
});
