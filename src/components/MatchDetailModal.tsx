import React, { useEffect, useState } from 'react';
import { HeadToHeadRecord, Match, PlayerMatchStat, PreMatchStance, Team } from '../types/game.ts';
import { TeamLogo } from './TeamLogo.tsx';
import { authFetch } from '../lib/firebase.ts';
import { X, Crosshair, DollarSign, Shield, Flame, Clock, PauseCircle, Swords } from 'lucide-react';

const LIVE_STANCES: PreMatchStance[] = [
  'Padrão',
  'Anti-Eco Agressivo',
  'Stack no Bombsite',
  'Lurker Tático',
  'Controle de Meio',
  'Ritmo Lento & Late Execute',
];

interface MatchDetailModalProps {
  matchId: string;
  teamsMap: Record<string, Team>;
  roundDurationMs: number;
  myTeamId?: string | null;
  onOpenLiveVeto?: (matchId: string) => void;
  onClose: () => void;
}

export const MatchDetailModal: React.FC<MatchDetailModalProps> = ({
  matchId,
  teamsMap,
  roundDurationMs,
  myTeamId,
  onOpenLiveVeto,
  onClose,
}) => {
  const [match, setMatch] = useState<Match | null>(null);
  const [h2h, setH2h] = useState<HeadToHeadRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [timeoutStance, setTimeoutStance] = useState<PreMatchStance | ''>('');
  const [timeoutBusy, setTimeoutBusy] = useState(false);
  const [timeoutMsg, setTimeoutMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/matches/${matchId}`);
        if (res.ok) {
          const data = await res.json();
          if (active) {
            setMatch(data.match);
            if ('h2h' in data) setH2h(data.h2h ?? null);
          }
        }
      } catch (err) {
        console.error('Match detail fetch failed:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const poll = setInterval(load, 4000);
    const clock = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      active = false;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [matchId]);

  const teamA = match ? teamsMap[match.teamAId] : undefined;
  const teamB = match ? teamsMap[match.teamBId] : undefined;
  const activeMap = match ? match.maps[match.currentMapIndex] ?? match.maps[0] : undefined;
  const mySide: 'A' | 'B' | null =
    match && myTeamId
      ? match.teamAId === myTeamId
        ? 'A'
        : match.teamBId === myTeamId
        ? 'B'
        : null
      : null;
  const myTimeoutsLeft =
    mySide === 'A'
      ? (activeMap?.timeoutsLeftA ?? 3)
      : mySide === 'B'
      ? (activeMap?.timeoutsLeftB ?? 3)
      : 0;
  const myBoostRounds =
    mySide === 'A'
      ? (activeMap?.timeoutBoostRoundsA ?? 0)
      : mySide === 'B'
      ? (activeMap?.timeoutBoostRoundsB ?? 0)
      : 0;

  const handleCallTimeout = async () => {
    if (!match || !mySide || timeoutBusy) return;
    setTimeoutBusy(true);
    setTimeoutMsg(null);
    try {
      const res = await authFetch('/api/matches/timeout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchId: match.id,
          newStance: timeoutStance || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao pedir Timeout Tático.');
      if (data.match) setMatch(data.match);
      setTimeoutMsg({ type: 'ok', text: data.note || 'Timeout Tático ativado! +Moral & +4.5% tático por 3 rounds.' });
    } catch (err: unknown) {
      setTimeoutMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao pedir Timeout.',
      });
    } finally {
      setTimeoutBusy(false);
    }
  };

  const nextRoundInSec =
    match?.status === 'live' && match.lastRoundAt
      ? Math.max(0, Math.ceil((match.lastRoundAt + roundDurationMs - nowMs) / 1000))
      : null;

  const statsAll = match ? Object.values(match.playerStats) : [];
  const statsA = statsAll
    .filter((s) => s.teamId === match?.teamAId)
    .sort((a, b) => b.rating - a.rating);
  const statsB = statsAll
    .filter((s) => s.teamId === match?.teamBId)
    .sort((a, b) => b.rating - a.rating);

  const renderStatRows = (rows: PlayerMatchStat[], side: 'CT' | 'TR') => (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-800 text-[11px] text-slate-400 font-mono">
            <th className="py-2 px-3 font-medium">
              Jogador ({side})
            </th>
            <th className="py-2 px-2 text-right font-medium">K</th>
            <th className="py-2 px-2 text-right font-medium">D</th>
            <th className="py-2 px-2 text-right font-medium">A</th>
            <th className="py-2 px-2 text-right font-medium">ADR</th>
            <th className="py-2 px-2 text-right font-medium">HS%</th>
            <th className="py-2 px-2 text-right font-medium">FK</th>
            <th className="py-2 px-3 text-right font-medium">Rating</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60 text-xs font-mono">
          {rows.map((p) => {
            const hsPct = p.kills > 0 ? Math.round((p.hsCount / p.kills) * 100) : 0;
            return (
              <tr key={p.playerId} className="hover:bg-slate-800/30 transition-colors">
                <td className="py-2 px-3 font-sans">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-100">{p.nickname}</span>
                    <span className="text-[11px] text-slate-500">{p.role}</span>
                  </div>
                </td>
                <td className="py-2 px-2 text-right text-slate-200">{p.kills}</td>
                <td className="py-2 px-2 text-right text-slate-400">{p.deaths}</td>
                <td className="py-2 px-2 text-right text-slate-400">{p.assists}</td>
                <td className="py-2 px-2 text-right text-slate-200">{p.adr}</td>
                <td className="py-2 px-2 text-right text-slate-400">{hsPct}%</td>
                <td className="py-2 px-2 text-right text-slate-300">{p.firstKills}</td>
                <td
                  className={`py-2 px-3 text-right font-semibold ${
                    p.rating >= 1.15
                      ? 'text-emerald-400'
                      : p.rating < 0.85
                      ? 'text-rose-400'
                      : 'text-slate-200'
                  }`}
                >
                  {p.rating.toFixed(2)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-5xl w-full max-h-[92vh] bg-[#121722] border border-slate-800 rounded-lg flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0F141D]">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
            <span className="text-amber-400 font-semibold">
              {match?.tournamentName ?? 'Carregando partida...'}
            </span>
            {match && (
              <>
                <span>·</span>
                <span>{match.stageLabel}</span>
                <span>·</span>
                <span>{match.format}</span>
                <span>·</span>
                <span>
                  {match.status === 'live'
                    ? 'AO VIVO NO SERVIDOR'
                    : match.status === 'finished'
                    ? 'ENCERRADA'
                    : 'AGENDADA'}
                </span>
                {match.isRivalry && (
                  <>
                    <span>·</span>
                    <span className="text-rose-400 font-semibold">CLÁSSICO (+35% VRS)</span>
                  </>
                )}
                {match.isLanStage && (
                  <>
                    <span>·</span>
                    <span className="text-sky-400 font-semibold">PALCO LAN</span>
                  </>
                )}
                {match.tournamentTier === 'Scrim' && (
                  <>
                    <span>·</span>
                    <span className="text-emerald-400 font-semibold">TREINO SCRIM</span>
                  </>
                )}
              </>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar sala da partida"
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading || !match || !teamA || !teamB ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Sincronizando telemetria do servidor...
            </div>
          ) : (
            <>
              {match.liveVeto?.status === 'active' && (
                <div className="bg-amber-950/40 border border-amber-500/60 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-mono font-bold text-amber-400">
                      MAP VETO AO VIVO EM ANDAMENTO (HUMANO VS HUMANO)
                    </div>
                    <div className="text-xs text-slate-200">
                      Os managers estão escolhendo e banindo os mapas da série em tempo real antes do Round 1.
                    </div>
                  </div>
                  {onOpenLiveVeto &&
                    myTeamId &&
                    (match.teamAId === myTeamId || match.teamBId === myTeamId) && (
                      <button
                        type="button"
                        onClick={() => onOpenLiveVeto(match.id)}
                        className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Abrir Sala de Map Veto
                      </button>
                    )}
                </div>
              )}

              {/* Scoreboard Banner */}
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-5">
                <div className="grid grid-cols-1 md:grid-cols-11 items-center gap-4">
                  {/* Team A */}
                  <div className="md:col-span-4 flex items-center justify-end gap-3 text-right">
                    <div>
                      <div className="text-xl font-display font-bold text-white">
                        {teamA.name}
                      </div>
                      <div className="text-xs text-slate-400 font-mono">
                        #{teamA.vrsRank} VRS · {activeMap?.sideA ?? 'CT'} · ${activeMap?.economyA.toLocaleString('pt-BR') ?? 800}
                      </div>
                      {match.stanceA && (
                        <div className="text-[11px] font-mono text-amber-400/90 mt-0.5">
                          Postura: {match.stanceA}
                          {match.antiStratActiveA ? ' · Anti-Strat ON' : ''}
                          {(activeMap?.timeoutBoostRoundsA ?? 0) > 0 ? ` · Timeout (${activeMap?.timeoutBoostRoundsA}R)` : ''}
                        </div>
                      )}
                    </div>
                    <TeamLogo
                      tag={teamA.tag}
                      primaryColor={teamA.primaryColor}
                      secondaryColor={teamA.secondaryColor}
                      emblemStyle={teamA.emblemStyle}
                      size={48}
                    />
                  </div>

                  {/* Center Score */}
                  <div className="md:col-span-3 flex flex-col items-center justify-center">
                    <div className="flex items-center gap-3 font-display text-4xl font-bold tabular-nums">
                      <span
                        className={
                          activeMap?.sideA === 'CT' ? 'text-sky-400' : 'text-amber-400'
                        }
                      >
                        {activeMap?.scoreA ?? 0}
                      </span>
                      <span className="text-slate-600 text-2xl">:</span>
                      <span
                        className={
                          activeMap?.sideA === 'CT' ? 'text-amber-400' : 'text-sky-400'
                        }
                      >
                        {activeMap?.scoreB ?? 0}
                      </span>
                    </div>
                    <div className="text-xs font-mono text-slate-300 mt-1">
                      {activeMap?.mapName} · Round {activeMap?.currentRound ?? 0}
                      {activeMap && activeMap.overtimeCount > 0
                        ? ` (OT${activeMap.overtimeCount})`
                        : ''}
                    </div>
                    {match.format === 'MD3' && (
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        Série: {match.mapsWonA} - {match.mapsWonB}
                      </div>
                    )}
                    {nextRoundInSec !== null && (
                      <div className="mt-1.5 flex items-center gap-1 text-[11px] font-mono text-emerald-400">
                        <Clock className="w-3 h-3" />
                        <span>Próximo round em {nextRoundInSec}s</span>
                      </div>
                    )}
                  </div>

                  {/* Team B */}
                  <div className="md:col-span-4 flex items-center justify-start gap-3 text-left">
                    <TeamLogo
                      tag={teamB.tag}
                      primaryColor={teamB.primaryColor}
                      secondaryColor={teamB.secondaryColor}
                      emblemStyle={teamB.emblemStyle}
                      size={48}
                    />
                    <div>
                      <div className="text-xl font-display font-bold text-white">
                        {teamB.name}
                      </div>
                      <div className="text-xs text-slate-400 font-mono">
                        #{teamB.vrsRank} VRS · {activeMap?.sideA === 'CT' ? 'TR' : 'CT'} · ${activeMap?.economyB.toLocaleString('pt-BR') ?? 800}
                      </div>
                      {match.stanceB && (
                        <div className="text-[11px] font-mono text-amber-400/90 mt-0.5">
                          Postura: {match.stanceB}
                          {match.antiStratActiveB ? ' · Anti-Strat ON' : ''}
                          {(activeMap?.timeoutBoostRoundsB ?? 0) > 0 ? ` · Timeout (${activeMap?.timeoutBoostRoundsB}R)` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {activeMap?.lastTimeoutNote && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 text-center text-[11px] font-mono text-amber-300">
                    {activeMap.lastTimeoutNote}
                  </div>
                )}

                {match.status === 'live' && mySide && (
                  <div className="mt-4 pt-3.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <PauseCircle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-white font-semibold">Timeout Tático ao Vivo</span>
                      <span className="text-slate-400 tabular-nums">
                        ({myTimeoutsLeft}/3 restantes neste mapa{myBoostRounds > 0 ? ` · Ativo +${myBoostRounds}R` : ''})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={timeoutStance}
                        onChange={(e) => setTimeoutStance(e.target.value as PreMatchStance | '')}
                        className="bg-[#121722] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                      >
                        <option value="">Manter postura atual</option>
                        {LIVE_STANCES.map((st) => (
                          <option key={st} value={st}>
                            Trocar → {st}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={timeoutBusy || myTimeoutsLeft <= 0}
                        onClick={handleCallTimeout}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {timeoutBusy ? 'Aplicando...' : 'Pedir Timeout (+Moral & Tática)'}
                      </button>
                    </div>
                    {timeoutMsg && (
                      <div
                        className={`w-full text-[11px] font-mono ${
                          timeoutMsg.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {timeoutMsg.text}
                      </div>
                    )}
                  </div>
                )}

                {/* Maps & Veto bar */}
                <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    {match.maps.map((m, idx) => (
                      <div
                        key={`${m.mapName}-${idx}`}
                        className={`px-2.5 py-1 rounded border font-mono text-[11px] ${
                          idx === match.currentMapIndex
                            ? 'bg-slate-800 border-amber-500/60 text-white'
                            : 'bg-[#121722] border-slate-800 text-slate-400'
                        }`}
                      >
                        Mapa {idx + 1}: {m.mapName} ({m.scoreA}-{m.scoreB})
                      </div>
                    ))}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Veto: {match.vetoLog.map((v) => `${v.teamTag} ${v.action} ${v.map}`).join(' · ')}
                  </div>
                </div>
              </div>

              {/* Player Scoreboards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-800 bg-[#151C28] flex items-center justify-between text-xs font-semibold">
                    <span className="text-white">{teamA.name}</span>
                    <span className="font-mono text-slate-400">
                      {activeMap?.sideA === 'CT' ? 'Contra-Terrorista' : 'Terrorista'}
                    </span>
                  </div>
                  {renderStatRows(statsA, activeMap?.sideA ?? 'CT')}
                </div>

                <div className="bg-[#0B0E14] border border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-800 bg-[#151C28] flex items-center justify-between text-xs font-semibold">
                    <span className="text-white">{teamB.name}</span>
                    <span className="font-mono text-slate-400">
                      {activeMap?.sideA === 'CT' ? 'Terrorista' : 'Contra-Terrorista'}
                    </span>
                  </div>
                  {renderStatRows(statsB, activeMap?.sideA === 'CT' ? 'TR' : 'CT')}
                </div>
              </div>

              {/* Round-by-Round Killfeed & Economy Log */}
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-800 bg-[#151C28] flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Feed Round-a-Round & Killfeed ao Vivo
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Atualização automática a cada round
                  </span>
                </div>
                <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                  {match.roundLogs.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      Aguardando início do Round 1 no servidor...
                    </div>
                  ) : (
                    match.roundLogs.map((rl) => {
                      const winTeam = teamsMap[rl.winnerTeamId];
                      return (
                        <div key={`${rl.mapIndex}-${rl.roundNumber}`} className="p-3.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-amber-400">
                                R{rl.roundNumber}
                              </span>
                              <span className="text-slate-300 font-medium">{rl.summary}</span>
                            </div>
                            <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                              <span>
                                Placar: {rl.scoreA}-{rl.scoreB}
                              </span>
                              <span>·</span>
                              <span className="flex items-center gap-1">
                                <DollarSign className="w-3 h-3 text-emerald-400" />
                                {teamA.tag} {rl.buyTypeA} vs {teamB.tag} {rl.buyTypeB}
                              </span>
                              {winTeam && (
                                <>
                                  <span>·</span>
                                  <span
                                    className={
                                      rl.winnerSide === 'CT' ? 'text-sky-400' : 'text-amber-400'
                                    }
                                  >
                                    {rl.winnerSide === 'CT' ? (
                                      <Shield className="w-3 h-3 inline mr-1" />
                                    ) : (
                                      <Flame className="w-3 h-3 inline mr-1" />
                                    )}
                                    {winTeam.tag}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2 pl-6">
                            {rl.killfeed.map((kf, idx) => (
                              <div
                                key={idx}
                                className="flex items-center gap-1.5 text-[11px] font-mono bg-[#131924] border border-slate-800 px-2 py-0.5 rounded"
                              >
                                <span
                                  className={
                                    kf.killerSide === 'CT' ? 'text-sky-300' : 'text-amber-300'
                                  }
                                >
                                  {kf.killerName}
                                </span>
                                <span className="text-slate-500">[{kf.weapon}]</span>
                                {kf.headshot && (
                                  <Crosshair className="w-3 h-3 text-rose-400" aria-label="Headshot" />
                                )}
                                <span
                                  className={
                                    kf.victimSide === 'CT' ? 'text-sky-300/75' : 'text-amber-300/75'
                                  }
                                >
                                  {kf.victimName}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Head-to-Head (H2H) Historical Record */}
              {(() => {
                const h2hTotal = h2h ? h2h.winsA + h2h.winsB : 0;
                return (
                  <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <Swords className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>
                          Histórico de Confronto Direto (H2H) · {teamA.tag} vs {teamB.tag}
                        </span>
                      </div>
                      {h2h && h2hTotal > 0 ? (
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {h2hTotal} {h2hTotal === 1 ? 'duelo oficial' : 'duelos oficiais'}
                          {h2h.currentStreakTeamId && h2h.currentStreakCount > 1 && (
                            <>
                              {' '}· Sequência:{' '}
                              <strong className="text-amber-400">
                                {teamsMap[h2h.currentStreakTeamId]?.tag ?? '---'} ({h2h.currentStreakCount}V)
                              </strong>
                            </>
                          )}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono text-slate-500">
                          Primeiro encontro oficial entre os clubes
                        </span>
                      )}
                    </div>

                    {h2h && h2hTotal > 0 && (() => {
                      const isTeamACanonA = h2h.teamAId === teamA.id;
                      const winsA = isTeamACanonA ? h2h.winsA : h2h.winsB;
                      const winsB = isTeamACanonA ? h2h.winsB : h2h.winsA;
                      const mapsA = isTeamACanonA ? h2h.mapsWonA : h2h.mapsWonB;
                      const mapsB = isTeamACanonA ? h2h.mapsWonB : h2h.mapsWonA;
                      const roundsA = isTeamACanonA ? h2h.roundsWonA : h2h.roundsWonB;
                      const roundsB = isTeamACanonA ? h2h.roundsWonB : h2h.roundsWonA;
                      const total = Math.max(1, winsA + winsB);
                      const pctA = Math.round((winsA / total) * 100);
                      return (
                        <>
                          <div className="grid grid-cols-3 gap-3 text-center bg-[#121722] border border-slate-800 rounded p-3 font-mono tabular-nums">
                            <div>
                              <div className="text-[10px] text-slate-400">{teamA.name}</div>
                              <div className="text-xl font-display font-bold text-amber-400">{winsA}V</div>
                              <div className="text-[10px] text-slate-500">{mapsA} mapas · {roundsA} rounds</div>
                            </div>
                            <div className="flex flex-col justify-center">
                              <div className="text-[10px] text-slate-500 uppercase">Domínio H2H</div>
                              <div className="h-2 bg-slate-800 rounded overflow-hidden flex my-1.5">
                                <div className="bg-amber-400" style={{ width: `${pctA}%` }} />
                                <div className="bg-sky-400 flex-1" />
                              </div>
                              <div className="text-[11px] text-slate-300">{pctA}% — {100 - pctA}%</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-slate-400">{teamB.name}</div>
                              <div className="text-xl font-display font-bold text-sky-400">{winsB}V</div>
                              <div className="text-[10px] text-slate-500">{mapsB} mapas · {roundsB} rounds</div>
                            </div>
                          </div>

                          {h2h.recentMatches.length > 0 && (
                            <div className="divide-y divide-slate-800/60 border border-slate-800 rounded overflow-hidden">
                              {h2h.recentMatches.slice(0, 5).map((item) => {
                                const winnerTag = item.winnerId ? teamsMap[item.winnerId]?.tag ?? '---' : '---';
                                const scoreForA = isTeamACanonA ? item.scoreA : item.scoreB;
                                const scoreForB = isTeamACanonA ? item.scoreB : item.scoreA;
                                return (
                                  <div
                                    key={item.matchId}
                                    className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono bg-[#121722]/60"
                                  >
                                    <span className="text-slate-300 font-sans truncate">
                                      {item.tournamentName} ({item.format})
                                    </span>
                                    <div className="flex items-center gap-3 tabular-nums shrink-0">
                                      <span className="text-white font-semibold">
                                        {teamA.tag} {scoreForA} - {scoreForB} {teamB.tag}
                                      </span>
                                      <span className="text-emerald-400">Venceu: {winnerTag}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
