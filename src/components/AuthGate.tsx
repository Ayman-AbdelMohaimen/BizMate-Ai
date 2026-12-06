import { useEffect, useState, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Sun, Moon, Globe, Lock, AlertTriangle } from 'lucide-react';
import { auth, googleAuthProvider, isFirebaseConfigured } from '../lib/firebase';
import { apiRequest, setNativeSessionToken } from '../lib/api';
import { getCopy } from '../i18n/translations';
import { BizMateMark, BrandIcon, CopilotCompanionCard } from './BrandSystem';
import type { Language, ThemeMode } from '../types/bizmate';

interface AuthGateProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onAuthenticated: () => void;
}

export function AuthGate({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onAuthenticated,
}: AuthGateProps) {
  const t = getCopy(lang);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missingEnv, setMissingEnv] = useState<string[]>([]);

  useEffect(() => {
    apiRequest<{ dbConfigured?: boolean; missingEnv?: string[] }>('/api/auth/providers', {
      skipAuth: true,
    })
      .then((res) => {
        if (res.dbConfigured === false || (res.missingEnv && res.missingEnv.length > 0)) {
          setMissingEnv(res.missingEnv || ['DATABASE_URL']);
        }
      })
      .catch(() => {});
  }, []);

  const handleNativeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        mode === 'register'
          ? { email: email.trim(), password, displayName: displayName.trim() }
          : { email: email.trim(), password };
      const res = await apiRequest<{ token: string }>(endpoint, {
        method: 'POST',
        body,
        skipAuth: true,
      });
      setNativeSessionToken(res.token);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!auth) return;
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#060714] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <BizMateMark size={32} />
          <span className="text-lg font-extrabold tracking-tight">{t.brand}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 min-h-[2.75em] px-3 py-2 text-xs font-medium rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#11162F] hover:border-violet-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'العربية' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center justify-center min-w-[2.75em] min-h-[2.75em] rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#11162F] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <section className="lg:col-span-7 space-y-6">
          <CopilotCompanionCard state="greeting" lang={lang} />

          <div className="space-y-3">
            <p className="text-xs font-semibold text-violet-600 dark:text-cyan-400">
              {t.tagline}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-balance">
              {t.signInTitle}
            </h1>
            <p className="text-base text-[#475569] dark:text-[#94A3B8] leading-relaxed max-w-2xl">
              {t.signInSubtitle}
            </p>
          </div>

          <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45] border-t border-b border-[#DCE3EE] dark:border-[#1E2B45]">
            <div className="py-3.5 flex items-start gap-3.5">
              <BrandIcon name="inventory-stock" className="w-5 h-5 mt-0.5" useAccent />
              <div>
                <h2 className="text-sm font-semibold">{t.pillar1Title}</h2>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
                  {t.pillar1Desc}
                </p>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3.5">
              <BrandIcon name="approvals-shield" className="w-5 h-5 mt-0.5" useAccent />
              <div>
                <h2 className="text-sm font-semibold">{t.pillar2Title}</h2>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
                  {t.pillar2Desc}
                </p>
              </div>
            </div>

            <div className="py-3.5 flex items-start gap-3.5">
              <BrandIcon name="multi-tenant" className="w-5 h-5 mt-0.5" useAccent />
              <div>
                <h2 className="text-sm font-semibold">{t.pillar3Title}</h2>
                <p className="text-sm text-[#475569] dark:text-[#94A3B8] mt-0.5">
                  {t.pillar3Desc}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="bm-glass-card rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex rounded-xl p-1 bg-[#F1F5F9] dark:bg-[#060714] border border-[#DCE3EE] dark:border-[#1E2B45]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 min-h-[2.75em] text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#11162F] text-[#0F172A] dark:text-white shadow-sm'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`flex-1 min-h-[2.75em] text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#11162F] text-[#0F172A] dark:text-white shadow-sm'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {lang === 'ar' ? 'إنشاء حساب' : 'Create Account'}
              </button>
            </div>

            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              {lang === 'ar'
                ? 'سيتم تهيئة مساحتي عمل معزولتين لمتاجر إلكترونيات تلقائياً عند أول تسجيل دخول.'
                : 'Two isolated electronics retailer workspaces are automatically provisioned on your first sign-in.'}
            </p>

            {missingEnv.length > 0 && (
              <div
                role="status"
                className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 space-y-1"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? 'يلزم استكمال متغيرات البيئة على السيرفر'
                      : 'Server Environment Setup Required'}
                  </span>
                </div>
                <div className="font-mono" dir="ltr">
                  Missing: {missingEnv.join(', ')}
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleNativeSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    {lang === 'ar' ? 'الاسم الكامل' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={lang === 'ar' ? 'أحمد محمود' : 'Store Owner'}
                    className="w-full min-h-[2.75em] px-3 py-2 text-sm rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F8FAFC] dark:bg-[#060714] focus:outline-none focus:border-violet-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1">
                  {lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@store.eg"
                  className="w-full min-h-[2.75em] px-3 py-2 text-sm rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F8FAFC] dark:bg-[#060714] focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[2.75em] px-3 py-2 text-sm rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F8FAFC] dark:bg-[#060714] focus:outline-none focus:border-violet-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[2.75em] py-2.5 px-4 rounded-xl bm-btn-primary font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {loading
                    ? t.signingIn
                    : mode === 'register'
                    ? lang === 'ar'
                      ? 'إنشاء حساب وبدء العمل'
                      : 'Create Account & Continue'
                    : lang === 'ar'
                    ? 'دخول إلى مساحة العمل'
                    : 'Sign In to Workspace'}
                </span>
              </button>
            </form>

            {isFirebaseConfigured && auth && (
              <>
                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-[#DCE3EE] dark:border-[#1E2B45]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white dark:bg-[#11162F] px-2 text-[#64748B]">
                      {lang === 'ar' ? 'أو' : 'or'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full min-h-[2.75em] py-2.5 px-4 rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F8FAFC] dark:bg-[#060714] font-medium text-sm transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                >
                  <span>{t.signInWithGoogle}</span>
                </button>
              </>
            )}

            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {lang === 'ar'
                ? 'المصادقة محمية بتشفير scrypt وتوقيع جلسات JWT على الخادم؛ عزل المتاجر والصلاحيات مفروض على كل طلب.'
                : 'Authentication uses server-side scrypt hashing & signed JWT verification; tenant isolation and RBAC are enforced on every API call.'}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
