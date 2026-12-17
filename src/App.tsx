import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  authFetch,
  loadManagerAccount,
  logOut,
  testFirestoreConnection,
} from './lib/firebase.ts';
import {
  DirectMessage,
  RealtimeServerEvent,
  Team,
  TeamDailyActivityState,
  TeamNotification,
  WorldSnapshot,
} from './types/game.ts';
import { I18nProvider, LANGUAGE_OPTIONS, useI18n } from './lib/i18n.tsx';
import { formatTeamRegionBadge } from './lib/regions.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { MatchDetailModal } from './components/MatchDetailModal.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { InboxModal } from './components/InboxModal.tsx';
import { MissionsDrawer } from './components/MissionsDrawer.tsx';
import { DilemmaModal } from './components/DilemmaModal.tsx';
import { LiveVetoModal, LiveVetoUpdatePayload } from './components/LiveVetoModal.tsx';
import { HomeView } from './components/views/HomeView.tsx';
import { LiveView } from './components/views/LiveView.tsx';
import { TournamentsView } from './components/views/TournamentsView.tsx';
import { RankingView } from './components/views/RankingView.tsx';
import { MyTeamView } from './components/views/MyTeamView.tsx';
import { MarketView } from './components/views/MarketView.tsx';
import { AdminView } from './components/views/AdminView.tsx';
import {
  Clock,
  Menu,
  X,
  Home,
  Radio,
  Trophy,
  BarChart3,
  Shield,
  ArrowLeftRight,
  SlidersHorizontal,
  Bell,
  Mail,
  Gift,
  Sparkles,
  Swords,
} from 'lucide-react';

type TabKey = 'home' | 'live' | 'tournaments' | 'ranking' | 'team' | 'market' | 'admin';

interface LiveToastItem {
  id: string;
  title: string;
  body: string;
  kind: 'notification' | 'message';
  actionMatchId?: string;
  actionLiveVetoMatchId?: string;
  actionOpenDilemma?: boolean;
  actionTab?: 'home' | 'live' | 'tournaments' | 'ranking' | 'team' | 'market';
  actionPeerTeamId?: string;
  actionOpenMissions?: boolean;
}

