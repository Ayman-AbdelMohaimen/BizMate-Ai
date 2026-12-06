import { useEffect, useState, type FormEvent } from 'react';
import { Users, Activity, ShieldAlert, Webhook, Play, Download } from 'lucide-react';
import { apiRequest, getNativeSessionToken } from '../lib/api';
import { formatRelativeTime, getCopy } from '../i18n/translations';
import { BrandIcon } from './BrandSystem';
import type { Language, TeamMemberItem, UsageRecordItem, WorkspaceSummary } from '../types/bizmate';

interface SettingsViewProps {
  tenantId: number;
  lang: Language;
  workspaces: WorkspaceSummary[];
  onSwitchWorkspace: (tenantId: number) => void;
  onWorkspaceCreated: () => void;
}

interface SettingsPayload {
  tenant: WorkspaceSummary;
  currentRole: string;
  team: TeamMemberItem[];
  usage: UsageRecordItem[];
  whatsappConfigured?: boolean;
  geminiConfigured?: boolean;
}

export function SettingsView({
  tenantId,
  lang,
  workspaces,
  onSwitchWorkspace,
  onWorkspaceCreated,
}: SettingsViewProps) {
  const t = getCopy(lang);
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newStoreName, setNewStoreName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'sales' | 'support' | 'operations'>('support');
  const [webhookOut, setWebhookOut] = useState<string | null>(null);
  const [jobs, setJobs] = useState<Array<{ id: number; jobType: string; status: string; createdAt: string }>>([]);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, jobsRes] = await Promise.all([
        apiRequest<SettingsPayload>('/api/settings/overview', { tenantId }),
        apiRequest<{ jobs: Array<{ id: number; jobType: string; status: string; createdAt: string }> }>(
          '/api/automation/jobs',
          { tenantId }
        ).catch(() => ({ jobs: [] })),
      ]);
      setData(res);
      setJobs(jobsRes.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const handleRunAutomation = async () => {
    setAutoMsg(null);
    try {
      const res = await apiRequest<{ delayedFlagged: number; processedJobs: number }>(
        '/api/automation/run',
        { method: 'POST', tenantId }
      );
      setAutoMsg(
        lang === 'ar'
          ? `تم فحص التأخيرات (${res.delayedFlagged}) ومعالجة (${res.processedJobs}) مهام.`
          : `Scanned delayed orders (${res.delayedFlagged} flagged), processed ${res.processedJobs} queued jobs.`
      );
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Automation run failed');
    }
  };

  const handleExportAuditCsv = async () => {
    try {
      const token = getNativeSessionToken();
      const resp = await fetch('/api/audit/export', {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'X-Tenant-Id': String(tenantId),
        },
      });
      if (!resp.ok) throw new Error('Export failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bizmate-audit-${data?.tenant.slug || tenantId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export audit CSV');
    }
  };

  useEffect(() => {
    loadSettings();
  }, [tenantId]);

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/tenants', {
        method: 'POST',
        body: { name: newStoreName.trim(), currency: 'EGP', plan: 'growth' },
      });
      setNewStoreName('');
      onWorkspaceCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace');
    }
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/settings/team/invite', {
        method: 'POST',
        tenantId,
        body: { email: inviteEmail.trim(), role: inviteRole },
      });
      setInviteEmail('');
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite member');
    }
  };

  const handleTestWebhook = async (tamperSignature: boolean) => {
    setWebhookOut(null);
    try {
      const res = await apiRequest<{ message?: string; idempotencyKey?: string }>(
        '/api/webhooks/simulate-signed',
        { method: 'POST', tenantId, body: { tamperSignature } }
      );
      setWebhookOut(res.message || 'Verified');
    } catch (err) {
      setWebhookOut(err instanceof Error ? err.message : 'Rejected');
    }
  };

  if (loading || !data) {
    return <p className="text-sm text-[#65728A] dark:text-[#A6B2C8]">{t.common.loading}</p>;
  }

  const totalTokens = data.usage.reduce((s, u) => s + u.inputTokens + u.outputTokens, 0);
  const pct = Math.min(100, Math.round((totalTokens / Math.max(1, data.tenant.monthlyTokenLimit)) * 100));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">{t.settingsView.title}</h1>
        <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">{t.settingsView.subtitle}</p>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" />
            <span>{t.settingsView.workspacesTitle}</span>
          </h2>
          <div className="space-y-2">
            {workspaces.map((ws) => (
              <div key={ws.tenantId} className="flex items-center justify-between p-3 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45]">
                <div>
                  <div className="text-sm font-medium">{lang === 'ar' && ws.nameAr ? ws.nameAr : ws.name}</div>
                  <div className="text-xs text-[#65728A] dark:text-[#A6B2C8]">{ws.plan} · {ws.role} · {ws.currency}</div>
                </div>
                <button
                  type="button"
                  disabled={ws.tenantId === tenantId}
                  onClick={() => onSwitchWorkspace(ws.tenantId)}
                  className="min-h-[2.75em] px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] disabled:opacity-50 cursor-pointer"
                >
                  {ws.tenantId === tenantId ? (lang === 'ar' ? 'الحالي' : 'Active') : t.switchWorkspace}
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={handleCreateWorkspace} className="flex gap-2 pt-2">
            <input required minLength={2} placeholder={lang === 'ar' ? 'اسم متجر جديد...' : 'New store name...'} value={newStoreName} onChange={(e) => setNewStoreName(e.target.value)} className="flex-1 min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
            <button type="submit" className="min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer">
              {t.createWorkspace}
            </button>
          </form>
        </section>

        <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#22D3EE]" />
            <span>{t.settingsView.usageTitle}</span>
          </h2>
          <div>
            <div className="flex justify-between text-xs mb-1.5 tabular-nums">
              <span>{totalTokens.toLocaleString()} / {data.tenant.monthlyTokenLimit.toLocaleString()} tokens</span>
              <span>{pct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#EEF2F7] dark:bg-[#0B1020] overflow-hidden">
              <div className="h-full bg-[#10B981]" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="text-xs text-[#65728A] dark:text-[#A6B2C8] space-y-1">
            <div>Gemini API: {data.geminiConfigured ? 'Configured (server-side)' : 'Unconfigured (deterministic fallback active)'}</div>
            <div>WhatsApp Native Adapter: {data.whatsappConfigured ? 'Configured' : 'Unconfigured (credentials required)'}</div>
          </div>
        </section>
      </div>

      <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-5 space-y-4">
        <h2 className="font-semibold text-sm flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-violet-500" />
          <span>{t.settingsView.teamTitle}</span>
        </h2>
        <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
          {data.team.map((m) => (
            <div key={m.id} className="py-2.5 flex items-center justify-between text-sm">
              <div>
                <div className="font-medium">{m.memberName || m.invitedEmail}</div>
                <div className="text-xs text-[#65728A] dark:text-[#A6B2C8]" dir="ltr">{m.invitedEmail} · {m.status}</div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EEF2F7] dark:bg-[#18243A]">{m.role}</span>
            </div>
          ))}
        </div>
        {(data.currentRole === 'owner' || data.currentRole === 'admin') && (
          <form onSubmit={handleInvite} className="flex flex-wrap gap-2 pt-2">
            <input required type="email" dir="ltr" placeholder="operator@store.eg" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} className="flex-1 min-w-[200px] min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
            <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]">
              <option value="support">support</option>
              <option value="sales">sales</option>
              <option value="operations">operations</option>
              <option value="admin">admin</option>
            </select>
            <button type="submit" className="min-h-[2.75em] px-4 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer">
              {t.settingsView.inviteMember}
            </button>
          </form>
        )}
      </section>

      {(data.currentRole === 'owner' || data.currentRole === 'admin') && (
        <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <BrandIcon name="automation-center" className="w-4 h-4" useAccent />
              <span>{lang === 'ar' ? 'مركز الأتمتة والمهام الخلفية (Green Queue)' : 'Automation Center & Native Job Queue'}</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRunAutomation}
                className="inline-flex items-center gap-1.5 min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تشغيل فحص التأخيرات والطابور' : 'Run Delay Scan & Queue'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportAuditCsv}
                className="inline-flex items-center gap-1.5 min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تصدير سجل التدقيق CSV' : 'Export Audit CSV'}</span>
              </button>
            </div>
          </div>
          {autoMsg && (
            <p className="text-xs p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
              {autoMsg}
            </p>
          )}
          <div className="text-xs text-[#65728A] dark:text-[#A6B2C8]">
            {jobs.length === 0
              ? lang === 'ar'
                ? 'لا توجد مهام في الطابور حاليًا.'
                : 'No background automation jobs recorded yet.'
              : jobs.slice(0, 5).map((j) => (
                  <div key={j.id} className="py-1 flex justify-between border-b border-[#DCE3EE]/60 dark:border-[#1E2B45]/60 font-mono" dir="ltr">
                    <span>#{j.id} · {j.jobType}</span>
                    <span>{j.status}</span>
                  </div>
                ))}
          </div>
        </section>
      )}

      {(data.currentRole === 'owner' || data.currentRole === 'admin') && (
        <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Webhook className="w-4 h-4 text-[#22D3EE]" />
            <span>{t.settingsView.webhookTitle}</span>
          </h2>
          <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">{t.settingsView.webhookDesc}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleTestWebhook(false)} className="min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer">
              {lang === 'ar' ? 'اختبار توقيع صالح' : 'Test Valid HMAC'}
            </button>
            <button type="button" onClick={() => handleTestWebhook(true)} className="min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-500/40 text-red-600 dark:text-red-300 cursor-pointer">
              {lang === 'ar' ? 'اختبار رفض توقيع مزوّر' : 'Test Tampered Rejection'}
            </button>
          </div>
          {webhookOut && (
            <p className="text-xs font-mono p-2.5 rounded-lg bg-[#EEF2F7] dark:bg-[#0B1020]" dir="ltr">
              {webhookOut} · {formatRelativeTime(new Date().toISOString(), lang)}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
