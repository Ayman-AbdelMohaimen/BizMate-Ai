import { useEffect, useState } from 'react';
import { Plus, AlertTriangle, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney, formatRelativeTime, getCopy } from '../i18n/translations';
import type { Language, OrderItem, ProductItem } from '../types/bizmate';

interface OrdersViewProps {
  tenantId: number;
  currency: string;
  lang: Language;
  onDataMutated: () => void;
}

export function OrdersView({ tenantId, currency, lang, onDataMutated }: OrdersViewProps) {
  const t = getCopy(lang);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'delayed' | 'processing' | 'delivered'>('all');
  const [showNew, setShowNew] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newOrder, setNewOrder] = useState({
    customerName: '',
    productId: '',
    quantity: '1',
  });

  const [refundModal, setRefundModal] = useState<{
    order: OrderItem;
    actionType: 'refund_order' | 'cancel_order';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');

  const loadOrders = async () => {
    setLoading(true);
    try {
      const [ordRes, prodRes] = await Promise.all([
        apiRequest<{ orders: OrderItem[] }>('/api/orders', { tenantId }),
        apiRequest<{ products: ProductItem[] }>('/api/products', { tenantId }),
      ]);
      setOrders(ordRes.orders);
      setProducts(prodRes.products);
      if (prodRes.products.length > 0 && !newOrder.productId) {
        setNewOrder((prev) => ({ ...prev, productId: String(prodRes.products[0].id) }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [tenantId]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/orders', {
        method: 'POST',
        tenantId,
        body: {
          customerName: newOrder.customerName,
          productId: Number.parseInt(newOrder.productId, 10),
          quantity: Number.parseInt(newOrder.quantity, 10) || 1,
        },
      });
      setShowNew(false);
      setNewOrder((prev) => ({ ...prev, customerName: '', quantity: '1' }));
      setNotice(lang === 'ar' ? 'تم إنشاء الطلب وتحديث المخزون.' : 'Order created and stock decremented.');
      await loadOrders();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create order');
    }
  };

  const handleStatusChange = async (orderId: number, status: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        tenantId,
        body: {
          status,
          exceptionReason:
            status === 'delayed' ? 'Exceeded fulfillment SLA threshold (>48h)' : '',
        },
      });
      await loadOrders();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleSubmitSensitiveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModal) return;
    setError(null);
    try {
      await apiRequest(`/api/orders/${refundModal.order.id}/request-sensitive-action`, {
        method: 'POST',
        tenantId,
        body: {
          actionType: refundModal.actionType,
          reason: reasonText.trim(),
        },
      });
      setNotice(
        lang === 'ar'
          ? `تم إرسال طلب ${refundModal.actionType === 'refund_order' ? 'الاسترداد' : 'الإلغاء'} للطلب #${refundModal.order.orderNumber} إلى بوابة الموافقات.`
          : `Queued ${refundModal.actionType} for Order #${refundModal.order.orderNumber} in the Approvals Gate.`
      );
      setRefundModal(null);
      setReasonText('');
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to queue approval');
    }
  };

  const filtered = orders.filter((o) => {
    if (filter === 'all') return true;
    if (filter === 'delayed') return o.status === 'delayed';
    if (filter === 'processing') return ['pending', 'processing', 'shipped'].includes(o.status);
    return o.status === 'delivered';
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.ordersView.title}</h1>
          <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">
            {t.ordersView.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.ordersView.newOrder}</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {showNew && (
        <form
          onSubmit={handleCreateOrder}
          className="p-5 rounded-xl bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'اسم العميل' : 'Customer Name'} *
            </label>
            <input
              required
              value={newOrder.customerName}
              onChange={(e) => setNewOrder({ ...newOrder, customerName: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'المنتج' : 'Product'}
            </label>
            <select
              value={newOrder.productId}
              onChange={(e) => setNewOrder({ ...newOrder, productId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.stockQty} avail)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'الكمية' : 'Quantity'}
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={newOrder.quantity}
              onChange={(e) => setNewOrder({ ...newOrder, quantity: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] text-white hover:bg-[#047857] cursor-pointer"
            >
              {t.common.save}
            </button>
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      )}

      {/* Sensitive Action Approval Modal */}
      {refundModal && (
        <form
          onSubmit={handleSubmitSensitiveRequest}
          className="p-5 rounded-xl bg-white dark:bg-[#111A2E] border border-amber-500/40 space-y-3"
        >
          <p className="text-sm font-semibold">
            {refundModal.actionType === 'refund_order'
              ? `${t.ordersView.requestRefund} #${refundModal.order.orderNumber}`
              : `${t.ordersView.requestCancel} #${refundModal.order.orderNumber}`}
          </p>
          <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">
            {lang === 'ar'
              ? 'هذا الإجراء حساس ولا يُنفّذ مباشرة. سيتم إنشاء طلب موافقة موثّق ببصمة SHA-256 لمراجعة المالك/المدير.'
              : 'This is a governed commercial action. It will be queued in the Approvals Gate with SHA-256 payload binding for Owner/Admin review.'}
          </p>
          <input
            required
            minLength={4}
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'اذكر سبب الاسترداد أو الإلغاء...'
                : 'Enter factual reason for refund or cancellation...'
            }
            className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
            >
              {lang === 'ar' ? 'إرسال لبوابة الموافقات' : 'Submit to Approval Gate'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRefundModal(null);
                setReasonText('');
              }}
              className="px-3 py-2 text-xs rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      )}

      {/* Segmented Status Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] w-fit">
        {(
          [
            ['all', t.ordersView.filterAll],
            ['delayed', t.ordersView.filterDelayed],
            ['processing', t.ordersView.filterProcessing],
            ['delivered', t.ordersView.filterDelivered],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filter === key
                ? 'bg-[#EEF2F7] dark:bg-[#18243A] text-[#172033] dark:text-white'
                : 'text-[#65728A] dark:text-[#A6B2C8]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Orders Table */}
      <section className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-[#65728A]">{t.common.loading}</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-sm text-[#65728A] dark:text-[#A6B2C8]">{t.common.noResults}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#DCE3EE] dark:border-[#1E2B45] text-xs text-[#65728A] dark:text-[#A6B2C8]">
                  <th className="py-3 px-5 text-start font-medium">#</th>
                  <th className="py-3 px-4 text-start font-medium">
                    {lang === 'ar' ? 'العميل والمنتج' : 'Customer & Item'}
                  </th>
                  <th className="py-3 px-4 text-end font-medium">
                    {lang === 'ar' ? 'الإجمالي' : 'Total'}
                  </th>
                  <th className="py-3 px-4 text-start font-medium">
                    {lang === 'ar' ? 'الحالة والاستثناء' : 'Status & Exception'}
                  </th>
                  <th className="py-3 px-4 text-start font-medium">{t.ordersView.lastSynced}</th>
                  <th className="py-3 px-5 text-end font-medium">
                    {lang === 'ar' ? 'إجراءات' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
                {filtered.map((ord) => (
                  <tr
                    key={ord.id}
                    className="hover:bg-[#F5F7FA] dark:hover:bg-[#18243A]/40 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-mono tabular-nums font-semibold" dir="ltr">
                      #{ord.orderNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium">{ord.customerName}</p>
                      <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">
                        {ord.productName} ×{ord.quantity}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-end font-mono tabular-nums font-semibold" dir="ltr">
                      {formatMoney(ord.totalAmount, currency, lang)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`text-xs font-semibold capitalize inline-flex items-center gap-1 ${
                          ord.status === 'delivered'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : ord.status === 'delayed'
                            ? 'text-amber-600 dark:text-amber-400'
                            : ord.status === 'refunded' || ord.status === 'cancelled'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[#0891B2] dark:text-[#22D3EE]'
                        }`}
                      >
                        {ord.status === 'delayed' && <AlertTriangle className="w-3.5 h-3.5" />}
                        {ord.status}
                      </span>
                      {ord.exceptionReason && (
                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5 max-w-xs">
                          {ord.exceptionReason}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#65728A] dark:text-[#A6B2C8]" dir="ltr">
                      {formatRelativeTime(ord.lastSyncedAt, lang)}
                    </td>
                    <td className="py-3.5 px-5 text-end">
                      <div className="inline-flex items-center gap-2">
                        {ord.status !== 'delivered' &&
                          ord.status !== 'refunded' &&
                          ord.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(ord.id, 'delivered')}
                              className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#DCE3EE] dark:border-[#1E2B45] hover:border-emerald-500/60 whitespace-nowrap cursor-pointer"
                            >
                              {t.ordersView.markDelivered}
                            </button>
                          )}
                        {ord.status !== 'delayed' &&
                          ord.status !== 'delivered' &&
                          ord.status !== 'refunded' &&
                          ord.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(ord.id, 'delayed')}
                              className="px-2.5 py-1 text-xs font-medium rounded-md border border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 whitespace-nowrap cursor-pointer"
                            >
                              {t.ordersView.flagDelay}
                            </button>
                          )}
                        {ord.status !== 'refunded' && ord.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() =>
                              setRefundModal({
                                order: ord,
                                actionType:
                                  ord.status === 'delivered' ? 'refund_order' : 'cancel_order',
                              })
                            }
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-red-500/40 text-red-600 dark:text-red-400 hover:bg-red-500/10 whitespace-nowrap cursor-pointer"
                          >
                            {ord.status === 'delivered'
                              ? t.ordersView.requestRefund
                              : t.ordersView.requestCancel}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
