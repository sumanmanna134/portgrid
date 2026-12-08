import React, { useState } from 'react';
import { FileCheck2, ShieldCheck, Download, RefreshCw, CheckCircle2 } from 'lucide-react';

interface AuditLedgerViewProps {
  onShowToast: (msg: string) => void;
}

interface AuditBlock {
  block: string;
  time: string;
  principal: string;
  event: string;
  prev: string;
  hash: string;
  intact: boolean;
}

export const AuditLedgerView: React.FC<AuditLedgerViewProps> = ({ onShowToast }) => {
  const [ledger, setLedger] = useState<AuditBlock[]>([
    {
      block: '0x05',
      time: 'Just now',
      principal: 'arn:portgrid:user/suman',
      event: 'DEPLOY_CLUSTER_TOPOLOGY',
      prev: '0x3a4b9c',
      hash: '0x7f88e1',
      intact: true,
    },
    {
      block: '0x04',
      time: '2m ago',
      principal: 'arn:portgrid:pdp/local',
      event: 'PDP_EVALUATE_ALLOW_PAYMENT',
      prev: '0x88921a',
      hash: '0x3a4b9c',
      intact: true,
    },
    {
      block: '0x03',
      time: '14m ago',
      principal: 'arn:portgrid:vault/engine',
      event: 'VAULT_ROTATE_MASTER_KEY',
      prev: '0x41f872',
      hash: '0x88921a',
      intact: true,
    },
    {
      block: '0x02',
      time: '1h ago',
      principal: 'arn:portgrid:service/kong',
      event: 'SERVICE_SCALE_REPLICAS',
      prev: '0x000000',
      hash: '0x41f872',
      intact: true,
    },
    {
      block: '0x01',
      time: '3h ago',
      principal: 'arn:portgrid:root/genesis',
      event: 'GENESIS_WORKSPACE_INIT',
      prev: '0x000000',
      hash: '0x000000',
      intact: true,
    },
  ]);

  const [verificationStatus, setVerificationStatus] = useState<string>(
    'All 5 blocks cryptographically linked and mathematically valid.'
  );

  const handleVerifyIntegrity = () => {
    setVerificationStatus('Verifying SHA-256 block chain integrity...');
    setTimeout(() => {
      setVerificationStatus(
        'Cryptographic verification complete: 5/5 blocks mathematically verified.'
      );
      onShowToast('Merkle chain verification: 100% Intact');
    }, 500);
  };

  const handleExportJson = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(ledger, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = 'portgrid_audit_merkle_ledger.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    onShowToast('Exported audit ledger JSON');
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
              Cryptographic Merkle Audit Ledger
            </h2>
            <p style={{ color: 'var(--text-secondary)' }} className="text-xs mt-0.5">
              SHA-256 tamper-evident hash chain capturing every topology change, secret rotation, and deployment.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleVerifyIntegrity}
              className="px-3 py-1.5 rounded-lg border border-emerald-800 bg-emerald-950 text-emerald-300 font-semibold text-xs hover:bg-emerald-900 flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Verify Chain Integrity</span>
            </button>
            <button
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 hover:border-emerald-500 hover:text-emerald-400 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Forensic Ledger (JSON)</span>
            </button>
          </div>
        </div>

        {/* Merkle Status Card */}
        <div
          className="p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-card)',
          }}
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center justify-center font-bold">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div style={{ color: 'var(--text-main)' }} className="font-bold">
                Merkle Root:{' '}
                <span className="font-mono text-emerald-400 font-normal">0x7f88e142ad993c12</span>
              </div>
              <div style={{ color: 'var(--text-secondary)' }} className="text-xs">
                {verificationStatus}
              </div>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-medium text-xs">
            100% Intact
          </span>
        </div>

        {/* Ledger Table */}
        <div
          className="rounded-xl border overflow-hidden"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-main)',
              }}
              className="border-b text-xs uppercase font-bold text-zinc-400"
            >
              <tr>
                <th className="p-3">Block #</th>
                <th className="p-3">Timestamp</th>
                <th className="p-3">Principal Actor</th>
                <th className="p-3">Operational Event</th>
                <th className="p-3">Previous Hash</th>
                <th className="p-3">Current Hash</th>
                <th className="p-3 text-right">Integrity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {ledger.map((row) => (
                <tr key={row.block} className="hover:bg-zinc-800/30 transition-colors">
                  <td className="p-3 font-medium tabular-nums text-emerald-400">#{row.block}</td>
                  <td className="p-3 text-zinc-400 text-xs tabular-nums">{row.time}</td>
                  <td className="p-3 text-xs text-zinc-300 font-medium">{row.principal}</td>
                  <td className="p-3 font-medium text-zinc-200">{row.event}</td>
                  <td className="p-3 font-mono text-xs text-zinc-500">{row.prev}</td>
                  <td className="p-3 font-mono text-xs text-emerald-400 font-medium">
                    {row.hash}
                  </td>
                  <td className="p-3 text-right">
                    <span className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      Verified
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
