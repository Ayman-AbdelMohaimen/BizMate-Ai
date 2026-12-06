import { useEffect, useState, type FormEvent } from 'react';
import { Plus, BookOpen, CheckCircle2, FileEdit } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRelativeTime, getCopy } from '../i18n/translations';
import type { KnowledgeSourceItem, Language } from '../types/bizmate';

interface KnowledgeViewProps {
  tenantId: number;
  lang: Language;
}

export function KnowledgeView({ tenantId, lang }: KnowledgeViewProps) {
  const t = getCopy(lang);
  const [sources, setSources] = useState<KnowledgeSourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [category, setCategory] = useState<'returns' | 'delivery' | 'warranty' | 'faq' | 'pricing_policy'>('returns');
  const [content, setContent] = useState('');
  const [contentAr, setContentAr] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');

  const loadSources = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ sources: KnowledgeSourceItem[] }>('/api/knowledge', { tenantId });
      setSources(res.sources);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load knowledge sources');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSources();
  }, [tenantId]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/knowledge', {
        method: 'POST',
        tenantId,
        body: {
          title: title.trim(),
          titleAr: titleAr.trim(),
          category,
          content: content.trim(),
          contentAr: contentAr.trim(),
          status,
        },
      });
      setTitle('');
      setTitleAr('');
      setContent('');
      setContentAr('');
      setShowAdd(false);
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create policy');
    }
  };

  const handleToggleStatus = async (item: KnowledgeSourceItem) => {
    setError(null);
    const nextStatus = item.status === 'published' ? 'draft' : 'published';
    try {
      await apiRequest(`/api/knowledge/${item.id}`, {
        method: 'PATCH',
        tenantId,
        body: { status: nextStatus },
      });
      await loadSources();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">{t.knowledgeView.title}</h1>
          <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">{t.knowledgeView.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 min-h-[2.75em] px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.knowledgeView.addPolicy}</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required minLength={3} placeholder={lang === 'ar' ? 'عنوان السياسة (EN)' : 'Policy Title (EN)'} value={title} onChange={(e) => setTitle(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
            <input placeholder={lang === 'ar' ? 'عنوان السياسة (عربي)' : 'Policy Title (AR)'} value={titleAr} onChange={(e) => setTitleAr(e.target.value)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
            <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]">
              <option value="returns">Returns</option>
              <option value="delivery">Delivery</option>
              <option value="warranty">Warranty</option>
              <option value="faq">FAQ</option>
              <option value="pricing_policy">Pricing Policy</option>
            </select>
          </div>
          <textarea required minLength={10} rows={3} placeholder="Policy content (EN)..." value={content} onChange={(e) => setContent(e.target.value)} className="w-full p-3 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <textarea rows={3} placeholder="نص السياسة بالعربية..." value={contentAr} onChange={(e) => setContentAr(e.target.value)} className="w-full p-3 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select value={status} onChange={(e) => setStatus(e.target.value as 'published' | 'draft')} className="min-h-[2.75em] px-3 py-2 text-xs rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020]">
              <option value="published">{t.knowledgeView.published}</option>
              <option value="draft">{t.knowledgeView.draft}</option>
            </select>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="min-h-[2.75em] px-4 py-2 text-xs rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer">
                {t.common.cancel}
              </button>
              <button type="submit" className="min-h-[2.75em] px-4 py-2 text-xs font-semibold rounded-lg bg-[#059669] dark:bg-[#10B981] text-white dark:text-[#0B1020] cursor-pointer">
                {t.common.save}
              </button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-[#65728A] dark:text-[#A6B2C8]">{t.common.loading}</p>
      ) : sources.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-[#DCE3EE] dark:border-[#1E2B45] text-sm text-[#65728A]">
          {t.common.noResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sources.map((src) => (
            <article key={src.id} className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <BookOpen className="w-4 h-4 text-[#0891B2] dark:text-[#22D3EE] mt-1 shrink-0" />
                  <div>
                    <h2 className="font-semibold text-sm">{lang === 'ar' && src.titleAr ? src.titleAr : src.title}</h2>
                    <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">
                      {src.category} · v{src.version} · {t.knowledgeView.effective} {src.effectiveDate}
                    </p>
                  </div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  src.status === 'published'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}>
                  {src.status === 'published' ? t.knowledgeView.published : t.knowledgeView.draft}
                </span>
              </div>

              <p className="text-sm text-[#172033] dark:text-[#E2E8F0] leading-relaxed">
                {lang === 'ar' && src.contentAr ? src.contentAr : src.content}
              </p>

              <div className="pt-2 border-t border-[#DCE3EE] dark:border-[#1E2B45] flex items-center justify-between text-xs text-[#65728A] dark:text-[#A6B2C8]">
                <span>{src.updatedBy} · {formatRelativeTime(src.updatedAt, lang)}</span>
                <button
                  type="button"
                  onClick={() => handleToggleStatus(src)}
                  className="inline-flex items-center gap-1 min-h-[2.75em] px-3 py-1 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] hover:border-emerald-500/60 font-medium text-[#172033] dark:text-white cursor-pointer"
                >
                  {src.status === 'published' ? <FileEdit className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{src.status === 'published' ? t.knowledgeView.unpublish : t.knowledgeView.publish}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
