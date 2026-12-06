import { useEffect, useState } from 'react';
import {
  Send,
  Plus,
  UserCheck,
  Bot,
  Database,
  ShieldAlert,
  Check,
  RotateCcw,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatRelativeTime, getCopy } from '../i18n/translations';
import type {
  CitationItem,
  ConversationItem,
  Language,
  MessageItem,
} from '../types/bizmate';

interface AIWorkspaceViewProps {
  tenantId: number;
  lang: Language;
  onDataMutated: () => void;
}

const AGENT_ROLES = ['support', 'sales', 'operations', 'analyst', 'executive'] as const;

export function AIWorkspaceView({ tenantId, lang, onDataMutated }: AIWorkspaceViewProps) {
  const t = getCopy(lang);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [activeConv, setActiveConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [agentRole, setAgentRole] = useState<(typeof AGENT_ROLES)[number]>('support');
  const [supervisedMode, setSupervisedMode] = useState(false);
  const [senderMode, setSenderMode] = useState<'customer' | 'operator'>('customer');
  const [draftText, setDraftText] = useState('');
  const [editingDrafts, setEditingDrafts] = useState<Record<number, string>>({});
  const [lastMeta, setLastMeta] = useState<{
    approvalCreatedId?: number | null;
    leadCreatedId?: number | null;
    escalated?: boolean;
    tokensUsed?: number;
  } | null>(null);

  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');

  const loadConversations = async (preserveId?: number | null) => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{ conversations: ConversationItem[] }>(
        '/api/conversations',
        { tenantId }
      );
      setConversations(res.conversations);
      const targetId =
        preserveId && res.conversations.some((c) => c.id === preserveId)
          ? preserveId
          : res.conversations[0]?.id ?? null;
      setActiveConvId(targetId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load conversations');
    } finally {
      setLoadingList(false);
    }
  };

  const loadMessages = async (convId: number) => {
    try {
      const res = await apiRequest<{
        conversation: ConversationItem;
        messages: MessageItem[];
      }>(`/api/conversations/${convId}/messages`, { tenantId });
      setActiveConv(res.conversation);
      setMessages(res.messages);
      if (
        AGENT_ROLES.includes(res.conversation.assignedAgent as (typeof AGENT_ROLES)[number])
      ) {
        setAgentRole(res.conversation.assignedAgent as (typeof AGENT_ROLES)[number]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages');
    }
  };

  useEffect(() => {
    setActiveConvId(null);
    setActiveConv(null);
    setMessages([]);
    setLastMeta(null);
    loadConversations();
  }, [tenantId]);

  useEffect(() => {
    if (activeConvId) {
      loadMessages(activeConvId);
    }
  }, [activeConvId, tenantId]);

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCustomerName.trim() || (lang === 'ar' ? 'عميل جديد' : 'New Customer');
    try {
      const res = await apiRequest<{ conversation: ConversationItem }>(
        '/api/conversations',
        {
          method: 'POST',
          tenantId,
          body: { customerName: name, channel: 'web_chat', assignedAgent: agentRole },
        }
      );
      setNewCustomerName('');
      setNewThreadOpen(false);
      await loadConversations(res.conversation.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create thread');
    }
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? draftText).trim();
    if (!text || !activeConvId || sending) return;
    setSending(true);
    setError(null);
    setLastMeta(null);
    try {
      const res = await apiRequest<{
        userMessage: MessageItem;
        aiMessage: MessageItem | null;
        meta?: {
          escalated: boolean;
          approvalCreatedId: number | null;
          leadCreatedId: number | null;
          tokensUsed: number;
        };
      }>(`/api/conversations/${activeConvId}/message`, {
        method: 'POST',
        tenantId,
        body: {
          body: text,
          agentRole,
          supervisedMode,
          senderMode,
        },
      });
      setDraftText('');
      if (res.meta) setLastMeta(res.meta);
      await loadMessages(activeConvId);
      await loadConversations(activeConvId);
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleApproveDraft = async (msg: MessageItem) => {
    if (!activeConvId) return;
    try {
      const bodyOverride = editingDrafts[msg.id] ?? msg.body;
      await apiRequest(`/api/conversations/${activeConvId}/draft/${msg.id}/send`, {
        method: 'POST',
        tenantId,
        body: { body: bodyOverride },
      });
      await loadMessages(activeConvId);
      await loadConversations(activeConvId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send draft');
    }
  };

  const handleHandoff = async () => {
    if (!activeConvId) return;
    try {
      await apiRequest(`/api/conversations/${activeConvId}/escalate`, {
        method: 'POST',
        tenantId,
        body: { reason: 'Operator requested direct human takeover' },
      });
      setSenderMode('operator');
      await loadMessages(activeConvId);
      await loadConversations(activeConvId);
      onDataMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to escalate');
    }
  };

  const handleResume = async () => {
    if (!activeConvId) return;
    try {
      await apiRequest(`/api/conversations/${activeConvId}/resume`, {
        method: 'POST',
        tenantId,
      });
      setSenderMode('customer');
      await loadMessages(activeConvId);
      await loadConversations(activeConvId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resume AI');
    }
  };

  const quickPrompts =
    lang === 'ar'
      ? [
          { label: 'سؤال سعر ومخزون (دعم)', role: 'support' as const, text: 'هل عندكم Smart Watch S2 وكام سعرها والمخزون المتاح؟' },
          { label: 'استرجاع خارج السياسة (تصعيد)', role: 'support' as const, text: 'اشتريت سماعة طلب #1042 من 20 يوم وعايز أرجعها عشان فيها عيب صوت.' },
          { label: 'تسجيل فرصة مبيعات', role: 'sales' as const, text: 'مرحباً، إحنا شركة القاهرة للتصميم ومحتاجين 3 أجهزة Laptop 15 Pro الأسبوع الجاي بميزانية 66000 جنيه، رقمي 01001234567' },
          { label: 'الطلبات المتأخرة (عمليات)', role: 'operations' as const, text: 'ما هي الطلبات المتأخرة حالياً وما سبب التأخير لكل طلب؟' },
        ]
      : [
          { label: 'Price & Stock Check', role: 'support' as const, text: 'Do you have Laptop 15" Pro in stock and what is the price and Cairo delivery time?' },
          { label: 'Out-of-Policy Return (>14d)', role: 'support' as const, text: 'I bought headphones on Order #1042 twenty days ago and there is a defect. Can I get a refund?' },
          { label: 'Capture Sales Lead', role: 'sales' as const, text: 'Hi, I am Tarek from Cairo Media Lab (+20 100 555 2190). We need 4x 4K monitors next week, budget 60000 EGP.' },
          { label: 'Delayed Orders Summary', role: 'operations' as const, text: 'Which orders are currently delayed and what are the exception reasons?' },
        ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.workspaceView.title}</h1>
          <p className="text-sm text-[#65728A] dark:text-[#A6B2C8] mt-1">
            {t.workspaceView.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewThreadOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.workspaceView.newThread}</span>
        </button>
      </div>

      {newThreadOpen && (
        <form
          onSubmit={handleCreateThread}
          className="p-4 rounded-xl bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] flex flex-col sm:flex-row gap-3 items-end"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-[#65728A] dark:text-[#A6B2C8] mb-1">
              {lang === 'ar' ? 'اسم العميل أو المحادثة' : 'Customer or Conversation Name'}
            </label>
            <input
              type="text"
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: عمر شريف' : 'e.g. Omar Sherif'}
              className="w-full px-3 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45] focus:outline-none focus:border-emerald-500"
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
              onClick={() => setNewThreadOpen(false)}
              className="px-3 py-2 text-sm rounded-lg border border-[#DCE3EE] dark:border-[#1E2B45] cursor-pointer"
            >
              {t.common.cancel}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[640px]">
        {/* Thread List */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DCE3EE] dark:border-[#1E2B45] text-xs font-semibold text-[#65728A] dark:text-[#A6B2C8]">
            {lang === 'ar' ? `المحادثات (${conversations.length})` : `Conversations (${conversations.length})`}
          </div>
          <div className="divide-y divide-[#DCE3EE] dark:divide-[#1E2B45] overflow-y-auto flex-1">
            {loadingList ? (
              <div className="p-4 text-xs text-[#65728A]">{t.common.loading}</div>
            ) : conversations.length === 0 ? (
              <div className="p-5 text-sm text-[#65728A] dark:text-[#A6B2C8]">
                {t.common.noResults}
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === activeConvId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className={`w-full text-start p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/10'
                        : 'hover:bg-[#F5F7FA] dark:hover:bg-[#18243A]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{conv.customerName}</span>
                      <span className="text-[11px] font-mono tabular-nums text-[#65728A] dark:text-[#A6B2C8] shrink-0" dir="ltr">
                        {formatRelativeTime(conv.lastMessageAt, lang)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#65728A] dark:text-[#A6B2C8]">
                      <span>{conv.channel}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          conv.status === 'escalated'
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : conv.status === 'ai_draft'
                            ? 'text-[#0891B2] dark:text-[#22D3EE] font-medium'
                            : 'text-emerald-600 dark:text-emerald-400 font-medium'
                        }
                      >
                        {conv.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Conversation Canvas */}
        <section className="lg:col-span-8 xl:col-span-9 bg-white dark:bg-[#111A2E] border border-[#DCE3EE] dark:border-[#1E2B45] rounded-xl flex flex-col overflow-hidden">
          {!activeConv ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#65728A] dark:text-[#A6B2C8]">
              {lang === 'ar'
                ? 'اختر محادثة أو أنشئ محادثة جديدة لاختبار وكلاء الذكاء الاصطناعي الموثّقين.'
                : 'Select a conversation or start a new thread to test grounded AI agents.'}
            </div>
          ) : (
            <>
              {/* Thread Control Bar */}
              <div className="px-5 py-3.5 border-b border-[#DCE3EE] dark:border-[#1E2B45] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">{activeConv.customerName}</h2>
                  <p className="text-xs text-[#65728A] dark:text-[#A6B2C8]">
                    {activeConv.channel} · {activeConv.status}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Agent Selector */}
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EEF2F7] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]">
                    {AGENT_ROLES.map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setAgentRole(role)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          agentRole === role
                            ? 'bg-white dark:bg-[#18243A] text-[#172033] dark:text-white shadow-xs'
                            : 'text-[#65728A] dark:text-[#A6B2C8] hover:text-[#172033] dark:hover:text-white'
                        }`}
                      >
                        {t.workspaceView.agents[role]}
                      </button>
                    ))}
                  </div>

                  {/* Supervised Draft Toggle */}
                  <button
                    type="button"
                    onClick={() => setSupervisedMode((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                      supervisedMode
                        ? 'border-[#0891B2] dark:border-[#22D3EE] bg-[#22D3EE]/10 text-[#0891B2] dark:text-[#22D3EE]'
                        : 'border-[#DCE3EE] dark:border-[#1E2B45] text-[#65728A] dark:text-[#A6B2C8]'
                    }`}
                  >
                    {supervisedMode ? t.workspaceView.supervisedMode : t.workspaceView.directMode}
                  </button>

                  {/* Human Handoff / Resume */}
                  {activeConv.automationPaused ? (
                    <button
                      type="button"
                      onClick={handleResume}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t.workspaceView.resumeAi}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleHandoff}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 whitespace-nowrap cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>{t.workspaceView.handoffToHuman}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Escalation Banner */}
              {activeConv.automationPaused && (
                <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/30 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span className="font-medium">{t.workspaceView.automationPaused}</span>
                  {activeConv.escalationReason && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{activeConv.escalationReason}</span>
                    </>
                  )}
                </div>
              )}

              {/* Message Feed */}
              <div className="flex-1 p-5 space-y-5 overflow-y-auto max-h-[430px]">
                {messages.map((msg) => {
                  const isCustomer = msg.senderType === 'customer';
                  const isDraft = msg.senderType === 'ai_draft';
                  let citations: CitationItem[] = [];
                  try {
                    citations = JSON.parse(msg.citationsJson || '[]');
                  } catch {
                    citations = [];
                  }
                  const factLabelText =
                    t.workspaceView.factLabels[
                      msg.factLabel as keyof typeof t.workspaceView.factLabels
                    ] || msg.factLabel;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isCustomer ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-xs text-[#65728A] dark:text-[#A6B2C8] mb-1">
                        {!isCustomer && <Bot className="w-3.5 h-3.5 text-[#0891B2] dark:text-[#22D3EE]" />}
                        <span className="font-medium">{msg.senderName}</span>
                        {!isCustomer && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                msg.factLabel === 'needs_human_review'
                                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                                  : msg.factLabel === 'verified_data'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : 'text-[#0891B2] dark:text-[#22D3EE] font-medium'
                              }
                            >
                              {factLabelText}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums" dir="ltr">
                          {formatRelativeTime(msg.createdAt, lang)}
                        </span>
                      </div>

                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          isCustomer
                            ? 'bg-[#059669] dark:bg-[#10B981]/20 text-white dark:text-[#F3F6FC] border border-transparent dark:border-emerald-500/30'
                            : isDraft
                            ? 'bg-amber-500/10 border border-amber-500/40 text-[#172033] dark:text-[#F3F6FC]'
                            : 'bg-[#F5F7FA] dark:bg-[#18243A] border border-[#DCE3EE] dark:border-[#1E2B45] text-[#172033] dark:text-[#F3F6FC]'
                        }`}
                      >
                        {isDraft ? (
                          <div className="space-y-2.5">
                            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                              {t.workspaceView.draftNotice}
                            </p>
                            <textarea
                              rows={3}
                              value={editingDrafts[msg.id] ?? msg.body}
                              onChange={(e) =>
                                setEditingDrafts((prev) => ({
                                  ...prev,
                                  [msg.id]: e.target.value,
                                }))
                              }
                              className="w-full p-2.5 text-sm rounded-lg bg-white dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45]"
                            />
                            <button
                              type="button"
                              onClick={() => handleApproveDraft(msg)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#059669] text-white hover:bg-[#047857] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{t.workspaceView.approveAndSend}</span>
                            </button>
                          </div>
                        ) : (
                          msg.body
                        )}
                      </div>

                      {/* Source Citations */}
                      {citations.length > 0 && (
                        <div className="mt-2 max-w-[85%] flex flex-col gap-1 text-xs text-[#65728A] dark:text-[#A6B2C8]">
                          {citations.map((c, idx) => (
                            <div key={`${c.ref}-${idx}`} className="flex items-center gap-1.5">
                              <Database className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="font-mono text-[11px]" dir="ltr">
                                {c.source} · {c.ref}
                              </span>
                              <span aria-hidden="true">—</span>
                              <span className="truncate">{c.detail}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {sending && (
                  <p className="text-xs text-[#0891B2] dark:text-[#22D3EE] font-medium">
                    {t.workspaceView.thinking}
                  </p>
                )}
              </div>

              {/* Action Result Notice */}
              {lastMeta &&
                (lastMeta.approvalCreatedId || lastMeta.leadCreatedId || lastMeta.escalated) && (
                  <div className="px-5 py-2 border-t border-[#DCE3EE] dark:border-[#1E2B45] bg-[#EEF2F7] dark:bg-[#0B1020] text-xs flex flex-wrap gap-3 text-emerald-700 dark:text-emerald-300">
                    {lastMeta.approvalCreatedId && (
                      <span>
                        Approval Request #{lastMeta.approvalCreatedId} queued in Approvals & Audit.
                      </span>
                    )}
                    {lastMeta.leadCreatedId && (
                      <span>Lead #{lastMeta.leadCreatedId} captured in CRM Pipeline.</span>
                    )}
                    {lastMeta.escalated && <span>Conversation escalated to human operator.</span>}
                  </div>
                )}

              {error && (
                <div className="px-5 py-2 border-t border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-300">
                  {error}
                </div>
              )}

              {/* Quick Grounding Test Scenarios + Composer */}
              <div className="p-4 border-t border-[#DCE3EE] dark:border-[#1E2B45] space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {quickPrompts.map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        setAgentRole(qp.role);
                        setSenderMode('customer');
                        setDraftText(qp.text);
                      }}
                      className="px-2.5 py-1 text-xs rounded-md border border-[#DCE3EE] dark:border-[#1E2B45] hover:border-emerald-500/60 text-[#65728A] dark:text-[#A6B2C8] hover:text-[#172033] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {qp.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="inline-flex p-0.5 rounded-lg bg-[#EEF2F7] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45] shrink-0 self-start">
                    <button
                      type="button"
                      onClick={() => setSenderMode('customer')}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                        senderMode === 'customer'
                          ? 'bg-white dark:bg-[#18243A] text-[#172033] dark:text-white'
                          : 'text-[#65728A] dark:text-[#A6B2C8]'
                      }`}
                    >
                      {t.workspaceView.sendAsCustomer}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSenderMode('operator')}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                        senderMode === 'operator'
                          ? 'bg-white dark:bg-[#18243A] text-[#172033] dark:text-white'
                          : 'text-[#65728A] dark:text-[#A6B2C8]'
                      }`}
                    >
                      {t.workspaceView.sendAsOperator}
                    </button>
                  </div>

                  <div className="flex-1 flex gap-2">
                    <input
                      type="text"
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder={t.workspaceView.placeholder}
                      className="flex-1 px-3.5 py-2 text-sm rounded-lg bg-[#F5F7FA] dark:bg-[#0B1020] border border-[#DCE3EE] dark:border-[#1E2B45] focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleSend()}
                      disabled={sending || !draftText.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#059669] hover:bg-[#047857] dark:bg-[#10B981] dark:hover:bg-[#059669] text-white dark:text-[#0B1020] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4 rtl:rotate-180" />
                      <span>{t.workspaceView.send}</span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
