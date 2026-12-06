import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Language } from '../types/bizmate';

export type BrandIconName =
  | 'dashboard-grid'
  | 'kpi-sales'
  | 'analytics-bars'
  | 'business-insights'
  | 'ai-copilot'
  | 'ai-chat'
  | 'ai-agents'
  | 'agent-tasks'
  | 'crm-customers'
  | 'leads-pipeline'
  | 'lead-followups'
  | 'whatsapp-blast'
  | 'operations-bag'
  | 'products-catalog'
  | 'orders-receipt'
  | 'inventory-stock'
  | 'automation-center'
  | 'triggers-zap'
  | 'workflows-inngest'
  | 'integrations-plug'
  | 'approvals-shield'
  | 'human-approval'
  | 'audit-logs'
  | 'escalation-alert'
  | 'settings-gear'
  | 'multi-tenant'
  | 'permissions-key'
  | 'billing-plan';

const ICON_SVG: Record<BrandIconName, { accent: string; paths: string }> = {
  'dashboard-grid': {
    accent: '#22D3EE',
    paths: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  },
  'kpi-sales': {
    accent: '#10B981',
    paths: '<path d="M3 17l5.5-5.5 4 4L21 7"/><path d="M15 7h6v6"/>',
  },
  'analytics-bars': {
    accent: '#3B82F6',
    paths: '<path d="M4 20h16"/><rect x="6" y="12" width="3" height="5" rx="1"/><rect x="10.5" y="8" width="3" height="9" rx="1"/><rect x="15" y="4" width="3" height="13" rx="1"/>',
  },
  'business-insights': {
    accent: '#F59E0B',
    paths: '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
  },
  'ai-copilot': {
    accent: '#8B5CF6',
    paths: '<rect x="4" y="8" width="16" height="11" rx="4"/><path d="M12 4v4"/><circle cx="12" cy="3" r="1"/><circle cx="9" cy="13.5" r="1.2" fill="currentColor"/><circle cx="15" cy="13.5" r="1.2" fill="currentColor"/><path d="M2 13h2"/><path d="M20 13h2"/>',
  },
  'ai-chat': {
    accent: '#22D3EE',
    paths: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><path d="M9.5 12h.01"/><path d="M12.5 12h.01"/><path d="M15.5 12h.01"/>',
  },
  'ai-agents': {
    accent: '#A855F7',
    paths: '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>',
  },
  'agent-tasks': {
    accent: '#6366F1',
    paths: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 10l2 2 4-4"/><path d="M8 16h8"/>',
  },
  'crm-customers': {
    accent: '#8B5CF6',
    paths: '<circle cx="9" cy="8" r="3.5"/><path d="M3 19a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M17.5 14a4.5 4.5 0 0 1 3.5 4.5"/>',
  },
  'leads-pipeline': {
    accent: '#22D3EE',
    paths: '<path d="M3 5h18l-6.5 7.5v5.5l-5 2v-7.5L3 5z"/>',
  },
  'lead-followups': {
    accent: '#F59E0B',
    paths: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  },
  'whatsapp-blast': {
    accent: '#10B981',
    paths: '<path d="M21 11.5a9 9 0 0 1-13.2 8L3 21l1.5-4.8A9 9 0 1 1 21 11.5z"/><path d="M9.5 9.5c.3 1.8 2.2 3.7 4 4l1.3-1.1 2 1.2-.8 1.6c-1.8.4-5.2-1.8-6.8-4.2-.8-1.2-1-2.5-.5-3.2l1.6-.6 1.1 2-1.1 1.1"/>',
  },
  'operations-bag': {
    accent: '#3B82F6',
    paths: '<path d="M6 8h12l1.2 12H4.8L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  },
  'products-catalog': {
    accent: '#A855F7',
    paths: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5"/><path d="M12 12v9"/><path d="M12 12L4 7.5"/>',
  },
  'orders-receipt': {
    accent: '#22D3EE',
    paths: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/>',
  },
  'inventory-stock': {
    accent: '#10B981',
    paths: '<path d="M12 3L3 8l9 5 9-5-9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 18l9 5 9-5"/>',
  },
  'automation-center': {
    accent: '#22D3EE',
    paths: '<rect x="3" y="4" width="6" height="6" rx="1.5"/><rect x="15" y="14" width="6" height="6" rx="1.5"/><path d="M9 7h4a2 2 0 0 1 2 2v5"/><circle cx="15" cy="7" r="1.5"/>',
  },
  'triggers-zap': {
    accent: '#F59E0B',
    paths: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  },
  'workflows-inngest': {
    accent: '#8B5CF6',
    paths: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 6h7"/><path d="M7.2 8.2L10.8 15.8"/><path d="M16.8 8.2L13.2 15.8"/>',
  },
  'integrations-plug': {
    accent: '#10B981',
    paths: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M7 8h10v4a5 5 0 0 1-10 0V8z"/>',
  },
  'approvals-shield': {
    accent: '#10B981',
    paths: '<path d="M12 3l8 3.5V12c0 4.8-3.4 8.2-8 9.5-4.6-1.3-8-4.7-8-9.5V6.5L12 3z"/><path d="M9 12l2 2 4-4"/>',
  },
  'human-approval': {
    accent: '#F59E0B',
    paths: '<circle cx="10" cy="7" r="3.5"/><path d="M3 19a7 7 0 0 1 11-5.7"/><path d="M15 17l2 2 4-4"/>',
  },
  'audit-logs': {
    accent: '#3B82F6',
    paths: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
  },
  'escalation-alert': {
    accent: '#EF4444',
    paths: '<path d="M12 3L2.5 19.5h19L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="0.8" fill="currentColor"/>',
  },
  'settings-gear': {
    accent: '#94A3B8',
    paths: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  },
  'multi-tenant': {
    accent: '#6366F1',
    paths: '<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="8" width="7" height="12" rx="1.5"/><path d="M6.5 8h.01"/><path d="M6.5 12h.01"/><path d="M17.5 12h.01"/><path d="M17.5 16h.01"/>',
  },
  'permissions-key': {
    accent: '#22D3EE',
    paths: '<circle cx="8.5" cy="15.5" r="4.5"/><path d="M11.8 12.2L20 4"/><path d="M16 8l2.5 2.5"/><path d="M18.5 5.5L21 8"/>',
  },
  'billing-plan': {
    accent: '#A855F7',
    paths: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M7 15h4"/>',
  },
};

export function BrandIcon({
  name,
  className = 'w-4 h-4',
  useAccent = false,
}: {
  name: BrandIconName;
  className?: string;
  useAccent?: boolean;
}) {
  const def = ICON_SVG[name];
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={useAccent ? def.accent : 'currentColor'}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      dangerouslySetInnerHTML={{ __html: def.paths }}
    />
  );
}

