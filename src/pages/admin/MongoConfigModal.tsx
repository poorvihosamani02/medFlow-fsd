import React, { useState } from 'react';
import { apiRequest } from '../../api/client';
import {
  X,
  Database,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Server,
  Layers,
} from 'lucide-react';

interface MongoStatus {
  connected: boolean;
  statusCode?: 'NOT_CONFIGURED' | 'CONNECTING' | 'CONNECTED' | 'AUTH_FAILED' | 'NETWORK_ERROR' | 'SYNCING' | 'SYNC_FAILED';
  readyState: number;
  lastAttempt: string;
  error: string | null;
  errorType: 'AUTH_FAILED' | 'SSL_BLOCKED' | 'NETWORK_TIMEOUT' | 'UNKNOWN' | null;
  maskedUri: string | null;
  target_cluster: string;
  database_name: string;
  documentCounts?: Record<string, number> | null;
  diagnostics: string;
}

interface Props {
  status: MongoStatus | null;
  onClose: () => void;
  onRefresh: () => void;
}

export const MongoConfigModal: React.FC<Props> = ({ status, onClose, onRefresh }) => {
  const [uri, setUri] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setFeedback(null);

    try {
      const res = await apiRequest<{ success: boolean; status: MongoStatus }>('/api/db/reconnect', {
        method: 'POST',
        body: JSON.stringify({ uri: uri.trim() || undefined }),
      });

      if (res.success) {
        setFeedback({
          type: 'success',
          message: 'Connected to MongoDB Atlas successfully! All hospital records and collections synchronized.',
        });
        onRefresh();
      } else {
        setFeedback({
          type: 'error',
          message: res.status.error || 'Connection failed. Please check credentials and Network Access in Atlas.',
        });
        onRefresh();
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Network error while attempting connection.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSyncNow = async () => {
    setIsSyncing(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string; status: MongoStatus }>('/api/db/sync-now', {
        method: 'POST',
      });
      setFeedback({ type: 'success', message: res.message });
      onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Sync failed.' });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-xl w-full border border-[#e6e4df] shadow-2xl overflow-hidden animate-fadeIn">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e6e4df] bg-[#faf9f6]">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${status?.connected ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-[#1a56db]'}`}>
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#141518] text-base">MongoDB Atlas Connection</h3>
              <p className="text-xs text-[#64676e] font-mono">Cluster: {status?.target_cluster || 'medflow.hpy3gdc.mongodb.net'}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#64676e] hover:text-[#141518] hover:bg-[#e6e4df] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Connection Status Badge */}
          <div className={`p-4 rounded-xl border flex items-start gap-3 ${
            status?.connected
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : status?.errorType === 'AUTH_FAILED'
              ? 'bg-amber-50/70 border-amber-200 text-amber-900'
              : 'bg-slate-50 border-[#e6e4df] text-[#141518]'
          }`}>
            {status?.connected ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono tracking-wide">
                  {status?.connected ? 'STATUS: ACTIVE & CONNECTED' : 'STATUS: ACTION REQUIRED'}
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                  status?.connected ? 'bg-emerald-200 text-emerald-800' : 'bg-amber-200 text-amber-800'
                }`}>
                  DB: {status?.database_name || 'medflow'}
                </span>
              </div>
              <p className="text-xs leading-relaxed">
                {status?.diagnostics || 'Checking connection status...'}
              </p>
            </div>
          </div>

          {/* If Connected: Display Live Collection Stats */}
          {status?.connected && status.documentCounts && (
            <div className="p-4 rounded-xl bg-[#faf9f6] border border-[#e6e4df] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#141518] flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#1a56db]" />
                  Synchronized MongoDB Collections
                </span>
                <button
                  onClick={handleSyncNow}
                  disabled={isSyncing}
                  className="text-xs font-semibold text-[#1a56db] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  Sync All Now
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                <div className="p-2 bg-white rounded-lg border border-[#e6e4df]">
                  <div className="text-[#64676e]">departments</div>
                  <div className="font-bold text-[#141518] text-sm">{status.documentCounts.departments ?? 0}</div>
                </div>
                <div className="p-2 bg-white rounded-lg border border-[#e6e4df]">
                  <div className="text-[#64676e]">patients</div>
                  <div className="font-bold text-[#141518] text-sm">{status.documentCounts.patients ?? 0}</div>
                </div>
                <div className="p-2 bg-white rounded-lg border border-[#e6e4df]">
                  <div className="text-[#64676e]">queues</div>
                  <div className="font-bold text-[#141518] text-sm">{status.documentCounts.queues ?? 0}</div>
                </div>
                <div className="p-2 bg-white rounded-lg border border-[#e6e4df]">
                  <div className="text-[#64676e]">consultations</div>
                  <div className="font-bold text-[#141518] text-sm">{status.documentCounts.consultations ?? 0}</div>
                </div>
                <div className="p-2 bg-white rounded-lg border border-[#e6e4df]">
                  <div className="text-[#64676e]">triage</div>
                  <div className="font-bold text-[#141518] text-sm">{status.documentCounts.triage ?? 0}</div>
                </div>
                <div className="p-2 bg-white rounded-lg border border-[#e6e4df]">
                  <div className="text-[#64676e]">resources</div>
                  <div className="font-bold text-[#141518] text-sm">{status.documentCounts.resources ?? 0}</div>
                </div>
              </div>
            </div>
          )}

          {/* Feedback message */}
          {feedback && (
            <div className={`p-3.5 rounded-xl border text-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}>
              {feedback.message}
            </div>
          )}

          {/* Troubleshooter Guide if Auth Failed */}
          {status?.errorType === 'AUTH_FAILED' && (
            <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <div className="font-bold flex items-center gap-1.5 text-amber-950">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                How to resolve Authentication Failed in MongoDB Atlas:
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[11px] leading-relaxed text-amber-900/90 font-sans">
                <li>Log in to your <strong>MongoDB Atlas Dashboard</strong>.</li>
                <li>In the left sidebar under <strong>Security</strong>, click <strong>Database Access</strong>.</li>
                <li>Verify your database user exists (e.g. <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">poorvihosamani02_db_user</code>).</li>
                <li>Click <strong>Edit</strong> &rarr; <strong>Edit Password</strong> to re-enter or update your password.</li>
                <li>Ensure the user role is set to <strong>Read and write to any database</strong> or <strong>Atlas admin</strong>.</li>
                <li>Copy the connection string and paste it into the field below.</li>
              </ol>
            </div>
          )}

          {/* Form to Update Connection String */}
          <form onSubmit={handleConnect} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#141518]">
                  MongoDB Connection URI
                </label>
                {status?.maskedUri && (
                  <span className="text-[10px] font-mono text-[#64676e]">
                    Current: {status.maskedUri}
                  </span>
                )}
              </div>
              <input
                type="text"
                value={uri}
                onChange={(e) => setUri(e.target.value)}
                placeholder="mongodb+srv://<username>:<password>@medflow.hpy3gdc.mongodb.net/medflow?retryWrites=true&w=majority"
                className="w-full px-3.5 py-2.5 bg-white border border-[#e6e4df] rounded-xl text-xs font-mono text-[#141518] focus:outline-hidden focus:border-[#1a56db] focus:ring-1 focus:ring-[#1a56db]"
              />
              <p className="text-[11px] text-[#64676e] mt-1.5 font-sans">
                Leave empty to retry with currently stored environment variable, or paste an updated string with your Atlas database username and password.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#e6e4df]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-[#e6e4df] hover:bg-[#faf9f6] text-[#141518] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="px-4 py-2 bg-[#141518] hover:bg-[#1a56db] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{isLoading ? 'Connecting...' : 'Connect & Sync Database'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
