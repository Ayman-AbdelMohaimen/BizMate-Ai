import { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  X,
  Package,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney, formatRelativeTime, getCopy } from '../i18n/translations';
import type { DashboardPayload, Language, NavSection } from '../types/bizmate';

interface OverviewViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  error: string | null;
  lang: Language;
  tenantId: number;
  onRefresh: () => void;
  onNavigate: (section: NavSection) => void;
}

export function OverviewView({
  data,
  loading,
  error,
  lang,
  tenantId,
  onRefresh,
  onNavigate,
}: OverviewViewProps) {
  const t = getCopy(lang);
  const [insightLoading, setInsightLoading] = useState(false);
  const [insight, setInsight] = useState<{
    insight: string;
    recommendation: string;
    correlationId: string;
  } | null>(null);
  const [insightError, setInsightError] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<number | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const handleGenerateInsight = async () => {
    setInsightLoading(true);
    setInsightError(null);
    try {
      const res = await apiRequest<{
        insight: string;
        recommendation: string;
        correlationId: string;
      }>('/api/dashboard/insight', {
        method: 'POST',
        tenantId,
        body: { language: lang },
      });
      setInsight(res);
      onRefresh();
    } catch (err) {
      setInsightError(err instanceof Error ? err.message : 'Unable to generate insight');
    } finally {
      setInsightLoading(false);
    }
  };

  const handleQuickDecision = async (approvalId: number, decision: 'approve' | 'reject') => {
    setDecidingId(approvalId);
    setDecisionError(null);
    try {
      await apiRequest(`/api/approvals/${approvalId}/decide`, {
        method: 'POST',
        tenantId,
        body: { decision },
      });
      onRefresh();
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setDecidingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-xl bg-slate-200 dark:bg-[#111A2E]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-72 rounded-xl bg-slate-200 dark:bg-[#111A2E]" />
          <div className="lg:col-span-4 h-72 rounded-xl bg-slate-200 dark:bg-[#111A2E]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-xl bg-white dark:bg-[#111A2E] border border-red-500/30 space-y-3">
        <p className="text-sm text-red-600 dark:text-red-400">{error || 'Unable to load dashboard.'}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#059669] text-white hover:bg-[#047857] transition-colors cursor-pointer"
        >
          {t.common.retry}
        </button>
      </div>
    );
  }

  const currency = data.tenant.currency;
  const canApprove = data.role === 'owner' || data.role === 'admin';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.overview.title}</h1>
          <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">
            {t.overview.subtitle}
            {data.tenant.isSampleData && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[#0891B2] dark:text-[#22D3EE] font-medium">
                  {t.sampleDataBanner}
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{t.nav.workspace}</span>
          <ArrowRight className="w-4 h-4 rtl:rotate-180" />
        </button>
      </div>

      {/* 4-Column Divided KPI Strip (Single Elevation) */}
      <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[#DCE3EE] dark:divide-[#1E2B45]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#65728A] dark:text-[#A6B2C8]">
            {t.overview.totalSales}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums" dir="ltr">
            {formatMoney(data.kpis.totalSales, currency, lang)}
          </p>
          <p className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-400">
            {data.kpis.totalCustomers}{' '}
            {lang === 'ar' ? 'عميل مسجل' : 'connected customers'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#65728A] dark:text-[#A6B2C8]">
            {t.overview.totalOrders}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums" dir="ltr">
            {data.kpis.totalOrders}
          </p>
          <p className="mt-1.5 text-xs text-[#65728A] dark:text-[#A6B2C8]">
            {data.kpis.lowStockCount}{' '}
            {lang === 'ar' ? 'منتج بمخزون منخفض' : 'low-stock SKUs'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#65728A] dark:text-[#A6B2C8]">
            {t.overview.openLeads}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums" dir="ltr">
            {data.kpis.openLeads}
          </p>
          <p className="mt-1.5 text-xs text-[#65728A] dark:text-[#A6B2C8]">
            {data.leadStages.qualified} {t.leadsView.stages.qualified} ·{' '}
            {data.leadStages.offer} {t.leadsView.stages.offer} · {data.leadStages.won}{' '}
            {t.leadsView.stages.won}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-[#65728A] dark:text-[#A6B2C8]">
            {t.overview.attentionNeeded}
          </p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400" dir="ltr">
            {data.kpis.pendingApprovalsCount + data.kpis.delayedOrdersCount}
          </p>
          <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">
            {data.kpis.pendingApprovalsCount}{' '}
            {lang === 'ar' ? 'موافقة معلّقة' : 'pending approvals'} ·{' '}
            {data.kpis.delayedOrdersCount} {lang === 'ar' ? 'طلب متأخر' : 'delayed'}
          </p>
        </div>
      </section>

      {/* Main Chart + Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold">{t.overview.salesChart}</h2>
              <p className="text-xs text-[#65728A] dark:text-[#A6B2C8] mt-0.5">
                {lang === 'ar'
                  ? 'إيرادات الطلبات النشطة من قاعدة البيانات'
                  : 'Active order revenue aggregated directly from PostgreSQL'}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#65728A] dark:text-[#A6B2C8]" dir="ltr">
              {currency}
            </span>
          </div>

          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.salesSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="bizSalesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#94A3B8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#94A3B8' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111A2E',
                    borderColor: '#1E2B45',
                    borderRadius: '8px',
                    color: '#F3F6FC',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#bizSalesFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-semibold">{t.overview.topProducts}</h2>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.overview.viewAll}
            </button>
          </div>

          <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45] flex-1">
            {data.topProducts.length === 0 ? (
              <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] py-8">
                {t.common.noResults}
              </p>
            ) : (
              data.topProducts.map((p) => (
                <div key={p.sku} className="py-3 flex items-center gap-3">
                  <div className="w-12 h-9 rounded-md overflow-hidden bg-[#EEF2F7] dark:bg-[#18243A] shrink-0 flex items-center justify-center">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-4 h-4 text-[#65728A] dark:text-[#A6B2C8]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    <p className="text-xs text-[#65728A] dark:text-[#A6B2C8] font-mono tabular-nums" dir="ltr">
                      {p.sku} · {p.stockQty} {t.overview.stockRemaining}
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-sm font-semibold font-mono tabular-nums" dir="ltr">
                      {formatMoney(p.revenue, currency, lang)}
                    </p>
                    <p className="text-xs text-[#65728A] dark:text-[#A6B2C8] font-mono tabular-nums">
                      {p.units}x
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Operational Action Row: Grounded AI Briefing + Pending Approvals + Delayed Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* AI Analyst Briefing */}
        <section className="lg:col-span-4 bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0891B2] dark:text-[#22D3EE]" />
                <span>{t.overview.aiBriefingTitle}</span>
              </h2>
              <p className="text-xs text-[#0891B2] dark:text-[#22D3EE] mt-0.5">
                {t.overview.aiBriefingLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={handleGenerateInsight}
              disabled={insightLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] hover:border-emerald-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${insightLoading ? 'animate-spin' : ''}`} />
              <span>{insightLoading ? t.overview.generating : t.overview.generateBriefing}</span>
            </button>
          </div>

          {insightError && (
            <p className="text-xs text-red-600 dark:text-red-400">{insightError}</p>
          )}

          {insight ? (
            <div className="space-y-3 text-sm leading-relaxed">
              <p className="text-[#172033] dark:text-[#F3F6FC]">{insight.insight}</p>
              <div className="pt-3 border-t border-[#DCE3EE] dark:border-[#1E2B45]">
                <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {lang === 'ar' ? 'الإجراء المقترح' : 'Recommended Action'}
                </p>
                <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">
                  {insight.recommendation}
                </p>
                <p className="text-xs font-mono text-[#65728A] dark:text-[#A6B2C8] mt-2" dir="ltr">
                  Ref: {insight.correlationId}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] leading-relaxed">
              {lang === 'ar'
                ? 'اضغط "إنشاء ملخص فوري" ليقرأ وكيل التحليل الأرقام الفعلية للمبيعات والطلبات المتأخرة والمخزون ويقترح خطوة تشغيلية موثّقة.'
                : 'Click "Generate Briefing" to run the Analyst Agent against live orders, delayed exceptions, and low-stock SKUs with zero fabricated figures.'}
            </p>
          )}
        </section>

        {/* Pending Approvals Quick Queue */}
        <section className="lg:col-span-4 bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t.overview.pendingApprovals}</h2>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.overview.viewAll}
            </button>
          </div>

          {decisionError && (
            <p className="text-xs text-red-600 dark:text-red-400">{decisionError}</p>
          )}

          {data.pendingApprovals.length === 0 ? (
            <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] py-4">
              {t.overview.noApprovals}
            </p>
          ) : (
            <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
              {data.pendingApprovals.map((apr) => (
                <div key={apr.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium leading-snug">{apr.resourceLabel}</p>
                    <span className="text-xs font-medium text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                      {apr.requestedByAgent}
                    </span>
                  </div>
                  <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">{apr.impactSummary}</p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!canApprove || decidingId === apr.id}
                      onClick={() => handleQuickDecision(apr.id, 'approve')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.approvalsView.approve}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canApprove || decidingId === apr.id}
                      onClick={() => handleQuickDecision(apr.id, 'reject')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md border border-[#DCE3EE] dark:border-[#1E2B45] text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t.approvalsView.reject}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Delayed Orders Exceptions */}
        <section className="lg:col-span-4 bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t.overview.delayedOrders}</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.overview.viewAll}
            </button>
          </div>

          {data.delayedOrders.length === 0 ? (
            <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] py-4">
              {t.overview.noDelays}
            </p>
          ) : (
            <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
              {data.delayedOrders.map((ord) => (
                <div key={ord.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold font-mono tabular-nums flex items-center gap-1.5" dir="ltr">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      #{ord.orderNumber}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#65728A] dark:text-[#A6B2C8]" dir="ltr">
                      {formatMoney(ord.totalAmount, currency, lang)}
                    </span>
                  </div>
                  <p className="text-xs font-medium">{ord.customerName} · {ord.productName}</p>
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    {ord.exceptionReason || 'Exceeded fulfillment threshold'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Orders Table */}
      <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE3EE] dark:border-[#1E2B45] flex items-center justify-between">
          <h2 className="text-base font-semibold">{t.overview.recentOrders}</h2>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            {t.overview.viewAll}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#DCE3EE] dark:border-[#1E2B45] text-xs text-[#65728A] dark:text-[#A6B2C8]">
                <th className="py-3 px-6 text-start font-medium">#</th>
                <th className="py-3 px-4 text-start font-medium">
                  {lang === 'ar' ? 'العميل' : 'Customer'}
                </th>
                <th className="py-3 px-4 text-start font-medium">
                  {lang === 'ar' ? 'المنتج' : 'Product'}
                </th>
                <th className="py-3 px-4 text-end font-medium">
                  {lang === 'ar' ? 'القيمة' : 'Amount'}
                </th>
                <th className="py-3 px-4 text-start font-medium">
                  {lang === 'ar' ? 'الحالة' : 'Status'}
                </th>
                <th className="py-3 px-6 text-end font-medium">
                  {lang === 'ar' ? 'التاريخ' : 'Ordered'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
              {data.recentOrders.map((o) => (
                <tr
                  key={o.id}
                  className="hover:bg-[#F5F7FA] dark:hover:bg-[#18243A]/60 transition-colors"
                >
                  <td className="py-3 px-6 font-mono tabular-nums font-medium" dir="ltr">
                    #{o.orderNumber}
                  </td>
                  <td className="py-3 px-4">{o.customerName}</td>
                  <td className="py-3 px-4 text-[#65728A] dark:text-[#A6B2C8]">
                    {o.productName} {o.quantity > 1 ? `×${o.quantity}` : ''}
                  </td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums font-medium" dir="ltr">
                    {formatMoney(o.totalAmount, currency, lang)}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-semibold capitalize ${
                        o.status === 'delivered'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : o.status === 'delayed'
                          ? 'text-amber-600 dark:text-amber-400'
                          : o.status === 'refunded' || o.status === 'cancelled'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-[#0891B2] dark:text-[#22D3EE]'
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td className="py-3 px-6 text-end text-xs font-mono tabular-nums text-[#65728A] dark:text-[#A6B2C8]" dir="ltr">
                    {formatRelativeTime(o.orderedAt, lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
