import React, { useEffect, useMemo, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import { NotificationCategory, TeamNotification } from '../types/game.ts';
import { Bell, CheckCheck, Trash2, X, ChevronRight } from 'lucide-react';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  liveNotifications: TeamNotification[];
  onSyncNotifications: (items: TeamNotification[], unreadCount: number) => void;
  onOpenMatch: (matchId: string) => void;
  onNavigateTab: (tab: 'home' | 'live' | 'tournaments' | 'ranking' | 'team' | 'market') => void;
  onOpenMissions: () => void;
  onOpenInbox: (peerTeamId?: string) => void;
}

const CATEGORY_LABELS: Record<'all' | NotificationCategory, string> = {
  all: 'Todos',
  match: 'Partidas',
  market: 'Mercado',
  tournament: 'Torneios',
  mission: 'Missões',
  club: 'Clube',
  message: 'Mensagens',
};

const CATEGORY_ACCENT: Record<NotificationCategory, string> = {
  match: 'text-rose-400',
  market: 'text-emerald-400',
  tournament: 'text-amber-400',
  mission: 'text-sky-400',
  club: 'text-violet-400',
  message: 'text-teal-400',
};

function formatBrtTime(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} · ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} BRT`;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  liveNotifications,
  onSyncNotifications,
  onOpenMatch,
  onNavigateTab,
  onOpenMissions,
  onOpenInbox,
}) => {
  const [filter, setFilter] = useState<'all' | NotificationCategory>('all');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await authFetch('/api/notifications');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Falha ao carregar central de avisos.');
        if (active) {
          onSyncNotifications(data.notifications ?? [], data.unreadCount ?? 0);
        }
      } catch (err: unknown) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar avisos.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, onSyncNotifications]);

  const filtered = useMemo(() => {
    if (filter === 'all') return liveNotifications;
    return liveNotifications.filter((n) => n.category === filter);
  }, [liveNotifications, filter]);

  const unreadCount = useMemo(
    () => liveNotifications.reduce((acc, n) => acc + (n.read ? 0 : 1), 0),
    [liveNotifications]
  );

  const handleMarkAllRead = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/notifications/read', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao marcar avisos.');
      onSyncNotifications(data.notifications ?? [], data.unreadCount ?? 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar avisos.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearRead = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/notifications/clear', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao limpar avisos lidos.');
      onSyncNotifications(data.notifications ?? [], data.unreadCount ?? 0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao limpar avisos.');
    } finally {
      setBusy(false);
    }
  };

  const handleClickItem = async (item: TeamNotification) => {
    if (!item.read) {
      try {
        const res = await authFetch('/api/notifications/read', {
          method: 'POST',
          body: JSON.stringify({ notificationId: item.id }),
        });
        if (res.ok) {
          const data = await res.json();
          onSyncNotifications(data.notifications ?? [], data.unreadCount ?? 0);
        }
      } catch {
        // Non-blocking
      }
    }

    onClose();
    if (item.actionMatchId) {
      onOpenMatch(item.actionMatchId);
      return;
    }
    if (item.actionOpenMissions) {
      onOpenMissions();
      return;
    }
    if (item.actionPeerTeamId) {
      onOpenInbox(item.actionPeerTeamId);
      return;
    }
    if (item.actionTab) {
      onNavigateTab(item.actionTab);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Central de Avisos"
        className="relative z-10 w-full max-w-md h-full bg-[#0F141E] border-l border-slate-800 flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="font-display text-xl font-bold text-white tracking-wide truncate">
                Central de Avisos
              </h2>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-400 mt-0.5">
              {unreadCount > 0
                ? `${unreadCount} ${unreadCount === 1 ? 'aviso não lido' : 'avisos não lidos'}`
                : 'Todos os avisos em dia'}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar central de avisos"
            className="w-10 h-10 flex items-center justify-center rounded border border-slate-800 bg-[#121722] text-slate-300 hover:text-white hover:border-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Filter Bar + Utility Actions */}
        <div className="px-4 py-3 border-b border-slate-800 space-y-2.5 bg-[#0C1018] shrink-0">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0E14] border border-slate-800 rounded">
            {(['all', 'match', 'market', 'tournament', 'mission', 'club'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === cat
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={busy || unreadCount === 0}
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Marcar todas como lidas</span>
            </button>
            <button
              type="button"
              disabled={busy || liveNotifications.every((n) => !n.read)}
              onClick={handleClearRead}
              className="inline-flex items-center gap-1.5 text-slate-400 hover:text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar lidas</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-4 mt-3 px-3 py-2 bg-rose-950/60 border border-rose-800 rounded text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
          {loading && liveNotifications.length === 0 ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-20 bg-[#121722] border border-slate-800 rounded animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <div className="text-sm font-semibold text-white">Nenhum aviso por aqui</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Quando suas partidas começarem, seus lances em leilões forem cobertos ou seu clube for convocado para Relegation, Copas Regionais, RMR ou Major, você será avisado em tempo real.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const hasAction = Boolean(
                item.actionMatchId || item.actionOpenMissions || item.actionPeerTeamId || item.actionTab
              );
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleClickItem(item)}
                  className={`w-full text-left px-5 py-4 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                    item.read
                      ? 'bg-transparent hover:bg-[#141B29]'
                      : 'bg-[#151D2C] hover:bg-[#192335]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                      <span className={`font-semibold ${CATEGORY_ACCENT[item.category]}`}>
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-400 tabular-nums">
                        {formatBrtTime(item.createdAt)}
                      </span>
                      {!item.read && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-amber-400 font-semibold">Novo</span>
                        </>
                      )}
                    </div>
                    <div className={`text-sm leading-snug ${item.read ? 'font-medium text-slate-200' : 'font-semibold text-white'}`}>
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{item.body}</p>
                  </div>
                  {hasAction && (
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
