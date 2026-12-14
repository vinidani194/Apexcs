import React, { useState } from 'react';
import { CSMap, OFFICIAL_MAPS, Team, WorldSnapshot } from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { VrsSparkline } from '../PlayerCharts.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { formatTeamRegionBadge, getCountrySpec } from '../../lib/regions.ts';
import { Search, Swords, Trophy, X } from 'lucide-react';

interface RankingViewProps {
  world: WorldSnapshot;
  onRefresh?: () => void;
  onOpenMatch?: (matchId: string) => void;
}

export const RankingView: React.FC<RankingViewProps> = ({
  world,
  onRefresh,
  onOpenMatch,
}) => {
  const { lang, t } = useI18n();
  const [search, setSearch] = useState('');
  const [divFilter, setDivFilter] = useState<number | 'ALL'>('ALL');
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [scrimMap, setScrimMap] = useState<CSMap>('Mirage');
  const [scrimBusy, setScrimBusy] = useState(false);
  const [scrimMsg, setScrimMsg] = useState<string | null>(null);

  const myTeam = world.myTeamId ? world.teams.find((team) => team.id === world.myTeamId) : null;
  const selectedTeam: Team | null = selectedTeamId
    ? world.teams.find((team) => team.id === selectedTeamId) ?? null
    : null;

  const filtered = world.teams.filter((team) => {
    const matchesDiv = divFilter === 'ALL' || team.division === divFilter;
    const q = search.trim().toLowerCase();
    const countryName = getCountrySpec(team.region)?.names[lang]?.toLowerCase() ?? '';
    const matchesSearch =
      !q ||
      team.name.toLowerCase().includes(q) ||
      team.tag.toLowerCase().includes(q) ||
      team.region.toLowerCase().includes(q) ||
      countryName.includes(q);
    return matchesDiv && matchesSearch;
  });

  const handleScrim = async (targetTeamId: string) => {
    setScrimBusy(true);
    setScrimMsg(null);
    try {
      const res = await authFetch('/api/matches/scrim', {
        method: 'POST',
        body: JSON.stringify({ targetTeamId, mapName: scrimMap }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao agendar Scrim.');
      onRefresh?.();
      if (data.match?.id && onOpenMatch) {
        onOpenMatch(data.match.id);
      } else {
        setScrimMsg(`Treino Scrim em ${scrimMap} agendado para iniciar em segundos!`);
      }
    } catch (err: unknown) {
      setScrimMsg(err instanceof Error ? err.message : 'Erro ao desafiar equipe.');
    } finally {
      setScrimBusy(false);
    }
  };

  const selectedHistory = selectedTeam?.tournamentHistory ?? [];
  const selectedPodiums = selectedHistory.filter((h) => h.placement <= 3).length;
  const selectedBestFinish =
    selectedHistory.length > 0 ? Math.min(...selectedHistory.map((h) => h.placement)) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">
            {t('rank.title')}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {t('rank.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('rank.searchPlaceholder')}
              className="bg-[#121722] border border-slate-800 rounded pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
            {(['ALL', 1, 2, 3, 4, 5] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDivFilter(d)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  divFilter === d
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {d === 'ALL' ? t('rank.all') : `Div ${d}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {scrimMsg && (
        <div className="bg-[#151C28] border border-amber-500/40 rounded px-4 py-2.5 text-xs text-amber-300">
          {scrimMsg}
        </div>
      )}

      {selectedTeam && (
        <div className="bg-[#121722] border border-amber-500/40 rounded-lg overflow-hidden">
          <div className="p-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <TeamLogo
                tag={selectedTeam.tag}
                primaryColor={selectedTeam.primaryColor}
                secondaryColor={selectedTeam.secondaryColor}
                emblemStyle={selectedTeam.emblemStyle}
                size={46}
              />
              <div>
                <div className="text-xl font-display font-bold text-white">
                  {selectedTeam.name} [{selectedTeam.tag}]
                  {selectedTeam.isHuman && (
                    <span className="ml-2 text-xs font-mono text-amber-400 font-normal">
                      · {t('rank.humanTag')}
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-400">
                  {formatTeamRegionBadge(selectedTeam.region)} · #{selectedTeam.vrsRank} VRS · {t('subbar.division')} {selectedTeam.division} · {selectedTeam.divisionWins}V-{selectedTeam.divisionLosses}D · {t('home.chemistry')}: {selectedTeam.chemistry}% · {selectedTeam.tactics.style}
                </div>
                {myTeam && selectedTeam.id !== myTeam.id && (
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Rivalidade com {myTeam.tag}: {myTeam.rivalries?.[selectedTeam.id] ?? 0}/100
                    {(myTeam.rivalries?.[selectedTeam.id] ?? 0) >= 40 ? ' · Clássico Declarado (+35% VRS)' : ''}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              {myTeam && selectedTeam.id !== myTeam.id && (
                <div className="flex items-center gap-2">
                  <select
                    value={scrimMap}
                    onChange={(e) => setScrimMap(e.target.value as CSMap)}
                    className="bg-[#0B0E14] border border-slate-700 rounded px-2 py-1 text-xs text-white"
                  >
                    {OFFICIAL_MAPS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={scrimBusy}
                    onClick={() => handleScrim(selectedTeam.id)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5" />
                    {t('rank.challengeScrim')}
                  </button>
                </div>
              )}

              <button
                onClick={() => setSelectedTeamId(null)}
                aria-label="Fechar histórico da equipe"
                className="p-1.5 bg-[#0B0E14] border border-slate-700 hover:border-slate-500 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 bg-[#0F141D] text-xs font-mono">
            <div className="p-3.5">
              <div className="text-[11px] text-slate-400">{t('rank.titlesWon')}</div>
              <div className="text-lg font-bold text-amber-400 tabular-nums mt-0.5 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 shrink-0" />
                {selectedTeam.titlesWon}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-400">{t('rank.eventsPlayed')}</div>
              <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                {selectedHistory.length}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-400">{t('rank.podiums')}</div>
              <div className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                {selectedPodiums}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-400">{t('rank.bestFinish')}</div>
              <div className="text-lg font-bold text-sky-400 tabular-nums mt-0.5">
                {selectedBestFinish ? `#${selectedBestFinish}` : '—'}
              </div>
            </div>
          </div>

          {/* Championship History Table */}
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">
                {t('rank.historyTitle')}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Últimas {Math.min(12, selectedHistory.length)} participações
              </span>
            </div>

            {selectedHistory.length === 0 ? (
              <div className="bg-[#0B0E14] border border-slate-800 rounded p-4 text-xs text-slate-400">
                Esta equipe ainda não concluiu nenhum campeonato oficial. As colocações aparecerão aqui automaticamente ao fim das copas e temporadas.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-800 rounded">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0B0E14] text-[11px] font-mono text-slate-400">
                      <th className="py-2 px-3">Campeonato</th>
                      <th className="py-2 px-3">Tier</th>
                      <th className="py-2 px-3">Temp.</th>
                      <th className="py-2 px-3">Posição Final</th>
                      <th className="py-2 px-3 text-right">Premiação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                    {selectedHistory.slice(0, 12).map((rec) => {
                      const posCls = rec.isTitle
                        ? 'text-amber-400 font-bold'
                        : rec.placement === 2
                        ? 'text-sky-400 font-semibold'
                        : rec.placement === 3
                        ? 'text-emerald-400 font-semibold'
                        : 'text-slate-300';
                      return (
                        <tr key={`${rec.tournamentId}_${rec.finishedAt}`} className="hover:bg-slate-800/20">
                          <td className="py-2 px-3 font-sans font-medium text-white">
                            {rec.tournamentName}
                          </td>
                          <td className="py-2 px-3 text-slate-400">{rec.tier}</td>
                          <td className="py-2 px-3 text-slate-400 tabular-nums">
                            T{rec.seasonNumber}
                          </td>
                          <td className={`py-2 px-3 tabular-nums ${posCls}`}>
                            {rec.placementLabel}{' '}
                            <span className="text-slate-500 font-normal">
                              / {rec.totalTeams}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right text-emerald-400 tabular-nums">
                            {rec.prizeWon > 0 ? `$${rec.prizeWon.toLocaleString('pt-BR')}` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                <th className="py-3 px-4">{t('rank.colPos')}</th>
                <th className="py-3 px-3">{t('rank.colTeam')}</th>
                <th className="py-3 px-3">{t('rank.colDiv')}</th>
                <th className="py-3 px-3">{t('rank.colManager')}</th>
                <th className="py-3 px-3 text-right">{t('rank.colTitles')}</th>
                <th className="py-3 px-3 text-right">{t('rank.colTrend')}</th>
                <th className="py-3 px-3 text-right">{t('rank.colDelta')}</th>
                <th className="py-3 px-4 text-right">{t('rank.colPoints')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
              {filtered.map((team) => {
                const isMine = team.id === world.myTeamId;
                const isSelected = team.id === selectedTeamId;
                const rivalryVal = myTeam?.rivalries?.[team.id] ?? 0;
                const lastCamp = team.tournamentHistory?.[0];
                return (
                  <tr
                    key={team.id}
                    onClick={() => {
                      setSelectedTeamId(team.id);
                      setScrimMsg(null);
                    }}
                    className={`cursor-pointer hover:bg-slate-800/30 transition-colors ${
                      isSelected ? 'bg-amber-500/15' : isMine ? 'bg-amber-500/10' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-bold text-slate-300 tabular-nums">
                      #{team.vrsRank}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="flex items-center gap-2.5">
                        <TeamLogo
                          tag={team.tag}
                          primaryColor={team.primaryColor}
                          secondaryColor={team.secondaryColor}
                          emblemStyle={team.emblemStyle}
                          size={26}
                        />
                        <div>
                          <div className="font-semibold text-white">
                            {team.name}{' '}
                            {isMine && (
                              <span className="text-[11px] font-mono text-amber-400">
                                {t('rank.yourTeam')}
                              </span>
                            )}
                            {rivalryVal >= 40 && !isMine && (
                              <span className="text-[11px] font-mono text-rose-400 ml-1">
                                · CLÁSSICO
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {team.tag} · {formatTeamRegionBadge(team.region)}
                            {lastCamp ? ` · ${lastCamp.placementLabel} (${lastCamp.tier})` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{t('subbar.division')} {team.division}</td>
                    <td className="py-2.5 px-3 font-sans text-slate-400">
                      {team.managerName}
                      {team.isHuman ? ' (Player)' : ''}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-400 tabular-nums">
                      {team.titlesWon}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <VrsSparkline values={team.vrsHistory} />
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                        team.vrsDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {team.vrsDelta >= 0 ? `+${team.vrsDelta}` : team.vrsDelta}
                    </td>
                    <td className="py-2.5 px-4 text-right font-bold text-white tabular-nums">
                      {team.vrsPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
