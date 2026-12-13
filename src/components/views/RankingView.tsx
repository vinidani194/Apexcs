import React, { useState } from 'react';
import { CSMap, OFFICIAL_MAPS, Team, WorldSnapshot } from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { VrsSparkline } from '../PlayerCharts.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { Search, Swords } from 'lucide-react';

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
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [scrimMap, setScrimMap] = useState<CSMap>('Mirage');
  const [scrimBusy, setScrimBusy] = useState(false);
  const [scrimMsg, setScrimMsg] = useState<string | null>(null);

  const myTeam = world.myTeamId ? world.teams.find((t) => t.id === world.myTeamId) : null;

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white">
            Ranking Mundial VRS
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Classificação global dinâmica de todas as 80 organizações. Clique em qualquer equipe para analisar táticas ou desafiar para um treino Scrim.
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

      <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                <th className="py-3 px-4">Pos</th>
                <th className="py-3 px-3">Equipe</th>
                <th className="py-3 px-3">Divisão</th>
                <th className="py-3 px-3">Manager</th>
                <th className="py-3 px-3 text-right">Tendência</th>
                <th className="py-3 px-3 text-right">Variação</th>
                <th className="py-3 px-4 text-right">Pontos VRS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
              {filtered.map((t) => {
                const isMine = t.id === world.myTeamId;
                const rivalryVal = myTeam?.rivalries?.[t.id] ?? 0;
                return (
                  <tr
                    key={t.id}
                    onClick={() => {
                      setSelectedTeam(t);
                      setScrimMsg(null);
                    }}
                    className={`cursor-pointer hover:bg-slate-800/30 transition-colors ${
                      isMine ? 'bg-amber-500/10' : ''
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
                            {t.tag} · {t.region} · {t.titlesWon} títulos
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">Divisão {t.division}</td>
                    <td className="py-2.5 px-3 font-sans text-slate-400">
                      {t.managerName}
                      {t.isHuman ? ' (Player)' : ''}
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

      {selectedTeam && (
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <TeamLogo
              tag={selectedTeam.tag}
              primaryColor={selectedTeam.primaryColor}
              secondaryColor={selectedTeam.secondaryColor}
              emblemStyle={selectedTeam.emblemStyle}
              size={44}
            />
            <div>
              <div className="text-xl font-display font-bold text-white">
                {selectedTeam.name} [{selectedTeam.tag}]
              </div>
              <div className="text-xs font-mono text-slate-400">
                #{selectedTeam.vrsRank} VRS · Divisão {selectedTeam.division} · Estilo: {selectedTeam.tactics.style} · Postura: {selectedTeam.tactics.preMatchStance ?? 'Padrão'}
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
            <span>Entrosamento: {selectedTeam.chemistry}%</span>
            <span>·</span>
            <span>Liga: {selectedTeam.divisionWins}V-{selectedTeam.divisionLosses}D</span>

            {myTeam && selectedTeam.id !== myTeam.id && (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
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
              onClick={() => setSelectedTeam(null)}
              className="text-slate-400 hover:text-white underline cursor-pointer"
            >
              Fechar resumo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
