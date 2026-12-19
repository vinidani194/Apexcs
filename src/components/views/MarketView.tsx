import React, { useEffect, useState } from 'react';
import {
  PERIPHERAL_CATALOG,
  PLAYER_PERKS_CATALOG,
  Player,
  PlayerAuction,
  PlayerRole,
  Team,
  WorldSnapshot,
} from '../../types/game.ts';
import { authFetch } from '../../lib/firebase.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { PlayerModal } from '../PlayerModal.tsx';
import { Search, Gavel, Lock, Clock } from 'lucide-react';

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
  const [tab, setTab] = useState<'free' | 'listed' | 'loans' | 'auctions'>('free');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Player | null>(null);
  const [bidDrafts, setBidDrafts] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const auctions: PlayerAuction[] = world.auctions ?? [];
  const activeAuctionsCount = auctions.filter((a) => a.status === 'active').length;
  const loanPool: Player[] = world.loanMarket ?? [];

  const pool = tab === 'free' ? world.freeAgents : tab === 'loans' ? loanPool : world.transferListed;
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
      setFeedback({ type: 'ok', text: `${data.player.nickname} contratado para o seu elenco!` });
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

      {tab === 'auctions' ? (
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
                      <span>Salário: ${p.salary.toLocaleString('pt-BR')}/sem</span>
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
                    <th className="py-3 px-3 text-right">Salário/sem</th>
                    <th className="py-3 px-4 text-right">{tab === 'loans' ? 'Taxa Empréstimo' : 'Passe'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                  {filtered.map((p) => {
                    const originTeam = p.teamId ? teamsMap[p.teamId] : null;
                    const loanFee = Math.max(8000, Math.round(p.marketValue * 0.12));
                    const price = tab === 'loans' ? loanFee : p.teamId ? p.askingPrice : p.marketValue;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelected(p)}
                        className="cursor-pointer hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-sans">
                          <div className="font-semibold text-white">
                            {p.nickname}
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
              world.myTeamId &&
              selected.teamId !== world.myTeamId &&
              !world.rosterLockActive
          )}
          onBuy={handleBuy}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
};