function MainApp() {
  const { lang, setLang, t } = useI18n();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [needsTeamCreation, setNeedsTeamCreation] = useState(false);
  const [syncNonce, setSyncNonce] = useState(0);

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [liveClockOffsetMs, setLiveClockOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());

  // Real-time Notifications, Direct Messages, Daily Missions, Dilemmas & Live Veto state
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [inboxInitialPeer, setInboxInitialPeer] = useState<string | null>(null);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [dilemmaOpen, setDilemmaOpen] = useState(false);
  const [liveVetoMatchId, setLiveVetoMatchId] = useState<string | null>(null);
  const [liveVetoPushedMap, setLiveVetoPushedMap] = useState<Record<string, LiveVetoUpdatePayload>>({});

  const [liveNotifications, setLiveNotifications] = useState<TeamNotification[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [liveMessages, setLiveMessages] = useState<DirectMessage[]>([]);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [dailyActivity, setDailyActivity] = useState<TeamDailyActivityState | null>(null);
  const [claimableMissionsCount, setClaimableMissionsCount] = useState(0);
  const [onlineTeamIds, setOnlineTeamIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<LiveToastItem[]>([]);

  const seenToastIdsRef = useRef<Set<string>>(new Set());
  const inboxOpenRef = useRef(false);
  const myTeamIdRef = useRef<string | null>(null);
  const liveVetoMatchIdRef = useRef<string | null>(null);

  useEffect(() => {
    liveVetoMatchIdRef.current = liveVetoMatchId;
  }, [liveVetoMatchId]);

  useEffect(() => {
    inboxOpenRef.current = inboxOpen;
  }, [inboxOpen]);

  const pushToast = useCallback((toast: LiveToastItem) => {
    if (seenToastIdsRef.current.has(toast.id)) return;
    seenToastIdsRef.current.add(toast.id);
    if (seenToastIdsRef.current.size > 200) {
      const oldest = Array.from(seenToastIdsRef.current).slice(0, 100);
      oldest.forEach((id) => seenToastIdsRef.current.delete(id));
    }
    setToasts((prev) => [toast, ...prev].slice(0, 3));
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== toast.id));
    }, 6000);
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);
      if (user) {
        try {
          let hasTeam = false;
          try {
            const mgr = await loadManagerAccount(user.uid);
            if (mgr) {
              // Ensure team exists in server world state (idempotent restore if server rebooted)
              await authFetch('/api/auth/register-team', {
                method: 'POST',
                body: JSON.stringify({
                  managerName: mgr.managerName,
                  teamName: mgr.teamName,
                  teamTag: mgr.teamTag,
                  primaryColor: '#F59E0B',
                  emblemStyle: 0,
                }),
              });
              hasTeam = true;
            }
          } catch {
            // Fallback to server snapshot check below
          }

          if (!hasTeam) {
            const wRes = await authFetch('/api/world');
            if (wRes.ok) {
              const wData: WorldSnapshot = await wRes.json();
              if (wData.myTeamId) {
                hasTeam = true;
              }
            }
          }

          if (hasTeam) {
            setNeedsTeamCreation(false);
            setSyncNonce((n) => n + 1);
          } else {
            setNeedsTeamCreation(true);
            setShowAuthModal(true);
          }
        } catch {
          // Handled cleanly; user can finish setup via AuthScreen if needed
        }
      } else {
        setNeedsTeamCreation(false);
        setLiveNotifications([]);
        setUnreadNotificationsCount(0);
        setLiveMessages([]);
        setUnreadMessagesCount(0);
        setDailyActivity(null);
        setClaimableMissionsCount(0);
        setSyncNonce((n) => n + 1);
      }
    });
    return unsub;
  }, []);

  const fetchWorld = useCallback(async () => {
    try {
      const res = await authFetch('/api/world');
      if (!res.ok) {
        throw new Error('Falha ao conectar ao servidor da liga.');
      }
      const data: WorldSnapshot = await res.json();
      setWorld(data);
      setLiveClockOffsetMs(data.serverTime - Date.now());
      setErrorMsg(null);
      if (typeof data.unreadNotificationsCount === 'number') {
        setUnreadNotificationsCount(data.unreadNotificationsCount);
      }
      if (typeof data.unreadMessagesCount === 'number') {
        setUnreadMessagesCount(data.unreadMessagesCount);
      }
      if (typeof data.claimableMissionsCount === 'number') {
        setClaimableMissionsCount(data.claimableMissionsCount);
      }
      if (Array.isArray(data.onlineTeamIds)) {
        setOnlineTeamIds(data.onlineTeamIds);
      }
      if (fbUser && data.myTeamId) {
        setNeedsTeamCreation(false);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro de sincronização.');
    } finally {
      setLoading(false);
    }
  }, [fbUser]);

  useEffect(() => {
    if (!authReady) return;
    fetchWorld();
    const timer = setInterval(fetchWorld, 5000);
    return () => clearInterval(timer);
  }, [authReady, fetchWorld, syncNonce]);

  useEffect(() => {
    myTeamIdRef.current = world?.myTeamId ?? null;
  }, [world?.myTeamId]);

  // Authenticated WebSocket connection for instant notifications, messages, missions & online presence
  useEffect(() => {
    if (!authReady || !fbUser || needsTeamCreation) return;

    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let attempt = 0;

    const connect = async () => {
      if (cancelled) return;
      try {
        const token = await fbUser.getIdToken();
        if (cancelled) return;

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${wsProto}//${window.location.host}/ws`);

        ws.onopen = () => {
          attempt = 0;
          ws?.send(JSON.stringify({ type: 'auth', token }));
          pingTimer = window.setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(String(event.data)) as RealtimeServerEvent;
            if (!payload || typeof payload !== 'object') return;

            if (payload.type === 'auth:ok' || payload.type === 'presence:update') {
              setOnlineTeamIds(payload.onlineTeamIds ?? []);
              return;
            }

            if (payload.type === 'notification:new') {
              const notif = payload.notification;
              setLiveNotifications((prev) =>
                prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 60)
              );
              setUnreadNotificationsCount(payload.unreadNotificationsCount);
              pushToast({
                id: notif.id,
                title: notif.title,
                body: notif.body,
                kind: 'notification',
                actionMatchId: notif.actionMatchId,
                actionTab: notif.actionTab,
                actionPeerTeamId: notif.actionPeerTeamId,
                actionOpenMissions: notif.actionOpenMissions,
              });
              return;
            }

            if (payload.type === 'message:new') {
              const msg = payload.message;
              setLiveMessages((prev) =>
                prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
              );
              setUnreadMessagesCount(payload.unreadMessagesCount);
              const isIncoming = msg.senderTeamId !== myTeamIdRef.current;
              if (isIncoming && !inboxOpenRef.current) {
                const isSystem = msg.senderTeamId === 'SYSTEM';
                pushToast({
                  id: msg.id,
                  title: isSystem
                    ? msg.subject || 'Novo comunicado oficial da Liga'
                    : `Nova mensagem de [${msg.senderTag}] ${msg.senderName}`,
                  body: msg.body.slice(0, 120),
                  kind: 'message',
                  actionPeerTeamId: msg.senderTeamId,
                });
              }
              return;
            }

            if (payload.type === 'mission:updated') {
              setDailyActivity(payload.activity);
              setClaimableMissionsCount(payload.claimableMissionsCount);
              return;
            }

            if (payload.type === 'veto:update') {
              const update: LiveVetoUpdatePayload = {
                matchId: payload.matchId,
                liveVeto: payload.liveVeto,
                vetoLog: payload.vetoLog,
                maps: payload.maps,
                status: payload.status,
              };
              setLiveVetoPushedMap((prev) => ({ ...prev, [payload.matchId]: update }));
              if (
                payload.liveVeto?.status === 'active' &&
                liveVetoMatchIdRef.current !== payload.matchId
              ) {
                const turn = payload.liveVeto.sequence[payload.liveVeto.currentStepIndex];
                if (turn && turn.teamId === myTeamIdRef.current) {
                  pushToast({
                    id: `veto_${payload.matchId}_${payload.liveVeto.currentStepIndex}`,
                    title: 'Map Veto ao Vivo — Sua Vez!',
                    body: 'Escolha ou bana um mapa na sala de Map Veto antes do timer encerrar.',
                    kind: 'notification',
                    actionLiveVetoMatchId: payload.matchId,
                  });
                }
              }
              return;
            }

            if (payload.type === 'dilemma:new') {
              pushToast({
                id: `dilemma_${payload.dilemma.id}`,
                title: `Bastidores: ${payload.dilemma.title}`,
                body: payload.dilemma.description.slice(0, 110),
                kind: 'notification',
                actionOpenDilemma: true,
              });
              fetchWorld();
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          if (pingTimer !== null) {
            window.clearInterval(pingTimer);
            pingTimer = null;
          }
          if (cancelled) return;
          const delay = Math.min(15000, 2000 * Math.pow(2, attempt));
          attempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        };

        ws.onerror = () => {
          // Close handler manages reconnect cleanly
        };
      } catch {
        if (!cancelled) {
          const delay = Math.min(15000, 3000 * Math.pow(2, attempt));
          attempt += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        }
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [authReady, fbUser, needsTeamCreation, syncNonce, pushToast]);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!navMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navMenuOpen]);

  const teamsMap = useMemo(() => {
    const map: Record<string, Team> = {};
    world?.teams.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [world]);

  const brtClockFormatted = useMemo(() => {
    const shifted = new Date(nowTick + liveClockOffsetMs - 3 * 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(shifted.getUTCDate())}/${pad(shifted.getUTCMonth() + 1)}/${shifted.getUTCFullYear()} ${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())} BRT`;
  }, [nowTick, liveClockOffsetMs]);

  const myTeam = world?.myTeamId ? teamsMap[world.myTeamId] : null;

  const handleSyncNotifications = useCallback((items: TeamNotification[], unread: number) => {
    setLiveNotifications(items);
    setUnreadNotificationsCount(unread);
  }, []);

  const handleSyncInbox = useCallback((messages: DirectMessage[], unread: number) => {
    setLiveMessages(messages);
    setUnreadMessagesCount(unread);
  }, []);

  const handleSyncActivity = useCallback((activity: TeamDailyActivityState, claimable: number) => {
    setDailyActivity(activity);
    setClaimableMissionsCount(claimable);
  }, []);

  const openInboxWithPeer = useCallback((peerTeamId?: string) => {
    setInboxInitialPeer(peerTeamId ?? null);
    setInboxOpen(true);
  }, []);

  const handleToastClick = (toast: LiveToastItem) => {
    setToasts((prev) => prev.filter((item) => item.id !== toast.id));
    if (toast.actionLiveVetoMatchId) {
      setLiveVetoMatchId(toast.actionLiveVetoMatchId);
      return;
    }
    if (toast.actionOpenDilemma) {
      setDilemmaOpen(true);
      return;
    }
    if (toast.actionMatchId) {
      setSelectedMatchId(toast.actionMatchId);
      return;
    }
    if (toast.actionOpenMissions) {
      setMissionsOpen(true);
      return;
    }
    if (toast.actionPeerTeamId) {
      openInboxWithPeer(toast.actionPeerTeamId);
      return;
    }
    if (toast.actionTab) {
      setActiveTab(toast.actionTab);
      return;
    }
    setNotificationsOpen(true);
  };

  const navItems: {
    key: TabKey;
    label: string;
    subtitle: string;
    group: 'liga' | 'clube' | 'admin';
    icon: React.ComponentType<{ className?: string }>;
    badgeText?: string;
  }[] = [
    {
      key: 'home',
      label: t('nav.home'),
      subtitle: t('nav.homeSub'),
      group: 'liga',
      icon: Home,
    },
    {
      key: 'live',
      label: `${t('nav.live')} (${world?.liveMatches.length ?? 0})`,
      subtitle: t('nav.liveSub'),
      group: 'liga',
      icon: Radio,
      badgeText: `${world?.liveMatches.length ?? 0} ${t('nav.games')}`,
    },
    {
      key: 'tournaments',
      label: t('nav.tournaments'),
      subtitle: t('nav.tournamentsSub'),
      group: 'liga',
      icon: Trophy,
    },
    {
      key: 'ranking',
      label: t('nav.ranking'),
      subtitle: t('nav.rankingSub'),
      group: 'liga',
      icon: BarChart3,
    },
    {
      key: 'team',
      label: t('nav.team'),
      subtitle: t('nav.teamSub'),
      group: 'clube',
      icon: Shield,
    },
    {
      key: 'market',
      label: t('nav.market'),
      subtitle: t('nav.marketSub'),
      group: 'clube',
      icon: ArrowLeftRight,
    },
    ...(world?.isAdmin
      ? [
          {
            key: 'admin' as const,
            label: t('nav.admin'),
            subtitle: t('nav.adminSub'),
            group: 'admin' as const,
            icon: SlidersHorizontal,
          },
        ]
      : []),
  ];

  const activeNavItem = navItems.find((item) => item.key === activeTab) ?? navItems[0];

  const handleSelectTab = (tab: TabKey) => {
    setActiveTab(tab);
    setNavMenuOpen(false);
  };

  const handlePrimaryAction = async () => {
    if (fbUser && !needsTeamCreation) {
      await logOut();
      fetchWorld();
    } else {
      setShowAuthModal(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-4/gap-8 */}
      <header className="sticky top-0 z-40 bg-[#0B0E14]/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 xl:gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            onClick={() => handleSelectTab('home')}
            className="font-display text-2xl font-bold tracking-wide text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            ApexCS
          </button>

          {/* Zone 2: 3-bar Menu button (always available on compact viewports + quick menu on desktop) + unclipped desktop nav */}
          <div className="flex items-center justify-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => setNavMenuOpen(true)}
              aria-label="Abrir menu de abas"
              aria-expanded={navMenuOpen}
              className="xl:hidden inline-flex items-center gap-2.5 px-3.5 py-2 min-h-[40px] bg-[#121722] hover:bg-[#171F2E] border border-slate-800 hover:border-amber-500/60 rounded text-sm font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{activeNavItem.label}</span>
            </button>

            <nav className="hidden xl:flex items-center gap-6">
              <button
                type="button"
                onClick={() => setNavMenuOpen(true)}
                aria-label="Abrir menu de abas"
                aria-expanded={navMenuOpen}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 bg-[#121722] hover:bg-[#171F2E] border border-slate-800 hover:border-amber-500/60 rounded text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{t('nav.menu')}</span>
              </button>
              {navItems.map((item) => {
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => handleSelectTab(item.key)}
                    className={`py-5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-amber-500 text-white'
                        : 'border-transparent text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            <button
              onClick={handlePrimaryAction}
              className="px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {fbUser
                ? needsTeamCreation
                  ? t('auth.createMyTeam')
                  : t('auth.signOut')
                : t('auth.signInGoogle')}
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Drawer opened from the 3-bar Menu button */}
      {navMenuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setNavMenuOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-label="Navegação Principal"
            className="relative z-10 w-80 max-w-[88vw] h-full bg-[#0F141E] border-r border-slate-800 flex flex-col"
          >
            <div className="px-5 h-16 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="font-display text-xl font-bold text-white">ApexCS</div>
                <div className="text-[11px] text-slate-400">
                  {myTeam
                    ? `[${myTeam.tag}] ${myTeam.name} · ${formatTeamRegionBadge(myTeam.region)} · Div ${myTeam.division}`
                    : t('nav.quickNav')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNavMenuOpen(false)}
                aria-label="Fechar menu"
                className="w-10 h-10 flex items-center justify-center rounded border border-slate-800 bg-[#121722] text-slate-300 hover:text-white hover:border-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              {[
                { id: 'liga' as const, title: t('nav.groupLeague') },
                { id: 'clube' as const, title: t('nav.groupClub') },
                ...(world?.isAdmin ? [{ id: 'admin' as const, title: t('nav.groupAdmin') }] : []),
              ].map((section) => {
                const sectionItems = navItems.filter((item) => item.group === section.id);
                if (sectionItems.length === 0) return null;
                return (
                  <div key={section.id} className="space-y-1.5">
                    <div className="px-2 text-xs font-medium text-slate-500">
                      {section.title}
                    </div>
                    <div className="space-y-1">
                      {sectionItems.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleSelectTab(item.key)}
                            className={`w-full min-h-[52px] px-3 py-2.5 rounded border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              active
                                ? 'bg-amber-500/10 border-amber-500/40 text-white'
                                : 'bg-transparent border-transparent text-slate-300 hover:bg-[#151C28] hover:text-white'
                            }`}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <Icon
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  active ? 'text-amber-400' : 'text-slate-400'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold leading-tight truncate">
                                  {item.label}
                                </div>
                                <div className="text-xs text-slate-400 leading-snug mt-0.5">
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>
                            {item.badgeText && (
                              <span className="font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap shrink-0">
                                {item.badgeText}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {myTeam && (
                <div className="space-y-1.5">
                  <div className="px-2 text-xs font-medium text-slate-500">
                    Central do Manager
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setNavMenuOpen(false);
                        setMissionsOpen(true);
                      }}
                      className="w-full min-h-[48px] px-3 py-2 rounded text-left flex items-center justify-between gap-3 text-slate-300 hover:bg-[#151C28] hover:text-white transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-semibold">
                        <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                        Missões Diárias & Check-in
                      </span>
                      {claimableMissionsCount > 0 && (
                        <span className="font-mono tabular-nums text-xs font-bold text-amber-400">
                          {claimableMissionsCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNavMenuOpen(false);
                        openInboxWithPeer();
                      }}
                      className="w-full min-h-[48px] px-3 py-2 rounded text-left flex items-center justify-between gap-3 text-slate-300 hover:bg-[#151C28] hover:text-white transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-semibold">
                        <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                        Caixa de Mensagens
                      </span>
                      {unreadMessagesCount > 0 && (
                        <span className="font-mono tabular-nums text-xs font-bold text-amber-400">
                          {unreadMessagesCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNavMenuOpen(false);
                        setNotificationsOpen(true);
                      }}
                      className="w-full min-h-[48px] px-3 py-2 rounded text-left flex items-center justify-between gap-3 text-slate-300 hover:bg-[#151C28] hover:text-white transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3 text-sm font-semibold">
                        <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                        Central de Avisos
                      </span>
                      {unreadNotificationsCount > 0 && (
                        <span className="font-mono tabular-nums text-xs font-bold text-amber-400">
                          {unreadNotificationsCount}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-800 shrink-0 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400">{t('nav.language')}</span>
                <div className="flex items-center gap-1 p-0.5 bg-[#0B0E14] border border-slate-800 rounded">
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setLang(opt.code)}
                      title={opt.nativeLabel}
                      className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                        lang === opt.code
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNavMenuOpen(false);
                  handlePrimaryAction();
                }}
                className="w-full py-2.5 px-4 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {fbUser
                  ? needsTeamCreation
                    ? t('auth.createMyTeam')
                    : t('auth.signOut')
                  : t('auth.signInGoogle')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Workspace Sub-toolbar (Brasília UTC-3 Clock, Active Club Summary, Manager Hub Actions & Language Switcher) */}
      <div className="bg-[#10151F] border-b border-slate-800/80">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-slate-200 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              {brtClockFormatted}
            </span>
            {world && (
              <>
                <span>·</span>
                <span>{t('subbar.season')} {world.seasonNumber}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {myTeam ? (
              <>
                <span className="text-slate-200 hidden lg:inline tabular-nums">
                  {formatTeamRegionBadge(myTeam.region)} [{myTeam.tag}] · Div {myTeam.division} · #{myTeam.vrsRank} VRS ·{' '}
                  <span className="text-emerald-400">${myTeam.cash.toLocaleString('pt-BR')}</span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {world?.activeVetoMatchIds && world.activeVetoMatchIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setLiveVetoMatchId(world.activeVetoMatchIds![0])}
                      className="px-2.5 py-1.5 rounded border text-[11px] font-sans font-semibold inline-flex items-center gap-1.5 bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Swords className="w-3.5 h-3.5 shrink-0" />
                      <span>Map Veto Ao Vivo</span>
                    </button>
                  )}
                  {myTeam.activeDilemma && (
                    <button
                      type="button"
                      onClick={() => setDilemmaOpen(true)}
                      className="px-2.5 py-1.5 rounded border text-[11px] font-sans font-medium inline-flex items-center gap-1.5 bg-violet-500/20 border-violet-500/50 text-violet-200 hover:bg-violet-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                      <span>Dilema (1)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMissionsOpen(true)}
                    className={`px-2.5 py-1.5 rounded border text-[11px] font-sans font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      claimableMissionsCount > 0
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 hover:bg-amber-500/25'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    <Gift className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Missões</span>
                    {claimableMissionsCount > 0 && (
                      <span className="font-mono tabular-nums font-bold text-amber-400">
                        ({claimableMissionsCount})
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openInboxWithPeer()}
                    className={`px-2.5 py-1.5 rounded border text-[11px] font-sans font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      unreadMessagesCount > 0
                        ? 'bg-sky-500/15 border-sky-500/50 text-sky-200 hover:bg-sky-500/25'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Mensagens</span>
                    {unreadMessagesCount > 0 && (
                      <span className="font-mono tabular-nums font-bold text-amber-400">
                        ({unreadMessagesCount})
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(true)}
                    className={`px-2.5 py-1.5 rounded border text-[11px] font-sans font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      unreadNotificationsCount > 0
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/25'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Avisos</span>
                    {unreadNotificationsCount > 0 && (
                      <span className="font-mono tabular-nums font-bold text-amber-400">
                        ({unreadNotificationsCount})
                      </span>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <span>{t('subbar.circuitSummary')}</span>
            )}
            <div
              className="flex items-center gap-0.5 p-0.5 bg-[#0B0E14] border border-slate-800 rounded shrink-0"
              role="group"
              aria-label={t('nav.language')}
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  title={opt.nativeLabel}
                  className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                    lang === opt.code
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-8">
        {errorMsg && (
          <div className="mb-6 bg-rose-950/60 border border-rose-800 rounded px-4 py-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {loading || !world ? (
          <div className="space-y-6">
            <div className="h-64 bg-[#121722] border border-slate-800 rounded-lg animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 bg-[#121722] border border-slate-800 rounded-lg animate-pulse" />
              ))}
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                world={world}
                teamsMap={teamsMap}
                onOpenMatch={(id) => setSelectedMatchId(id)}
                onNavigate={setActiveTab}
                onOpenAuth={() => setShowAuthModal(true)}
                onOpenMissions={() => setMissionsOpen(true)}
                claimableMissionsCount={claimableMissionsCount}
              />
            )}
            {activeTab === 'live' && (
              <LiveView
                world={world}
                teamsMap={teamsMap}
                onOpenMatch={(id) => setSelectedMatchId(id)}
              />
            )}
            {activeTab === 'tournaments' && (
              <TournamentsView
                world={world}
                teamsMap={teamsMap}
                onOpenMatch={(id) => setSelectedMatchId(id)}
                onRefresh={fetchWorld}
              />
            )}
            {activeTab === 'ranking' && (
              <RankingView
                world={world}
                onRefresh={fetchWorld}
                onOpenMatch={(id) => setSelectedMatchId(id)}
                onOpenLiveVeto={(id) => setLiveVetoMatchId(id)}
                onMessageTeam={(teamId) => openInboxWithPeer(teamId)}
              />
            )}
            {activeTab === 'team' && (
              <MyTeamView
                world={world}
                teamsMap={teamsMap}
                onRefresh={fetchWorld}
                onOpenAuth={() => setShowAuthModal(true)}
                onOpenDilemma={() => setDilemmaOpen(true)}
              />
            )}
            {activeTab === 'market' && (
              <MarketView
                world={world}
                teamsMap={teamsMap}
                onRefresh={fetchWorld}
              />
            )}
            {activeTab === 'admin' && world.isAdmin && (
              <AdminView
                world={world}
                teamsMap={teamsMap}
                onRefresh={fetchWorld}
                onOpenMatch={(id) => setSelectedMatchId(id)}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-800/80 bg-[#0B0E14] py-5">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>{t('footer.brand')}</span>
          <span>{t('footer.tz')}</span>
        </div>
      </footer>

      {/* Live Real-Time Toast Stack (Bottom Right) */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] space-y-2 pointer-events-none"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto bg-[#121926] border border-amber-500/45 rounded-md p-3.5 shadow-lg flex items-start justify-between gap-2.5"
            >
              <button
                type="button"
                onClick={() => handleToastClick(toast)}
                className="text-left min-w-0 flex-1 space-y-0.5 cursor-pointer"
              >
                <div className="text-[11px] font-mono text-amber-400 font-semibold">
                  {toast.kind === 'message' ? 'Nova Mensagem' : 'Aviso em Tempo Real'}
                </div>
                <div className="text-xs font-semibold text-white leading-snug truncate">
                  {toast.title}
                </div>
                <div className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                  {toast.body}
                </div>
              </button>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
                className="text-slate-400 hover:text-white p-1 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {showAuthModal && (
        <AuthScreen
          existingUid={needsTeamCreation && fbUser ? fbUser.uid : null}
          existingEmail={fbUser?.email ?? null}
          existingDisplayName={fbUser?.displayName ?? null}
          onNeedsTeamCreation={() => {
            setNeedsTeamCreation(true);
            setShowAuthModal(true);
          }}
          onComplete={() => {
            setShowAuthModal(false);
            setNeedsTeamCreation(false);
            fetchWorld();
          }}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {selectedMatchId && (
        <MatchDetailModal
          matchId={selectedMatchId}
          teamsMap={teamsMap}
          roundDurationMs={world?.roundDurationMs ?? 30000}
          myTeamId={world?.myTeamId ?? null}
          onOpenLiveVeto={(id) => {
            setSelectedMatchId(null);
            setLiveVetoMatchId(id);
          }}
          onClose={() => setSelectedMatchId(null)}
        />
      )}

      {liveVetoMatchId && myTeam && (
        <LiveVetoModal
          matchId={liveVetoMatchId}
          myTeamId={myTeam.id}
          teamsMap={teamsMap}
          pushedVetoUpdate={liveVetoPushedMap[liveVetoMatchId] ?? null}
          onEnterLiveMatch={(id) => {
            setLiveVetoMatchId(null);
            setSelectedMatchId(id);
          }}
          onRefreshWorld={fetchWorld}
          onClose={() => setLiveVetoMatchId(null)}
        />
      )}

      {dilemmaOpen && myTeam?.activeDilemma && (
        <DilemmaModal
          dilemma={myTeam.activeDilemma}
          teamCash={myTeam.cash}
          onResolved={fetchWorld}
          onClose={() => setDilemmaOpen(false)}
        />
      )}

      {myTeam && (
        <>
          <NotificationsDrawer
            open={notificationsOpen}
            onClose={() => setNotificationsOpen(false)}
            liveNotifications={liveNotifications}
            onSyncNotifications={handleSyncNotifications}
            onOpenMatch={(id) => setSelectedMatchId(id)}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenMissions={() => setMissionsOpen(true)}
            onOpenInbox={(peerId) => openInboxWithPeer(peerId)}
          />

          <InboxModal
            open={inboxOpen}
            initialPeerTeamId={inboxInitialPeer}
            myTeamId={myTeam.id}
            isAdmin={Boolean(world?.isAdmin)}
            liveMessages={liveMessages}
            onlineTeamIds={onlineTeamIds}
            onSyncInbox={handleSyncInbox}
            onClose={() => {
              setInboxOpen(false);
              setInboxInitialPeer(null);
            }}
          />

          <MissionsDrawer
            open={missionsOpen}
            onClose={() => setMissionsOpen(false)}
            activity={dailyActivity}
            onSyncActivity={handleSyncActivity}
            onRefreshWorld={fetchWorld}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <MainApp />
      </I18nProvider>
    </ErrorBoundary>
  );
}
