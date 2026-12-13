import React, { useState } from 'react';
import { Match, NewsItem, Team, WorldSnapshot } from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { Calendar, Newspaper, Radio, Trophy, ChevronRight } from 'lucide-react';

interface HomeViewProps {
  world: WorldSnapshot;
  teamsMap: Record<string, Team>;
  onOpenMatch: (matchId: string) => void;
  onNavigate: (tab: 'home' | 'live' | 'tournaments' | 'ranking' | 'team' | 'market') => void;
  onOpenAuth: () => void;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m`;
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

function formatBrtShort(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} BRT`;
}

export const HomeView: React.FC<HomeViewProps> = ({
  world,
  teamsMap,
  onOpenMatch,
  onNavigate,
  onOpenAuth,
}) => {
  const [newsFilter, setNewsFilter] = useState<'ALL' | NewsItem['category']>('ALL');
  const myTeam = world.myTeamId ? teamsMap[world.myTeamId] : null;

  const myLiveMatch = myTeam
    ? world.liveMatches.find((m) => m.teamAId === myTeam.id || m.teamBId === myTeam.id)
    : null;
  const myNextMatch: Match | undefined = myTeam
    ? world.upcomingMatches.find((m) => m.teamAId === myTeam.id || m.teamBId === myTeam.id)
    : world.upcomingMatches[0];

  const featuredMatch = myLiveMatch ?? world.liveMatches[0] ?? myNextMatch;
  const filteredNews =
    newsFilter === 'ALL'
      ? world.news
      : world.news.filter((n) => n.category === newsFilter);

  const majorDir = world.majorDirector;
  const seasonCountdown = formatCountdown(world.seasonEndsAt, world.serverTime);
  const majorCountdown = majorDir.scheduledAt
    ? formatCountdown(majorDir.scheduledAt, world.serverTime)
    : null;

  return (
    <div className="space-y-8">
      {/* Hero Split: Arena Major Director Spotlight + My Next Match / Season Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Major Director Hero */}
        <div className="lg:col-span-7 relative rounded-lg border border-slate-800 overflow-hidden bg-[#121722] min-h-[290px] flex flex-col justify-between p-6">
          <img
            src="/src/assets/images/arena_major_stage_1797115622729.jpg"
            alt="Palco do ApexCS Major Championship"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/75 to-[#0B0E14]/35" />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300">
            <span>
              Temporada {world.seasonNumber} · Ciclo Semanal (7 dias)
            </span>
            <span className="text-amber-400 font-semibold">
              Reinício em {seasonCountdown}
            </span>
          </div>

          <div className="relative z-10 space-y-3 max-w-2xl mt-8">
            <h1 className="text-3xl sm:text-4xl font-display font-bold text-white leading-tight text-balance">
              {majorDir.status === 'rmr_live'
                ? `Major RMR Play-In em Curso — ${majorCountdown ?? 'Ao Vivo'}`
                : majorDir.status === 'scheduled'
                ? `Major Championship Convocado — ${majorCountdown}`
                : majorDir.status === 'live'
                ? 'ApexCS Major Championship em Andamento'
                : majorDir.status === 'completed'
                ? 'Major da Temporada Concluído'
                : 'IA Diretora Monitorando Janela do Major'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {majorDir.rationale}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300">
              <span>Estabilidade Top 16: {majorDir.stabilityScore}%</span>
              <span>·</span>
              <span>Progresso da Temporada: {majorDir.seasonProgressPct}%</span>
              <span>·</span>
              <span>80 Clubes Ativos</span>
            </div>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onNavigate('tournaments')}
                className="px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition-colors whitespace-nowrap"
              >
                Ver Torneios e Major
              </button>
              <button
                onClick={() => onNavigate('live')}
                className="px-4 py-2 text-xs font-semibold bg-[#18202E] hover:bg-[#1E293B] border border-slate-700 text-white rounded transition-colors whitespace-nowrap"
              >
                Partidas Ao Vivo ({world.liveMatches.length})
              </button>
            </div>
          </div>
        </div>

        {/* Right: Club Status & Next Match */}
        <div className="lg:col-span-5 bg-[#121722] border border-slate-800 rounded-lg p-6 flex flex-col justify-between space-y-5">
          {myTeam ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <TeamLogo
                    tag={myTeam.tag}
                    primaryColor={myTeam.primaryColor}
                    secondaryColor={myTeam.secondaryColor}
                    emblemStyle={myTeam.emblemStyle}
                    size={46}
                  />
                  <div>
                    <div className="text-xl font-display font-bold text-white">
                      {myTeam.name}
                    </div>
                    <div className="text-xs font-mono text-slate-400">
                      Divisão {myTeam.division} · #{myTeam.vrsRank} VRS ({myTeam.vrsPoints} pts)
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-sm font-bold text-emerald-400">
                    ${myTeam.cash.toLocaleString('pt-BR')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {myTeam.divisionPoints} pts na liga
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    {myLiveMatch ? (
                      <>
                        <Radio className="w-3.5 h-3.5 text-rose-400" />
                        Seu Time Está no Servidor Agora
                      </>
                    ) : (
                      <>
                        <Calendar className="w-3.5 h-3.5 text-amber-400" />
                        Próximo Confronto Agendado
                      </>
                    )}
                  </span>
                  {featuredMatch && (
                    <span className="font-mono text-[11px]">
                      {featuredMatch.status === 'live'
                        ? 'AO VIVO'
                        : formatBrtShort(featuredMatch.scheduledAt)}
                    </span>
                  )}
                </div>

                {featuredMatch ? (
                  <button
                    onClick={() => onOpenMatch(featuredMatch.id)}
                    className="w-full text-left bg-[#0B0E14] hover:bg-[#161E2B] border border-slate-800 rounded p-3.5 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-mono text-amber-400">
                        {featuredMatch.tournamentName} · {featuredMatch.stageLabel}
                      </div>
                      <div className="text-sm font-semibold text-white">
                        {teamsMap[featuredMatch.teamAId]?.tag} vs{' '}
                        {teamsMap[featuredMatch.teamBId]?.tag}
                      </div>
                      {featuredMatch.status === 'live' && (
                        <div className="text-xs font-mono text-emerald-400">
                          {featuredMatch.maps[featuredMatch.currentMapIndex]?.mapName}:{' '}
                          {featuredMatch.maps[featuredMatch.currentMapIndex]?.scoreA} -{' '}
                          {featuredMatch.maps[featuredMatch.currentMapIndex]?.scoreB}
                        </div>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ) : (
                  <div className="text-xs text-slate-400 bg-[#0B0E14] border border-slate-800 rounded p-3">
                    Aguardando sorteio de próxima rodada na Divisão {myTeam.division}.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-center font-mono">
                <div>
                  <div className="text-[11px] text-slate-500">ENTROSAMENTO</div>
                  <div className="text-sm font-semibold text-white">{myTeam.chemistry}%</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">FOCO MAPA</div>
                  <div className="text-sm font-semibold text-amber-400">{myTeam.tactics.mapFocus}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">CAMPANHA</div>
                  <div className="text-sm font-semibold text-white">
                    {myTeam.divisionWins}V-{myTeam.divisionLosses}D
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col justify-between h-full space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-mono text-amber-400">
                  Modo Espectador Global
                </div>
                <h2 className="text-2xl font-display font-bold text-white">
                  Crie sua Organização de Counter-Strike
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Você está acompanhando o servidor persistente ao vivo. Registre sua conta de manager para fundar um clube na Divisão 5, contratar jogadores no mercado 24/7 e disputar o acesso até a Divisão 1 e o Major.
                </p>
              </div>
              {featuredMatch && (
                <button
                  onClick={() => onOpenMatch(featuredMatch.id)}
                  className="w-full text-left bg-[#0B0E14] hover:bg-[#161E2B] border border-slate-800 rounded p-3.5 transition-colors flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-[11px] font-mono text-rose-400">
                      Destaque Ao Vivo · {featuredMatch.tournamentName}
                    </div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      {teamsMap[featuredMatch.teamAId]?.name} vs{' '}
                      {teamsMap[featuredMatch.teamBId]?.name}
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-amber-400">
                    {featuredMatch.maps[featuredMatch.currentMapIndex]?.scoreA ?? 0}:
                    {featuredMatch.maps[featuredMatch.currentMapIndex]?.scoreB ?? 0}
                  </span>
                </button>
              )}
              <button
                onClick={onOpenAuth}
                className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded transition-colors cursor-pointer"
              >
                Continuar com Google
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4-Column Season Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Partidas Ao Vivo</div>
          <div className="text-2xl font-display font-bold text-white mt-1 font-mono">
            {world.liveMatches.length}
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-1">
            Motor MR12 no servidor
          </div>
        </div>
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Líder Mundial VRS</div>
          <div className="text-2xl font-display font-bold text-amber-400 mt-1 truncate">
            {world.teams[0]?.name ?? '—'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-1">
            {world.teams[0]?.vrsPoints ?? 0} pontos VRS
          </div>
        </div>
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Atletas no Mercado</div>
          <div className="text-2xl font-display font-bold text-white mt-1 font-mono">
            {world.freeAgents.length + world.transferListed.length}
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-1">
            Negociações abertas 24/7
          </div>
        </div>
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">Torneios Ativos</div>
          <div className="text-2xl font-display font-bold text-white mt-1 font-mono">
            {world.tournaments.filter((t) => t.status !== 'finished').length}
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-1">
            Divisões e Copas diárias
          </div>
        </div>
      </div>

      {/* Jornal Dinâmico + Top 5 VRS Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-amber-400" />
              <h2 className="text-xl font-display font-bold text-white">
                Jornal Dinâmico
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0E14] border border-slate-800 rounded-md">
              {(['ALL', 'MAJOR', 'ZEBRA', 'MERCADO', 'RANKING', 'TEMPORADA'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    onClick={() => setNewsFilter(cat)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      newsFilter === cat
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cat === 'ALL' ? 'Todas' : cat}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-800/70">
            {filteredNews.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Nenhuma manchete registrada nesta categoria ainda.
              </div>
            ) : (
              filteredNews.slice(0, 10).map((item) => (
                <article key={item.id} className="p-5 hover:bg-slate-800/20 transition-colors space-y-1.5">
                  <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                    <span className="text-amber-400 font-semibold">{item.category}</span>
                    <span>·</span>
                    <span>{formatBrtShort(item.timestamp)}</span>
                  </div>
                  <h3 className="text-base font-semibold text-white leading-snug">
                    {item.headline}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.body}</p>
                </article>
              ))
            )}
          </div>
        </div>

        {/* Right: Top 5 Mundial & Hall da Fama Quick Card */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-xl font-display font-bold text-white">
                Top 8 Ranking VRS
              </h2>
              <button
                onClick={() => onNavigate('ranking')}
                className="text-xs text-amber-400 hover:text-amber-300 font-medium"
              >
                Ver todos
              </button>
            </div>
            <div className="divide-y divide-slate-800/70">
              {world.teams.slice(0, 8).map((team) => (
                <div
                  key={team.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-slate-500 w-5 text-right">
                      #{team.vrsRank}
                    </span>
                    <TeamLogo
                      tag={team.tag}
                      primaryColor={team.primaryColor}
                      secondaryColor={team.secondaryColor}
                      emblemStyle={team.emblemStyle}
                      size={26}
                    />
                    <span className="font-semibold text-slate-100 truncate">
                      {team.name}
                    </span>
                  </div>
                  <div className="font-mono text-right shrink-0">
                    <span className="text-white font-semibold">{team.vrsPoints}</span>
                    <span
                      className={`ml-2 text-[11px] ${
                        team.vrsDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {team.vrsDelta >= 0 ? `+${team.vrsDelta}` : team.vrsDelta}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {world.hallOfFame[0] && (
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex items-center gap-2 text-amber-400">
                <Trophy className="w-4 h-4" />
                <span className="text-xs font-mono font-semibold">
                  Último Campeão Eternizado (Temp. {world.hallOfFame[0].seasonNumber})
                </span>
              </div>
              <div className="text-lg font-display font-bold text-white">
                {world.hallOfFame[0].div1ChampionName} (Div. 1)
              </div>
              {world.hallOfFame[0].majorChampionName && (
                <div className="text-xs text-slate-300">
                  Major Champion: {world.hallOfFame[0].majorChampionName}
                </div>
              )}
              <div className="text-xs font-mono text-slate-400">
                MVP: {world.hallOfFame[0].mvpNickname} [{world.hallOfFame[0].mvpTeamTag}] · Rating {world.hallOfFame[0].mvpRating}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
