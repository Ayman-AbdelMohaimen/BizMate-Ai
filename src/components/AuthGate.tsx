import { useState, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Database, Layers, Sun, Moon, Globe, Lock } from 'lucide-react';
import { auth, googleAuthProvider, isFirebaseConfigured } from '../lib/firebase';
import { apiRequest, setNativeSessionToken } from '../lib/api';
import { getCopy } from '../i18n/translations';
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
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1020] text-[#172033] dark:text-[#F3F6FC] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="7" fill="#7C3AED" />
            <path
              d="M8.5 19.5V8.5H14.2C16.4 8.5 17.8 9.6 17.8 11.4C17.8 12.6 17.1 13.5 15.9 13.8C17.4 14.1 18.4 15.1 18.4 16.6C18.4 18.5 16.9 19.5 14.5 19.5H8.5ZM11.1 12.9H13.7C14.7 12.9 15.2 12.4 15.2 11.7C15.2 10.9 14.7 10.5 13.7 10.5H11.1V12.9ZM11.1 17.5H14.1C15.2 17.5 15.8 17 15.8 16.1C15.8 15.3 15.2 14.8 14.1 14.8H11.1V17.5Z"
              fill="#F8FAFC"
            />
            <circle cx="20.5" cy="9.5" r="2" fill="#22D3EE" />
          </svg>
          <span className="text-lg font-bold tracking-tight">{t.brand}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 min-h-[2.75em] px-3 py-2 text-xs font-medium rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E] text-[#172033] dark:text-[#F3F6FC] hover:border-violet-500/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{lang === 'en' ? 'العربية' : 'English'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center justify-center min-w-[2.75em] min-h-[2.75em] rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-white dark:bg-[#111A2E] text-[#65728A] dark:text-[#A6B2C8] hover:text-[#172033] dark:hover:text-white transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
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
              <Layers className="w-5 h-5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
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
          <div className="bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl p-6 sm:p-8 space-y-5">
            <div className="flex rounded-lg p-1 bg-[#EEF2F7] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 min-h-[2.75em] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white dark:bg-[#18243A] text-[#172033] dark:text-white shadow-sm'
                    : 'text-[#65728A] dark:text-[#A6B2C8]'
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
                className={`flex-1 min-h-[2.75em] text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white dark:bg-[#18243A] text-[#172033] dark:text-white shadow-sm'
                    : 'text-[#65728A] dark:text-[#A6B2C8]'
                }`}
              >
                {lang === 'ar' ? 'إنشاء حساب' : 'Create Account'}
              </button>
            </div>

            <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">
              {lang === 'ar'
                ? 'سيتم تهيئة مساحتي عمل معزولتين لمتاجر إلكترونيات تلقائياً عند أول تسجيل دخول.'
                : 'Two isolated electronics retailer workspaces are automatically provisioned on your first sign-in.'}
            </p>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm text-red-700 dark:text-red-300"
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
                    className="w-full min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020] focus:outline-none focus:border-emerald-500"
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
                  className="w-full min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020] focus:outline-none focus:border-emerald-500"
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
                  className="w-full min-h-[2.75em] px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020] focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[2.75em] py-2.5 px-4 rounded-lg bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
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
                    <span className="bg-white dark:bg-[#111A2E] px-2 text-[#65728A]">
                      {lang === 'ar' ? 'أو' : 'or'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full min-h-[2.75em] py-2.5 px-4 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F5F7FA] dark:bg-[#0B1020] font-medium text-sm transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                >
                  <span>{t.signInWithGoogle}</span>
                </button>
              </>
            )}

            <p className="text-xs text-[#65728A] dark:text-[#A6B2C8] leading-relaxed">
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
