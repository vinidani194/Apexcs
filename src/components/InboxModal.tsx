import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import { DirectMessage } from '../types/game.ts';
import { TeamLogo } from './TeamLogo.tsx';
import { formatTeamRegionBadge } from '../lib/regions.ts';
import { Mail, Send, Search, Shield, X, ArrowLeft, Megaphone } from 'lucide-react';

export interface HumanClubSummary {
  id: string;
  name: string;
  tag: string;
  managerName: string;
  division: number;
  vrsRank: number;
  region: string;
  primaryColor: string;
  secondaryColor: string;
  emblemStyle: number;
}

interface InboxModalProps {
  open: boolean;
  initialPeerTeamId: string | null;
  myTeamId: string | null;
  isAdmin?: boolean;
  liveMessages: DirectMessage[];
  onlineTeamIds: string[];
  onSyncInbox: (messages: DirectMessage[], unreadCount: number) => void;
  onClose: () => void;
}

function formatBrtMsgTime(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export const InboxModal: React.FC<InboxModalProps> = ({
  open,
  initialPeerTeamId,
  myTeamId,
  isAdmin,
  liveMessages,
  onlineTeamIds,
  onSyncInbox,
  onClose,
}) => {
  const [humanClubs, setHumanClubs] = useState<HumanClubSummary[]>([]);
  const [selectedPeer, setSelectedPeer] = useState<string>('SYSTEM');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Admin official mail composer
  const [showAdminMail, setShowAdminMail] = useState(false);
  const [adminTarget, setAdminTarget] = useState<string>('ALL');
  const [adminSubject, setAdminSubject] = useState('');
  const [adminBody, setAdminBody] = useState('');
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const onlineSet = useMemo(() => new Set(onlineTeamIds), [onlineTeamIds]);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/messages');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao carregar caixa de mensagens.');
      setHumanClubs(data.humanClubs ?? []);
      onSyncInbox(data.messages ?? [], data.unreadMessagesCount ?? 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar mensagens.');
    } finally {
      setLoading(false);
    }
  }, [onSyncInbox]);

  useEffect(() => {
    if (!open) return;
    loadInbox();
    if (initialPeerTeamId) {
      setSelectedPeer(initialPeerTeamId);
      setMobileShowThread(true);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialPeerTeamId, loadInbox, onClose]);

  const markPeerRead = useCallback(
    async (peerId: string) => {
      if (!myTeamId) return;
      const hasUnread = liveMessages.some(
        (m) => m.recipientTeamId === myTeamId && m.senderTeamId === peerId && m.readAt === null
      );
      if (!hasUnread) return;
      try {
        const res = await authFetch('/api/messages/read', {
          method: 'POST',
          body: JSON.stringify({ peerTeamId: peerId }),
        });
        if (res.ok) {
          const data = await res.json();
          const now = Date.now();
          const updated = liveMessages.map((m) =>
            m.recipientTeamId === myTeamId && m.senderTeamId === peerId && m.readAt === null
              ? { ...m, readAt: now }
              : m
          );
          onSyncInbox(updated, data.unreadMessagesCount ?? 0);
        }
      } catch {
        // Non-blocking
      }
    },
    [liveMessages, myTeamId, onSyncInbox]
  );

  useEffect(() => {
    if (!open || !selectedPeer) return;
    markPeerRead(selectedPeer);
  }, [open, selectedPeer, liveMessages.length, markPeerRead]);

  const threadMessages = useMemo(() => {
    if (!myTeamId) return [];
    if (selectedPeer === 'SYSTEM') {
      return liveMessages
        .filter((m) => m.senderTeamId === 'SYSTEM' && m.recipientTeamId === myTeamId)
        .sort((a, b) => a.createdAt - b.createdAt);
    }
    return liveMessages
      .filter(
        (m) =>
          (m.senderTeamId === myTeamId && m.recipientTeamId === selectedPeer) ||
          (m.senderTeamId === selectedPeer && m.recipientTeamId === myTeamId)
      )
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [liveMessages, myTeamId, selectedPeer]);

  useEffect(() => {
    if (open) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, selectedPeer, threadMessages.length]);

  const unreadByPeer = useMemo(() => {
    const map: Record<string, number> = {};
    if (!myTeamId) return map;
    for (const m of liveMessages) {
      if (m.recipientTeamId === myTeamId && m.readAt === null) {
        map[m.senderTeamId] = (map[m.senderTeamId] ?? 0) + 1;
      }
    }
    return map;
  }, [liveMessages, myTeamId]);

  const lastMessageByPeer = useMemo(() => {
    const map: Record<string, DirectMessage> = {};
    if (!myTeamId) return map;
    for (const m of liveMessages) {
      const peer = m.senderTeamId === myTeamId ? m.recipientTeamId : m.senderTeamId;
      if (!map[peer] || m.createdAt > map[peer].createdAt) {
        map[peer] = m;
      }
    }
    return map;
  }, [liveMessages, myTeamId]);

  const sortedClubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = humanClubs.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.tag.toLowerCase().includes(q) ||
        c.managerName.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      const aLast = lastMessageByPeer[a.id]?.createdAt ?? 0;
      const bLast = lastMessageByPeer[b.id]?.createdAt ?? 0;
      if (aLast !== bLast) return bLast - aLast;
      const aOn = onlineSet.has(a.id) ? 1 : 0;
      const bOn = onlineSet.has(b.id) ? 1 : 0;
      if (aOn !== bOn) return bOn - aOn;
      return a.vrsRank - b.vrsRank;
    });
  }, [humanClubs, search, lastMessageByPeer, onlineSet]);

  const activeClub = useMemo(
    () => humanClubs.find((c) => c.id === selectedPeer) ?? null,
    [humanClubs, selectedPeer]
  );

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!draft.trim() || selectedPeer === 'SYSTEM' || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await authFetch('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify({
          recipientTeamId: selectedPeer,
          body: draft.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao enviar mensagem.');
      setDraft('');
      if (data.message && !liveMessages.some((m) => m.id === data.message.id)) {
        const next = [...liveMessages, data.message];
        const unread = next.reduce(
          (acc, m) => acc + (m.recipientTeamId === myTeamId && m.readAt === null ? 1 : 0),
          0
        );
        onSyncInbox(next, unread);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSending(false);
    }
  };

  const handleAdminBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFeedback(null);
    setSending(true);
    try {
      const res = await authFetch('/api/admin/messages/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          targetTeamId: adminTarget,
          subject: adminSubject.trim(),
          body: adminBody.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao enviar comunicado oficial.');
      setAdminSubject('');
      setAdminBody('');
      setAdminFeedback(`Comunicado enviado para ${data.sentCount} manager(s).`);
      loadInbox();
    } catch (err: unknown) {
      setAdminFeedback(err instanceof Error ? err.message : 'Erro no envio.');
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label="Caixa de Mensagens"
        className="relative z-10 w-full max-w-5xl h-[84vh] bg-[#0F141E] border border-slate-800 rounded-lg overflow-hidden flex flex-col"
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-[#0C1018] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-xl font-bold text-white tracking-wide truncate">
              Caixa de Mensagens
            </h2>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
            <span className="text-xs font-mono text-slate-400 hidden sm:inline tabular-nums">
              {humanClubs.length} {humanClubs.length === 1 ? 'manager real' : 'managers reais'} na liga
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAdminMail((v) => !v)}
                className="px-3 py-1.5 text-xs font-medium bg-[#151D2C] hover:bg-[#1B263B] border border-slate-700 text-amber-400 rounded flex items-center gap-1.5 cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Correio Oficial (ADM)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar caixa de mensagens"
              className="w-9 h-9 flex items-center justify-center rounded border border-slate-800 bg-[#121722] text-slate-300 hover:text-white hover:border-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Admin Official Mail Drawer Bar */}
        {isAdmin && showAdminMail && (
          <form
            onSubmit={handleAdminBroadcast}
            className="px-5 py-3.5 border-b border-slate-800 bg-[#131A28] space-y-2.5 shrink-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-amber-400">Enviar Comunicado no Correio Oficial</span>
              {adminFeedback && <span className="text-emerald-400 font-mono">{adminFeedback}</span>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={adminTarget}
                onChange={(e) => setAdminTarget(e.target.value)}
                className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-2 text-xs text-white"
              >
                <option value="ALL">Todos os Managers Reais ({humanClubs.length + 1})</option>
                {humanClubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    [{c.tag}] {c.name} ({c.managerName})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={adminSubject}
                onChange={(e) => setAdminSubject(e.target.value)}
                maxLength={120}
                placeholder="Assunto oficial..."
                className="sm:col-span-2 bg-[#0B0E14] border border-slate-700 rounded px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={adminBody}
                onChange={(e) => setAdminBody(e.target.value)}
                maxLength={800}
                placeholder="Mensagem da Diretoria ApexCS..."
                className="flex-1 bg-[#0B0E14] border border-slate-700 rounded px-3 py-2 text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={sending || !adminSubject.trim() || !adminBody.trim()}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold text-xs rounded whitespace-nowrap cursor-pointer"
              >
                Enviar
              </button>
            </div>
          </form>
        )}

        {/* 2-Column Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Left Pane: System Mail + Human Managers */}
          <div
            className={`md:col-span-4 border-r border-slate-800 flex flex-col min-h-0 bg-[#0C1018] ${
              mobileShowThread ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="p-3 border-b border-slate-800 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar manager, clube ou tag..."
                  className="w-full bg-[#0B0E14] border border-slate-800 focus:border-amber-500/60 rounded pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
              {/* Pinned Official League Mail */}
              <button
                type="button"
                onClick={() => {
                  setSelectedPeer('SYSTEM');
                  setMobileShowThread(true);
                }}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  selectedPeer === 'SYSTEM'
                    ? 'bg-amber-500/10 text-white'
                    : 'hover:bg-[#131A26] text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
                    <Shield className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      Correio Oficial da Liga
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {lastMessageByPeer['SYSTEM']?.subject ||
                        lastMessageByPeer['SYSTEM']?.body ||
                        'Convocações, contratos e avisos'}
                    </div>
                  </div>
                </div>
                {(unreadByPeer['SYSTEM'] ?? 0) > 0 && (
                  <span className="font-mono tabular-nums text-xs font-bold text-amber-400 shrink-0">
                    {unreadByPeer['SYSTEM']}
                  </span>
                )}
              </button>

              {/* Human Managers List */}
              {loading && humanClubs.length === 0 ? (
                <div className="p-4 space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-14 bg-[#121722] rounded animate-pulse" />
                  ))}
                </div>
              ) : sortedClubs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 leading-relaxed">
                  {humanClubs.length === 0
                    ? 'Ainda não há outros managers reais cadastrados neste servidor. Assim que novos jogadores fundarem seus clubes, eles aparecerão aqui para conversa direta.'
                    : 'Nenhum manager encontrado com este filtro.'}
                </div>
              ) : (
                sortedClubs.map((club) => {
                  const last = lastMessageByPeer[club.id];
                  const unread = unreadByPeer[club.id] ?? 0;
                  const isOnline = onlineSet.has(club.id);
                  const active = selectedPeer === club.id;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => {
                        setSelectedPeer(club.id);
                        setMobileShowThread(true);
                      }}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        active ? 'bg-amber-500/10 text-white' : 'hover:bg-[#131A26] text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamLogo
                          tag={club.tag}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          emblemStyle={club.emblemStyle}
                          size={34}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {club.name} <span className="font-mono text-slate-400">[{club.tag}]</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                            {last ? (
                              <span className="font-sans text-slate-300">{last.body}</span>
                            ) : (
                              <>
                                {club.managerName} · Div {club.division}
                                {isOnline && <span className="text-emerald-400"> · Online</span>}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        {isOnline && (
                          <div className="text-[10px] font-mono text-emerald-400">Online</div>
                        )}
                        {unread > 0 && (
                          <div className="font-mono tabular-nums text-xs font-bold text-amber-400">
                            {unread}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane: Active Thread */}
          <div
            className={`md:col-span-8 flex flex-col min-h-0 bg-[#0F141E] ${
              mobileShowThread ? 'flex' : 'hidden md:flex'
            }`}
          >
            {/* Thread Header */}
            <div className="px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#111724] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Voltar às conversas"
                  className="md:hidden w-9 h-9 flex items-center justify-center rounded border border-slate-800 bg-[#0B0E14] text-slate-300 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                {selectedPeer === 'SYSTEM' ? (
                  <>
                    <div className="w-9 h-9 rounded bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
                      <Shield className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        Correio Oficial da Liga
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        Diretoria ApexCS · Comunicados, convocações e contratos
                      </div>
                    </div>
                  </>
                ) : activeClub ? (
                  <>
                    <TeamLogo
                      tag={activeClub.tag}
                      primaryColor={activeClub.primaryColor}
                      secondaryColor={activeClub.secondaryColor}
                      emblemStyle={activeClub.emblemStyle}
                      size={36}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {activeClub.name} [{activeClub.tag}]
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        Manager {activeClub.managerName} · {formatTeamRegionBadge(activeClub.region)} · Div {activeClub.division} · #{activeClub.vrsRank} VRS
                        {onlineSet.has(activeClub.id) ? (
                          <span className="text-emerald-400"> · Online agora</span>
                        ) : (
                          <span> · Offline</span>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-slate-400">Selecione uma conversa</div>
                )}
              </div>
            </div>

            {error && (
              <div className="mx-4 mt-3 px-3 py-2 bg-rose-950/60 border border-rose-800 rounded text-xs text-rose-200 shrink-0">
                {error}
              </div>
            )}

            {/* Thread Messages */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {threadMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-1.5">
                  <div className="text-sm font-semibold text-white">
                    {selectedPeer === 'SYSTEM'
                      ? 'Nenhum comunicado oficial recebido ainda'
                      : `Inicie a conversa com ${activeClub?.name ?? 'este clube'}`}
                  </div>
                  <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                    {selectedPeer === 'SYSTEM'
                      ? 'Convocações para Major, RMR, Copas Regionais, contratos de leilão e promoções de divisão ficarão salvos aqui.'
                      : 'Combine treinos Scrim, negocie jogadores ou troque ideias sobre a temporada em tempo real.'}
                  </p>
                </div>
              ) : (
                threadMessages.map((msg) => {
                  const isMine = msg.senderTeamId === myTeamId;
                  const isSystem = msg.senderTeamId === 'SYSTEM';

                  if (isSystem) {
                    return (
                      <article
                        key={msg.id}
                        className="bg-[#121926] border border-slate-800 rounded-md p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="text-amber-400 font-semibold">
                            {msg.subject || 'Comunicado Oficial ApexCS'}
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            {formatBrtMsgTime(msg.createdAt)} BRT
                          </span>
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                          {msg.body}
                        </p>
                      </article>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-md px-3.5 py-2.5 border space-y-1 ${
                          isMine
                            ? 'bg-amber-500/15 border-amber-500/35 text-slate-100'
                            : 'bg-[#141C2B] border-slate-800 text-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                          <span className={isMine ? 'text-amber-300 font-semibold' : 'text-slate-300 font-semibold'}>
                            [{msg.senderTag}] {msg.senderName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatBrtMsgTime(msg.createdAt)}</span>
                        </div>
                        <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                          {msg.body}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={threadEndRef} />
            </div>

            {/* Composer */}
            {selectedPeer === 'SYSTEM' ? (
              <div className="px-5 py-3 border-t border-slate-800 bg-[#0C1018] text-xs text-slate-400 shrink-0">
                Canal oficial somente leitura. Selecione um manager real à esquerda para conversar diretamente.
              </div>
            ) : (
              <form
                onSubmit={handleSend}
                className="px-4 py-3 border-t border-slate-800 bg-[#0C1018] flex items-end gap-2.5 shrink-0"
              >
                <div className="flex-1 min-w-0">
                  <textarea
                    rows={2}
                    maxLength={600}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={`Escrever para ${activeClub?.managerName ?? 'manager'}... (Enter envia)`}
                    className="w-full resize-none bg-[#0B0E14] border border-slate-800 focus:border-amber-500/60 rounded px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
                  />
                  <div className="text-[10px] font-mono tabular-nums text-slate-500 text-right mt-0.5">
                    {draft.length}/600
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="px-4 py-2.5 min-h-[42px] bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold text-xs rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer mb-4"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
