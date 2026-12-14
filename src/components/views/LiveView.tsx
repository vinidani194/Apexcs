import React, { useEffect, useState } from 'react';
import { Match, Team, TournamentTier, WorldSnapshot } from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { Radio, Clock, ChevronRight } from 'lucide-react';

interface LiveViewProps {
  world: WorldSnapshot;
  teamsMap: Record<string, Team>;
  onOpenMatch: (matchId: string) => void;
}

function formatBrtShort(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} BRT`;
}

export const LiveView: React.FC<LiveViewProps> = ({ world, teamsMap, onOpenMatch }) => {
  const [statusTab, setStatusTab] = useState<'live' | 'finished' | 'scheduled'>('live');
  const [tierFilter, setTierFilter] = useState<'ALL' | TournamentTier>('ALL');
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const filterByTier = (list: Match[]) =>
    tierFilter === 'ALL' ? list : list.filter((m) => m.tournamentTier === tierFilter);

  const liveList = filterByTier(world.liveMatches);
  const finishedList = filterByTier(world.recentMatches);
  const scheduledList = filterByTier(world.upcomingMatches);

  const renderLiveCard = (m: Match) => {
    const teamA = teamsMap[m.teamAId];
    const teamB = teamsMap[m.teamBId];
    if (!teamA || !teamB) return null;
    const activeMap = m.maps[m.currentMapIndex] ?? m.maps[0];
    const latestRound = m.roundLogs[0];
    const nextSec = m.lastRoundAt
      ? Math.max(0, Math.ceil((m.lastRoundAt + world.roundDurationMs - nowMs) / 1000))
      : null;

    return (
      <button
        key={m.id}
        onClick={() => onOpenMatch(m.id)}
        className="w-full text-left bg-[#121722] hover:bg-[#161D2B] border border-slate-800 rounded-lg p-5 transition-colors space-y-4 cursor-pointer"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex items-center gap-2 text-slate-400">
            <span className="text-rose-400 font-semibold flex items-center gap-1">
              <Radio className="w-3.5 h-3.5" />
              AO VIVO
            </span>
            <span>·</span>
            <span className="text-slate-200">{m.tournamentName}</span>
            <span>·</span>
            <span>{m.stageLabel}</span>
          </div>
          <span className="text-amber-400 font-semibold">
            {activeMap?.mapName} · R{activeMap?.currentRound ?? 0} ({m.format})
          </span>
        </div>

        <div className="grid grid-cols-11 items-center gap-3">
          <div className="col-span-4 flex items-center justify-end gap-2.5 text-right">
            <div className="min-w-0">
              <div className="text-base font-semibold text-white truncate">
                {teamA.name}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                #{teamA.vrsRank} · {activeMap?.sideA ?? 'CT'} · ${activeMap?.economyA.toLocaleString('pt-BR')}
              </div>
            </div>
            <TeamLogo
              tag={teamA.tag}
              primaryColor={teamA.primaryColor}
              secondaryColor={teamA.secondaryColor}
              emblemStyle={teamA.emblemStyle}
              size={36}
            />
          </div>

          <div className="col-span-3 text-center">
            <div className="text-3xl font-display font-bold tabular-nums">
              <span className={activeMap?.sideA === 'CT' ? 'text-sky-400' : 'text-amber-400'}>
                {activeMap?.scoreA ?? 0}
              </span>
              <span className="text-slate-600 mx-1.5">:</span>
              <span className={activeMap?.sideA === 'CT' ? 'text-amber-400' : 'text-sky-400'}>
                {activeMap?.scoreB ?? 0}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              {m.format === 'MD3'
                ? `Mapas: ${m.mapsWonA} - ${m.mapsWonB}`
                : nextSec !== null
                ? `Próx. round ${nextSec}s`
                : 'Em andamento'}
            </div>
          </div>

          <div className="col-span-4 flex items-center justify-start gap-2.5 text-left">
            <TeamLogo
              tag={teamB.tag}
              primaryColor={teamB.primaryColor}
              secondaryColor={teamB.secondaryColor}
              emblemStyle={teamB.emblemStyle}
              size={36}
            />
            <div className="min-w-0">
              <div className="text-base font-semibold text-white truncate">
                {teamB.name}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                #{teamB.vrsRank} · {activeMap?.sideA === 'CT' ? 'TR' : 'CT'} · ${activeMap?.economyB.toLocaleString('pt-BR')}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3 text-xs text-slate-400">
          <span className="truncate">
            {latestRound
              ? `R${latestRound.roundNumber}: ${latestRound.summary}`
              : 'Preparando economia e abertura de mapa...'}
          </span>
          <span className="text-amber-400 font-medium flex items-center gap-1 shrink-0">
            Ver Detalhes <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">
            Partidas e Placares em Tempo Real
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Acompanhe o placar atualizado de todos os jogos em andamento (round a round a cada 30s), resultados e próximas rodadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
            {(
              [
                ['live', `Ao Vivo (${liveList.length})`],
                ['finished', `Finalizadas (${finishedList.length})`],
                ['scheduled', `Agendadas (${scheduledList.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setStatusTab(key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusTab === key
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tier Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md w-fit">
        {(['ALL', 'Divisão', 'Open', 'Contender', 'Brawl', 'Showdown', 'Premier', 'Masters', 'RMR', 'Major', 'Scrim'] as const).map(
          (tier) => (
            <button
              key={tier}
              onClick={() => setTierFilter(tier)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tierFilter === tier
                  ? 'bg-[#1E293B] text-amber-400 border border-amber-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tier === 'ALL' ? 'Todos Campeonatos' : tier}
            </button>
          )
        )}
      </div>

      {statusTab === 'live' && (
        <>
          {liveList.length === 0 ? (
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-10 text-center space-y-2">
              <Clock className="w-6 h-6 text-amber-400 mx-auto" />
              <div className="text-base font-semibold text-white">
                Nenhuma partida ativa neste filtro agora
              </div>
              <p className="text-xs text-slate-400">
                Os próximos confrontos entram no servidor automaticamente conforme o relógio de Brasília.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {liveList.map(renderLiveCard)}
            </div>
          )}
        </>
      )}

      {statusTab === 'finished' && (
        <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-xl font-display font-bold text-white">
              Resultados Finalizados
            </h2>
            <span className="text-xs font-mono text-slate-400">
              Clique para ver K/D/A, ADR e log de rounds
            </span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {finishedList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Nenhuma partida finalizada neste filtro ainda.
              </div>
            ) : (
              finishedList.map((m) => {
                const teamA = teamsMap[m.teamAId];
                const teamB = teamsMap[m.teamBId];
                if (!teamA || !teamB) return null;
                const mapSummary = m.maps
                  .filter((mp) => mp.status === 'finished')
                  .map((mp) => `${mp.mapName} ${mp.scoreA}-${mp.scoreB}`)
                  .join(' · ');

                return (
                  <button
                    key={m.id}
                    onClick={() => onOpenMatch(m.id)}
                    className="w-full px-5 py-3.5 hover:bg-slate-800/30 transition-colors flex flex-wrap items-center justify-between gap-3 text-left text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-slate-500 w-44 truncate">
                        {m.tournamentName}
                      </span>
                      <span
                        className={`font-semibold ${
                          m.winnerId === teamA.id ? 'text-white' : 'text-slate-400'
                        }`}
                      >
                        {teamA.name}
                      </span>
                      <span className="font-mono font-bold text-amber-400 text-sm px-2 tabular-nums">
                        {m.format === 'MD3'
                          ? `${m.mapsWonA} : ${m.mapsWonB}`
                          : `${m.maps[0]?.scoreA ?? 0} : ${m.maps[0]?.scoreB ?? 0}`}
                      </span>
                      <span
                        className={`font-semibold ${
                          m.winnerId === teamB.id ? 'text-white' : 'text-slate-400'
                        }`}
                      >
                        {teamB.name}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {mapSummary}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {statusTab === 'scheduled' && (
        <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-xl font-display font-bold text-white">
              Próximos Jogos Agendados
            </h2>
            <span className="text-xs font-mono text-slate-400">
              Horário de Brasília (UTC-3)
            </span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {scheduledList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Nenhuma partida agendada neste filtro.
              </div>
            ) : (
              scheduledList.map((m) => {
                const teamA = teamsMap[m.teamAId];
                const teamB = teamsMap[m.teamBId];
                if (!teamA || !teamB) return null;
                return (
                  <button
                    key={m.id}
                    onClick={() => onOpenMatch(m.id)}
                    className="w-full px-5 py-3.5 hover:bg-slate-800/30 transition-colors flex flex-wrap items-center justify-between gap-3 text-left text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-slate-500 w-44 truncate">
                        {m.tournamentName}
                      </span>
                      <span className="font-semibold text-white">{teamA.name}</span>
                      <span className="font-mono text-slate-500">vs</span>
                      <span className="font-semibold text-white">{teamB.name}</span>
                    </div>
                    <div className="font-mono text-[11px] text-amber-400">
                      {m.stageLabel} · {formatBrtShort(m.scheduledAt)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
