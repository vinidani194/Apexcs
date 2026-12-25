import React, { useCallback, useEffect, useState } from 'react';
import {
  AGENT_PROFILE_META,
  COACH_SPECIALTY_META,
  CoachProfile,
  PERIPHERAL_CATALOG,
  PLAYER_PERKS_CATALOG,
  Player,
  PlayerAuction,
  PlayerRole,
  Team,
  TransferOffer,
  WorldSnapshot,
} from '../../types/game.ts';
import { authFetch } from '../../lib/firebase.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { PlayerModal } from '../PlayerModal.tsx';
import { Search, Gavel, Lock, Clock, Handshake, Flame, Check, X, RefreshCw, FileSignature, GraduationCap } from 'lucide-react';

interface MarketViewProps {
  world: WorldSnapshot;
  teamsMap: Record<string, Team>;
  onRefresh: () => void;
}

function formatAuctionRemaining(endsAt: number, nowMs: number): string {
  const diff = Math.max(0, endsAt - nowMs);
  if (diff === 0) return 'Encerrado';
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MarketView: React.FC<MarketViewProps> = ({
  world,
  teamsMap,
  onRefresh,
}) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<'free' | 'listed' | 'loans' | 'precontract' | 'coaches' | 'auctions' | 'inquiries'>('free');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Player | null>(null);
  const [bidDrafts, setBidDrafts] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Club scouting & offers state
  const [scoutPlayers, setScoutPlayers] = useState<Player[]>([]);
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutSearch, setScoutSearch] = useState('');
  const [scoutRole, setScoutRole] = useState<'ALL' | PlayerRole>('ALL');
  const [scoutDiv, setScoutDiv] = useState<'ALL' | number>('ALL');
  const [counterDrafts, setCounterDrafts] = useState<Record<string, number>>({});

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadScoutPlayers = useCallback(async () => {
    setScoutLoading(true);
    try {
      const params = new URLSearchParams();
      if (scoutSearch.trim()) params.set('q', scoutSearch.trim());
      if (scoutRole !== 'ALL') params.set('role', scoutRole);
      if (scoutDiv !== 'ALL') params.set('division', String(scoutDiv));
      const res = await authFetch(`/api/market/scout?${params.toString()}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.players)) {
        setScoutPlayers(data.players);
      }
    } catch {
      // Keep previous list on transient network glitch
    } finally {
      setScoutLoading(false);
    }
  }, [scoutSearch, scoutRole, scoutDiv]);

  useEffect(() => {
    if (tab !== 'inquiries') return;
    const handle = setTimeout(() => {
      void loadScoutPlayers();
    }, 180);
    return () => clearTimeout(handle);
  }, [tab, loadScoutPlayers]);

  const auctions: PlayerAuction[] = world.auctions ?? [];
  const activeAuctionsCount = auctions.filter((a) => a.status === 'active').length;
  const loanPool: Player[] = world.loanMarket ?? [];
  const preContractPool: Player[] = world.preContractPool ?? [];
  const coachMarket: CoachProfile[] = world.coaches ?? [];
  const myOffers: TransferOffer[] = world.myTransferOffers ?? [];
  const incomingOffers = myOffers.filter((o) => world.myTeamId && o.toTeamId === world.myTeamId);
  const outgoingOffers = myOffers.filter((o) => world.myTeamId && o.fromTeamId === world.myTeamId);
  const actionableOffersCount =
    incomingOffers.filter((o) => o.status === 'pending' && o.expiresAt > nowMs).length +
    outgoingOffers.filter((o) => o.status === 'countered' && o.expiresAt > nowMs).length;

  const pool =
    tab === 'free'
      ? world.freeAgents
      : tab === 'loans'
      ? loanPool
      : tab === 'precontract'
      ? preContractPool
      : world.transferListed;
  const filtered = pool.filter((p) => {
    const matchRole = roleFilter === 'ALL' || p.role === roleFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.nickname.toLowerCase().includes(q) ||
      p.realName.toLowerCase().includes(q) ||
      p.nationality.toLowerCase().includes(q);
    return matchRole && matchSearch;
  });

  const handleBuy = async (playerId: string) => {
    setFeedback(null);
    try {
      const res = await authFetch('/api/market/buy', {
        method: 'POST',
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao contratar atleta.');
      const relNote = data.releasedPlayer
        ? ` (${data.releasedPlayer.nickname} dispensado da reserva da função ${data.player.role}.)`
        : '';
      setFeedback({ type: 'ok', text: `${data.player.nickname} contratado para o seu elenco!${relNote}` });
      setSelected(null);
      onRefresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro na negociação.';
      setFeedback({
        type: 'err',
        text: msg,
      });
      throw new Error(msg);
    }
  };

  const handleRespondOffer = async (
    offerId: string,
    action: 'accept' | 'reject' | 'counter',
    counterFee?: number
  ) => {
    setFeedback(null);
    setBusyId(offerId);
    try {
      const res = await authFetch('/api/market/offer/respond', {
        method: 'POST',
        body: JSON.stringify({ offerId, action, counterFee }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao responder proposta.');
      const off: TransferOffer = data.offer;
      if (off.status === 'accepted') {
        const relText = data.releasedPlayer
          ? ` (${data.releasedPlayer.nickname} dispensado para abrir vaga na função ${off.playerRole}.)`
          : '';
        setFeedback({
          type: 'ok',
          text: `Transferência fechada! ${off.playerNickname} negociado por $${off.offeredFee.toLocaleString('pt-BR')}.${relText}`,
        });
      } else if (off.status === 'countered') {
        setFeedback({
          type: 'ok',
          text: `Contraproposta de $${(off.counterFee ?? 0).toLocaleString('pt-BR')} enviada por ${off.playerNickname}.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Negociação por ${off.playerNickname} encerrada.`,
        });
      }
      onRefresh();
      if (tab === 'inquiries') {
        void loadScoutPlayers();
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao responder proposta.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleBid = async (auc: PlayerAuction) => {
    setFeedback(null);
    setBusyId(auc.id);
    const amount = Math.max(auc.minNextBid, bidDrafts[auc.id] ?? auc.minNextBid);
    try {
      const res = await authFetch('/api/market/auction/bid', {
        method: 'POST',
        body: JSON.stringify({ auctionId: auc.id, amount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao enviar lance.');
      setFeedback({
        type: 'ok',
        text: `Lance de $${amount.toLocaleString('pt-BR')} registrado por ${auc.player.nickname}!`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro no leilão.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleBorrowLoan = async (playerId: string) => {
    setFeedback(null);
    setBusyId(playerId);
    try {
      const res = await authFetch('/api/market/loan/borrow', {
        method: 'POST',
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao contratar por empréstimo.');
      setFeedback({
        type: 'ok',
        text: `${data.player.nickname} chegou por empréstimo até o fim da temporada!`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro no empréstimo.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleHireStandIn = async () => {
    setFeedback(null);
    setBusyId('standin');
    try {
      const res = await authFetch('/api/market/standin/hire', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao contratar Stand-in.');
      setFeedback({
        type: 'ok',
        text: `Stand-in ${data.player.nickname} (${data.player.role} · ${data.player.overall} OVR) entrou no time titular por 24h!`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao contratar Stand-in.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSignPreContract = async (playerId: string) => {
    setFeedback(null);
    setBusyId(`pre_${playerId}`);
    try {
      const res = await authFetch('/api/market/pre-contract', {
        method: 'POST',
        body: JSON.stringify({ playerId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao assinar pré-contrato.');
      setFeedback({
        type: 'ok',
        text: `Pré-contrato assinado com ${data.player.nickname}! Luvas pagas ($${Number(data.signingBonus).toLocaleString('pt-BR')}) — chegará de graça na virada da temporada.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro no pré-contrato.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleHireCoach = async (coachId: string) => {
    setFeedback(null);
    setBusyId(`coach_${coachId}`);
    try {
      const res = await authFetch('/api/coaches/hire', {
        method: 'POST',
        body: JSON.stringify({ coachId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao contratar técnico.');
      setFeedback({
        type: 'ok',
        text: `Técnico "${data.coach.name}" (${data.coach.rating} OVR · ${data.coach.specialty}) contratado! Investimento: $${Number(data.cost).toLocaleString('pt-BR')}.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro na contratação do técnico.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const myNeedsStandIn = Boolean(
    world.myTeamId &&
      !world.myPlayers.some((p) => p.isStandIn) &&
      world.myPlayers.some(
        (p) => p.isStarter && ((p.injury && p.injury.recoveryAt > nowMs) || p.fatigue >= 65)
      )
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">
            {t('mkt.title')}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {t('mkt.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
          <button
            onClick={() => setTab('free')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'free'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('mkt.tabFree')} ({world.freeAgents.length})
          </button>
          <button
            onClick={() => setTab('listed')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'listed'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('mkt.tabListed')} ({world.transferListed.length})
          </button>
          <button
            onClick={() => setTab('loans')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'loans'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Empréstimos ({loanPool.length})
          </button>
          <button
            onClick={() => setTab('precontract')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              tab === 'precontract'
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileSignature className="w-3.5 h-3.5" />
            Pré-Contratos ({preContractPool.length})
          </button>
          <button
            onClick={() => setTab('coaches')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              tab === 'coaches'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Técnicos ({coachMarket.filter((c) => !c.teamId).length} livres)
          </button>
          <button
            onClick={() => setTab('auctions')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              tab === 'auctions'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Gavel className="w-3.5 h-3.5" />
            {t('mkt.tabAuctions')} ({activeAuctionsCount})
          </button>
          <button
            onClick={() => setTab('inquiries')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              tab === 'inquiries'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Handshake className="w-3.5 h-3.5" />
            Sondagens & Propostas
            {actionableOffersCount > 0 && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-mono font-bold rounded tabular-nums ${
                  tab === 'inquiries' ? 'bg-slate-950 text-amber-400' : 'bg-rose-600 text-white'
                }`}
              >
                {actionableOffersCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {myNeedsStandIn && (
        <div className="bg-rose-950/40 border border-rose-500/50 rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-rose-200">
            <strong className="text-white">Emergência no Elenco:</strong> você tem um titular lesionado ou exausto (fadiga ≥ 65%). Contrate um{' '}
            <strong className="text-amber-300">Stand-in Temporário (24h)</strong> — permitido mesmo durante Roster Lock!
          </div>
          <button
            type="button"
            disabled={busyId === 'standin'}
            onClick={handleHireStandIn}
            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer"
          >
            {busyId === 'standin' ? 'Inscrevendo...' : 'Contratar Stand-in 24h'}
          </button>
        </div>
      )}

      {world.rosterLockActive && (
        <div className="bg-amber-950/50 border border-amber-600/50 rounded px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{world.rosterLockReason}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`text-xs px-4 py-2.5 rounded border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
              : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'coaches' ? (
        <div className="space-y-4">
          <div className="bg-[#121722] border border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
            <span>
              <strong className="text-white">Mercado de Head Coaches:</strong> técnicos com especialidades táticas (CT, TR, Anti-Strat, Motivador, Desenvolvimento) aplicam bônus reais em cada round oficial. Você pode contratar agentes livres ou pagar a multa de um técnico empregado.
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar técnico ou especialidade..."
              className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                    <th className="py-2.5 px-4">Técnico</th>
                    <th className="py-2.5 px-3">Especialidade</th>
                    <th className="py-2.5 px-3">Clube Atual</th>
                    <th className="py-2.5 px-2 text-right">OVR</th>
                    <th className="py-2.5 px-2 text-right">TÁT</th>
                    <th className="py-2.5 px-2 text-right">MOT</th>
                    <th className="py-2.5 px-2 text-right">SCO</th>
                    <th className="py-2.5 px-3 text-right">Salário/T</th>
                    <th className="py-2.5 px-4 text-right">Custo / Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                  {coachMarket
                    .filter((c) => {
                      const q = search.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        c.name.toLowerCase().includes(q) ||
                        c.specialty.toLowerCase().includes(q) ||
                        c.nationality.toLowerCase().includes(q)
                      );
                    })
                    .sort((a, b) => Number(!b.teamId) - Number(!a.teamId) || b.rating - a.rating)
                    .slice(0, 60)
                    .map((coach) => {
                      const curTeam = coach.teamId ? teamsMap[coach.teamId] : null;
                      const isMine = Boolean(world.myTeamId && coach.teamId === world.myTeamId);
                      const cost = coach.teamId ? coach.buyoutFee : Math.round(coach.salary * 1.2);
                      const specMeta = COACH_SPECIALTY_META[coach.specialty];
                      return (
                        <tr key={coach.id} className="hover:bg-slate-800/20">
                          <td className="py-2.5 px-4 font-sans">
                            <div className="font-semibold text-white">
                              {coach.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {coach.nationality} · {coach.age}a · {coach.titlesWon} títulos
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-amber-300 font-semibold">{coach.specialty}</div>
                            <div className="text-[10px] text-slate-500 font-sans truncate max-w-[200px]">
                              {specMeta?.effectSummary}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-sans text-slate-300">
                            {curTeam ? (
                              <span>
                                [{curTeam.tag}] {curTeam.name}
                              </span>
                            ) : (
                              <span className="text-emerald-400 font-mono font-semibold">Agente Livre</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-bold text-amber-400 tabular-nums">{coach.rating}</td>
                          <td className="py-2.5 px-2 text-right text-slate-300 tabular-nums">{coach.tacticalSkill}</td>
                          <td className="py-2.5 px-2 text-right text-slate-300 tabular-nums">{coach.motivationSkill}</td>
                          <td className="py-2.5 px-2 text-right text-slate-300 tabular-nums">{coach.scoutingSkill}</td>
                          <td className="py-2.5 px-3 text-right text-slate-400 tabular-nums">
                            ${coach.salary.toLocaleString('pt-BR')}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            {isMine ? (
                              <span className="text-emerald-400 font-semibold">SEU TÉCNICO</span>
                            ) : world.myTeamId ? (
                              <button
                                type="button"
                                disabled={busyId === `coach_${coach.id}`}
                                onClick={() => handleHireCoach(coach.id)}
                                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-[11px] font-semibold rounded whitespace-nowrap cursor-pointer"
                              >
                                {busyId === `coach_${coach.id}`
                                  ? '...'
                                  : coach.teamId
                                  ? `Multa $${cost.toLocaleString('pt-BR')}`
                                  : `Contratar $${cost.toLocaleString('pt-BR')}`}
                              </button>
                            ) : (
                              <span className="text-slate-500">${cost.toLocaleString('pt-BR')}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'auctions' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {auctions.map((auc) => {
              const p = auc.player;
              const isClosed = auc.status === 'closed' || nowMs >= auc.endsAt;
              const isMyLead = Boolean(world.myTeamId && auc.highestBidderTeamId === world.myTeamId);
              const gearScore = p.gear
                ? [p.gear.mouseId, p.gear.keyboardId, p.gear.headsetId, p.gear.monitorId].filter(
                    (id) => (PERIPHERAL_CATALOG.find((s) => s.id === id)?.tier ?? 0) >= 1
                  ).length
                : 0;
              const draftVal = Math.max(auc.minNextBid, bidDrafts[auc.id] ?? auc.minNextBid);
              const isSuperstarAuction = p.overall >= 88 || auc.currentBid >= 1_000_000;
              const bidStep = auc.currentBid >= 500_000 ? 50_000 : 10_000;
              const perkLabels = (p.perks ?? [])
                .map((id) => PLAYER_PERKS_CATALOG[id]?.name)
                .filter(Boolean);

              return (
                <div
                  key={auc.id}
                  className={`bg-[#121722] border rounded-lg p-5 flex flex-col justify-between space-y-4 ${
                    isClosed
                      ? 'border-slate-800/70 opacity-75'
                      : isMyLead
                      ? 'border-emerald-500/60'
                      : isSuperstarAuction
                      ? 'border-amber-500/60'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span
                        className={`flex items-center gap-1 font-semibold ${
                          isClosed ? 'text-slate-500' : 'text-rose-400'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {isClosed ? 'ENCERRADO' : formatAuctionRemaining(auc.endsAt, nowMs)}
                      </span>
                      <span className={isSuperstarAuction ? 'text-amber-400 font-semibold tabular-nums' : 'text-slate-400 tabular-nums'}>
                        {isSuperstarAuction ? `MILIONÁRIO · ${auc.bidCount} lances` : `${auc.bidCount} lances`}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <button
                          onClick={() => setSelected(p)}
                          className="text-xl font-display font-bold text-white hover:text-amber-400 transition-colors cursor-pointer text-left"
                        >
                          {p.nickname}
                          {p.isWonderkid && (
                            <span className="ml-2 text-xs font-mono text-emerald-400 font-semibold">
                              · JOIA 5★
                            </span>
                          )}
                        </button>
                        <div className="text-xs font-mono text-slate-400">
                          {p.role} · {p.age} anos · {p.nationality} · {p.potential}★
                          {p.personality ? ` · ${p.personality}` : ''}
                        </div>
                        {perkLabels.length > 0 && (
                          <div className="text-[11px] font-mono text-amber-400/95 mt-0.5">
                            Perks: {perkLabels.join(' · ')}
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono">
                        <div className="text-2xl font-bold text-amber-400 tabular-nums">
                          {p.overall}
                        </div>
                        <div className="text-[10px] text-slate-500">OVR</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-[#0B0E14] border border-slate-800 rounded p-2.5 text-center font-mono text-[11px] tabular-nums">
                      <div>
                        <span className="text-slate-500 block">MIRA</span>
                        <span className="text-white font-semibold">{p.attributes.aim}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">REFL</span>
                        <span className="text-white font-semibold">{p.attributes.reflex}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">CLUTCH</span>
                        <span className="text-white font-semibold">{p.attributes.clutch}</span>
                      </div>
                    </div>

                    <div className="text-xs font-mono flex items-center justify-between text-slate-400">
                      <span>Salário: ${p.salary.toLocaleString('pt-BR')}/camp</span>
                      <span>{gearScore} periféricos Pro</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800 space-y-3">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <div>
                        <div className="text-[10px] text-slate-500">LANCE ATUAL</div>
                        <div className="text-lg font-bold text-emerald-400 tabular-nums">
                          ${auc.currentBid.toLocaleString('pt-BR')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-slate-500">MAIOR LANCE</div>
                        <div
                          className={`font-semibold ${
                            isMyLead ? 'text-emerald-400' : 'text-slate-200'
                          }`}
                        >
                          {auc.highestBidderTag
                            ? isMyLead
                              ? `[${auc.highestBidderTag}] (Seu Clube)`
                              : `[${auc.highestBidderTag}]`
                            : 'Sem lances'}
                        </div>
                      </div>
                    </div>

                    {!isClosed && world.myTeamId && (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={auc.minNextBid}
                          step={bidStep}
                          value={draftVal}
                          onChange={(e) =>
                            setBidDrafts((prev) => ({
                              ...prev,
                              [auc.id]: Number(e.target.value),
                            }))
                          }
                          className="w-32 bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-white tabular-nums"
                        />
                        <button
                          disabled={busyId !== null || isMyLead || Boolean(world.rosterLockActive)}
                          onClick={() => handleBid(auc)}
                          className="flex-1 py-1.5 px-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {isMyLead
                            ? 'Liderando'
                            : `Dar Lance (Mín $${auc.minNextBid.toLocaleString('pt-BR')})`}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === 'inquiries' ? (
        <div className="space-y-6">
          {/* Propostas Recebidas & Enviadas */}
          {world.myTeamId && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {/* Recebidas */}
              <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0F141D] flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Propostas Recebidas ({incomingOffers.length})
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Clubes interessados no seu elenco
                  </span>
                </div>
                <div className="divide-y divide-slate-800/70">
                  {incomingOffers.length === 0 ? (
                    <div className="p-5 text-xs text-slate-500">
                      Nenhuma proposta recebida no momento. Clubes rivais podem sondar atletas do seu elenco durante o mercado.
                    </div>
                  ) : (
                    incomingOffers.slice(0, 12).map((off) => {
                      const isExpired = off.expiresAt <= nowMs && (off.status === 'pending' || off.status === 'countered');
                      const effectiveStatus = isExpired ? 'expired' : off.status;
                      const defaultCounter = Math.min(
                        off.buyoutClause,
                        Math.max(off.offeredFee + 15000, Math.round((off.offeredFee * 1.15) / 1000) * 1000)
                      );
                      const counterVal = counterDrafts[off.id] ?? defaultCounter;

                      return (
                        <div key={off.id} className="p-4 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="font-semibold text-white">
                                [{off.fromTeamTag}] {off.fromTeamName} →{' '}
                                <span className="text-amber-400">{off.playerNickname}</span>
                              </div>
                              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                                {off.playerRole} · {off.playerOverall} OVR · Agente {off.agentName} ({off.agentVerdict})
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-mono font-semibold uppercase whitespace-nowrap shrink-0 ${
                                effectiveStatus === 'pending'
                                  ? 'text-amber-400'
                                  : effectiveStatus === 'accepted'
                                  ? 'text-emerald-400'
                                  : effectiveStatus === 'countered'
                                  ? 'text-sky-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {effectiveStatus === 'pending'
                                ? 'Pendente'
                                : effectiveStatus === 'countered'
                                ? 'Contraproposta'
                                : effectiveStatus === 'accepted'
                                ? 'Aceita'
                                : effectiveStatus === 'rejected'
                                ? 'Recusada'
                                : 'Expirada'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 font-mono tabular-nums">
                            <div>
                              <span className="text-slate-500">Oferta: </span>
                              <span className="text-emerald-400 font-bold">
                                ${off.offeredFee.toLocaleString('pt-BR')}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">Multa: </span>
                              <span className="text-slate-300">
                                ${off.buyoutClause.toLocaleString('pt-BR')}
                              </span>
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-400 italic">
                            &ldquo;{off.agentNote}&rdquo;
                          </p>

                          {effectiveStatus === 'pending' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={busyId === off.id}
                                onClick={() => handleRespondOffer(off.id, 'accept')}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-semibold rounded flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Aceitar
                              </button>
                              <input
                                type="number"
                                min={off.offeredFee + 5000}
                                max={off.buyoutClause}
                                step={5000}
                                value={counterVal}
                                onChange={(e) =>
                                  setCounterDrafts((prev) => ({
                                    ...prev,
                                    [off.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-28 bg-[#0B0E14] border border-slate-700 rounded px-2 py-1.5 text-xs font-mono text-white tabular-nums"
                              />
                              <button
                                type="button"
                                disabled={busyId === off.id}
                                onClick={() => handleRespondOffer(off.id, 'counter', counterVal)}
                                className="px-3 py-1.5 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 disabled:opacity-45 border border-slate-700 text-slate-100 font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Contraproposta
                              </button>
                              <button
                                type="button"
                                disabled={busyId === off.id}
                                onClick={() => handleRespondOffer(off.id, 'reject')}
                                className="px-2.5 py-1.5 bg-rose-950/60 hover:bg-rose-900/70 disabled:opacity-45 border border-rose-800/70 text-rose-200 font-semibold rounded flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                Recusar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Enviadas */}
              <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0F141D] flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Propostas Enviadas ({outgoingOffers.length})
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Negociações do seu clube
                  </span>
                </div>
                <div className="divide-y divide-slate-800/70">
                  {outgoingOffers.length === 0 ? (
                    <div className="p-5 text-xs text-slate-500">
                      Você ainda não enviou propostas diretas. Use o Radar de Sondagem abaixo ou clique em atletas no Ranking para sondar agentes.
                    </div>
                  ) : (
                    outgoingOffers.slice(0, 12).map((off) => {
                      const isExpired = off.expiresAt <= nowMs && (off.status === 'pending' || off.status === 'countered');
                      const effectiveStatus = isExpired ? 'expired' : off.status;

                      return (
                        <div key={off.id} className="p-4 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="font-semibold text-white flex items-center gap-1.5">
                                <span>
                                  {off.playerNickname} ({off.playerRole} · {off.playerOverall} OVR)
                                </span>
                                {off.isBiddingWar && (
                                  <span className="text-[10px] font-mono text-amber-400 flex items-center gap-0.5">
                                    <Flame className="w-3 h-3" />
                                    LEILÃO
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                                Clube: [{off.toTeamTag}] {off.toTeamName} · Agente {off.agentName} ({off.agentVerdict})
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-mono font-semibold uppercase whitespace-nowrap shrink-0 ${
                                effectiveStatus === 'countered'
                                  ? 'text-amber-400'
                                  : effectiveStatus === 'accepted'
                                  ? 'text-emerald-400'
                                  : effectiveStatus === 'pending'
                                  ? 'text-sky-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {effectiveStatus === 'countered'
                                ? 'Contraproposta'
                                : effectiveStatus === 'accepted'
                                ? 'Fechada'
                                : effectiveStatus === 'pending'
                                ? 'Aguardando'
                                : effectiveStatus === 'rejected'
                                ? 'Recusada'
                                : 'Expirada'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 font-mono tabular-nums">
                            <div>
                              <span className="text-slate-500">Sua Oferta: </span>
                              <span className="text-white">${off.offeredFee.toLocaleString('pt-BR')}</span>
                              <span className="text-slate-500"> (+${off.agentCommission.toLocaleString('pt-BR')} ag.)</span>
                            </div>
                            {off.counterFee && effectiveStatus === 'countered' && (
                              <div>
                                <span className="text-amber-400 font-bold">
                                  Pedida: ${off.counterFee.toLocaleString('pt-BR')}
                                </span>
                              </div>
                            )}
                          </div>

                          {effectiveStatus === 'countered' && off.counterFee && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={busyId === off.id}
                                onClick={() => handleRespondOffer(off.id, 'accept')}
                                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-semibold rounded flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Aceitar Contraproposta (${off.counterFee.toLocaleString('pt-BR')})
                              </button>
                              <button
                                type="button"
                                disabled={busyId === off.id}
                                onClick={() => handleRespondOffer(off.id, 'reject')}
                                className="px-3 py-1.5 bg-rose-950/60 hover:bg-rose-900/70 disabled:opacity-45 border border-rose-800/70 text-rose-200 font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Radar de Sondagem de Clubes */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Radar de Sondagem — Atletas com Contrato em Clubes Rivais
                </h2>
                <p className="text-xs text-slate-400">
                  Clique em qualquer jogador para consultar o agente, avaliar a multa rescisória e enviar proposta oficial.
                </p>
              </div>
              <button
                type="button"
                disabled={scoutLoading}
                onClick={() => void loadScoutPlayers()}
                className="px-3 py-1.5 bg-[#121722] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scoutLoading ? 'animate-spin' : ''}`} />
                Atualizar Radar
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={scoutSearch}
                    onChange={(e) => setScoutSearch(e.target.value)}
                    placeholder="Buscar nickname, nome ou clube..."
                    className="bg-[#121722] border border-slate-800 rounded pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500 w-64"
                  />
                </div>
                <select
                  value={scoutDiv}
                  onChange={(e) =>
                    setScoutDiv(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
                  }
                  className="bg-[#121722] border border-slate-800 rounded px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="ALL">Todas Divisões</option>
                  <option value={1}>Divisão 1</option>
                  <option value={2}>Divisão 2</option>
                  <option value={3}>Divisão 3</option>
                  <option value={4}>Divisão 4</option>
                  <option value={5}>Divisão 5</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
                {(['ALL', 'IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setScoutRole(r)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      scoutRole === r
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {r === 'ALL' ? t('mkt.allRoles') : r}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                      <th className="py-3 px-4">Jogador</th>
                      <th className="py-3 px-3">Função</th>
                      <th className="py-3 px-3">Clube</th>
                      <th className="py-3 px-3">Agente</th>
                      <th className="py-3 px-3 text-right">Idade</th>
                      <th className="py-3 px-3 text-right">OVR</th>
                      <th className="py-3 px-3 text-right">Multa Rescisória</th>
                      <th className="py-3 px-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                    {scoutLoading && scoutPlayers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500 font-sans">
                          Buscando relatórios de scouting...
                        </td>
                      </tr>
                    ) : scoutPlayers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500 font-sans">
                          Nenhum atleta encontrado com os filtros atuais.
                        </td>
                      </tr>
                    ) : (
                      scoutPlayers.map((p) => {
                        const club = p.teamId ? teamsMap[p.teamId] : null;
                        const buyout = p.buyoutClause ?? Math.round(p.marketValue * 2.2);
                        const isShielded = Boolean(
                          p.teamId && p.protectedTeamId && p.protectedTeamId === p.teamId
                        );
                        const shieldLabel =
                          p.acquisitionSource === 'auction'
                            ? 'LEILÃO'
                            : p.acquisitionSource === 'transfer'
                            ? 'COMPRA'
                            : 'FA';
                        return (
                          <tr
                            key={p.id}
                            onClick={() => setSelected(p)}
                            className="cursor-pointer hover:bg-slate-800/30 transition-colors"
                          >
                            <td className="py-2.5 px-4 font-sans">
                              <div className="font-semibold text-white">
                                {p.nickname}
                                {isShielded && (
                                  <span
                                    title="Contratado via Leilão, Agente Livre ou Compra de outro clube — não pode ser comprado novamente por outro time."
                                    className="ml-2 text-[11px] font-mono font-semibold text-cyan-400"
                                  >
                                    · BLINDADO ({shieldLabel})
                                  </span>
                                )}
                                {p.isWonderkid && (
                                  <span className="ml-2 text-[11px] font-mono font-semibold text-emerald-400">
                                    · JOIA 5★
                                  </span>
                                )}
                                {!p.isStarter && (
                                  <span className="ml-2 text-[11px] font-mono text-slate-400">
                                    · Reserva
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {p.realName} · {p.nationality}
                                {p.personality ? ` · ${p.personality}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-300">{p.role}</td>
                            <td className="py-2.5 px-3 font-sans text-slate-300">
                              {club ? (
                                <span>
                                  {club.name}{' '}
                                  <span className="font-mono text-slate-400">
                                    [{club.tag}] · D{club.division}
                                  </span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                              {p.agent ? (
                                <span>
                                  <span className="text-amber-300">
                                    {AGENT_PROFILE_META[p.agent.profile].shortTag}
                                  </span>{' '}
                                  <span className="text-slate-500 tabular-nums">
                                    ({p.agent.commissionPct}%)
                                  </span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">{p.age}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-amber-400 tabular-nums">{p.overall}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-400 font-semibold tabular-nums">
                              ${buyout.toLocaleString('pt-BR')}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              {isShielded ? (
                                <span
                                  title="Jogador blindado (Leilão/Agente Livre) — não disponível para sondagem ou multa."
                                  className="px-2.5 py-1 bg-cyan-950/40 border border-cyan-700/50 text-cyan-300 text-[11px] font-semibold rounded whitespace-nowrap inline-block"
                                >
                                  Blindado
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelected(p);
                                  }}
                                  className="px-2.5 py-1 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 border border-slate-700 text-slate-100 text-[11px] font-semibold rounded whitespace-nowrap cursor-pointer"
                                >
                                  Sondar
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('mkt.searchPlaceholder')}
                className="bg-[#121722] border border-slate-800 rounded pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500 w-64"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
              {(['ALL', 'IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    roleFilter === r
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {r === 'ALL' ? t('mkt.allRoles') : r}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                    <th className="py-3 px-4">Jogador</th>
                    <th className="py-3 px-3">Função</th>
                    <th className="py-3 px-3">Origem</th>
                    <th className="py-3 px-3 text-right">Idade</th>
                    <th className="py-3 px-3 text-right">OVR</th>
                    <th className="py-3 px-3 text-right">Potencial</th>
                    <th className="py-3 px-3 text-right">Salário/camp</th>
                    <th className="py-3 px-4 text-right">{tab === 'loans' ? 'Taxa Empréstimo' : 'Passe'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                  {filtered.map((p) => {
                    const originTeam = p.teamId ? teamsMap[p.teamId] : null;
                    const loanFee = Math.max(8000, Math.round(p.marketValue * 0.12));
                    const price = tab === 'loans' ? loanFee : p.teamId ? p.askingPrice : p.marketValue;
                    const isShielded = Boolean(
                      p.teamId && p.protectedTeamId && p.protectedTeamId === p.teamId
                    );
                    const shieldLabel =
                      p.acquisitionSource === 'auction'
                        ? 'LEILÃO'
                        : p.acquisitionSource === 'transfer'
                        ? 'COMPRA'
                        : 'FA';
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelected(p)}
                        className="cursor-pointer hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-sans">
                          <div className="font-semibold text-white">
                            {p.nickname}
                            {isShielded && (
                              <span
                                title="Contratado via Leilão, Agente Livre ou Compra de outro clube — não pode ser comprado novamente por outro time."
                                className="ml-2 text-[11px] font-mono font-semibold text-cyan-400"
                              >
                                · BLINDADO ({shieldLabel})
                              </span>
                            )}
                            {p.isWonderkid && (
                              <span className="ml-2 text-[11px] font-mono font-semibold text-emerald-400">
                                · JOIA 5★
                              </span>
                            )}
                            {p.perks && p.perks.length > 0 && (
                              <span className="ml-2 text-[11px] font-mono font-normal text-amber-400">
                                · {p.perks.map((id) => PLAYER_PERKS_CATALOG[id]?.shortLabel).filter(Boolean).join(' / ')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.realName} · {p.nationality}
                            {p.personality ? ` · ${p.personality}` : ''}
                            {p.agent ? ` · Agente: ${AGENT_PROFILE_META[p.agent.profile].shortTag} (${p.agent.commissionPct}%)` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-300">{p.role}</td>
                        <td className="py-2.5 px-3 font-sans text-slate-400">
                          {originTeam ? `${originTeam.name} [${originTeam.tag}]` : 'Agente Livre'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">{p.age}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-amber-400 tabular-nums">{p.overall}</td>
                        <td className="py-2.5 px-3 text-right text-slate-300">{p.potential}★</td>
                        <td className="py-2.5 px-3 text-right text-slate-400 tabular-nums">
                          ${p.salary.toLocaleString('pt-BR')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-emerald-400 tabular-nums">
                          {tab === 'loans' ? (
                            <div className="flex items-center justify-end gap-2">
                              <span>${loanFee.toLocaleString('pt-BR')}</span>
                              {world.myTeamId && p.teamId !== world.myTeamId && (
                                <button
                                  type="button"
                                  disabled={busyId === p.id || world.rosterLockActive}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleBorrowLoan(p.id);
                                  }}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-semibold rounded cursor-pointer whitespace-nowrap"
                                >
                                  {busyId === p.id ? '...' : 'Emprestar'}
                                </button>
                              )}
                            </div>
                          ) : tab === 'precontract' ? (
                            <div className="flex items-center justify-end gap-2">
                              {p.preContractTeamId ? (
                                <span className="text-[11px] text-amber-400 font-semibold">
                                  Acertado → [{p.preContractTeamTag ?? 'CLUBE'}]
                                </span>
                              ) : isShielded ? (
                                <span
                                  title="Blindado (Leilão/Agente Livre) — não pode assinar pré-contrato com rivais."
                                  className="px-2.5 py-1 bg-cyan-950/40 border border-cyan-700/50 text-cyan-300 text-[11px] font-semibold rounded whitespace-nowrap"
                                >
                                  Blindado
                                </span>
                              ) : (
                                <>
                                  <span className="text-sky-300">
                                    Luvas ${Math.max(15_000, Math.round(p.marketValue * 0.22)).toLocaleString('pt-BR')}
                                  </span>
                                  {world.myTeamId && p.teamId !== world.myTeamId && (
                                    <button
                                      type="button"
                                      disabled={busyId === `pre_${p.id}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleSignPreContract(p.id);
                                      }}
                                      className="px-2.5 py-1 bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-[11px] font-semibold rounded cursor-pointer whitespace-nowrap"
                                    >
                                      {busyId === `pre_${p.id}` ? '...' : 'Pré-Contrato ($0 passe)'}
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          ) : (
                            `$${price.toLocaleString('pt-BR')}`
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {selected && (
        <PlayerModal
          player={selected}
          team={selected.teamId ? teamsMap[selected.teamId] : undefined}
          canBuy={Boolean(
            tab !== 'auctions' &&
              tab !== 'loans' &&
              tab !== 'precontract' &&
              tab !== 'coaches' &&
              tab !== 'inquiries' &&
              world.myTeamId &&
              selected.teamId !== world.myTeamId &&
              !world.rosterLockActive
          )}
          canInquire={Boolean(
            world.myTeamId &&
              selected.teamId &&
              selected.teamId !== world.myTeamId &&
              !world.rosterLockActive &&
              !(selected.protectedTeamId && selected.protectedTeamId === selected.teamId)
          )}
          onBuy={handleBuy}
          onOfferSent={() => {
            onRefresh();
            if (tab === 'inquiries') {
              void loadScoutPlayers();
            }
          }}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
};