export function BizMateMark({ size = 32 }: { size?: number }) {
  return (
    <img
      src="/brand/bizmate-icon-color.svg"
      alt="BizMate Copilot"
      width={size}
      height={size}
      className="shrink-0 rounded-xl"
    />
  );
}

export type CopilotState = 'greeting' | 'thinking' | 'escalation' | 'success';

const STATE_CONFIG: Record<
  CopilotState,
  {
    src: string;
    ringClass: string;
    dotClass: string;
    enLabel: string;
    arLabel: string;
    enHint: string;
    arHint: string;
  }
> = {
  greeting: {
    src: '/brand/states/01-bizmate-happy-greeting.png',
    ringClass: 'ring-[#22D3EE]/50',
    dotClass: 'bg-[#22D3EE]',
    enLabel: 'Copilot Online',
    arLabel: 'المساعد متصل',
    enHint: 'Grounded in live PostgreSQL store data',
    arHint: 'متصل ببيانات المتجر الفعلية',
  },
  thinking: {
    src: '/brand/states/02-bizmate-analyzing-thinking.png',
    ringClass: 'ring-[#8B5CF6]/60',
    dotClass: 'bg-[#8B5CF6]',
    enLabel: 'Analyzing Data',
    arLabel: 'جارٍ التحليل',
    enHint: 'Querying authorized store tools...',
    arHint: 'جارٍ الاستعلام عبر الأدوات المصرحة...',
  },
  escalation: {
    src: '/brand/states/03-bizmate-escalation-alert.png',
    ringClass: 'ring-[#F59E0B]/60',
    dotClass: 'bg-[#F59E0B]',
    enLabel: 'Human Gate Active',
    arLabel: 'بوابة موافقة بشرية',
    enHint: 'Pending approvals or delayed orders need review',
    arHint: 'توجد موافقات معلقة أو طلبات متأخرة للمراجعة',
  },
  success: {
    src: '/brand/states/04-bizmate-success-milestone.png',
    ringClass: 'ring-[#10B981]/60',
    dotClass: 'bg-[#10B981]',
    enLabel: 'Operations Healthy',
    arLabel: 'التشغيل مستقر',
    enHint: 'All approvals cleared & zero delays',
    arHint: 'لا توجد موافقات معلقة أو تأخيرات',
  },
};

export function CopilotCompanionCard({
  state,
  lang,
  compact = false,
}: {
  state: CopilotState;
  lang: Language;
  compact?: boolean;
}) {
  const cfg = STATE_CONFIG[state];
  if (compact) {
    return (
      <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#EEF2F7] dark:bg-[#0A0D1E] border border-[#DCE3EE] dark:border-[#1E2B45]">
        <img
          src={cfg.src}
          alt="BizMate Copilot"
          width={36}
          height={36}
          loading="lazy"
          className={`w-9 h-9 rounded-full object-cover ring-2 ${cfg.ringClass} shrink-0`}
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold truncate">
            <span className={`w-2 h-2 rounded-full ${cfg.dotClass} bm-pulse-dot shrink-0`} />
            <span className="truncate">{lang === 'ar' ? cfg.arLabel : cfg.enLabel}</span>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
            {lang === 'ar' ? cfg.arHint : cfg.enHint}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bm-glass-card rounded-2xl p-4 flex items-center gap-4">
      <img
        src={cfg.src}
        alt="BizMate Copilot"
        width={56}
        height={56}
        loading="lazy"
        className={`w-14 h-14 rounded-2xl object-cover ring-2 ${cfg.ringClass} shrink-0`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
          <span className={`w-2 h-2 rounded-full ${cfg.dotClass} bm-pulse-dot shrink-0`} />
          <span>{lang === 'ar' ? cfg.arLabel : cfg.enLabel}</span>
        </div>
        <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1 leading-relaxed">
          {lang === 'ar' ? cfg.arHint : cfg.enHint}
        </p>
      </div>
    </div>
  );
}

export function CopyChip({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title="Copy"
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] border border-[#DCE3EE] dark:border-[#1E2B45] bg-[#F8FAFC] dark:bg-[#0A0D1E] hover:border-violet-500/50 transition-colors cursor-pointer"
      dir="ltr"
    >
      <span>{label ?? value}</span>
      {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 opacity-60" />}
    </button>
  );
}
