import React, { useState } from 'react';
import { CSMap, OFFICIAL_MAPS, Team, WorldSnapshot } from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { VrsSparkline } from '../PlayerCharts.tsx';
import { authFetch } from '../../lib/firebase.ts';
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
  const [search, setSearch] = useState('');
  const [divFilter, setDivFilter] = useState<number | 'ALL'>('ALL');
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [scrimMap, setScrimMap] = useState<CSMap>('Mirage');
  const [scrimBusy, setScrimBusy] = useState(false);
  const [scrimMsg, setScrimMsg] = useState<string | null>(null);

  const myTeam = world.myTeamId ? world.teams.find((t) => t.id === world.myTeamId) : null;
  const selectedTeam: Team | null = selectedTeamId
    ? world.teams.find((t) => t.id === selectedTeamId) ?? null
    : null;

  const filtered = world.teams.filter((t) => {
    const matchesDiv = divFilter === 'ALL' || t.division === divFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || t.name.toLowerCase().includes(q) || t.tag.toLowerCase().includes(q);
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
            Ranking Mundial VRS
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Classificação global dinâmica de todas as 80 organizações. Clique em qualquer equipe (IA ou jogador real) para ver títulos, histórico de colocações nos campeonatos e desafiar para Scrim.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar time ou tag..."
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
                {d === 'ALL' ? 'Todos' : `Div ${d}`}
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
                      · Jogador Real
                    </span>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-400">
                  #{selectedTeam.vrsRank} VRS · Divisão {selectedTeam.division} · Liga: {selectedTeam.divisionWins}V-{selectedTeam.divisionLosses}D · Entrosamento: {selectedTeam.chemistry}% · Estilo: {selectedTeam.tactics.style}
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
                    Desafiar Scrim MD1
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
              <div className="text-[11px] text-slate-400">Títulos Conquistados</div>
              <div className="text-lg font-bold text-amber-400 tabular-nums mt-0.5 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 shrink-0" />
                {selectedTeam.titlesWon}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-400">Campeonatos Disputados</div>
              <div className="text-lg font-bold text-white tabular-nums mt-0.5">
                {selectedHistory.length}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-400">Pódios (Top 3)</div>
              <div className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                {selectedPodiums}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-slate-400">Melhor Posição</div>
              <div className="text-lg font-bold text-sky-400 tabular-nums mt-0.5">
                {selectedBestFinish ? `${selectedBestFinish}º lugar` : '—'}
              </div>
            </div>
          </div>

          {/* Championship History Table */}
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">
                Histórico de Campeonatos & Posições Finais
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
                <th className="py-3 px-4">Pos</th>
                <th className="py-3 px-3">Equipe</th>
                <th className="py-3 px-3">Divisão</th>
                <th className="py-3 px-3">Manager</th>
                <th className="py-3 px-3 text-right">Títulos</th>
                <th className="py-3 px-3 text-right">Tendência</th>
                <th className="py-3 px-3 text-right">Variação</th>
                <th className="py-3 px-4 text-right">Pontos VRS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
              {filtered.map((t) => {
                const isMine = t.id === world.myTeamId;
                const isSelected = t.id === selectedTeamId;
                const rivalryVal = myTeam?.rivalries?.[t.id] ?? 0;
                const lastCamp = t.tournamentHistory?.[0];
                return (
                  <tr
                    key={t.id}
                    onClick={() => {
                      setSelectedTeamId(t.id);
                      setScrimMsg(null);
                    }}
                    className={`cursor-pointer hover:bg-slate-800/30 transition-colors ${
                      isSelected ? 'bg-amber-500/15' : isMine ? 'bg-amber-500/10' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-bold text-slate-300 tabular-nums">
                      #{t.vrsRank}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="flex items-center gap-2.5">
                        <TeamLogo
                          tag={t.tag}
                          primaryColor={t.primaryColor}
                          secondaryColor={t.secondaryColor}
                          emblemStyle={t.emblemStyle}
                          size={26}
                        />
                        <div>
                          <div className="font-semibold text-white">
                            {t.name}{' '}
                            {isMine && (
                              <span className="text-[11px] font-mono text-amber-400">
                                (Seu Time)
                              </span>
                            )}
                            {rivalryVal >= 40 && !isMine && (
                              <span className="text-[11px] font-mono text-rose-400 ml-1">
                                · CLÁSSICO
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {t.tag} · {t.region}
                            {lastCamp ? ` · Último: ${lastCamp.placementLabel} (${lastCamp.tier})` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">Divisão {t.division}</td>
                    <td className="py-2.5 px-3 font-sans text-slate-400">
                      {t.managerName}
                      {t.isHuman ? ' (Player)' : ''}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-400 tabular-nums">
                      {t.titlesWon}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <VrsSparkline values={t.vrsHistory} />
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                        t.vrsDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {t.vrsDelta >= 0 ? `+${t.vrsDelta}` : t.vrsDelta}
                    </td>
                    <td className="py-2.5 px-4 text-right font-bold text-white tabular-nums">
                      {t.vrsPoints}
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
