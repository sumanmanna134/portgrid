import { ServiceBlueprint } from '../blueprint.interface';

export const KongBlueprint: ServiceBlueprint = {
  id: 'kong',
  name: 'Kong API Gateway',
  category: 'Other',
  description: 'Cloud-native zero-trust API gateway, ingress controller, and traffic router.',
  icon: 'Network',
  engine: {
    namePrefix: 'portgrid-kong',
    image: 'kong:3.6-alpine',
    defaultPort: 8000,
    internalPort: 8000,
    additionalPorts: [
      { defaultHostPort: 8001, containerPort: 8001, isUi: true, name: 'Admin API' },
    ],
    env: {
      KONG_DATABASE: 'off',
      KONG_DECLARATIVE_CONFIG: '/dev/null',
      KONG_PROXY_ACCESS_LOG: '/dev/stdout',
      KONG_ADMIN_ACCESS_LOG: '/dev/stdout',
      KONG_PROXY_ERROR_LOG: '/dev/stderr',
      KONG_ADMIN_ERROR_LOG: '/dev/stderr',
      KONG_ADMIN_LISTEN: '0.0.0.0:8001',
    },
  },
  companionUi: {
    name: 'Kong Admin API',
    namePrefix: 'portgrid-kong-admin',
    image: '',
    defaultPort: 8001,
    internalPort: 8001,
    env: {},
    note: 'Kong Admin REST API accessible on port 8001.',
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `KONG_GATEWAY_URL=http://localhost:{{ENGINE_PORT}}
KONG_ADMIN_URL=http://localhost:{{UI_PORT}}`,
  },
};

export const NginxBlueprint: ServiceBlueprint = {
  id: 'nginx',
  name: 'NGINX Ingress Edge',
  category: 'Other',
  description: 'High-performance HTTP edge proxy, reverse proxy, and static file server.',
  icon: 'Globe',
  engine: {
    namePrefix: 'portgrid-nginx',
    image: 'nginx:alpine',
    defaultPort: 80,
    internalPort: 80,
    env: {},
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `NGINX_URL=http://localhost:{{ENGINE_PORT}}`,
  },
};

export const PaymentApiBlueprint: ServiceBlueprint = {
  id: 'payment-api',
  name: 'Go Payment Core',
  category: 'Other',
  description: 'Low-latency financial transaction, balance settlement, and payment webhook service.',
  icon: 'ShieldCheck',
  engine: {
    namePrefix: 'portgrid-payment-api',
    image: 'kennethreitz/httpbin:latest',
    defaultPort: 8080,
    internalPort: 80,
    env: {
      PORT: '8080',
      TIER: 'compute',
      LOG_LEVEL: 'info',
    },
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `PAYMENT_API_URL=http://localhost:{{ENGINE_PORT}}`,
  },
};

export const SpringCoreBlueprint: ServiceBlueprint = {
  id: 'spring-core',
  name: 'Spring Boot 3.3 Core',
  category: 'Other',
  description: 'Enterprise Java Spring Boot microservice runtime with health and metrics actuator.',
  icon: 'Server',
  engine: {
    namePrefix: 'portgrid-spring',
    image: 'kennethreitz/httpbin:latest',
    defaultPort: 8081,
    internalPort: 80,
    env: {
      PORT: '8081',
      MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE: 'health,info,metrics',
    },
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `SPRING_SERVICE_URL=http://localhost:{{ENGINE_PORT}}`,
  },
};

export const AiEngineBlueprint: ServiceBlueprint = {
  id: 'ai-engine',
  name: 'FastAPI AI Engine',
  category: 'Analytics',
  description: 'High-throughput Python FastAPI inference engine for LLM embeddings and ML pipelines.',
  icon: 'Cpu',
  engine: {
    namePrefix: 'portgrid-ai-engine',
    image: 'kennethreitz/httpbin:latest',
    defaultPort: 8000,
    internalPort: 80,
    env: {
      PORT: '8000',
      PYTHONUNBUFFERED: '1',
    },
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `AI_ENGINE_URL=http://localhost:{{ENGINE_PORT}}`,
  },
};

export const GraphqlApiBlueprint: ServiceBlueprint = {
  id: 'graphql-api',
  name: 'Node.js GraphQL API',
  category: 'Other',
  description: 'Federated GraphQL supergraph gateway and client query API.',
  icon: 'Share2',
  engine: {
    namePrefix: 'portgrid-graphql',
    image: 'kennethreitz/httpbin:latest',
    defaultPort: 4000,
    internalPort: 80,
    env: {
      PORT: '4000',
    },
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `GRAPHQL_ENDPOINT=http://localhost:{{ENGINE_PORT}}/graphql`,
  },
};

