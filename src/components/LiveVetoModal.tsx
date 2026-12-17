import React, { useEffect, useState } from 'react';
import { CSMap, LiveVetoState, Match, MatchMapState, OFFICIAL_MAPS, Team, VetoStep } from '../types/game.ts';
import { authFetch } from '../lib/firebase.ts';
import { TeamLogo } from './TeamLogo.tsx';
import { Ban, Check, Clock, Play, Shield, X } from 'lucide-react';

export interface LiveVetoUpdatePayload {
  matchId: string;
  liveVeto: LiveVetoState;
  vetoLog: VetoStep[];
  maps: MatchMapState[];
  status: Match['status'];
}

interface LiveVetoModalProps {
  matchId: string;
  myTeamId: string;
  teamsMap: Record<string, Team>;
  pushedVetoUpdate?: LiveVetoUpdatePayload | null;
  onEnterLiveMatch: (matchId: string) => void;
  onRefreshWorld: () => void;
  onClose: () => void;
}

export const LiveVetoModal: React.FC<LiveVetoModalProps> = ({
  matchId,
  myTeamId,
  teamsMap,
  pushedVetoUpdate,
  onEnterLiveMatch,
  onRefreshWorld,
  onClose,
}) => {
  const [match, setMatch] = useState<Match | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyMap, setBusyMap] = useState<CSMap | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (pushedVetoUpdate && pushedVetoUpdate.matchId === matchId) {
      setMatch((prev) =>
        prev
          ? {
              ...prev,
              liveVeto: pushedVetoUpdate.liveVeto,
              vetoLog: pushedVetoUpdate.vetoLog,
              maps: pushedVetoUpdate.maps,
              status: pushedVetoUpdate.status,
            }
          : prev
      );
    }
  }, [pushedVetoUpdate, matchId]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/matches/${matchId}`);
        if (res.ok) {
          const data = await res.json();
          if (active && data.match) setMatch(data.match);
        }
      } catch {
        // Ignore transient poll errors
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const poll = setInterval(load, 2000);
    const clock = setInterval(() => setNowMs(Date.now()), 250);
    return () => {
      active = false;
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [matchId]);

  const teamA = match ? teamsMap[match.teamAId] : undefined;
  const teamB = match ? teamsMap[match.teamBId] : undefined;
  const myTeam = teamsMap[myTeamId];
  const veto = match?.liveVeto;

  const currentTurn =
    veto && veto.status === 'active'
      ? veto.sequence[veto.currentStepIndex] ?? null
      : null;
  const isMyTurn = Boolean(currentTurn && currentTurn.teamId === myTeamId);
  const activeTurnTeam = currentTurn ? teamsMap[currentTurn.teamId] : undefined;
  const remainingSec = veto && veto.status === 'active'
    ? Math.max(0, Math.ceil((veto.turnDeadlineAt - nowMs) / 1000))
    : 0;
  const turnPct = veto && veto.status === 'active'
    ? Math.max(0, Math.min(100, ((veto.turnDeadlineAt - nowMs) / Math.max(1000, veto.turnDurationMs)) * 100))
    : 0;

  const isCompleted = !veto || veto.status === 'completed' || match?.status !== 'scheduled';

  const handleSelectMap = async (mapName: CSMap) => {
    if (!isMyTurn || busyMap || !match) return;
    setBusyMap(mapName);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/matches/veto/action', {
        method: 'POST',
        body: JSON.stringify({ matchId: match.id, mapName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao registrar voto de mapa.');
      if (data.match) setMatch(data.match);
      onRefreshWorld();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar Map Veto.');
    } finally {
      setBusyMap(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-4xl w-full max-h-[92vh] bg-[#121722] border border-amber-500/40 rounded-lg flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-[#0F141D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
            <Shield className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-amber-400 font-semibold">MAP VETO AO VIVO</span>
            {match && (
              <>
                <span>·</span>
                <span>{match.tournamentName}</span>
                <span>·</span>
                <span>{match.format}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Map Veto"
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading || !match || !teamA || !teamB ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Conectando à sala de Map Veto...
            </div>
          ) : (
            <>
              {/* Teams Banner + Turn Timer */}
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <TeamLogo
                      tag={teamA.tag}
                      primaryColor={teamA.primaryColor}
                      secondaryColor={teamA.secondaryColor}
                      emblemStyle={teamA.emblemStyle}
                      size={40}
                    />
                    <div>
                      <div className="text-base font-display font-bold text-white">
                        {teamA.name} [{teamA.tag}]
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        Manager: {teamA.managerName}
                      </div>
                    </div>
                  </div>

                  <div className="text-center font-mono">
                    {isCompleted ? (
                      <div className="text-xs font-semibold text-emerald-400">
                        MAP POOL DEFINIDO · SERVIDOR PRONTO
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div
                          className={`text-sm font-bold ${
                            isMyTurn ? 'text-amber-400' : 'text-sky-300'
                          }`}
                        >
                          {isMyTurn
                            ? `SUA VEZ DE ${currentTurn?.action === 'ban' ? 'BANIR' : 'ESCOLHER'} UM MAPA`
                            : `Aguardando [${activeTurnTeam?.tag ?? '...'}] ${
                                currentTurn?.action === 'ban' ? 'banir' : 'escolher'
                              }...`}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center justify-center gap-1.5 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-amber-400" />
                          <span>{remainingSec}s restantes (fallback automático ao zerar)</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-right">
                    <div>
                      <div className="text-base font-display font-bold text-white">
                        {teamB.name} [{teamB.tag}]
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        Manager: {teamB.managerName}
                      </div>
                    </div>
                    <TeamLogo
                      tag={teamB.tag}
                      primaryColor={teamB.primaryColor}
                      secondaryColor={teamB.secondaryColor}
                      emblemStyle={teamB.emblemStyle}
                      size={40}
                    />
                  </div>
                </div>

                {!isCompleted && (
                  <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        isMyTurn ? 'bg-amber-500' : 'bg-sky-500'
                      }`}
                      style={{ width: `${turnPct}%` }}
                    />
                  </div>
                )}
              </div>

              {errorMsg && (
                <div className="bg-rose-950/60 border border-rose-700/60 rounded px-3.5 py-2.5 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* 7 Official Maps Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {OFFICIAL_MAPS.map((mapName) => {
                  const isBanned = veto?.bannedMaps.includes(mapName) ?? false;
                  const pickedEntry = veto?.pickedMaps.find((p) => p.map === mapName);
                  const isDecider = veto?.deciderMap === mapName;
                  const isRemaining = veto ? veto.remainingMaps.includes(mapName) : false;
                  const canClick = !isCompleted && isMyTurn && isRemaining && busyMap === null;
                  const myMastery = myTeam?.mapMastery[mapName] ?? 65;

                  const pickedTeam = pickedEntry ? teamsMap[pickedEntry.pickedByTeamId] : null;
                  const banLog = match.vetoLog.find((v) => v.map === mapName && v.action === 'ban');

                  return (
                    <button
                      key={mapName}
                      type="button"
                      disabled={!canClick}
                      onClick={() => handleSelectMap(mapName)}
                      className={`text-left rounded-lg border p-4 transition-colors space-y-2 ${
                        isBanned
                          ? 'bg-[#0B0E14]/60 border-slate-800/70 opacity-55'
                          : pickedEntry
                          ? 'bg-emerald-950/35 border-emerald-500/60'
                          : isDecider
                          ? 'bg-amber-950/35 border-amber-500/60'
                          : canClick
                          ? 'bg-[#0B0E14] hover:bg-[#172030] border-slate-700 hover:border-amber-500 cursor-pointer'
                          : 'bg-[#0B0E14] border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-display font-bold text-white">
                          {mapName}
                        </span>
                        {isBanned ? (
                          <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : pickedEntry || isDecider ? (
                          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : null}
                      </div>

                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        Seu domínio: <span className="text-slate-200 font-semibold">{myMastery}%</span>
                      </div>

                      <div className="text-[11px] font-mono pt-1 border-t border-slate-800/80">
                        {isBanned ? (
                          <span className="text-rose-400">
                            BANIDO ({banLog?.teamTag ?? 'Veto'})
                          </span>
                        ) : pickedEntry ? (
                          <span className="text-emerald-400 font-semibold">
                            PICK [{pickedTeam?.tag ?? 'TIME'}]
                          </span>
                        ) : isDecider ? (
                          <span className="text-amber-400 font-semibold">
                            DECIDER (MAPA FINAL)
                          </span>
                        ) : canClick ? (
                          <span className="text-amber-400 font-semibold">
                            {busyMap === mapName
                              ? 'Registrando...'
                              : currentTurn?.action === 'ban'
                              ? 'Clique para BANIR'
                              : 'Clique para ESCOLHER'}
                          </span>
                        ) : (
                          <span className="text-slate-500">Disponível</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Veto Log + Launch Match CTA */}
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-white">
                    Sequência do Map Veto ({match.vetoLog.length}/7)
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {match.vetoLog.length === 0
                      ? 'Nenhuma ação registrada ainda.'
                      : match.vetoLog
                          .map(
                            (v) =>
                              `${v.step}. ${v.teamTag} ${
                                v.action === 'ban'
                                  ? 'baniu'
                                  : v.action === 'pick'
                                  ? 'escolheu'
                                  : 'decider'
                              } ${v.map}`
                          )
                          .join(' · ')}
                  </div>
                </div>

                {isCompleted && (
                  <button
                    type="button"
                    onClick={() => onEnterLiveMatch(match.id)}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Abrir Sala da Partida ao Vivo
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
