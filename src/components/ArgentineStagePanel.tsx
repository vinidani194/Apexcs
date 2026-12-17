import React from 'react';
import { ArgentineZoneRow, Match, Team, Tournament } from '../types/game.ts';
import { TeamLogo } from './TeamLogo.tsx';
import { Shield, Swords, Trophy } from 'lucide-react';

interface ArgentineStagePanelProps {
  tournament: Tournament;
  teamsMap: Record<string, Team>;
  matchesMap: Record<string, Match>;
  myTeamId: string | null;
  onOpenMatch: (matchId: string) => void;
}

function formatBrtShort(ts: number): string {
  const d = new Date(ts - 3 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} BRT`;
}

export const ArgentineStagePanel: React.FC<ArgentineStagePanelProps> = ({
  tournament,
  teamsMap,
  matchesMap,
  myTeamId,
  onOpenMatch,
}) => {
  const arg = tournament.argentineStage;
  if (!arg) return null;

  const renderZoneTable = (title: string, rows: ArgentineZoneRow[]) => (
    <div className="bg-[#0B0E14] border border-slate-800 rounded-lg overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-800 bg-[#0F141D] flex items-center justify-between">
        <span className="text-xs font-semibold text-white">{title}</span>
        <span className="text-[10px] font-mono text-amber-400">
          Top 4 → Chave Ouro · 5º–8º → Sobrevivência
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800/80 text-[10px] font-mono text-slate-500">
              <th className="py-2 px-3">#</th>
              <th className="py-2 px-2">Clube</th>
              <th className="py-2 px-2 text-right" title="Jogos">J</th>
              <th className="py-2 px-2 text-right" title="Vitória Tempo Normal (3 pts)">V</th>
              <th className="py-2 px-2 text-right" title="Vitória Overtime (2 pts)">V-OT</th>
              <th className="py-2 px-2 text-right" title="Derrota Overtime (1 pt)">D-OT</th>
              <th className="py-2 px-2 text-right" title="Saldo de Rounds">SG</th>
              <th className="py-2 px-3 text-right">PTS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
            {rows.map((row, idx) => {
              const pos = idx + 1;
              const team = teamsMap[row.teamId];
              const isGold = pos <= 4;
              const isMine = row.teamId === myTeamId;
              const sg = row.roundsWon - row.roundsLost;
              return (
                <tr
                  key={row.teamId}
                  className={isMine ? 'bg-amber-500/10' : 'hover:bg-slate-800/30'}
                >
                  <td className={`py-2 px-3 font-bold ${isGold ? 'text-amber-400' : 'text-slate-500'}`}>
                    {pos}
                  </td>
                  <td className="py-2 px-2 font-sans">
                    <div className="flex items-center gap-2 min-w-0">
                      {team && (
                        <TeamLogo
                          tag={team.tag}
                          primaryColor={team.primaryColor}
                          secondaryColor={team.secondaryColor}
                          emblemStyle={team.emblemStyle}
                          size={20}
                        />
                      )}
                      <span className={`truncate font-semibold ${isMine ? 'text-amber-300' : 'text-white'}`}>
                        {team?.tag ?? row.teamId}
                      </span>
                      <span className="text-[11px] text-slate-500 truncate hidden sm:inline">
                        {team?.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right text-slate-400">{row.played}</td>
                  <td className="py-2 px-2 text-right text-emerald-400">{row.regWins}</td>
                  <td className="py-2 px-2 text-right text-sky-400">{row.otWins}</td>
                  <td className="py-2 px-2 text-right text-amber-300/80">{row.otLosses}</td>
                  <td className={`py-2 px-2 text-right ${sg >= 0 ? 'text-slate-300' : 'text-rose-400/90'}`}>
                    {sg >= 0 ? `+${sg}` : sg}
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-white">{row.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderMatchButton = (matchId: string | null, fallbackLabel: string) => {
    if (!matchId) {
      return (
        <div className="bg-[#0B0E14] border border-slate-800/70 rounded px-3 py-2 text-[11px] font-mono text-slate-500">
          {fallbackLabel} · Aguardando definição
        </div>
      );
    }
    const m = matchesMap[matchId];
    if (!m) {
      return (
        <div className="bg-[#0B0E14] border border-slate-800/70 rounded px-3 py-2 text-[11px] font-mono text-slate-500">
          {fallbackLabel}
        </div>
      );
    }
    const activeMap = m.maps[m.currentMapIndex] ?? m.maps[0];
    const wentOt = m.maps.some((mp) => mp.overtimeCount > 0);
    const scoreText =
      m.status === 'scheduled'
        ? formatBrtShort(m.scheduledAt)
        : m.status === 'live'
        ? `${activeMap?.scoreA ?? 0}:${activeMap?.scoreB ?? 0} R${activeMap?.currentRound ?? 0}`
        : m.format === 'MD3'
        ? `${m.mapsWonA}-${m.mapsWonB}`
        : `${m.maps[0]?.scoreA ?? 0}:${m.maps[0]?.scoreB ?? 0}${wentOt ? ' OT' : ''}`;
    const involvesMe = m.teamAId === myTeamId || m.teamBId === myTeamId;

    return (
      <button
        key={m.id}
        type="button"
        onClick={() => onOpenMatch(m.id)}
        className={`w-full text-left bg-[#0B0E14] hover:bg-[#161E2B] border rounded px-3 py-2 space-y-1 transition-colors cursor-pointer ${
          involvesMe ? 'border-amber-500/50' : 'border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] font-mono">
          <span className={m.status === 'live' ? 'text-rose-400 font-semibold' : 'text-slate-400'}>
            {m.status === 'live' ? 'AO VIVO' : m.stageLabel}
          </span>
          <span className="text-slate-500">{m.format}</span>
        </div>
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className="text-white truncate">
            <span className={m.winnerId === m.teamAId ? 'text-emerald-400' : ''}>
              {teamsMap[m.teamAId]?.tag ?? 'TBA'}
            </span>
            <span className="text-slate-500 mx-1.5">vs</span>
            <span className={m.winnerId === m.teamBId ? 'text-emerald-400' : ''}>
              {teamsMap[m.teamBId]?.tag ?? 'TBA'}
            </span>
          </span>
          <span
            className={`font-mono font-bold tabular-nums shrink-0 ml-2 ${
              m.status === 'live'
                ? 'text-rose-400'
                : m.status === 'finished'
                ? 'text-amber-400'
                : 'text-slate-400'
            }`}
          >
            {scoreText}
          </span>
        </div>
      </button>
    );
  };

  const latestBracket = tournament.brackets[tournament.brackets.length - 1];
  const phaseSummary =
    arg.phase === 'zones'
      ? arg.currentRound === 8
        ? 'Rodada 8/8 · Clássicos Interzonais (Zona A × Zona B)'
        : `Fase de Zonas · Rodada ${arg.currentRound}/${arg.totalZoneRounds}`
      : arg.phase === 'playoffs'
      ? `Playoffs Paralelos · ${arg.playoffRound === 1 ? 'Quartas' : arg.playoffRound === 2 ? 'Semifinais' : 'Finais (Ouro MD3 & Prata MD1)'}`
      : 'Etapa Encerrada';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="text-amber-400 font-semibold">{phaseSummary}</div>
        <div className="text-slate-400">
          Pontuação OT: <span className="text-emerald-400">3V</span> ·{' '}
          <span className="text-sky-400">2 V-OT</span> ·{' '}
          <span className="text-amber-300">1 D-OT</span> ·{' '}
          <span className="text-slate-500">0 D</span>
        </div>
      </div>

      {/* Zona A & Zona B Side-by-Side */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {renderZoneTable('Zona A (8 Clubes)', arg.zoneA)}
        {renderZoneTable('Zona B (8 Clubes)', arg.zoneB)}
      </div>

      {/* Parallel Playoffs: Chave Ouro & Chave Prata */}
      {(arg.phase === 'playoffs' || arg.phase === 'finished') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          <div className="bg-[#0F141D] border border-amber-500/30 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                Chave Ouro · Título & VRS (+12 / +8 / +5 / +3 pts Div.)
              </div>
              {arg.goldChampionId && (
                <span className="text-[11px] font-mono text-emerald-400 font-semibold">
                  Campeão: [{teamsMap[arg.goldChampionId]?.tag}]
                </span>
              )}
            </div>
            <div className="space-y-2">
              {arg.goldBracketMatchIds.final && (
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-amber-400">GRANDE FINAL (MD3)</div>
                  {renderMatchButton(arg.goldBracketMatchIds.final, 'Grande Final MD3')}
                </div>
              )}
              {arg.goldBracketMatchIds.sf.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-slate-400">SEMIFINAIS</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {arg.goldBracketMatchIds.sf.map((id, idx) => renderMatchButton(id, `Semi ${idx + 1}`))}
                  </div>
                </div>
              )}
              {arg.goldBracketMatchIds.qf.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-slate-500">QUARTAS DE FINAL</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {arg.goldBracketMatchIds.qf.map((id, idx) => renderMatchButton(id, `QF ${idx + 1}`))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#0F141D] border border-slate-700 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-sky-400 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                Chave Prata · Sobrevivência (+3 / +1 pts anti-Relegation)
              </div>
              {arg.silverChampionId && (
                <span className="text-[11px] font-mono text-sky-300 font-semibold">
                  Vencedor: [{teamsMap[arg.silverChampionId]?.tag}]
                </span>
              )}
            </div>
            <div className="space-y-2">
              {arg.silverBracketMatchIds.final && (
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-sky-400">FINAL DA SOBREVIVÊNCIA (MD1)</div>
                  {renderMatchButton(arg.silverBracketMatchIds.final, 'Final Sobrevivência')}
                </div>
              )}
              {arg.silverBracketMatchIds.sf.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-slate-400">SEMIFINAIS SOBREVIVÊNCIA</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {arg.silverBracketMatchIds.sf.map((id, idx) => renderMatchButton(id, `Semi Prata ${idx + 1}`))}
                  </div>
                </div>
              )}
              {arg.silverBracketMatchIds.qf.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-mono text-slate-500">QUARTAS SOBREVIVÊNCIA</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {arg.silverBracketMatchIds.qf.map((id, idx) => renderMatchButton(id, `QF Prata ${idx + 1}`))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Current Round Active Matches (when in Zones phase) */}
      {arg.phase === 'zones' && latestBracket && latestBracket.matchIds.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-amber-400" />
            Confrontos Simultâneos — {latestBracket.name}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {latestBracket.matchIds.map((mid, idx) => renderMatchButton(mid, `Jogo ${idx + 1}`))}
          </div>
        </div>
      )}
    </div>
  );
};
