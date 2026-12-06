import { useEffect, useState } from 'react';
import { Plus, ArrowRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney, getCopy } from '../i18n/translations';
import type { Language, LeadItem } from '../types/bizmate';

interface LeadsViewProps {
  tenantId: number;
  currency: string;
  lang: Language;
  onDataMutated: () => void;
}

const STAGES: Array<LeadItem['stage']> = ['new', 'qualified', 'offer', 'won', 'lost'];

export function LeadsView({ tenantId, currency, lang, onDataMutated }: LeadsViewProps) {
  const t = getCopy(lang);
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    customerName: '',
    contact: '',
    productInterest: '',
    needSummary: '',
    budget: '',
    nextAction: '',
    nextActionDue: '2026-12-08',
  });

  const loadLeads = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ leads: LeadItem[] }>('/api/leads', { tenantId });
      setLeads(res.leads);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load leads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLeads();
  }, [tenantId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const budgetNum = form.budget.trim() ? Number.parseInt(form.budget.trim(), 10) : null;
      await apiRequest('/api/leads', {
        method: 'POST',
        tenantId,
        body: {
          customerName: form.customerName,
          contact: form.contact,
          productInterest: form.productInterest,
          needSummary: form.needSummary,
          budget: budgetNum && budgetNum > 0 ? budgetNum : null,
          nextAction: form.nextAction,
          nextActionDue: form.nextActionDue,
        },
      });
      setForm({
        customerName: '',
        contact: '',
        productInterest: '',
        needSummary: '',
        budget: '',
        nextAction: '',
        nextActionDue: '2026-12-08',
      });
      setShowAdd(false);
      await loadLeads();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create lead');
    }
  };

  const handleMoveStage = async (leadId: number, stage: LeadItem['stage']) => {
    try {
      await apiRequest(`/api/leads/${leadId}`, {
        method: 'PATCH',
        tenantId,
        body: { stage },
      });
      await loadLeads();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to move lead');
    }
  };

  const filteredLeads =
    stageFilter === 'all' ? leads : leads.filter((l) => l.stage === stageFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.leadsView.title}</h1>
          <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">
            {t.leadsView.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.leadsView.addLead}</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="p-6 rounded-xl bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'اسم العميل' : 'Customer Name'} *
            </label>
            <input
              required
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'التواصل (هاتف/بريد)' : 'Contact (Phone / Email)'}
            </label>
            <input
              value={form.contact}
              onChange={(e) => setForm({ ...form, contact: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'المنتج المطلوب' : 'Product Interest'}
            </label>
            <input
              value={form.productInterest}
              onChange={(e) => setForm({ ...form, productInterest: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'ملخص الاحتياج' : 'Need Summary'} *
            </label>
            <input
              required
              value={form.needSummary}
              onChange={(e) => setForm({ ...form, needSummary: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? `الميزانية المعلنة (${currency} اختياري)` : `Stated Budget (${currency}, optional)`}
            </label>
            <input
              type="number"
              value={form.budget}
              onChange={(e) => setForm({ ...form, budget: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {t.leadsView.nextAction} *
            </label>
            <input
              required
              value={form.nextAction}
              onChange={(e) => setForm({ ...form, nextAction: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] text-white hover:bg-[#047857] cursor-pointer"
            >
              {t.common.save}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      )}

      {/* Stage Filter Segmented Control */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] w-fit">
        <button
          type="button"
          onClick={() => setStageFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
            stageFilter === 'all'
              ? 'bg-[#EEF2F7] dark:bg-[#18243A] text-[#172033] dark:text-white'
              : 'text-[#65728A] dark:text-[#A6B2C8]'
          }`}
        >
          {t.ordersView.filterAll} ({leads.length})
        </button>
        {STAGES.map((st) => {
          const count = leads.filter((l) => l.stage === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                stageFilter === st
                  ? 'bg-[#EEF2F7] dark:bg-[#18243A] text-[#172033] dark:text-white'
                  : 'text-[#65728A] dark:text-[#A6B2C8]'
              }`}
            >
              {t.leadsView.stages[st]} ({count})
            </button>
          );
        })}
      </div>

      {/* Pipeline Table */}
      <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-[#65728A]">{t.common.loading}</div>
        ) : filteredLeads.length === 0 ? (
          <div className="p-8 text-sm text-[#65728A] dark:text-[#A6B2C8]">{t.common.noResults}</div>
        ) : (
          <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
            {filteredLeads.map((lead) => {
              const stageIdx = STAGES.indexOf(lead.stage);
              const nextStage = stageIdx >= 0 && stageIdx < 3 ? STAGES[stageIdx + 1] : null;
              return (
                <div
                  key={lead.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F5F7FA] dark:hover:bg-[#18243A]/40 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{lead.customerName}</h3>
                      {lead.contact && (
                        <>
                          <span aria-hidden="true" className="text-[#65728A]">·</span>
                          <span className="text-xs font-mono text-[#65728A] dark:text-[#A6B2C8]" dir="ltr">
                            {lead.contact}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-[#65728A]">·</span>
                      <span className="text-xs font-medium text-[#0891B2] dark:text-[#22D3EE]">
                        {lead.source}
                      </span>
                    </div>
                    <p className="text-sm text-[#65728A] dark:text-[#A6B2C8]">{lead.needSummary}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#65728A] dark:text-[#A6B2C8]">
                      <span className="font-medium text-[#172033] dark:text-[#F3F6FC]">
                        {t.leadsView.nextAction}:
                      </span>
                      <span>{lead.nextAction}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.leadsView.owner}: {lead.ownerName}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="text-end">
                      <p className="text-sm font-mono tabular-nums font-semibold" dir="ltr">
                        {lead.budget !== null
                          ? formatMoney(lead.budget, currency, lang)
                          : t.leadsView.budgetNotProvided}
                      </p>
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        {t.leadsView.stages[lead.stage]}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={t.leadsView.moveStage}
                        value={lead.stage}
                        onChange={(e) =>
                          handleMoveStage(lead.id, e.target.value as LeadItem['stage'])
                        }
                        className="px-2.5 py-1.5 text-xs rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
                      >
                        {STAGES.map((st) => (
                          <option key={st} value={st}>
                            {t.leadsView.stages[st]}
                          </option>
                        ))}
                      </select>

                      {nextStage && (
                        <button
                          type="button"
                          onClick={() => handleMoveStage(lead.id, nextStage)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 whitespace-nowrap cursor-pointer"
                        >
                          <span>{t.leadsView.stages[nextStage]}</span>
                          <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
