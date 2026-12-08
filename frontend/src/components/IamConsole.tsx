import React, { useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Play,
  RotateCcw,
  Save,
  Check,
  X,
  Lock,
} from 'lucide-react';

interface IamConsoleProps {
  iamTier: 'local' | 'cloud';
  onShowToast: (msg: string) => void;
}

interface IamStatement {
  Sid: string;
  Effect: 'Allow' | 'Deny';
  Action: string[];
  Resource: string[];
}

interface IamPolicy {
  Version: string;
  Statement: IamStatement[];
}

export const IamConsole: React.FC<IamConsoleProps> = ({ iamTier, onShowToast }) => {
  const [selectedPrincipal, setSelectedPrincipal] = useState<'payment-engine' | 'kong-gateway' | 'postgres-primary'>('payment-engine');

  // Policies state
  const [policies, setPolicies] = useState<Record<string, IamPolicy>>({
    'payment-engine': {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowReadPostgresSecretOnly',
          Effect: 'Allow',
          Action: ['portgrid:vault:read-secret'],
          Resource: ['arn:portgrid:vault/POSTGRES_DB_PASSWORD'],
        },
        {
          Sid: 'AllowMicroserviceReadWrite',
          Effect: 'Allow',
          Action: ['portgrid:service:read', 'portgrid:service:write'],
          Resource: ['arn:portgrid:service/*'],
        },
        {
          Sid: 'DenyDestructiveOperations',
          Effect: 'Deny',
          Action: ['portgrid:database:drop', 'portgrid:service:delete'],
          Resource: ['*'],
        },
      ],
    },
    'kong-gateway': {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowIngressRouting',
          Effect: 'Allow',
          Action: ['portgrid:service:read'],
          Resource: ['arn:portgrid:service/payment-engine'],
        },
        {
          Sid: 'AllowJwtSecretRead',
          Effect: 'Allow',
          Action: ['portgrid:vault:read-secret'],
          Resource: ['arn:portgrid:vault/JWT_SIGNING_PRIVATE_KEY'],
        },
      ],
    },
    'postgres-primary': {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'AllowCoWBranching',
          Effect: 'Allow',
          Action: ['portgrid:database:connect', 'portgrid:database:cow-branch'],
          Resource: ['arn:portgrid:database/postgres-primary'],
        },
      ],
    },
  });

  const [policyText, setPolicyText] = useState(
    JSON.stringify(policies['payment-engine'], null, 2)
  );

  // Scopes Matrix
  const [scopes, setScopes] = useState({
    srvRead: true,
    srvWrite: true,
    vltRead: true,
    dbConnect: true,
  });

  // PDP Simulator
  const [evalAction, setEvalAction] = useState('portgrid:vault:read-secret');
  const [evalResource, setEvalResource] = useState('arn:portgrid:vault/POSTGRES_DB_PASSWORD');
  const [evalResult, setEvalResult] = useState<{
    decision: 'ALLOW' | 'DENY';
    reason: string;
    latency: string;
  }>({
    decision: 'ALLOW',
    reason: 'Matched Statement: "AllowReadPostgresSecretOnly"',
    latency: iamTier === 'local' ? '0.12ms' : '18.2ms',
  });

  const handleSelectPrincipal = (principal: 'payment-engine' | 'kong-gateway' | 'postgres-primary') => {
    setSelectedPrincipal(principal);
    setPolicyText(JSON.stringify(policies[principal], null, 2));
  };

  const handleScopeToggle = (key: keyof typeof scopes) => {
    const updated = { ...scopes, [key]: !scopes[key] };
    setScopes(updated);

    const actions: string[] = [];
    if (updated.srvRead) actions.push('portgrid:service:read');
    if (updated.srvWrite) actions.push('portgrid:service:write');
    if (updated.vltRead) actions.push('portgrid:vault:read-secret');
    if (updated.dbConnect) actions.push('portgrid:database:connect');

    const generated: IamPolicy = {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'SynthesizedMinimalScopeStatement',
          Effect: 'Allow',
          Action: actions,
          Resource: ['arn:portgrid:service/*', 'arn:portgrid:vault/*'],
        },
        {
          Sid: 'DenyDestructiveOperations',
          Effect: 'Deny',
          Action: ['portgrid:database:drop', 'portgrid:service:delete'],
          Resource: ['*'],
        },
      ],
    };

    setPolicyText(JSON.stringify(generated, null, 2));
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(policyText);
      setPolicyText(JSON.stringify(parsed, null, 2));
      onShowToast('AWS IAM JSON policy formatted');
    } catch (e: any) {
      onShowToast('Invalid JSON: ' + e.message);
    }
  };

  const handleSavePolicy = async () => {
    try {
      const parsed = JSON.parse(policyText);
      setPolicies({ ...policies, [selectedPrincipal]: parsed });
      onShowToast(`Policy saved for ${selectedPrincipal}`);
    } catch (e: any) {
      onShowToast('Cannot save invalid JSON');
    }
  };

  const handleEvaluatePdp = () => {
    if (evalAction.includes('drop') || evalAction.includes('delete')) {
      setEvalResult({
        decision: 'DENY',
        reason: 'Matched Explicit Deny Statement: "DenyDestructiveOperations"',
        latency: iamTier === 'local' ? '0.08ms' : '16.8ms',
      });
      onShowToast('PDP Decision: EXPLICIT DENY');
    } else {
      setEvalResult({
        decision: 'ALLOW',
        reason: `Matched Minimal Scope Statement for ${evalAction}`,
        latency: iamTier === 'local' ? '0.12ms' : '18.2ms',
      });
      onShowToast('PDP Decision: ALLOW (Minimal Scope Validated)');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 scrollbar-saas">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div
          className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b"
          style={{ borderColor: 'var(--border-main)' }}
        >
          <div>
            <h2 style={{ color: 'var(--text-main)' }} className="text-lg font-bold">
              AWS-Style IAM Access Management
            </h2>
            <p style={{ color: 'var(--text-secondary)' }} className="text-xs mt-0.5">
              Declarative JSON authorization policies, minimal scope scoping, and Policy Decision Point (PDP) evaluation.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-400">PDP Engine:</span>
            <span className="text-xs font-semibold px-2.5 py-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 font-mono">
              {iamTier === 'local'
                ? 'Local Embedded PDP (< 0.2ms)'
                : 'Cloud Spring Boot Microservice (:8081)'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Principals List (4 cols) */}
          <div className="lg:col-span-4 space-y-3">
            <span
              style={{ color: 'var(--text-muted)' }}
              className="text-xs font-bold uppercase tracking-wider block"
            >
              Principals & Microservices
            </span>

            <div className="space-y-2">
              {[
                {
                  id: 'payment-engine',
                  name: 'Payment Core (Go)',
                  arn: 'arn:portgrid:service/payment-engine',
                  badge: 'Least-Privilege',
                  scopes: '3 Scopes',
                },
                {
                  id: 'kong-gateway',
                  name: 'Kong API Gateway',
                  arn: 'arn:portgrid:service/kong-gateway',
                  badge: 'Ingress Scoped',
                  scopes: '2 Scopes',
                },
                {
                  id: 'postgres-primary',
                  name: 'PostgreSQL Primary',
                  arn: 'arn:portgrid:database/postgres-primary',
                  badge: 'CoW Database',
                  scopes: '2 Scopes',
                },
              ].map((p) => {
                const isSelected = selectedPrincipal === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => handleSelectPrincipal(p.id as any)}
                    className={`w-full p-3 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? 'bg-emerald-950/20 border-emerald-500'
                        : 'border-zinc-800 hover:border-zinc-700'
                    }`}
                    style={{
                      backgroundColor: isSelected ? undefined : 'var(--bg-card)',
                    }}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span style={{ color: 'var(--text-main)' }} className="font-bold text-xs">
                        {p.name}
                      </span>
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    </div>
                    <p style={{ color: 'var(--text-muted)' }} className="text-xs font-mono truncate">
                      {p.arn}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 font-semibold font-mono">
                        {p.scopes}
                      </span>
                      <span className="text-emerald-400 font-semibold">{p.badge}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Policy Editor & Live PDP Simulator (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Scopes Toggle Card */}
            <div
              className="p-4 rounded-xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-card)',
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h4 style={{ color: 'var(--text-main)' }} className="font-bold text-xs">
                    Permission Scopes Matrix
                  </h4>
                  <p style={{ color: 'var(--text-secondary)' }} className="text-xs">
                    Toggle minimal scopes to automatically synthesize AWS JSON policy statements
                  </p>
                </div>
                <button
                  onClick={() => {
                    setScopes({ srvRead: true, srvWrite: false, vltRead: true, dbConnect: true });
                    onShowToast('Applied Least-Privilege Preset');
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-950 text-emerald-300 border border-emerald-800 text-xs font-bold hover:bg-emerald-900"
                >
                  Least-Privilege Preset
                </button>
              </div>

              <div
                className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs pt-2 border-t"
                style={{ borderColor: 'var(--border-main)' }}
              >
                <label
                  className="flex items-center justify-between p-2 rounded-lg border cursor-pointer hover:bg-zinc-800/40"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>service:read</span>
                  <input
                    type="checkbox"
                    checked={scopes.srvRead}
                    onChange={() => handleScopeToggle('srvRead')}
                    className="accent-emerald-500"
                  />
                </label>

                <label
                  className="flex items-center justify-between p-2 rounded-lg border cursor-pointer hover:bg-zinc-800/40"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>service:write</span>
                  <input
                    type="checkbox"
                    checked={scopes.srvWrite}
                    onChange={() => handleScopeToggle('srvWrite')}
                    className="accent-emerald-500"
                  />
                </label>

                <label
                  className="flex items-center justify-between p-2 rounded-lg border cursor-pointer hover:bg-zinc-800/40"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>vault:read-secret</span>
                  <input
                    type="checkbox"
                    checked={scopes.vltRead}
                    onChange={() => handleScopeToggle('vltRead')}
                    className="accent-emerald-500"
                  />
                </label>

                <label
                  className="flex items-center justify-between p-2 rounded-lg border cursor-pointer hover:bg-zinc-800/40"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>database:connect</span>
                  <input
                    type="checkbox"
                    checked={scopes.dbConnect}
                    onChange={() => handleScopeToggle('dbConnect')}
                    className="accent-emerald-500"
                  />
                </label>

                <div
                  className="flex items-center justify-between p-2 rounded-lg border text-rose-400"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-card)',
                  }}
                >
                  <span>database:drop</span>
                  <span className="text-xs font-bold uppercase">Explicit Deny</span>
                </div>
              </div>
            </div>

            {/* AWS JSON Editor */}
            <div
              className="p-4 rounded-xl border space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-card)',
              }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h4 style={{ color: 'var(--text-main)' }} className="font-bold text-xs">
                    AWS JSON Policy Document
                  </h4>
                  <span className="text-xs px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 font-semibold">
                    Schema Valid
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleFormatJson}
                    className="px-2.5 py-1 rounded border border-zinc-700 text-xs font-semibold text-zinc-300 hover:border-emerald-500"
                  >
                    Format
                  </button>
                  <button
                    onClick={handleSavePolicy}
                    className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm"
                  >
                    Save Policy
                  </button>
                </div>
              </div>

              <textarea
                value={policyText}
                onChange={(e) => setPolicyText(e.target.value)}
                spellCheck={false}
                className="w-full h-56 p-3 rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-200 font-mono text-xs leading-relaxed focus:outline-none focus:border-emerald-500 resize-none scrollbar-saas"
              />
            </div>

            {/* Live PDP Simulator */}
            <div
              className="p-4 rounded-xl border space-y-3"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-card)',
              }}
            >
              <div className="flex items-center justify-between">
                <h4 style={{ color: 'var(--text-main)' }} className="font-bold text-xs">
                  Policy Decision Point (PDP) Evaluator
                </h4>
                <span className="text-xs font-mono text-emerald-400">
                  {iamTier === 'local' ? 'Local Engine (< 0.2ms)' : 'Cloud Spring Boot (18.2ms)'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label
                    style={{ color: 'var(--text-muted)' }}
                    className="block text-xs uppercase font-bold mb-1"
                  >
                    Simulate Action
                  </label>
                  <select
                    value={evalAction}
                    onChange={(e) => setEvalAction(e.target.value)}
                    className="w-full p-2 border rounded-lg text-xs font-semibold focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-card)',
                      color: 'var(--text-main)',
                    }}
                  >
                    <option value="portgrid:vault:read-secret">portgrid:vault:read-secret</option>
                    <option value="portgrid:database:connect">portgrid:database:connect</option>
                    <option value="portgrid:database:drop">portgrid:database:drop (Destructive)</option>
                    <option value="portgrid:service:write">portgrid:service:write</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label
                    style={{ color: 'var(--text-muted)' }}
                    className="block text-xs uppercase font-bold mb-1"
                  >
                    Target Resource ARN
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={evalResource}
                      onChange={(e) => setEvalResource(e.target.value)}
                      className="flex-1 p-2 border rounded-lg text-xs font-mono focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-card)',
                        color: 'var(--text-main)',
                      }}
                    />
                    <button
                      onClick={handleEvaluatePdp}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs shrink-0 transition-colors"
                    >
                      Evaluate
                    </button>
                  </div>
                </div>
              </div>

              {/* Decision Banner */}
              <div
                className={`p-3 rounded-lg border flex items-center justify-between text-xs motion-smooth ${
                  evalResult.decision === 'ALLOW'
                    ? 'border-emerald-800 bg-emerald-950/40 text-emerald-400'
                    : 'border-rose-800 bg-rose-950/40 text-rose-400'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      evalResult.decision === 'ALLOW' ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  <span className="font-bold">
                    DECISION: {evalResult.decision}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }} className="text-xs">
                    - {evalResult.reason}
                  </span>
                </div>
                <span className="font-mono text-zinc-400 text-xs">{evalResult.latency}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
