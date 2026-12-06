import { useEffect, useState } from 'react';
import { Check, X, History } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRelativeTime, getCopy } from '../i18n/translations';
import { BrandIcon, CopyChip } from './BrandSystem';
import type { ApprovalItem, AuditEventItem, Language } from '../types/bizmate';

interface ApprovalsViewProps {
  tenantId: number;
  role: string;
  lang: Language;
  onDataMutated: () => void;
}

export function ApprovalsView({ tenantId, role, lang, onDataMutated }: ApprovalsViewProps) {
  const t = getCopy(lang);
  const [tab, setTab] = useState<'pending' | 'history' | 'audit'>('pending');
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const canDecide = role === 'owner' || role === 'admin';

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const apprRes = await apiRequest<{ approvals: ApprovalItem[] }>('/api/approvals', { tenantId });
      setApprovals(apprRes.approvals);
      if (canDecide) {
        const auditRes = await apiRequest<{ events: AuditEventItem[] }>('/api/audit', { tenantId });
        setAuditEvents(auditRes.events);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [tenantId, role]);

  const handleDecision = async (id: number, decision: 'approve' | 'reject') => {
    setBusyId(id);
    setError(null);
    try {
      await apiRequest(`/api/approvals/${id}/decide`, {
        method: 'POST',
        tenantId,
        body: { decision },
      });
      await loadAll();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process decision');
    } finally {
      setBusyId(null);
    }
  };

  const pendingList = approvals.filter((a) => a.status === 'pending');
  const historyList = approvals.filter((a) => a.status !== 'pending');
  const activeList = tab === 'pending' ? pendingList : historyList;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">{t.approvalsView.title}</h1>
        <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">{t.approvalsView.subtitle}</p>
      </div>

      {!canDecide && (
        <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300">
          {t.approvalsView.onlyAdminNote}
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab('pending')} className={`min-h-[2.75em] px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${tab === 'pending' ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] border-transparent' : 'border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E]'}`}>
          {t.approvalsView.tabPending} ({pendingList.length})
        </button>
        <button type="button" onClick={() => setTab('history')} className={`min-h-[2.75em] px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${tab === 'history' ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] border-transparent' : 'border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E]'}`}>
          {t.approvalsView.tabHistory} ({historyList.length})
        </button>
        {canDecide && (
          <button type="button" onClick={() => setTab('audit')} className={`min-h-[2.75em] px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${tab === 'audit' ? 'bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] border-transparent' : 'border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E]'}`}>
            {t.approvalsView.tabAudit} ({auditEvents.length})
          </button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-[#65728A] dark:text-[#A6B2C8]">{t.common.loading}</p>
      ) : tab === 'audit' ? (
        <div className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
          {auditEvents.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#65728A]">{t.common.noResults}</div>
          ) : (
            auditEvents.map((ev) => (
              <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <History className="w-4 h-4 text-[#0891B2] dark:text-[#22D3EE] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-medium">{ev.summary}</div>
                    <div className="text-xs text-[#65728A] dark:text-[#A6B2C8] font-mono" dir="ltr">
                      {ev.eventType} · {ev.actorId} · {ev.correlationId}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-end">
                  <span className={`px-2 py-0.5 rounded-full font-medium ${ev.outcome === 'denied' ? 'bg-red-500/15 text-red-600 dark:text-red-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}`}>
                    {ev.outcome}
                  </span>
                  <div className="text-[#65728A] dark:text-[#A6B2C8] mt-1">{formatRelativeTime(ev.createdAt, lang)}</div>
                </div>
              </div>
            ))
          )}
        </div>
      ) : activeList.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-[#DCE3EE] dark:border-[#1E2B45] text-sm text-[#65728A]">
          {t.common.noResults}
        </div>
      ) : (
        <div className="space-y-3">
          {activeList.map((apr) => (
            <article key={apr.id} className="bm-surface bm-card-interactive rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <BrandIcon name="human-approval" className="w-5 h-5 mt-0.5" useAccent />
                  <div>
                    <h2 className="font-semibold text-sm">{apr.resourceLabel} · <span className="font-mono text-xs">{apr.actionType}</span></h2>
                    <p className="text-sm text-[#172033] dark:text-[#E2E8F0] mt-0.5">{apr.impactSummary}</p>
                    <p className="text-xs text-[#65728A] dark:text-[#A6B2C8] mt-1">{apr.reason}</p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EEF2F7] dark:bg-[#18243A]">
                  {apr.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DCE3EE] dark:border-[#1E2B45] text-xs text-[#65728A] dark:text-[#A6B2C8]">
                <div className="flex flex-wrap items-center gap-2 font-mono" dir="ltr">
                  <span>{t.approvalsView.requestedBy}: {apr.requestedByAgent}</span>
                  <CopyChip value={apr.payloadHash} label={`SHA256: ${apr.payloadHash.slice(0, 12)}...`} />
                  <span>{t.approvalsView.expires}: {formatRelativeTime(apr.expiresAt, lang)}</span>
                </div>

                {apr.status === 'pending' && canDecide && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === apr.id}
                      onClick={() => handleDecision(apr.id, 'reject')}
                      className="inline-flex items-center gap-1 min-h-[2.75em] px-3 py-1.5 rounded-lg border border-red-500/40 text-red-600 dark:text-red-300 font-medium cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t.approvalsView.reject}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === apr.id}
                      onClick={() => handleDecision(apr.id, 'approve')}
                      className="inline-flex items-center gap-1 min-h-[2.75em] px-3 py-1.5 rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.approvalsView.approve}</span>
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
