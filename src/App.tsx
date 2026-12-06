import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Sun, Moon, Globe, LogOut, Menu, X, Command } from 'lucide-react';
import { auth } from './lib/firebase';
import { apiRequest, getNativeSessionToken, setNativeSessionToken } from './lib/api';
import { getCopy } from './i18n/translations';
import { AuthGate } from './components/AuthGate';
import { OverviewView } from './components/OverviewView';
import {
  BizMateMark,
  BrandIcon,
  CopilotCompanionCard,
  type BrandIconName,
  type CopilotState,
} from './components/BrandSystem';
import type {
  AuthUser,
  DashboardPayload,
  Language,
  NavSection,
  ThemeMode,
  WorkspaceSummary,
} from './types/bizmate';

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

const NAV_ITEMS: Array<{ id: NavSection; icon: BrandIconName }> = [
  { id: 'overview', icon: 'dashboard-grid' },
  { id: 'workspace', icon: 'ai-copilot' },
  { id: 'leads', icon: 'leads-pipeline' },
  { id: 'orders', icon: 'orders-receipt' },
  { id: 'products', icon: 'products-catalog' },
  { id: 'knowledge', icon: 'business-insights' },
  { id: 'approvals', icon: 'approvals-shield' },
  { id: 'settings', icon: 'settings-gear' },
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
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  const copilotState: CopilotState = useMemo(() => {
    if (dashLoading) return 'thinking';
    if (!dashboard) return 'greeting';
    if (dashboard.kpis.pendingApprovalsCount > 0 || dashboard.kpis.delayedOrdersCount > 0) {
      return 'escalation';
    }
    return 'success';
  }, [dashLoading, dashboard]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F8FAFC] dark:bg-[#060714] text-[#0F172A] dark:text-[#F8FAFC] text-sm">
        <BizMateMark size={44} />
        <span>{t.common.loading}</span>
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
  const pendingCount = dashboard?.kpis.pendingApprovalsCount ?? 0;

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#060714] text-[#0F172A] dark:text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 dark:bg-[#0A0D1E]/95 backdrop-blur border-b border-[#DCE3EE] dark:border-[#1E2B45] px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm">
          <BizMateMark size={28} />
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
        } lg:flex w-full lg:w-64 shrink-0 bg-white dark:bg-[#0A0D1E] border-b lg:border-b-0 lg:border-e border-[#DCE3EE] dark:border-[#1E2B45] p-4 flex-col justify-between gap-5`}
      >
        <div className="space-y-4">
          <div className="hidden lg:flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BizMateMark size={32} />
              <div>
                <div className="font-extrabold text-sm leading-tight tracking-tight">{t.brand}</div>
                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {lang === 'ar' ? 'مساعد الأعمال الذكي' : 'Business Copilot'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              title="Quick Jump (Ctrl+K)"
              className="p-1.5 rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] text-[#64748B] hover:text-[#22D3EE] transition-colors cursor-pointer"
            >
              <Command className="w-3.5 h-3.5" />
            </button>
          </div>

          <CopilotCompanionCard state={copilotState} lang={lang} compact />

          {/* Workspace Selector */}
          <div className="p-3 rounded-xl bg-[#F1F5F9] dark:bg-[#11162F] border border-[#DCE3EE] dark:border-[#1E2B45] space-y-1">
            <label className="block text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {t.workspaceLabel} · <span className="text-violet-600 dark:text-cyan-400 font-semibold">{activeWorkspace?.role}</span>
            </label>
            <select
              value={activeTenantId}
              onChange={(e) => setActiveTenantId(Number(e.target.value))}
              className="w-full min-h-[2.4em] text-xs font-semibold bg-transparent focus:outline-none cursor-pointer"
            >
              {workspaces.map((ws) => (
                <option key={ws.tenantId} value={ws.tenantId} className="bg-white dark:bg-[#11162F]">
                  {lang === 'ar' && ws.nameAr ? ws.nameAr : ws.name}
                </option>
              ))}
            </select>
          </div>

          {/* Navigation */}
          <nav className="space-y-1" aria-label="Primary Navigation">
            {NAV_ITEMS.map(({ id, icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[2.75em] px-3 py-2 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-violet-600/12 dark:bg-violet-500/18 text-violet-700 dark:text-cyan-300 font-semibold border border-violet-500/30'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#11162F] hover:text-[#0F172A] dark:hover:text-white border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <BrandIcon name={icon} className="w-4 h-4" useAccent={active} />
                    <span className="truncate">{t.nav[id]}</span>
                  </span>
                  {id === 'approvals' && pendingCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 tabular-nums">
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block space-y-2 pt-3 border-t border-[#DCE3EE] dark:border-[#1E2B45]">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="flex-1 min-h-[2.75em] px-2.5 rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:border-violet-500/40 transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'العربية' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="min-w-[2.75em] min-h-[2.75em] grid place-items-center rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] hover:border-violet-500/40 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[2.75em] px-3 rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-red-500 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-5">
        {activeWorkspace?.isSampleData && (
          <div className="px-3.5 py-2 rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/10 text-xs text-[#0891B2] dark:text-[#22D3EE] flex items-center justify-between gap-2">
            <span>{t.sampleDataBanner}</span>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#22D3EE]/30 text-[11px] font-mono cursor-pointer"
            >
              Ctrl+K
            </button>
          </div>
        )}

        <Suspense fallback={<p className="text-sm text-[#64748B]">{t.common.loading}</p>}>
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

      {/* Quick Command Jump Modal (Ctrl+K Micro-option) */}
      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
          onClick={() => setCmdOpen(false)}
        >
          <div
            className="w-full max-w-md bm-glass-card rounded-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              type="search"
              value={cmdQuery}
              onChange={(e) => setCmdQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'انتقل إلى شاشة...' : 'Jump to module...'}
              className="w-full min-h-[2.75em] px-3 py-2 text-sm rounded-xl border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F8FAFC] dark:bg-[#060714] focus:outline-none focus:border-cyan-400"
            />
            <div className="space-y-1 max-h-64 overflow-y-auto">
              {NAV_ITEMS.filter((item) =>
                t.nav[item.id].toLowerCase().includes(cmdQuery.trim().toLowerCase())
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setCmdOpen(false);
                    setCmdQuery('');
                  }}
                  className="w-full min-h-[2.75em] px-3 py-2 rounded-xl text-sm flex items-center gap-2.5 hover:bg-violet-500/15 text-start cursor-pointer"
                >
                  <BrandIcon name={item.icon} className="w-4 h-4" useAccent />
                  <span>{t.nav[item.id]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
