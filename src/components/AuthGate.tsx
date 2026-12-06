import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Database, Layers, Sun, Moon, Globe } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { getCopy } from '../i18n/translations';
import type { Language, ThemeMode } from '../types/bizmate';

interface AuthGateProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
}

export function AuthGate({ lang, theme, onToggleLang, onToggleTheme }: AuthGateProps) {
  const t = getCopy(lang);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1020] text-[#172033] dark:text-[#F3F6FC] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="7" fill="#10B981" />
            <path
              d="M8.5 19.5V8.5H14.2C16.4 8.5 17.8 9.6 17.8 11.4C17.8 12.6 17.1 13.5 15.9 13.8C17.4 14.1 18.4 15.1 18.4 16.6C18.4 18.5 16.9 19.5 14.5 19.5H8.5ZM11.1 12.9H13.7C14.7 12.9 15.2 12.4 15.2 11.7C15.2 10.9 14.7 10.5 13.7 10.5H11.1V12.9ZM11.1 17.5H14.1C15.2 17.5 15.8 17 15.8 16.1C15.8 15.3 15.2 14.8 14.1 14.8H11.1V17.5Z"
              fill="#0B1020"
            />
            <circle cx="20.5" cy="9.5" r="2" fill="#22D3EE" />
          </svg>
          <span className="text-lg font-bold tracking-tight">{t.brand}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E] text-[#172033] dark:text-[#F3F6FC] hover:border-emerald-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'العربية' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E] text-[#65728A] dark:text-[#A6B2C8] hover:text-[#172033] dark:hover:text-white transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <section className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {t.tagline}
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              {t.signInTitle}
            </h1>
            <p className="text-base text-[#65728A] dark:text-[#A6B2C8] leading-relaxed max-w-2xl">
              {t.signInSubtitle}
            </p>
          </div>

          <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45] border-t border-b border-[#DCE3EE] dark:border-[#1E2B45]">
            <div className="py-4 flex items-start gap-3.5">
              <Database className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold">{t.pillar1Title}</h2>
                <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-0.5">
                  {t.pillar1Desc}
                </p>
              </div>
            </div>

            <div className="py-4 flex items-start gap-3.5">
              <ShieldCheck className="w-5 h-5 text-[#0891B2] dark:text-[#22D3EE] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold">{t.pillar2Title}</h2>
                <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-0.5">
                  {t.pillar2Desc}
                </p>
              </div>
            </div>

            <div className="py-4 flex items-start gap-3.5">
              <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold">{t.pillar3Title}</h2>
                <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-0.5">
                  {t.pillar3Desc}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-8 space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold">{t.signInTitle}</h2>
              <p className="text-sm text-[#65728A] dark:text-[#A6B2C8]">
                {lang === 'ar'
                  ? 'سيتم تهيئة مساحتي عمل معزولتين لمتاجر إلكترونيات تلقائياً عند أول تسجيل دخول.'
                  : 'Two isolated electronics retailer workspaces are automatically provisioned on your first sign-in.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-3 px-4 rounded-lg bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.98h5.35c-.24 1.38-1.48 3.96-5.35 3.96-3.22 0-5.84-2.66-5.84-5.94s2.62-5.94 5.84-5.94c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.84 3.59 14.7 2.6 12.17 2.6 6.99 2.6 2.8 6.8 2.8 12s4.19 9.4 9.37 9.4c5.41 0 9-3.8 9-9.15 0-.62-.07-1.1-.18-1.15z"
                />
              </svg>
              <span>{loading ? t.signingIn : t.signInWithGoogle}</span>
            </button>

            <p className="text-xs text-[#65728A] dark:text-[#A6B2C8] leading-relaxed">
              {lang === 'ar'
                ? 'المصادقة محمية عبر Firebase Auth ويتم التحقق من صلاحية المتجر والدور على الخادم لكل طلب.'
                : 'Authentication is verified server-side with Firebase ID tokens; tenant isolation and RBAC are enforced on every API call.'}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
