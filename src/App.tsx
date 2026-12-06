import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  LayoutDashboard,
  Bot,
  Users,
  ShoppingBag,
  Package,
  BookOpen,
  ShieldCheck,
  Settings,
  Sun,
  Moon,
  Globe,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import { apiRequest, getNativeSessionToken, setNativeSessionToken } from './lib/api';
import { getCopy } from './i18n/translations';
import { AuthGate } from './components/AuthGate';
import { OverviewView } from './components/OverviewView';
import type {
  AuthUser,
  DashboardPayload,
  Language,
  NavSection,
  ThemeMode,
  WorkspaceSummary,
} from './types/bizmate';

// Green Code Pillar 4: Lazy-load non-primary views
const AIWorkspaceView = lazy(() =>
  import('./components/AIWorkspaceView').then((m) => ({ default: m.AIWorkspaceView }))
);
const LeadsView = lazy(() =>
  import('./components/LeadsView').then((m) => ({ default: m.LeadsView }))
);
const OrdersView = lazy(() =>
  import('./components/OrdersView').then((m) => ({ default: m.OrdersView }))
);
const ProductsView = lazy(() =>
  import('./components/ProductsView').then((m) => ({ default: m.ProductsView }))
);
const KnowledgeView = lazy(() =>
  import('./components/KnowledgeView').then((m) => ({ default: m.KnowledgeView }))
);
const ApprovalsView = lazy(() =>
  import('./components/ApprovalsView').then((m) => ({ default: m.ApprovalsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const NAV_ITEMS: Array<{ id: NavSection; icon: typeof LayoutDashboard }> = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'workspace', icon: Bot },
  { id: 'leads', icon: Users },
  { id: 'orders', icon: ShoppingBag },
  { id: 'products', icon: Package },
  { id: 'knowledge', icon: BookOpen },
  { id: 'approvals', icon: ShieldCheck },
  { id: 'settings', icon: Settings },
];

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('bm_lang') : null;
    return saved === 'ar' ? 'ar' : 'en';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('bm_theme') : null;
    return saved === 'light' ? 'light' : 'dark';
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [activeTenantId, setActiveTenantId] = useState<number | null>(null);
  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);

  const t = getCopy(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    window.localStorage.setItem('bm_lang', lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('bm_theme', theme);
  }, [theme]);

  const loadSession = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: AuthUser; workspaces: WorkspaceSummary[] }>(
        '/api/auth/me'
      );
      setUser(res.user);
      setWorkspaces(res.workspaces);
      if (res.user.language === 'ar' || res.user.language === 'en') {
        setLang(res.user.language);
      }
      if (res.user.theme === 'dark' || res.user.theme === 'light') {
        setTheme(res.user.theme);
      }
      setActiveTenantId((prev) =>
        prev && res.workspaces.some((w) => w.tenantId === prev)
          ? prev
          : res.workspaces[0]?.tenantId ?? null
      );
    } catch {
      setUser(null);
      setWorkspaces([]);
      setActiveTenantId(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    if (getNativeSessionToken()) {
      loadSession();
      return;
    }
    if (auth) {
      const unsub = onAuthStateChanged(auth, (fbUser) => {
        if (fbUser) {
          loadSession();
        } else {
          setUser(null);
          setAuthReady(true);
        }
      });
      return () => unsub();
    }
    setAuthReady(true);
  }, [loadSession]);

  const loadDashboard = useCallback(async () => {
    if (!activeTenantId) return;
    setDashLoading(true);
    setDashError(null);
    try {
      const res = await apiRequest<DashboardPayload>('/api/dashboard', {
        tenantId: activeTenantId,
      });
      setDashboard(res);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setDashLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    if (user && activeTenantId) {
      loadDashboard();
    }
  }, [user, activeTenantId, loadDashboard]);

  const persistPreferences = async (next: Partial<{ language: Language; theme: ThemeMode }>) => {
    if (!user) return;
    await apiRequest('/api/auth/preferences', {
      method: 'PATCH',
      body: next,
    }).catch(() => {});
  };

  const toggleLang = () => {
    const next: Language = lang === 'en' ? 'ar' : 'en';
    setLang(next);
    persistPreferences({ language: next });
  };

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    persistPreferences({ theme: next });
  };

  const handleSignOut = async () => {
    setNativeSessionToken(null);
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    setUser(null);
    setWorkspaces([]);
    setActiveTenantId(null);
    setDashboard(null);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] dark:bg-[#0B1020] text-[#172033] dark:text-[#F3F6FC] text-sm">
        {t.common.loading}
      </div>
    );
  }

  if (!user || !activeTenantId) {
    return (
      <AuthGate
        lang={lang}
        theme={theme}
        onToggleLang={toggleLang}
        onToggleTheme={toggleTheme}
        onAuthenticated={loadSession}
      />
    );
  }

  const activeWorkspace = workspaces.find((w) => w.tenantId === activeTenantId) || workspaces[0];

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1020] text-[#172033] dark:text-[#F3F6FC] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white dark:bg-[#111A2E] border-b border-[#DCE3EE] dark:border-[#1E2B45] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm">
          <span className="w-7 h-7 rounded-lg bg-[#7C3AED] text-white grid place-items-center text-xs font-extrabold">
            B
          </span>
          <span>{t.brand}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Toggle language"
            className="min-w-[2.75em] min-h-[2.75em] px-2.5 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] text-xs font-medium cursor-pointer"
          >
            {lang === 'en' ? 'عربي' : 'EN'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="min-w-[2.75em] min-h-[2.75em] grid place-items-center rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Menu"
            className="min-w-[2.75em] min-h-[2.75em] grid place-items-center rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 bg-white dark:bg-[#111A2E] border-b lg:border-b-0 lg:border-e border-[#DCE3EE] dark:border-[#1E2B45] p-4 flex flex-col justify-between gap-6`}
      >
        <div className="space-y-5">
          <div className="hidden lg:flex items-center justify-between">
            <div className="flex items-center gap-2.5 font-bold text-base">
              <span className="w-7 h-7 rounded-lg bg-[#7C3AED] text-white grid place-items-center text-xs font-extrabold">
                B
              </span>
              <span>{t.brand}</span>
            </div>
          </div>

          {/* Workspace Selector */}
          <div className="p-3 rounded-xl bg-[#EEF2F7] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45] space-y-1.5">
            <label className="block text-[11px] font-medium text-[#65728A] dark:text-[#A6B2C8]">
              {t.workspaceLabel} · {activeWorkspace?.role}
            </label>
            <select
              value={activeTenantId}
              onChange={(e) => setActiveTenantId(Number(e.target.value))}
              className="w-full min-h-[2.5em] text-xs font-semibold bg-transparent focus:outline-none cursor-pointer"
            >
              {workspaces.map((ws) => (
                <option key={ws.tenantId} value={ws.tenantId} className="bg-white dark:bg-[#111A2E]">
                  {lang === 'ar' && ws.nameAr ? ws.nameAr : ws.name}
                </option>
              ))}
            </select>
          </div>

          {/* Navigation */}
          <nav className="space-y-1" aria-label="Primary Navigation">
            {NAV_ITEMS.map(({ id, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[2.75em] px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#059669]/12 dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] font-semibold'
                      : 'text-[#65728A] dark:text-[#A6B2C8] hover:bg-[#EEF2F7] dark:hover:bg-[#18243A] hover:text-[#172033] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.nav[id]}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block space-y-2 pt-4 border-t border-[#DCE3EE] dark:border-[#1E2B45]">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="flex-1 min-h-[2.75em] px-2.5 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'العربية' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="min-w-[2.75em] min-h-[2.75em] grid place-items-center rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[2.75em] px-3 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] hover:text-red-500 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-5">
        {activeWorkspace?.isSampleData && (
          <div className="px-3.5 py-2 rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/10 text-xs text-[#0891B2] dark:text-[#22D3EE]">
            {t.sampleDataBanner}
          </div>
        )}

        <Suspense fallback={<p className="text-sm text-[#65728A]">{t.common.loading}</p>}>
          {section === 'overview' && (
            <OverviewView
              data={dashboard}
              loading={dashLoading}
              error={dashError}
              lang={lang}
              tenantId={activeTenantId}
              onRefresh={loadDashboard}
              onNavigate={setSection}
            />
          )}
          {section === 'workspace' && (
            <AIWorkspaceView tenantId={activeTenantId} lang={lang} onDataMutated={loadDashboard} />
          )}
          {section === 'leads' && (
            <LeadsView
              tenantId={activeTenantId}
              currency={activeWorkspace?.currency || 'EGP'}
              lang={lang}
              onDataMutated={loadDashboard}
            />
          )}
          {section === 'orders' && (
            <OrdersView
              tenantId={activeTenantId}
              currency={activeWorkspace?.currency || 'EGP'}
              lang={lang}
              onDataMutated={loadDashboard}
            />
          )}
          {section === 'products' && (
            <ProductsView
              tenantId={activeTenantId}
              currency={activeWorkspace?.currency || 'EGP'}
              lang={lang}
              onDataMutated={loadDashboard}
            />
          )}
          {section === 'knowledge' && <KnowledgeView tenantId={activeTenantId} lang={lang} />}
          {section === 'approvals' && (
            <ApprovalsView
              tenantId={activeTenantId}
              role={activeWorkspace?.role || 'support'}
              lang={lang}
              onDataMutated={loadDashboard}
            />
          )}
          {section === 'settings' && (
            <SettingsView
              tenantId={activeTenantId}
              lang={lang}
              workspaces={workspaces}
              onSwitchWorkspace={setActiveTenantId}
              onWorkspaceCreated={loadSession}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
}