export const RustWorkerBlueprint: ServiceBlueprint = {
  id: 'rust-worker',
  name: 'Rust Stream Worker',
  category: 'Other',
  description: 'Ultra-low-latency async stream processor and background queue consumer in Rust.',
  icon: 'Activity',
  engine: {
    namePrefix: 'portgrid-rust-worker',
    image: 'kennethreitz/httpbin:latest',
    defaultPort: 9000,
    internalPort: 80,
    env: {
      RUST_LOG: 'info',
    },
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `WORKER_HEALTH_URL=http://localhost:{{ENGINE_PORT}}`,
  },
};

export const MongoBlueprint: ServiceBlueprint = {
  id: 'mongodb',
  name: 'MongoDB 7 & Mongo Express',
  category: 'Database',
  description: 'Distributed schemaless NoSQL document store with paired Mongo Express management dashboard.',
  icon: 'Database',
  engine: {
    namePrefix: 'portgrid-mongo',
    image: 'mongo:7-jammy',
    defaultPort: 27017,
    internalPort: 27017,
    env: {
      MONGO_INITDB_ROOT_USERNAME: 'admin',
      MONGO_INITDB_ROOT_PASSWORD: '{{GENERATED_PASSWORD}}',
    },
    volumes: [
      {
        name: 'portgrid_mongo_data',
        mountPath: '/data/db',
      },
    ],
  },
  companionUi: {
    name: 'Mongo Express UI',
    namePrefix: 'portgrid-mongo-ui',
    image: 'mongo-express:latest',
    defaultPort: 8081,
    internalPort: 8081,
    env: {
      ME_CONFIG_MONGODB_ADMINUSERNAME: 'admin',
      ME_CONFIG_MONGODB_ADMINPASSWORD: '{{GENERATED_PASSWORD}}',
      ME_CONFIG_MONGODB_SERVER: '{{ENGINE_HOST}}',
      ME_CONFIG_MONGODB_PORT: '27017',
      ME_CONFIG_BASICAUTH: 'false',
    },
    note: 'Mongo Express web administration console.',
  },
  connectionFormatters: {
    uri: 'mongodb://admin:{{GENERATED_PASSWORD}}@localhost:{{ENGINE_PORT}}',
    envSnippet: `MONGODB_URI=mongodb://admin:{{GENERATED_PASSWORD}}@localhost:{{ENGINE_PORT}}/admin?authSource=admin`,
  },
};

export const ClickHouseBlueprint: ServiceBlueprint = {
  id: 'clickhouse',
  name: 'ClickHouse OLAP Server',
  category: 'Analytics',
  description: 'Fast open-source columnar database management system for real-time analytical reporting.',
  icon: 'Database',
  engine: {
    namePrefix: 'portgrid-clickhouse',
    image: 'clickhouse/clickhouse-server:latest',
    defaultPort: 8123,
    internalPort: 8123,
    additionalPorts: [
      { defaultHostPort: 9000, containerPort: 9000, name: 'TCP Native' },
    ],
    env: {
      CLICKHOUSE_USER: 'default',
      CLICKHOUSE_PASSWORD: '{{GENERATED_PASSWORD}}',
    },
    volumes: [
      {
        name: 'portgrid_clickhouse_data',
        mountPath: '/var/lib/clickhouse',
      },
    ],
  },
  connectionFormatters: {
    uri: 'http://default:{{GENERATED_PASSWORD}}@localhost:{{ENGINE_PORT}}',
    envSnippet: `CLICKHOUSE_HTTP_URL=http://localhost:{{ENGINE_PORT}}
CLICKHOUSE_TCP_PORT=9000
CLICKHOUSE_USER=default
CLICKHOUSE_PASSWORD={{GENERATED_PASSWORD}}`,
  },
};

export const MinioBlueprint: ServiceBlueprint = {
  id: 'minio',
  name: 'MinIO High-Performance S3',
  category: 'Other',
  description: 'S3-compatible high-performance object storage server with web console.',
  icon: 'Box',
  engine: {
    namePrefix: 'portgrid-minio',
    image: 'minio/minio:latest',
    defaultPort: 9000,
    internalPort: 9000,
    additionalPorts: [
      { defaultHostPort: 9001, containerPort: 9001, isUi: true, name: 'Web Console' },
    ],
    env: {
      MINIO_ROOT_USER: 'minioadmin',
      MINIO_ROOT_PASSWORD: '{{GENERATED_PASSWORD}}',
    },
    cmd: ['server', '/data', '--console-address', ':9001'],
    volumes: [
      {
        name: 'portgrid_minio_data',
        mountPath: '/data',
      },
    ],
  },
  companionUi: {
    name: 'MinIO Web Console',
    namePrefix: 'portgrid-minio-ui',
    image: '',
    defaultPort: 9001,
    internalPort: 9001,
    env: {},
    note: 'MinIO Web Browser Console on port 9001. User: minioadmin, Pass: {{GENERATED_PASSWORD}}',
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `AWS_ENDPOINT_URL=http://localhost:{{ENGINE_PORT}}
AWS_ACCESS_KEY_ID=minioadmin
AWS_SECRET_ACCESS_KEY={{GENERATED_PASSWORD}}
AWS_REGION=us-east-1`,
  },
};

