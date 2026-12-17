import React, { useMemo, useState } from 'react';
import { Match, Team, Tournament, WorldSnapshot } from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { BracketTree } from '../BracketTree.tsx';
import { ArgentineStagePanel } from '../ArgentineStagePanel.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { Trophy, Calendar, Users } from 'lucide-react';

interface TournamentsViewProps {
  world: WorldSnapshot;
  teamsMap: Record<string, Team>;
  onOpenMatch: (matchId: string) => void;
  onRefresh: () => void;
}

function formatBrt(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} BRT`;
}

export const TournamentsView: React.FC<TournamentsViewProps> = ({
  world,
  teamsMap,
  onOpenMatch,
  onRefresh,
}) => {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'divisions' | 'cups' | 'director'>('divisions');
  const [selectedDiv, setSelectedDiv] = useState<number>(
    world.myTeamId && teamsMap[world.myTeamId] ? teamsMap[world.myTeamId].division : 1
  );
  const [selectedCupId, setSelectedCupId] = useState<string | null>(null);
  const [cupFilter, setCupFilter] = useState<'active' | 'cycle' | 'relegation' | 'regional' | 'masters' | 'major' | 'finished'>('active');
  const [feedback, setFeedback] = useState<string | null>(null);

  const myTeam = world.myTeamId ? teamsMap[world.myTeamId] : null;

  const divTeams = world.teams
    .filter((t) => t.division === selectedDiv)
    .sort(
      (a, b) =>
        b.divisionPoints - a.divisionPoints ||
        (b.divisionRegWins ?? b.divisionWins) - (a.divisionRegWins ?? a.divisionWins) ||
        b.divisionRoundsWon - b.divisionRoundsLost - (a.divisionRoundsWon - a.divisionRoundsLost) ||
        b.vrsPoints - a.vrsPoints
    );

  const activeArgentineStage =
    world.tournaments.find(
      (t) =>
        t.divisionFilter === selectedDiv &&
        t.format === 'Argentino' &&
        t.status !== 'finished'
    ) ??
    world.tournaments
      .filter((t) => t.divisionFilter === selectedDiv && t.format === 'Argentino')
      .sort((a, b) => (b.startedAt ?? b.scheduledAt) - (a.startedAt ?? a.scheduledAt))[0];

  const allCups = world.tournaments.filter((t) => t.tier !== 'Divisão');
  const cups = useMemo(() => {
    const filtered = allCups.filter((c) => {
      if (cupFilter === 'active') return c.status !== 'finished';
      if (cupFilter === 'cycle') {
        return (
          c.status !== 'finished' &&
          (c.tier === 'Open' ||
            c.tier === 'Contender' ||
            c.tier === 'Brawl' ||
            c.tier === 'Showdown' ||
            c.tier === 'Premier')
        );
      }
      if (cupFilter === 'relegation') return c.tier === 'Relegation';
      if (cupFilter === 'regional') return c.tier === 'Regional';
      if (cupFilter === 'masters') return c.tier === 'Masters';
      if (cupFilter === 'major') return c.tier === 'RMR' || c.tier === 'Major';
      return c.status === 'finished';
    });
    return filtered.length > 0 ? filtered : allCups;
  }, [allCups, cupFilter]);

  const activeCup: Tournament | undefined =
    cups.find((c) => c.id === selectedCupId) ?? cups[0];

  const matchesMap = useMemo(() => {
    const map: Record<string, Match> = {};
    for (const m of world.upcomingMatches) map[m.id] = m;
    for (const m of world.recentMatches) map[m.id] = m;
    for (const m of world.liveMatches) map[m.id] = m;
    return map;
  }, [world.liveMatches, world.recentMatches, world.upcomingMatches]);

  const handleJoinCup = async (tournamentId: string) => {
    setFeedback(null);
    try {
      const res = await authFetch('/api/tournaments/join', {
        method: 'POST',
        body: JSON.stringify({ tournamentId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível inscrever.');
      setFeedback('Inscrição confirmada no torneio!');
      onRefresh();
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao inscrever equipe.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">
            {t('tour.title')}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {t('tour.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
          <button
            onClick={() => setSubTab('divisions')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'divisions'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('tour.tabDivisions')}
          </button>
          <button
            onClick={() => setSubTab('cups')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'cups'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('tour.tabCups')}
          </button>
          <button
            onClick={() => setSubTab('director')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'director'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {t('tour.tabCalendar')}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="bg-[#151C28] border border-amber-500/40 rounded px-4 py-2.5 text-xs text-amber-300">
          {feedback}
        </div>
      )}

      {subTab === 'divisions' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
              {[1, 2, 3, 4, 5].map((d) => (
                <button
                  key={d}
                  onClick={() => setSelectedDiv(d)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                    selectedDiv === d
                      ? 'bg-[#1E293B] text-amber-400 border border-amber-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t('tour.division')} {d}
                </button>
              ))}
            </div>
            <div className="text-xs font-mono text-slate-400">
              Zona A & B (24/7) · 8 rodadas + Playoffs Ouro & Prata · OT: 3V / 2 V-OT / 1 D-OT / 0 D · 19:30 BRT Relegation
            </div>
          </div>

          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-display font-bold text-white">
                Tabela Acumulada — Divisão {selectedDiv}
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                Top 3 desafiam acesso · Bottom 3 defendem vaga no Relegation (19:30 BRT)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-3">{t('tour.colOrg')}</th>
                    <th className="py-3 px-3 text-right">J</th>
                    <th className="py-3 px-3 text-right" title="Vitórias no Tempo Normal (3 pts)">V</th>
                    <th className="py-3 px-3 text-right" title="Vitórias no Overtime (2 pts)">V-OT</th>
                    <th className="py-3 px-3 text-right" title="Derrotas no Overtime (1 pt)">D-OT</th>
                    <th className="py-3 px-3 text-right">D</th>
                    <th className="py-3 px-3 text-right">SG</th>
                    <th className="py-3 px-3 text-right">VRS</th>
                    <th className="py-3 px-4 text-right">PTS</th>
                    <th className="py-3 px-4 text-right">{t('tour.colZone')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs font-mono tabular-nums">
                  {divTeams.map((team, idx) => {
                    const pos = idx + 1;
                    const sg = team.divisionRoundsWon - team.divisionRoundsLost;
                    const isPromote = pos <= 3 && selectedDiv > 1;
                    const isChamp = pos === 1 && selectedDiv === 1;
                    const isRelegate = pos >= 14 && selectedDiv < 5;
                    const isMine = team.id === world.myTeamId;
                    const recentlyPromoted = Boolean(
                      team.promotedAt && world.serverTime - team.promotedAt < 24 * 60 * 60 * 1000
                    );
                    const regWins = team.divisionRegWins ?? team.divisionWins;
                    const otWins = team.divisionOtWins ?? 0;
                    const otLosses = team.divisionOtLosses ?? 0;
                    const regLosses = Math.max(0, team.divisionLosses - otLosses);

                    return (
                      <tr
                        key={team.id}
                        className={`hover:bg-slate-800/30 transition-colors ${
                          isMine ? 'bg-amber-500/10' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4 text-slate-400">{pos}</td>
                        <td className="py-2.5 px-3 font-sans">
                          <div className="flex items-center gap-2.5">
                            <TeamLogo
                              tag={team.tag}
                              primaryColor={team.primaryColor}
                              secondaryColor={team.secondaryColor}
                              emblemStyle={team.emblemStyle}
                              size={24}
                            />
                            <span className="font-semibold text-white">
                              {team.name}
                            </span>
                            {recentlyPromoted && (
                              <span className="text-[10px] font-mono font-semibold text-emerald-400">
                                ↑ SUBIU
                              </span>
                            )}
                            {isMine && (
                              <span className="text-[11px] font-mono text-amber-400">
                                {t('rank.yourTeam')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300">{team.divisionPlayed}</td>
                        <td className="py-2.5 px-3 text-right text-emerald-400">{regWins}</td>
                        <td className="py-2.5 px-3 text-right text-sky-400">{otWins}</td>
                        <td className="py-2.5 px-3 text-right text-amber-300/80">{otLosses}</td>
                        <td className="py-2.5 px-3 text-right text-rose-400">{regLosses}</td>
                        <td className="py-2.5 px-3 text-right text-slate-300">
                          {sg >= 0 ? `+${sg}` : sg}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-400">#{team.vrsRank}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-white">
                          {team.divisionPoints}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {isChamp ? (
                            <span className="text-amber-400">Título + VRS</span>
                          ) : isPromote ? (
                            <span className="text-emerald-400">Acesso Div. {selectedDiv - 1}</span>
                          ) : isRelegate ? (
                            <span className="text-rose-400">Relegation 19:30</span>
                          ) : pos <= 3 ? (
                            <span className="text-sky-400">Bônus Top 3</span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {activeArgentineStage && (
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-[11px] font-mono text-amber-400">
                    ETAPA DE DIVISÃO · ZONA A & B · DIVISÃO {selectedDiv} · PREMIAÇÃO ${activeArgentineStage.prizePool.toLocaleString('pt-BR')}
                  </div>
                  <h3 className="text-lg font-display font-bold text-white">
                    {activeArgentineStage.name}
                  </h3>
                </div>
                <div className="text-xs font-mono text-slate-400">
                  {world.divisionCycles?.[selectedDiv]?.nextCycleAt
                    ? `Próximo sorteio: ${formatBrt(world.divisionCycles[selectedDiv].nextCycleAt!)}`
                    : 'Todos os 16 clubes em atividade simultânea'}
                </div>
              </div>
              <ArgentineStagePanel
                tournament={activeArgentineStage}
                teamsMap={teamsMap}
                matchesMap={matchesMap}
                myTeamId={world.myTeamId}
                onOpenMatch={onOpenMatch}
              />
            </div>
          )}
        </div>
      )}

      {subTab === 'cups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Cup List + Fixed BRT Schedule */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2.5">
              <div className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {t('tour.calendarTitle')}
              </div>
              <div className="text-xs font-mono text-slate-300 space-y-1.5 leading-relaxed">
                <div>
                  <span className="text-emerald-400 font-semibold">Etapas de Divisão (24/7):</span>{' '}
                  16 clubes por divisão em Zona A (8) + Zona B (8) · 7 rodadas intra-zona + Rodada 8 Clássicos Interzonais com OT (3V / 2 V-OT / 1 D-OT / 0 D) + Playoffs paralelos Chave Ouro (Top 4 · Final MD3) & Chave Prata (Sobrevivência) · Ninguém fica parado!
                </div>
                <div>
                  <span className="text-violet-400 font-semibold">19:30 BRT (Diário) · Relegation:</span>{' '}
                  Top 3 do dia vs Bottom 3 da divisão acima (Div 5↔4, 4↔3, 3↔2 e 2↔1) · Suíça 6 clubes 2V/2D · Acesso imediato + Bônus em caixa.
                </div>
                <div>
                  <span className="text-amber-400 font-semibold">21:00 BRT (Diário) · Masters:</span>{' '}
                  ApexCS Masters Top 16 VRS Global · Suíça 3V/3D + Winner/Lower ($350.000 · pausa nos dias de RMR e Major).
                </div>
                <div>
                  <span className="text-teal-400 font-semibold">22:15 BRT (Diário · pós-Masters) · Copas Regionais:</span>{' '}
                  Copa das Américas · Euro Championship · APAC Cup (Top 8 da região · $120.000 · peso 1.45x VRS · rotatividade com elenco de 10 atletas · não ocorre nos dias de RMR e Major).
                </div>
                <div>
                  <span className="text-sky-400 font-semibold">Dia 5 · 20:00 BRT · RMR Regional:</span>{' '}
                  8 desafiantes (3 Américas · 3 Europa · 2 APAC) · Suíça 2V/2D (4 vagas ao Major).
                </div>
                <div>
                  <span className="text-rose-400 font-semibold">Dia 6 · 20:00 BRT · Major:</span>{' '}
                  12 diretos regionais (6 AM · 4 EU · 2 APAC) + 4 do RMR ($1.000.000).
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
              {(
                [
                  ['active', t('tour.filterActive')],
                  ['cycle', t('tour.filterCycle')],
                  ['relegation', 'Relegation'],
                  ['regional', 'Regionais'],
                  ['masters', t('tour.filterMasters')],
                  ['major', t('tour.filterMajor')],
                  ['finished', t('tour.filterFinished')],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCupFilter(key)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    cupFilter === key
                      ? 'bg-[#1E293B] text-amber-400 border border-amber-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="bg-[#121722] border border-slate-800 rounded-lg divide-y divide-slate-800/70 max-h-[580px] overflow-y-auto">
              {cups.map((c) => {
                const isMyCup = Boolean(world.myTeamId && c.participantIds.includes(world.myTeamId));
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedCupId(c.id)}
                    className={`w-full text-left p-4 hover:bg-slate-800/30 transition-colors space-y-1 cursor-pointer ${
                      activeCup?.id === c.id ? 'bg-[#18202E]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span
                        className={
                          c.status === 'live'
                            ? 'text-rose-400 font-semibold'
                            : c.status === 'upcoming'
                            ? 'text-amber-400'
                            : 'text-slate-500'
                        }
                      >
                        {c.status === 'live'
                          ? 'AO VIVO'
                          : c.status === 'upcoming'
                          ? 'EM BREVE'
                          : 'ENCERRADO'}
                        {c.cycleNumber ? ` · C${c.cycleNumber}` : ''}
                      </span>
                      <span className="text-slate-400 tabular-nums">${c.prizePool.toLocaleString('pt-BR')}</span>
                    </div>
                    <div className="text-sm font-semibold text-white flex items-center justify-between gap-2">
                      <span className="truncate">{c.name}</span>
                      {isMyCup && (
                        <span className="text-[10px] font-mono text-amber-400 shrink-0">SEU CLUBE</span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {c.tier}
                      {c.divisionFilter ? ` (Div ${c.divisionFilter})` : ''} ·{' '}
                      {c.format === 'Argentino'
                        ? 'Zona A & B (OT) + Ouro/Prata'
                        : c.tier === 'RMR'
                        ? 'Suíça 2V/2D'
                        : c.hasDoubleElim
                        ? 'Suíça + Winner/Lower'
                        : c.swissTable.length > 0
                        ? 'Suíça 2V/2D + Top 4 MD3'
                        : c.format}{' '}
                      · {formatBrt(c.scheduledAt)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Active Cup Details (Swiss + Playoffs Bracket Tree) */}
          <div className="lg:col-span-8">
            {activeCup ? (
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-amber-400">
                      {activeCup.tier}
                      {activeCup.divisionFilter ? ` · Divisão ${activeCup.divisionFilter}` : ''} ·{' '}
                      {activeCup.format === 'Argentino'
                        ? 'Zona A & B (8 rodadas · OT 3/2/1/0) + Playoffs Ouro & Prata'
                        : activeCup.tier === 'RMR'
                        ? `Fase Suíça (${activeCup.winsToQualify ?? 2}V/${activeCup.lossesToEliminate ?? 2}D) · 4 vagas ao Major`
                        : activeCup.tier === 'Relegation'
                        ? `Fase Suíça 6 clubes (${activeCup.winsToQualify ?? 2}V garante Div. ${activeCup.relegationUpperDiv ?? 1} / ${activeCup.lossesToEliminate ?? 2}D vai para Div. ${(activeCup.relegationUpperDiv ?? 1) + 1})`
                        : activeCup.swissTable.length > 0 && activeCup.hasDoubleElim
                        ? `Fase Suíça (${activeCup.winsToQualify ?? 3}V/${activeCup.lossesToEliminate ?? 3}D) + Winner & Lower`
                        : activeCup.swissTable.length > 0
                        ? `Fase Suíça (${activeCup.winsToQualify ?? 2}V/${activeCup.lossesToEliminate ?? 2}D) + Playoffs Top 4 MD3`
                        : activeCup.hasDoubleElim
                        ? 'Chaveamento Duplo (Winner & Lower)'
                        : 'Eliminatória Simples'}{' '}
                      · {activeCup.matchFormat}
                    </div>
                    <h2 className="text-2xl font-display font-bold text-white">
                      {activeCup.name}
                    </h2>
                    <p className="text-xs text-slate-400">{activeCup.description}</p>
                  </div>
                  {world.myTeamId &&
                    activeCup.status === 'upcoming' &&
                    activeCup.tier !== 'Major' &&
                    activeCup.tier !== 'Masters' &&
                    activeCup.tier !== 'RMR' &&
                    activeCup.tier !== 'Relegation' &&
                    activeCup.tier !== 'Regional' &&
                    (!activeCup.divisionFilter || !myTeam || myTeam.division === activeCup.divisionFilter) &&
                    !activeCup.participantIds.includes(world.myTeamId) && (
                      <button
                        onClick={() => handleJoinCup(activeCup.id)}
                        className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {t('tour.joinCup')}
                      </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300 border-y border-slate-800 py-3">
                  <span className="tabular-nums">{t('tour.prize')}: ${activeCup.prizePool.toLocaleString('pt-BR')}</span>
                  <span>·</span>
                  <span className="tabular-nums">{t('tour.teams')}: {activeCup.participantIds.length}/{activeCup.maxTeams}</span>
                  <span>·</span>
                  <span className="tabular-nums">{t('tour.start')}: {formatBrt(activeCup.scheduledAt)}</span>
                </div>

                {activeCup.format === 'Argentino' && activeCup.argentineStage ? (
                  <ArgentineStagePanel
                    tournament={activeCup}
                    teamsMap={teamsMap}
                    matchesMap={matchesMap}
                    myTeamId={world.myTeamId}
                    onOpenMatch={onOpenMatch}
                  />
                ) : (activeCup.bracketSlots && activeCup.bracketSlots.length > 0) ||
                activeCup.swissTable.length > 0 ? (
                  <BracketTree
                    key={activeCup.id}
                    tournament={activeCup}
                    teamsMap={teamsMap}
                    matchesMap={matchesMap}
                    myTeamId={world.myTeamId}
                    onOpenMatch={onOpenMatch}
                  />
                ) : activeCup.brackets.length > 0 ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-white">Chaves & Confrontos</h3>
                    {activeCup.brackets.map((br) => (
                      <div key={br.name} className="space-y-2">
                        <div className="text-xs font-mono text-amber-400">{br.name}</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {br.matchIds.map((mid) => {
                            const m = matchesMap[mid];
                            if (!m) return null;
                            const activeMap = m.maps[m.currentMapIndex] ?? m.maps[0];
                            const scoreDisplay =
                              m.status === 'scheduled'
                                ? formatBrt(m.scheduledAt)
                                : m.status === 'live'
                                ? `${activeMap?.scoreA ?? 0}:${activeMap?.scoreB ?? 0} (R${activeMap?.currentRound ?? 0})`
                                : m.format === 'MD3'
                                ? `${m.mapsWonA}-${m.mapsWonB}`
                                : `${m.maps[0]?.scoreA ?? 0}:${m.maps[0]?.scoreB ?? 0}`;
                            return (
                              <button
                                key={mid}
                                onClick={() => onOpenMatch(mid)}
                                className="text-left bg-[#0B0E14] hover:bg-[#161E2B] border border-slate-800 rounded p-3 flex items-center justify-between text-xs cursor-pointer"
                              >
                                <span className="font-semibold text-white">
                                  {teamsMap[m.teamAId]?.tag} vs {teamsMap[m.teamBId]?.tag}
                                </span>
                                <span
                                  className={`font-mono font-semibold tabular-nums ${
                                    m.status === 'live' ? 'text-rose-400' : 'text-amber-400'
                                  }`}
                                >
                                  {scoreDisplay}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-amber-400" />
                      Equipes Confirmadas
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {activeCup.participantIds.map((id) => {
                        const t = teamsMap[id];
                        if (!t) return null;
                        return (
                          <div
                            key={id}
                            className="bg-[#0B0E14] border border-slate-800 rounded p-2.5 flex items-center gap-2 text-xs"
                          >
                            <TeamLogo
                              tag={t.tag}
                              primaryColor={t.primaryColor}
                              emblemStyle={t.emblemStyle}
                              size={22}
                            />
                            <span className="text-slate-200 font-medium truncate">
                              {t.name}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {subTab === 'director' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
            <div className="flex items-center gap-3">
              <img
                src="/src/assets/images/trophy_major_cup_1797115623531.jpg"
                alt="Troféu Oficial ApexCS Major"
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-md object-cover border border-slate-700"
              />
              <div>
                <div className="text-xs font-mono text-amber-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Calendário Oficial da Temporada {world.seasonNumber}
                </div>
                <h2 className="text-2xl font-display font-bold text-white">
                  RMR Play-In & Major Championship
                </h2>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {world.majorDirector.rationale}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs bg-[#0B0E14] border border-slate-800 rounded p-3.5">
              <div>
                <div className="text-slate-500">COPAS REGIONAIS (DIÁRIAS PÓS-MASTERS)</div>
                <div className="text-sm font-bold text-teal-400 mt-0.5 tabular-nums">
                  {world.majorDirector.regionalCupsScheduledAt
                    ? formatBrt(world.majorDirector.regionalCupsScheduledAt)
                    : 'Todo dia às 22:15 BRT'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">AM · EU · APAC ($120k · 1.45x VRS · exceto RMR/Major)</div>
              </div>
              <div>
                <div className="text-slate-500">MAJOR RMR PLAY-IN</div>
                <div className="text-sm font-bold text-amber-400 mt-0.5 tabular-nums">
                  {world.majorDirector.rmrScheduledAt
                    ? formatBrt(world.majorDirector.rmrScheduledAt)
                    : 'Dia 5 às 20:00 BRT'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">3 AM · 3 EU · 2 APAC → 4 vagas</div>
              </div>
              <div>
                <div className="text-slate-500">MAJOR CHAMPIONSHIP</div>
                <div className="text-sm font-bold text-white mt-0.5 tabular-nums">
                  {world.majorDirector.scheduledAt
                    ? formatBrt(world.majorDirector.scheduledAt)
                    : 'Dia 6 às 20:00 BRT'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">6 AM · 4 EU · 2 APAC + 4 RMR ($1M)</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 font-mono text-xs bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div>
                <div className="text-slate-500">ESTABILIDADE VRS</div>
                <div className="text-lg font-bold text-emerald-400 tabular-nums">
                  {world.majorDirector.stabilityScore}%
                </div>
              </div>
              <div>
                <div className="text-slate-500">TEMPORADA</div>
                <div className="text-lg font-bold text-white tabular-nums">
                  {world.majorDirector.seasonProgressPct}%
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <h2 className="text-xl font-display font-bold text-white">
                {t('tour.hallOfFame')}
              </h2>
            </div>
            <div className="divide-y divide-slate-800/70">
              {world.hallOfFame.map((entry) => (
                <div key={entry.seasonNumber} className="p-5 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-mono">
                    <span className="text-amber-400 font-semibold">
                      {t('subbar.season')} {entry.seasonNumber}
                    </span>
                    <span className="text-slate-500">{formatBrt(entry.endedAt)}</span>
                  </div>
                  <div className="text-sm font-semibold text-white">
                    Campeão Divisão 1: {entry.div1ChampionName} [{entry.div1ChampionTag}]
                    {entry.majorChampionName
                      ? ` · Major: ${entry.majorChampionName} [${entry.majorChampionTag}]`
                      : ''}
                  </div>
                  <div className="font-mono text-slate-400">
                    MVP: {entry.mvpNickname} [{entry.mvpTeamTag}] (Rating {entry.mvpRating})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
