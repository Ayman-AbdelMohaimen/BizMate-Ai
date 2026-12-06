import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Upload, Tag, AlertTriangle, Check } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney, formatRelativeTime, getCopy } from '../i18n/translations';
import { CopyChip } from './BrandSystem';
import type { Language, ProductItem } from '../types/bizmate';

interface ProductsViewProps {
  tenantId: number;
  currency: string;
  lang: Language;
  onDataMutated: () => void;
}

interface PreviewResult {
  totalRows: number;
  validCount: number;
  errorCount: number;
  errors: Array<{ row: number; message: string }>;
  validRows: Array<{ sku: string; name: string; nameAr: string; category: string; price: number; stockQty: number }>;
}

export function ProductsView({ tenantId, currency, lang, onDataMutated }: ProductsViewProps) {
  const t = getCopy(lang);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [price, setPrice] = useState('');
  const [stockQty, setStockQty] = useState('10');

  const [showImport, setShowImport] = useState(false);
  const [csvText, setCsvText] = useState('sku,name,name_ar,category,price,stock_qty\nSKU-901,USB-C Hub 8-in-1,موزع USB-C متعدد,Accessories,1450,24');
  const [preview, setPreview] = useState<PreviewResult | null>(null);

  const [priceModalProduct, setPriceModalProduct] = useState<ProductItem | null>(null);
  const [proposedPrice, setProposedPrice] = useState('');
  const [priceReason, setPriceReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ products: ProductItem[] }>('/api/products', { tenantId });
      setProducts(res.products);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [tenantId]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/products', {
        method: 'POST',
        tenantId,
        body: {
          sku: sku.trim(),
          name: name.trim(),
          nameAr: nameAr.trim(),
          category: category.trim(),
          price: Number(price),
          stockQty: Number(stockQty),
        },
      });
      setSku('');
      setName('');
      setNameAr('');
      setPrice('');
      setShowAdd(false);
      await loadProducts();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create product');
    }
  };

  const handlePreviewCsv = async () => {
    setError(null);
    try {
      const res = await apiRequest<PreviewResult>('/api/products/import-preview', {
        method: 'POST',
        tenantId,
        body: { csvText },
      });
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV validation failed');
    }
  };

  const handleCommitCsv = async () => {
    if (!preview || preview.validRows.length === 0) return;
    setError(null);
    try {
      await apiRequest('/api/products/import-commit', {
        method: 'POST',
        tenantId,
        body: { rows: preview.validRows },
      });
      setPreview(null);
      setShowImport(false);
      await loadProducts();
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import commit failed');
    }
  };

  const handleRequestPriceChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!priceModalProduct) return;
    setError(null);
    try {
      await apiRequest(`/api/products/${priceModalProduct.id}/request-price-change`, {
        method: 'POST',
        tenantId,
        body: {
          proposedPrice: Number(proposedPrice),
          reason: priceReason.trim(),
        },
      });
      setNotice(
        lang === 'ar'
          ? `تم إرسال طلب تعديل السعر لـ ${priceModalProduct.name} إلى قائمة الموافقات.`
          : `Price change proposal for ${priceModalProduct.name} queued for human approval.`
      );
      setPriceModalProduct(null);
      setProposedPrice('');
      setPriceReason('');
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request price change');
    }
  };

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.nameAr.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">{t.productsView.title}</h1>
          <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">{t.productsView.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E] cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{t.productsView.importCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.productsView.addProduct}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs underline cursor-pointer">
            ×
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required dir="ltr" placeholder="SKU (e.g. LAP-15)" value={sku} onChange={(e) => setSku(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <input required placeholder={lang === 'ar' ? 'اسم المنتج (EN)' : 'Product Name (EN)'} value={name} onChange={(e) => setName(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <input placeholder={lang === 'ar' ? 'اسم المنتج (عربي)' : 'Product Name (AR)'} value={nameAr} onChange={(e) => setNameAr(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <input required placeholder={lang === 'ar' ? 'التصنيف' : 'Category'} value={category} onChange={(e) => setCategory(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <input required type="number" min={1} dir="ltr" placeholder={`Price (${currency})`} value={price} onChange={(e) => setPrice(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <input required type="number" min={0} dir="ltr" placeholder="Stock Qty" value={stockQty} onChange={(e) => setStockQty(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <div className="sm:col-span-3 flex gap-2 justify-end">
            <button type="button" onClick={() => setShowAdd(false)} className="min-h-[2.75em] px-4 py-2 text-xs rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer">
              {t.common.cancel}
            </button>
            <button type="submit" className="min-h-[2.75em] px-4 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer">
              {t.common.save}
            </button>
          </div>
        </form>
      )}

      {showImport && (
        <div className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-4 space-y-3">
          <textarea
            rows={4}
            dir="ltr"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 text-xs font-mono rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]"
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handlePreviewCsv} className="min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer">
              {t.productsView.previewValidation}
            </button>
            {preview && preview.validRows.length > 0 && (
              <button type="button" onClick={handleCommitCsv} className="min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] inline-flex items-center gap-1.5 cursor-pointer">
                <Check className="w-4 h-4" />
                <span>{t.productsView.commitImport} ({preview.validCount})</span>
              </button>
            )}
          </div>
          {preview && (
            <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">
              Valid: {preview.validCount} · Errors: {preview.errorCount}
            </p>
          )}
        </div>
      )}

      {priceModalProduct && (
        <form onSubmit={handleRequestPriceChange} className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-3">
          <div className="text-sm font-semibold">
            {t.productsView.requestPriceEdit}: {priceModalProduct.name} ({formatMoney(priceModalProduct.price, currency, lang)})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required type="number" min={1} dir="ltr" placeholder={`New price (${currency})`} value={proposedPrice} onChange={(e) => setProposedPrice(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#0B1020]" />
            <input required minLength={5} placeholder={lang === 'ar' ? 'سبب التعديل للمراجع البشري' : 'Reason for approval reviewer'} value={priceReason} onChange={(e) => setPriceReason(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#0B1020]" />
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setPriceModalProduct(null)} className="min-h-[2.75em] px-3.5 py-2 text-xs rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer">
              {t.common.cancel}
            </button>
            <button type="submit" className="min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 cursor-pointer">
              {t.productsView.requestPriceEdit}
            </button>
          </div>
        </form>
      )}

      <div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.common.search}
          className="w-full sm:w-80 min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E]"
        />
      </div>

      {loading ? (
        <p className="text-sm text-[#65728A] dark:text-[#A6B2C8]">{t.common.loading}</p>
      ) : filtered.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-[#DCE3EE] dark:border-[#1E2B45] text-sm text-[#65728A]">
          {t.common.noResults}
        </div>
      ) : (
        <div className="overflow-x-auto bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-[#DCE3EE] dark:border-[#1E2B45] text-xs text-[#65728A] dark:text-[#A6B2C8]">
              <tr>
                <th className="p-3 text-start">SKU</th>
                <th className="p-3 text-start">{lang === 'ar' ? 'المنتج' : 'Product'}</th>
                <th className="p-3 text-start">{lang === 'ar' ? 'السعر' : 'Price'}</th>
                <th className="p-3 text-start">{lang === 'ar' ? 'المخزون' : 'Stock'}</th>
                <th className="p-3 text-start">{t.productsView.source}</th>
                <th className="p-3 text-end">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45]">
              {filtered.map((p) => {
                const isLow = p.stockQty <= p.reorderPoint;
                return (
                  <tr key={p.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#182042]/40 transition-colors">
                    <td className="p-3" dir="ltr"><CopyChip value={p.sku} /></td>
                    <td className="p-3">
                      <div className="font-medium">{lang === 'ar' && p.nameAr ? p.nameAr : p.name}</div>
                      <div className="text-xs text-[#65728A] dark:text-[#A6B2C8]">{p.category}</div>
                    </td>
                    <td className="p-3 tabular-nums font-semibold" dir="ltr">
                      {formatMoney(p.price, currency, lang)}
                    </td>
                    <td className="p-3 tabular-nums">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                        p.stockQty === 0
                          ? 'bg-red-500/15 text-red-600 dark:text-red-300'
                          : isLow
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {isLow && <AlertTriangle className="w-3 h-3" />}
                        {p.stockQty} · {p.stockQty === 0 ? t.productsView.outOfStock : isLow ? t.productsView.lowStock : t.productsView.inStock}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-[#65728A] dark:text-[#A6B2C8]">
                      {p.sourceName} · {formatRelativeTime(p.lastSyncedAt, lang)}
                    </td>
                    <td className="p-3 text-end">
                      <button
                        type="button"
                        onClick={() => {
                          setPriceModalProduct(p);
                          setProposedPrice(String(p.price));
                        }}
                        className="inline-flex items-center gap-1 min-h-[2.75em] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] hover:border-amber-500/60 cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>{t.productsView.requestPriceEdit}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