export const QdrantBlueprint: ServiceBlueprint = {
  id: 'qdrant',
  name: 'Qdrant Vector Database',
  category: 'Search',
  description: 'Vector similarity search engine and vector database for LLM embeddings.',
  icon: 'Search',
  engine: {
    namePrefix: 'portgrid-qdrant',
    image: 'qdrant/qdrant:latest',
    defaultPort: 6333,
    internalPort: 6333,
    additionalPorts: [
      { defaultHostPort: 6334, containerPort: 6334, name: 'gRPC' },
    ],
    env: {},
    volumes: [
      {
        name: 'portgrid_qdrant_data',
        mountPath: '/qdrant/storage',
      },
    ],
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `QDRANT_REST_URL=http://localhost:{{ENGINE_PORT}}
QDRANT_GRPC_PORT=6334`,
  },
};

export const MemcachedBlueprint: ServiceBlueprint = {
  id: 'memcached',
  name: 'Memcached In-Memory Store',
  category: 'Cache',
  description: 'High-performance distributed memory object caching system.',
  icon: 'Zap',
  engine: {
    namePrefix: 'portgrid-memcached',
    image: 'memcached:alpine',
    defaultPort: 11211,
    internalPort: 11211,
    env: {},
  },
  connectionFormatters: {
    uri: 'localhost:{{ENGINE_PORT}}',
    envSnippet: `MEMCACHED_SERVERS=localhost:{{ENGINE_PORT}}`,
  },
};

export const DragonflyBlueprint: ServiceBlueprint = {
  id: 'dragonfly',
  name: 'Dragonfly In-Memory DB',
  category: 'Cache',
  description: 'Next-generation in-memory data store fully compatible with Redis and Memcached APIs.',
  icon: 'Zap',
  engine: {
    namePrefix: 'portgrid-dragonfly',
    image: 'docker.dragonflydb.io/dragonflydb/dragonfly:latest',
    defaultPort: 6380,
    internalPort: 6379,
    env: {},
  },
  connectionFormatters: {
    uri: 'redis://localhost:{{ENGINE_PORT}}',
    envSnippet: `DRAGONFLY_URL=redis://localhost:{{ENGINE_PORT}}`,
  },
};

export const EnvoyBlueprint: ServiceBlueprint = {
  id: 'envoy',
  name: 'Envoy Cloud Proxy',
  category: 'Other',
  description: 'L7 edge and service proxy designed for cloud-native microservice meshes.',
  icon: 'Network',
  engine: {
    namePrefix: 'portgrid-envoy',
    image: 'envoyproxy/envoy:v1.30-latest',
    defaultPort: 10000,
    internalPort: 10000,
    env: {},
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `ENVOY_PROXY_URL=http://localhost:{{ENGINE_PORT}}`,
  },
};

export const TraefikBlueprint: ServiceBlueprint = {
  id: 'traefik',
  name: 'Traefik Edge Router',
  category: 'Other',
  description: 'Cloud-native application proxy and ingress controller with real-time dashboard.',
  icon: 'Network',
  engine: {
    namePrefix: 'portgrid-traefik',
    image: 'traefik:v3.0',
    defaultPort: 80,
    internalPort: 80,
    additionalPorts: [
      { defaultHostPort: 8080, containerPort: 8080, isUi: true, name: 'Dashboard' },
    ],
    cmd: ['--api.insecure=true', '--providers.docker=false'],
    env: {},
  },
  companionUi: {
    name: 'Traefik Dashboard',
    namePrefix: 'portgrid-traefik-ui',
    image: '',
    defaultPort: 8080,
    internalPort: 8080,
    env: {},
    note: 'Traefik built-in dashboard available on port 8080.',
  },
  connectionFormatters: {
    uri: 'http://localhost:{{ENGINE_PORT}}',
    envSnippet: `TRAEFIK_ENTRYPOINT=http://localhost:{{ENGINE_PORT}}
TRAEFIK_DASHBOARD=http://localhost:{{UI_PORT}}`,
  },
};

export const ALL_EXTENDED_BLUEPRINTS: ServiceBlueprint[] = [
  KongBlueprint,
  NginxBlueprint,
  PaymentApiBlueprint,
  SpringCoreBlueprint,
  AiEngineBlueprint,
  GraphqlApiBlueprint,
  RustWorkerBlueprint,
  MongoBlueprint,
  ClickHouseBlueprint,
  MinioBlueprint,
  QdrantBlueprint,
  MemcachedBlueprint,
  DragonflyBlueprint,
  EnvoyBlueprint,
  TraefikBlueprint,
];
