import React, { useMemo, useState } from 'react';
import { Match, NewsItem, Team, Tournament, WorldSnapshot } from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { useI18n } from '../../lib/i18n.tsx';
import { formatTeamRegionBadge } from '../../lib/regions.ts';
import { ChevronRight, Gift } from 'lucide-react';

interface HomeViewProps {
  world: WorldSnapshot;
  teamsMap: Record<string, Team>;
  onOpenMatch: (matchId: string) => void;
  onNavigate: (tab: 'home' | 'live' | 'tournaments' | 'ranking' | 'team' | 'market') => void;
  onOpenAuth: () => void;
  onOpenMissions?: () => void;
  claimableMissionsCount?: number;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m`;
  if (hours > 0) return `${pad(hours)}h ${pad(mins)}m`;
  return `${pad(mins)}m ${pad(secs)}s`;
}

function formatBrtShort(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} às ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} BRT`;
}

function formatBrtTimeOnly(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} BRT`;
}

const MATCH_PRIORITY: Record<string, number> = {
  Major: 100,
  RMR: 90,
  Masters: 85,
  Relegation: 82,
  Regional: 80,
  Premier: 75,
  Showdown: 70,
  Brawl: 60,
  Contender: 55,
  Open: 50,
  'Divisão': 40,
  Scrim: 10,
};

export const HomeView: React.FC<HomeViewProps> = ({
  world,
  teamsMap,
  onOpenMatch,
  onNavigate,
  onOpenAuth,
  onOpenMissions,
  claimableMissionsCount = 0,
}) => {
  const { t } = useI18n();
  const [newsFilter, setNewsFilter] = useState<'ALL' | NewsItem['category']>('ALL');
  const myTeam = world.myTeamId ? teamsMap[world.myTeamId] : null;
  const now = world.serverTime;

  const newsCategoryLabels: Record<'ALL' | NewsItem['category'], string> = {
    ALL: t('home.newsAll'),
    MAJOR: t('home.newsMajor'),
    ZEBRA: t('home.newsZebra'),
    MERCADO: t('home.newsMarket'),
    RANKING: t('home.newsRanking'),
    TEMPORADA: t('home.newsSeason'),
  };

  const myLiveMatch = myTeam
    ? world.liveMatches.find((m) => m.teamAId === myTeam.id || m.teamBId === myTeam.id) ?? null
    : null;
  const myNextMatch: Match | null = myTeam
    ? world.upcomingMatches.find((m) => m.teamAId === myTeam.id || m.teamBId === myTeam.id) ?? null
    : null;

  // Sort live matches by importance (user's club first, then Major/RMR/Masters/Div 1)
  const prioritizedLiveMatches = useMemo(() => {
    return [...world.liveMatches].sort((a, b) => {
      if (myTeam) {
        const aMine = a.teamAId === myTeam.id || a.teamBId === myTeam.id ? 1 : 0;
        const bMine = b.teamAId === myTeam.id || b.teamBId === myTeam.id ? 1 : 0;
        if (aMine !== bMine) return bMine - aMine;
      }
      const pA = MATCH_PRIORITY[a.tournamentTier] ?? 20;
      const pB = MATCH_PRIORITY[b.tournamentTier] ?? 20;
      if (pA !== pB) return pB - pA;
      const rankA = Math.min(teamsMap[a.teamAId]?.vrsRank ?? 99, teamsMap[a.teamBId]?.vrsRank ?? 99);
      const rankB = Math.min(teamsMap[b.teamAId]?.vrsRank ?? 99, teamsMap[b.teamBId]?.vrsRank ?? 99);
      return rankA - rankB;
    });
  }, [world.liveMatches, myTeam, teamsMap]);

  const featuredLiveMatches = prioritizedLiveMatches.slice(0, 4);
  const upcomingMatchesPreview = useMemo(() => {
    return [...world.upcomingMatches]
      .sort((a, b) => a.scheduledAt - b.scheduledAt)
      .slice(0, 5);
  }, [world.upcomingMatches]);

  // Active / upcoming non-division cup for schedule context
  const nextDailyCup: Tournament | null = useMemo(() => {
    const cups = world.tournaments
      .filter((t) => t.tier !== 'Divisão' && t.tier !== 'RMR' && t.tier !== 'Major' && t.status !== 'finished')
      .sort((a, b) => a.scheduledAt - b.scheduledAt);
    return cups[0] ?? null;
  }, [world.tournaments]);

  const majorDir = world.majorDirector;
  const rmrTour = useMemo(
    () =>
      world.tournaments.find(
        (t) =>
          (majorDir.rmrTournamentId && t.id === majorDir.rmrTournamentId) ||
          (t.tier === 'RMR' && t.status !== 'finished')
      ) ?? null,
    [world.tournaments, majorDir.rmrTournamentId]
  );
  const majorTour = useMemo(
    () =>
      world.tournaments.find(
        (t) =>
          (majorDir.tournamentId && t.id === majorDir.tournamentId) ||
          (t.tier === 'Major' && t.status !== 'finished')
      ) ??
      world.tournaments.find((t) => t.id === majorDir.tournamentId) ??
      null,
    [world.tournaments, majorDir.tournamentId]
  );

  const seasonCountdown = formatCountdown(world.seasonEndsAt, now);

  // 1. Per-Division Synchronized Cycles + Daily Masters 21:00 BRT + Daily Regional Cups 22:15 BRT
  const dailyCircuitSchedule = useMemo(() => {
    const activeMasters = world.tournaments.find(
      (t) => t.tier === 'Masters' && t.status !== 'finished'
    );
    const activeRegionals = world.tournaments.filter(
      (t) => t.tier === 'Regional' && t.status !== 'finished'
    );
    const activeCycleCups = world.tournaments.filter(
      (t) =>
        t.status !== 'finished' &&
        (t.tier === 'Open' ||
          t.tier === 'Contender' ||
          t.tier === 'Brawl' ||
          t.tier === 'Showdown' ||
          t.tier === 'Premier')
    );
    const myDiv = myTeam?.division ?? null;
    const myDivCycle = myDiv ? world.divisionCycles?.[myDiv] : undefined;
    const myDivActiveCups = myDiv
      ? activeCycleCups.filter((t) => t.divisionFilter === myDiv)
      : [];
    const cycleNum = myDivCycle?.cycleNumber ?? world.circuitCycleNumber ?? 1;
    const nextMastersTs = world.nextMastersAt ?? now;
    const mastersLiveMatches = world.liveMatches.filter((m) => m.tournamentTier === 'Masters').length;
    const regionalLiveMatches = world.liveMatches.filter((m) => m.tournamentTier === 'Regional').length;

    if (activeMasters && activeMasters.status === 'live') {
      return {
        stateLabel: 'Masters ao vivo',
        stateTone: 'text-rose-400',
        timing: `${activeMasters.name} · ${mastersLiveMatches > 0 ? `${mastersLiveMatches} ao vivo` : 'em curso'}`,
        detail:
          activeCycleCups.length > 0
            ? `${activeCycleCups.length} etapas divisionais simultâneas · Regionais às 22:15 BRT`
            : `Top 16 VRS · Suíça 3V/3D + Winner/Lower · $350.000`,
      };
    }

    if (activeRegionals.length > 0) {
      return {
        stateLabel: 'Copas Regionais',
        stateTone: 'text-teal-400',
        timing: `${activeRegionals.length} copas regionais (AM · EU · APAC) · ${regionalLiveMatches > 0 ? `${regionalLiveMatches} ao vivo` : 'em curso'}`,
        detail: `$120.000 por região · peso 1.45x VRS · diárias pós-Masters (exceto RMR/Major)`,
      };
    }

    if (myDiv && myDivCycle?.nextCycleAt && myDivCycle.nextCycleAt > now && myDivActiveCups.length === 0) {
      return {
        stateLabel: `Div ${myDiv} · Sorteio`,
        stateTone: 'text-amber-400',
        timing: `Ciclo #${myDivCycle.cycleNumber + 1} abre em ${formatCountdown(myDivCycle.nextCycleAt, now)} · ${formatBrtTimeOnly(myDivCycle.nextCycleAt)}`,
        detail: `Reembaralhamento dos 16 clubes · Masters 21:00 · Regionais 22:15 BRT`,
      };
    }

    const nextDailyLabel = `Masters em ${formatCountdown(nextMastersTs, now)} (21:00 BRT)`;

    if (activeCycleCups.length > 0) {
      const divLabel = myDiv ? `Div ${myDiv} · Etapa #${cycleNum}` : `Etapas ativas`;
      return {
        stateLabel: divLabel,
        stateTone: 'text-emerald-400',
        timing: `${activeCycleCups.length} divisões em jogo · ${nextDailyLabel}`,
        detail: `Masters Diário 21:00 · Copas Regionais 22:15 BRT · Acesso no fim da temporada`,
      };
    }

    const nextCycleTs = myDivCycle?.nextCycleAt ?? world.nextCircuitCycleAt;
    if (nextCycleTs && nextCycleTs > now) {
      return {
        stateLabel: 'Intervalo 10 min',
        stateTone: 'text-amber-400',
        timing: `Etapa #${cycleNum + 1} abre em ${formatCountdown(nextCycleTs, now)} · ${formatBrtTimeOnly(nextCycleTs)}`,
        detail: `Sorteio Zona A & B · Masters 21:00 · Regionais 22:15 BRT`,
      };
    }

    return {
      stateLabel: 'Masters & Regionais',
      stateTone: 'text-amber-400',
      timing: `${nextDailyLabel} · ${formatBrtShort(nextMastersTs)}`,
      detail: 'Masters 21:00 BRT + Copas Regionais 22:15 BRT todos os dias (exceto RMR/Major)',
    };
  }, [
    world.tournaments,
    world.circuitCycleNumber,
    world.nextCircuitCycleAt,
    world.divisionCycles,
    world.nextMastersAt,
    world.liveMatches,
    myTeam,
    now,
  ]);

  // 2. Major RMR Play-In (Fixed Day 5 at 20:00 BRT, 8-team Swiss 2W/2L)
  const rmrSchedule = useMemo(() => {
    const fixedRmrTs = rmrTour?.scheduledAt ?? majorDir.rmrScheduledAt ?? null;

    if (majorDir.status === 'evaluating') {
      const hasFutureWindow = typeof fixedRmrTs === 'number' && fixedRmrTs > now + 15_000;
      return {
        stateLabel: 'Agendado',
        stateTone: 'text-amber-400',
        timing: hasFutureWindow
          ? `${formatBrtShort(fixedRmrTs)} · em ${formatCountdown(fixedRmrTs, now)}`
          : 'Abertura da Fase Suíça em instantes',
        detail: 'Fase Suíça 8 clubes (2V classifica / 2D elimina) · 4 vagas · $160.000',
      };
    }

    if (majorDir.status === 'rmr_live') {
      const startsInFuture = rmrTour && rmrTour.scheduledAt > now + 15_000 && rmrTour.status === 'upcoming';
      const rmrLiveCount = world.liveMatches.filter((m) => m.tournamentTier === 'RMR').length;
      const qualifiedCount = rmrTour?.swissTable.filter((r) => r.qualified).length ?? 0;
      return {
        stateLabel: startsInFuture ? 'Convocado' : 'Ao vivo',
        stateTone: startsInFuture ? 'text-amber-400' : 'text-rose-400',
        timing: startsInFuture
          ? `Inicia em ${formatCountdown(rmrTour.scheduledAt, now)} · ${formatBrtTimeOnly(rmrTour.scheduledAt)}`
          : rmrLiveCount > 0
          ? `${rmrLiveCount} ${rmrLiveCount === 1 ? 'jogo ao vivo' : 'jogos ao vivo'} · ${qualifiedCount}/4 vagas definidas`
          : `Rodada ${rmrTour?.swissRound ?? 1} em andamento · ${qualifiedCount}/4 classificados`,
        detail: 'Fase Suíça 8 clubes (2V/2D) · decisivos em MD3',
      };
    }

    return {
      stateLabel: 'Encerrado',
      stateTone: 'text-emerald-400',
      timing: `Classificatória da Temporada ${world.seasonNumber} concluída`,
      detail: '4 classificados confirmados junto ao Top 12 VRS',
    };
  }, [majorDir.status, majorDir.rmrScheduledAt, rmrTour, world.seasonNumber, world.liveMatches, now]);

  // 3. ApexCS Major Championship (Fixed Day 6 at 20:00 BRT, 16 teams, $1.000.000)
  const majorSchedule = useMemo(() => {
    const fixedMajorTs = majorTour?.scheduledAt ?? majorDir.scheduledAt ?? null;
    const hasFutureMajor = typeof fixedMajorTs === 'number' && fixedMajorTs > now + 15_000;

    if (majorDir.status === 'evaluating') {
      return {
        stateLabel: 'Agendado',
        stateTone: 'text-slate-300',
        timing: hasFutureMajor
          ? `${formatBrtShort(fixedMajorTs)} · em ${formatCountdown(fixedMajorTs, now)}`
          : 'Inicia no Dia 6 às 20:00 BRT',
        detail: '16 clubes · Suíça 3V/3D + Playoffs LAN · Premiação $1.000.000',
      };
    }

    if (majorDir.status === 'rmr_live') {
      return {
        stateLabel: 'Aguardando RMR',
        stateTone: 'text-amber-400',
        timing: hasFutureMajor
          ? `${formatBrtShort(fixedMajorTs)} · em ${formatCountdown(fixedMajorTs, now)}`
          : 'Começa logo após as 4 vagas do RMR Play-In',
        detail: '12 convidados VRS + 4 vagas do RMR · Premiação $1.000.000',
      };
    }

    if (majorDir.status === 'scheduled') {
      return {
        stateLabel: 'Confirmado',
        stateTone: 'text-amber-400',
        timing: hasFutureMajor
          ? `${formatBrtShort(fixedMajorTs)} · em ${formatCountdown(fixedMajorTs, now)}`
          : 'Abertura das partidas da Fase Suíça em instantes',
        detail: '16 clubes definidos · Roster Lock ativo · $1.000.000',
      };
    }

    if (majorDir.status === 'live') {
      const majorLiveCount = world.liveMatches.filter((m) => m.tournamentTier === 'Major').length;
      return {
        stateLabel: 'Ao vivo',
        stateTone: 'text-rose-400',
        timing:
          majorLiveCount > 0
            ? `${majorLiveCount} ${majorLiveCount === 1 ? 'partida em andamento' : 'partidas em andamento'} no palco principal`
            : 'Campeonato em andamento · confira o chaveamento',
        detail: '16 clubes disputando o troféu e $1.000.000 em premiação',
      };
    }

    const champName = majorTour?.winnerId ? teamsMap[majorTour.winnerId]?.name : null;
    return {
      stateLabel: 'Concluído',
      stateTone: 'text-emerald-400',
      timing: champName
        ? `Campeão: ${champName} · Próximo ciclo em ${seasonCountdown}`
        : `Encerrado · Próximo RMR e Major na Temporada ${world.seasonNumber + 1}`,
      detail: `Nova temporada semanal abre em ${formatBrtShort(world.seasonEndsAt)}`,
    };
  }, [majorDir.status, majorDir.scheduledAt, majorTour, teamsMap, world.liveMatches, world.seasonNumber, world.seasonEndsAt, seasonCountdown, now]);

  const filteredNews =
    newsFilter === 'ALL'
      ? world.news
      : world.news.filter((n) => n.category === newsFilter);

  return (
    <div className="space-y-6">
      {/* 1. Official Broadcast Banner: RMR & Major Schedule (Compact, Crisp, Zero Clutter) */}
      <section className="bg-[#111621] border border-slate-800 rounded-md overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-2 bg-[#0E131D]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300">
            <span className="font-display font-bold text-sm text-white tracking-wide">
              {t('home.circuitSeason')} {world.seasonNumber}
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-400">
              {now >= world.seasonEndsAt
                ? 'Aguardando fim das finais ao vivo para virar a temporada'
                : `${t('home.cycleClosesIn')} ${seasonCountdown}`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="px-3.5 py-2 min-h-[38px] text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('home.btnBrackets')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('live')}
              className="px-3.5 py-2 min-h-[38px] text-xs font-medium bg-[#171E2C] hover:bg-[#1E2738] border border-slate-700/80 text-slate-100 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('home.btnLive')} ({world.liveMatches.length})
            </button>
          </div>
        </div>

        {/* Active Global CS Balance Patch / Circuit Event + Grand Slam Chase */}
        {world.activeGlobalEvent && (
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-800/80 bg-[#0B0E14] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="font-mono font-semibold text-amber-400">
                [{world.activeGlobalEvent.category}]
              </span>
              <span className="font-semibold text-white">{world.activeGlobalEvent.title}</span>
              <span className="text-slate-600 hidden sm:inline">·</span>
              <span className="text-slate-400">{world.activeGlobalEvent.effectsSummary}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400 shrink-0">
              {(() => {
                const gs = world.grandSlam;
                if (!gs) return null;
                const counts = new Map<string, { tag: string; count: number }>();
                for (const w of gs.recentWinners) {
                  const cur = counts.get(w.teamId) ?? { tag: w.teamTag, count: 0 };
                  cur.count += 1;
                  counts.set(w.teamId, cur);
                }
                const leader = Array.from(counts.values()).sort((a, b) => b.count - a.count)[0];
                return (
                  <button
                    type="button"
                    onClick={() => onNavigate('ranking')}
                    className="text-amber-300 hover:text-amber-200 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Grand Slam #{gs.editionNumber}: {leader ? `${leader.tag} (${leader.count}/4)` : '0/4 ($1M)'}
                  </button>
                );
              })()}
            </div>
          </div>
        )}

        {/* Daily CS Weapon Balance Patch (rotates at 00:00 BRT) */}
        {world.activeWeaponMeta && (
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-800/80 bg-[#0D111A] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="font-mono font-bold text-sky-400 whitespace-nowrap">
                META DIÁRIO {world.activeWeaponMeta.patchVersion}
              </span>
              <span className="font-semibold text-white">{world.activeWeaponMeta.title}</span>
              <span className="text-slate-600 hidden sm:inline">·</span>
              <span className="text-emerald-400 font-mono text-[11px]">
                ▲ {world.activeWeaponMeta.buffedNote}
              </span>
              <span className="text-slate-600 hidden md:inline">·</span>
              <span className="text-rose-400/90 font-mono text-[11px] hidden md:inline">
                ▼ {world.activeWeaponMeta.nerfedNote}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
              {(() => {
                const diffMs = Math.max(0, world.activeWeaponMeta.nextPatchAt - now);
                const hrs = Math.floor(diffMs / 3600000);
                const mins = Math.floor((diffMs % 3600000) / 60000);
                return `Próximo patch em ${String(hrs).padStart(2, '0')}h${String(mins).padStart(2, '0')}m`;
              })()}
            </div>
          </div>
        )}

        {/* 3-Column Official BRT Schedule Strip: Daily Cycle + Masters, Fixed RMR, Fixed Major */}
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          <div className="px-4 sm:px-5 py-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400">
                {t('home.card1Title')}
              </span>
              <span className={`text-xs font-mono font-semibold whitespace-nowrap ${dailyCircuitSchedule.stateTone}`}>
                {dailyCircuitSchedule.stateLabel}
              </span>
            </div>
            <div className="text-sm font-semibold text-white leading-snug font-mono tabular-nums">
              {dailyCircuitSchedule.timing}
            </div>
            <div className="text-xs text-slate-400 leading-relaxed">
              {dailyCircuitSchedule.detail}
            </div>
          </div>

          <div className="px-4 sm:px-5 py-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400">
                {t('home.card2Title')}
              </span>
              <span className={`text-xs font-mono font-semibold whitespace-nowrap ${rmrSchedule.stateTone}`}>
                {rmrSchedule.stateLabel}
              </span>
            </div>
            <div className="text-sm font-semibold text-white leading-snug font-mono tabular-nums">
              {rmrSchedule.timing}
            </div>
            <div className="text-xs text-slate-400 leading-relaxed">
              {rmrSchedule.detail}
            </div>
          </div>

          <div className="px-4 sm:px-5 py-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-400">
                {t('home.card3Title')}
              </span>
              <span className={`text-xs font-mono font-semibold whitespace-nowrap ${majorSchedule.stateTone}`}>
                {majorSchedule.stateLabel}
              </span>
            </div>
            <div className="text-sm font-semibold text-white leading-snug font-mono tabular-nums">
              {majorSchedule.timing}
            </div>
            <div className="text-xs text-slate-400 leading-relaxed">
              {majorSchedule.detail}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Matches Scoreboard (First-fold esports action, HLTV-style) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <h1 className="font-display text-xl font-bold text-white tracking-wide">
              {featuredLiveMatches.length > 0 ? t('home.liveMatches') : t('home.nextMatches')}
            </h1>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {featuredLiveMatches.length > 0
                ? `${world.liveMatches.length} ${t('home.inProgress')}`
                : `${world.upcomingMatches.length} ${t('home.scheduled')}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('home.viewAllMatches')}
          </button>
        </div>

        {featuredLiveMatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {featuredLiveMatches.map((match) => {
              const teamA = teamsMap[match.teamAId];
              const teamB = teamsMap[match.teamBId];
              const activeMap = match.maps[match.currentMapIndex] ?? match.maps[0];
              const scoreA = activeMap?.scoreA ?? 0;
              const scoreB = activeMap?.scoreB ?? 0;
              const isMyMatch = myTeam && (match.teamAId === myTeam.id || match.teamBId === myTeam.id);

              return (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => onOpenMatch(match.id)}
                  className={`w-full text-left bg-[#111621] hover:bg-[#161D2B] border rounded-md p-4 transition-colors cursor-pointer ${
                    isMyMatch ? 'border-amber-500/50' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400 mb-3">
                    <span className="truncate">
                      <span className="text-rose-400 font-semibold">{t('home.liveTag')}</span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="text-slate-300">{match.tournamentName}</span>
                    </span>
                    <span className="whitespace-nowrap shrink-0 text-slate-400">
                      {activeMap?.mapName ?? 'TBD'} · {match.format}
                    </span>
                  </div>

                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    {/* Team A */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      {teamA && (
                        <TeamLogo
                          tag={teamA.tag}
                          primaryColor={teamA.primaryColor}
                          secondaryColor={teamA.secondaryColor}
                          emblemStyle={teamA.emblemStyle}
                          size={30}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {teamA?.name ?? 'TBD'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {teamA ? `#${teamA.vrsRank} VRS` : ''}
                        </div>
                      </div>
                    </div>

                    {/* Score Center */}
                    <div className="text-center px-2">
                      <div className="font-mono tabular-nums text-xl font-bold tracking-tight text-white">
                        <span className={scoreA > scoreB ? 'text-amber-400' : 'text-white'}>
                          {scoreA}
                        </span>
                        <span className="mx-1.5 text-slate-600">:</span>
                        <span className={scoreB > scoreA ? 'text-amber-400' : 'text-white'}>
                          {scoreB}
                        </span>
                      </div>
                      {match.format === 'MD3' && (
                        <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {t('home.maps')} {match.mapsWonA}–{match.mapsWonB}
                        </div>
                      )}
                    </div>

                    {/* Team B */}
                    <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {teamB?.name ?? 'TBD'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {teamB ? `#${teamB.vrsRank} VRS` : ''}
                        </div>
                      </div>
                      {teamB && (
                        <TeamLogo
                          tag={teamB.tag}
                          primaryColor={teamB.primaryColor}
                          secondaryColor={teamB.secondaryColor}
                          emblemStyle={teamB.emblemStyle}
                          size={30}
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-[#111621] border border-slate-800 rounded-md divide-y divide-slate-800/80">
            {upcomingMatchesPreview.slice(0, 4).map((match) => {
              const teamA = teamsMap[match.teamAId];
              const teamB = teamsMap[match.teamBId];
              return (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => onOpenMatch(match.id)}
                  className="w-full px-4 py-3 hover:bg-[#161D2B] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-slate-400 truncate">
                      {match.tournamentName} · {match.format}
                    </div>
                    <div className="text-sm font-semibold text-white mt-0.5 truncate">
                      {teamA?.name ?? 'TBD'} vs {teamB?.name ?? 'TBD'}
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-amber-400 whitespace-nowrap shrink-0">
                    {formatBrtTimeOnly(match.scheduledAt)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Manager Club Strip OR Compact Spectator Join Bar (No giant duplicate promo card) */}
      {myTeam ? (
        <section className="bg-[#111621] border border-slate-800 rounded-md p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <TeamLogo
              tag={myTeam.tag}
              primaryColor={myTeam.primaryColor}
              secondaryColor={myTeam.secondaryColor}
              emblemStyle={myTeam.emblemStyle}
              size={42}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-display text-lg font-bold text-white truncate">
                  {myTeam.name}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {formatTeamRegionBadge(myTeam.region)} · {t('subbar.division')} {myTeam.division} · #{myTeam.vrsRank} VRS
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-400 mt-0.5">
                <span className="text-emerald-400 font-semibold">
                  ${myTeam.cash.toLocaleString('pt-BR')}
                </span>
                <span>·</span>
                <span>
                  {myTeam.divisionWins}V-{myTeam.divisionLosses}D ({myTeam.divisionPoints} pts)
                </span>
                <span>·</span>
                <span>
                  {myTeam.titlesWon} {myTeam.titlesWon === 1 ? t('home.titleSingular') : t('home.titlePlural')}
                </span>
                <span>·</span>
                <span>{t('home.chemistry')} {myTeam.chemistry}%</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {(myLiveMatch || myNextMatch) && (
              <button
                type="button"
                onClick={() => onOpenMatch((myLiveMatch ?? myNextMatch)!.id)}
                className="px-3.5 py-2 min-h-[40px] bg-[#0B0E14] hover:bg-[#171E2C] border border-slate-800 rounded text-xs text-slate-200 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span className={myLiveMatch ? 'text-rose-400 font-semibold' : 'text-amber-400 font-mono'}>
                  {myLiveMatch
                    ? t('home.yourLiveMatch')
                    : `${t('home.nextShort')}: ${formatBrtTimeOnly(myNextMatch!.scheduledAt)}`}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </button>
            )}
            {onOpenMissions && (
              <button
                type="button"
                onClick={onOpenMissions}
                className={`px-3.5 py-2 min-h-[40px] border rounded text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                  claimableMissionsCount > 0
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300 hover:bg-amber-500/25'
                    : 'bg-[#0B0E14] hover:bg-[#171E2C] border-slate-800 text-slate-200'
                }`}
              >
                <Gift className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  Missões Diárias
                  {claimableMissionsCount > 0 ? ` (${claimableMissionsCount})` : ''}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('team')}
              className="px-4 py-2 min-h-[40px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('home.manageClub')}
            </button>
          </div>
        </section>
      ) : (
        <section className="bg-[#111621] border border-slate-800 rounded-md px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">
              {t('home.spectatorTitle')}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {t('home.spectatorBody')}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2.5 min-h-[42px] bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('auth.signInGoogle')}
          </button>
        </section>
      )}

      {/* 4. Main Editorial Grid: Newsroom + Agenda (Left 8) | Ranking VRS + Hall of Fame (Right 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: News & Schedule */}
        <div className="lg:col-span-8 space-y-6">
          {/* Newsroom */}
          <section className="bg-[#111621] border border-slate-800 rounded-md overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-white tracking-wide">
                {t('home.latestNews')}
              </h2>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0E14] border border-slate-800 rounded">
                {(['ALL', 'MAJOR', 'ZEBRA', 'MERCADO', 'RANKING', 'TEMPORADA'] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setNewsFilter(cat)}
                      className={`px-2.5 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        newsFilter === cat
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {newsCategoryLabels[cat]}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="divide-y divide-slate-800/80">
              {filteredNews.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  {t('home.noNews')}
                </div>
              ) : (
                filteredNews.slice(0, 8).map((item, idx) => (
                  <article
                    key={item.id}
                    className={`px-4 sm:px-5 py-4 hover:bg-slate-800/20 transition-colors space-y-1 ${
                      idx === 0 ? 'bg-[#141B28]/60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                      <span className="text-amber-400 font-semibold">
                        {newsCategoryLabels[item.category] ?? item.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatBrtShort(item.timestamp)}</span>
                    </div>
                    <h3
                      className={`font-semibold text-white leading-snug ${
                        idx === 0 ? 'text-base sm:text-lg' : 'text-sm sm:text-[15px]'
                      }`}
                    >
                      {item.headline}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{item.body}</p>
                  </article>
                ))
              )}
            </div>
          </section>

          {/* Upcoming Matches Agenda */}
          <section className="bg-[#111621] border border-slate-800 rounded-md overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white tracking-wide">
                {t('home.agendaTitle')}
              </h2>
              {nextDailyCup && (
                <button
                  type="button"
                  onClick={() => onNavigate('tournaments')}
                  className="text-xs font-mono text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('home.nextCup')}: {nextDailyCup.name} · {formatBrtTimeOnly(nextDailyCup.scheduledAt)}
                </button>
              )}
            </div>

            {upcomingMatchesPreview.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {t('home.agendaEmpty')}
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {upcomingMatchesPreview.map((match) => {
                  const teamA = teamsMap[match.teamAId];
                  const teamB = teamsMap[match.teamBId];
                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => onOpenMatch(match.id)}
                      className="w-full px-4 sm:px-5 py-3 hover:bg-[#161D2B] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono tabular-nums text-xs text-slate-400 w-16 shrink-0">
                          {formatBrtTimeOnly(match.scheduledAt).replace(' BRT', '')}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-100 truncate">
                            {teamA?.name ?? 'TBD'}{' '}
                            <span className="text-slate-500 text-xs mx-1">vs</span>{' '}
                            {teamB?.name ?? 'TBD'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {match.tournamentName} · {match.stageLabel} · {match.format}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-600 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar: Top 8 VRS + Latest Champions */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-[#111621] border border-slate-800 rounded-md overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white tracking-wide">
                {t('home.vrsRanking')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('ranking')}
                className="text-xs text-amber-400 hover:text-amber-300 font-medium whitespace-nowrap cursor-pointer"
              >
                {t('home.viewTop80')}
              </button>
            </div>
            <div className="divide-y divide-slate-800/80">
              {world.teams.slice(0, 8).map((team) => (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => onNavigate('ranking')}
                  className="w-full px-4 py-2.5 hover:bg-[#161D2B] transition-colors flex items-center justify-between gap-3 text-xs text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono tabular-nums text-slate-500 w-5 text-right shrink-0">
                      {team.vrsRank}
                    </span>
                    <TeamLogo
                      tag={team.tag}
                      primaryColor={team.primaryColor}
                      secondaryColor={team.secondaryColor}
                      emblemStyle={team.emblemStyle}
                      size={24}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100 truncate">{team.name}</div>
                      {team.titlesWon > 0 && (
                        <div className="text-[10px] font-mono text-slate-500">
                          {team.titlesWon} {team.titlesWon === 1 ? t('home.titleSingular') : t('home.titlePlural')}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-right shrink-0">
                    <span className="text-white font-semibold">{team.vrsPoints}</span>
                    <span
                      className={`ml-2 text-[11px] ${
                        team.vrsDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {team.vrsDelta >= 0 ? `+${team.vrsDelta}` : team.vrsDelta}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Compact Market & Circuit Summary */}
          <section className="bg-[#111621] border border-slate-800 rounded-md divide-y divide-slate-800/80">
            <button
              type="button"
              onClick={() => onNavigate('market')}
              className="w-full px-4 py-3.5 hover:bg-[#161D2B] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <div className="text-xs text-slate-400">{t('home.transferWindow')}</div>
                <div className="text-sm font-semibold text-white mt-0.5 font-mono tabular-nums">
                  {world.freeAgents.length + world.transferListed.length} {t('home.playersAvailable')}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="w-full px-4 py-3.5 hover:bg-[#161D2B] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <div className="text-xs text-slate-400">{t('home.activeCompetitions')}</div>
                <div className="text-sm font-semibold text-white mt-0.5 font-mono tabular-nums">
                  {world.tournaments.filter((tr) => tr.status !== 'finished').length} {t('home.activeTournamentsSummary')}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            </button>
          </section>

          {world.hallOfFame[0] && (
            <section className="bg-[#111621] border border-slate-800 rounded-md p-4 space-y-2">
              <div className="text-xs font-mono text-amber-400 font-semibold">
                {t('home.lastCycle')} {world.hallOfFame[0].seasonNumber}
              </div>
              <div className="text-base font-display font-bold text-white">
                {world.hallOfFame[0].div1ChampionName}
                <span className="text-xs font-sans font-normal text-slate-400 ml-2">
                  {t('home.div1Champ')}
                </span>
              </div>
              {world.hallOfFame[0].majorChampionName && (
                <div className="text-xs text-slate-300">
                  {t('home.majorChamp')}: <span className="text-white font-semibold">{world.hallOfFame[0].majorChampionName}</span>
                </div>
              )}
              <div className="text-xs font-mono tabular-nums text-slate-400">
                MVP: {world.hallOfFame[0].mvpNickname} [{world.hallOfFame[0].mvpTeamTag}] · Rating {world.hallOfFame[0].mvpRating}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
