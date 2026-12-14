import React, { useState } from 'react';
import { BracketSlot, Match, Team, Tournament } from '../types/game.ts';
import { TeamLogo } from './TeamLogo.tsx';
import { Trophy } from 'lucide-react';

interface BracketTreeProps {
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

const SlotNode: React.FC<{
  slot: BracketSlot;
  teamsMap: Record<string, Team>;
  matchesMap: Record<string, Match>;
  myTeamId: string | null;
  onOpenMatch: (matchId: string) => void;
}> = ({ slot, teamsMap, matchesMap, myTeamId, onOpenMatch }) => {
  const match = slot.matchId ? matchesMap[slot.matchId] : undefined;
  const teamA = slot.teamAId ? teamsMap[slot.teamAId] : undefined;
  const teamB = slot.teamBId ? teamsMap[slot.teamBId] : undefined;

  const activeMap = match ? match.maps[match.currentMapIndex] ?? match.maps[0] : undefined;
  const isLive = match?.status === 'live';
  const isFinished = match?.status === 'finished';

  let scoreA = '';
  let scoreB = '';
  if (match && match.status !== 'scheduled') {
    if (match.status === 'live') {
      scoreA = String(activeMap?.scoreA ?? 0);
      scoreB = String(activeMap?.scoreB ?? 0);
    } else if (match.format === 'MD3') {
      scoreA = String(match.mapsWonA);
      scoreB = String(match.mapsWonB);
    } else {
      scoreA = String(match.maps[0]?.scoreA ?? 0);
      scoreB = String(match.maps[0]?.scoreB ?? 0);
    }
  }

  const aWon = isFinished && match?.winnerId === slot.teamAId;
  const bWon = isFinished && match?.winnerId === slot.teamBId;
  const isMyMatch =
    Boolean(myTeamId) && (slot.teamAId === myTeamId || slot.teamBId === myTeamId);

  const statusTag = isLive
    ? `AO VIVO · R${activeMap?.currentRound ?? 0}`
    : isFinished
    ? `FINAL · ${match?.format ?? 'MD1'}`
    : match
    ? formatBrtShort(match.scheduledAt)
    : 'AGUARDANDO';

  return (
    <button
      type="button"
      disabled={!match}
      onClick={() => match && onOpenMatch(match.id)}
      className={`w-full text-left rounded border transition-colors ${
        slot.bracketType === 'final'
          ? 'bg-[#151D2B] border-amber-500/50'
          : isLive
          ? 'bg-[#141B27] border-rose-500/50'
          : isMyMatch
          ? 'bg-[#141A26] border-amber-500/40'
          : 'bg-[#0B0E14] border-slate-800'
      } ${match ? 'hover:border-amber-400/70 cursor-pointer' : 'cursor-default opacity-90'}`}
    >
      <div className="px-2.5 py-1 border-b border-slate-800/80 flex items-center justify-between text-[10px] font-mono">
        <span className="text-slate-400 truncate">{slot.label}</span>
        <span
          className={
            isLive
              ? 'text-rose-400 font-semibold'
              : isFinished
              ? 'text-emerald-400'
              : match
              ? 'text-amber-400'
              : 'text-slate-600'
          }
        >
          {statusTag}
        </span>
      </div>

      <div className="divide-y divide-slate-800/60">
        {/* Team A Row */}
        <div
          className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs ${
            aWon ? 'bg-emerald-500/10' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {teamA ? (
              <TeamLogo
                tag={teamA.tag}
                primaryColor={teamA.primaryColor}
                secondaryColor={teamA.secondaryColor}
                emblemStyle={teamA.emblemStyle}
                size={18}
              />
            ) : (
              <div className="w-[18px] h-[18px] rounded bg-slate-800/80 border border-slate-700/60 shrink-0" />
            )}
            <span
              className={`truncate ${
                teamA
                  ? aWon
                    ? 'font-bold text-white'
                    : isFinished
                    ? 'text-slate-400'
                    : 'font-semibold text-slate-200'
                  : 'text-slate-500 italic text-[11px]'
              }`}
            >
              {teamA ? teamA.tag : slot.placeholderA}
            </span>
          </div>
          <span
            className={`font-mono font-bold tabular-nums shrink-0 ${
              aWon ? 'text-emerald-400' : isLive ? 'text-amber-400' : 'text-slate-400'
            }`}
          >
            {scoreA || '—'}
          </span>
        </div>

        {/* Team B Row */}
        <div
          className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs ${
            bWon ? 'bg-emerald-500/10' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {teamB ? (
              <TeamLogo
                tag={teamB.tag}
                primaryColor={teamB.primaryColor}
                secondaryColor={teamB.secondaryColor}
                emblemStyle={teamB.emblemStyle}
                size={18}
              />
            ) : (
              <div className="w-[18px] h-[18px] rounded bg-slate-800/80 border border-slate-700/60 shrink-0" />
            )}
            <span
              className={`truncate ${
                teamB
                  ? bWon
                    ? 'font-bold text-white'
                    : isFinished
                    ? 'text-slate-400'
                    : 'font-semibold text-slate-200'
                  : 'text-slate-500 italic text-[11px]'
              }`}
            >
              {teamB ? teamB.tag : slot.placeholderB}
            </span>
          </div>
          <span
            className={`font-mono font-bold tabular-nums shrink-0 ${
              bWon ? 'text-emerald-400' : isLive ? 'text-amber-400' : 'text-slate-400'
            }`}
          >
            {scoreB || '—'}
          </span>
        </div>
      </div>
    </button>
  );
};

export const BracketTree: React.FC<BracketTreeProps> = ({
  tournament,
  teamsMap,
  matchesMap,
  myTeamId,
  onOpenMatch,
}) => {
  const hasSwiss = tournament.swissTable.length > 0;
  const slots = tournament.bracketSlots ?? [];
  const hasSlots = slots.length > 0;
  const hasDoubleElim =
    Boolean(tournament.hasDoubleElim) || slots.some((s) => s.bracketType === 'lower');

  const playoffsStarted = slots.some((s) => Boolean(s.matchId));
  const [section, setSection] = useState<'swiss' | 'bracket'>(
    hasSwiss && !playoffsStarted ? 'swiss' : 'bracket'
  );

  // Build Swiss record buckets in logical order
  const winsTarget = tournament.winsToQualify ?? 3;
  const lossesTarget = tournament.lossesToEliminate ?? 3;
  const swissSorted = [...tournament.swissTable].sort(
    (a, b) =>
      Number(b.qualified) - Number(a.qualified) ||
      Number(a.eliminated) - Number(b.eliminated) ||
      b.wins - a.wins ||
      a.losses - b.losses ||
      b.roundDiff - a.roundDiff
  );

  const swissRounds = tournament.brackets.filter((b) => b.name.startsWith('Suíça'));

  const winnerCols = [0, 1, 2].map((rIdx) =>
    slots.filter((s) => s.bracketType === 'winner' && s.roundIndex === rIdx)
  );
  const grandFinalSlot = slots.find((s) => s.bracketType === 'final');
  const lowerCols = [0, 1, 2, 3].map((rIdx) =>
    slots.filter((s) => s.bracketType === 'lower' && s.roundIndex === rIdx)
  );

  const swissQualifiedTarget = Math.max(1, Math.floor((tournament.maxTeams || swissSorted.length || 16) / 2));
  const isTop4SingleElim = !hasDoubleElim && winnerCols[0].length === 2 && winnerCols[1].length === 0;
  const playoffsTabLabel = hasDoubleElim
    ? 'Chaveamento Playoffs (Winner & Lower)'
    : isTop4SingleElim
    ? 'Playoffs Top 4 (Semifinais e Final)'
    : 'Chaveamento Playoffs';

  return (
    <div className="space-y-5">
      {/* Sub-navigation when tournament has BOTH Swiss Stage + Playoffs Bracket */}
      {hasSwiss && hasSlots && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0B0E14] border border-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setSection('swiss')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'swiss'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Fase Suíça ({winsTarget}V / {lossesTarget}D)
            </button>
            <button
              type="button"
              onClick={() => setSection('bracket')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                section === 'bracket'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {playoffsTabLabel}
            </button>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {winsTarget} vitórias classifica · {lossesTarget} derrotas elimina
          </span>
        </div>
      )}

      {/* SWISS STAGE VIEW */}
      {hasSwiss && (!hasSlots || section === 'swiss') && (
        <div className="space-y-5">
          {/* Quick Status Buckets */}
          <div className="grid grid-cols-3 gap-3 text-xs font-mono">
            <div className="bg-[#0B0E14] border border-emerald-500/30 rounded p-3">
              <div className="text-emerald-400 font-semibold">CLASSIFICADOS ({winsTarget}V)</div>
              <div className="text-xl font-bold text-white mt-0.5 tabular-nums">
                {swissSorted.filter((s) => s.qualified).length} / {swissQualifiedTarget}
              </div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-amber-400 font-semibold">EM DISPUTA</div>
              <div className="text-xl font-bold text-white mt-0.5 tabular-nums">
                {swissSorted.filter((s) => !s.qualified && !s.eliminated).length}
              </div>
            </div>
            <div className="bg-[#0B0E14] border border-rose-500/30 rounded p-3">
              <div className="text-rose-400 font-semibold">ELIMINADOS ({lossesTarget}D)</div>
              <div className="text-xl font-bold text-white mt-0.5 tabular-nums">
                {swissSorted.filter((s) => s.eliminated).length} / {swissQualifiedTarget}
              </div>
            </div>
          </div>

          {/* Swiss Standings Table */}
          <div className="overflow-x-auto border border-slate-800 rounded">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0B0E14] text-slate-400">
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Equipe</th>
                  <th className="py-2 px-3 text-right">Placar</th>
                  <th className="py-2 px-3 text-right">SG</th>
                  <th className="py-2 px-3 text-right">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {swissSorted.map((row, idx) => {
                  const t = teamsMap[row.teamId];
                  const isMine = row.teamId === myTeamId;
                  return (
                    <tr key={row.teamId} className={isMine ? 'bg-amber-500/10' : ''}>
                      <td className="py-2 px-3 text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-3 font-sans">
                        <div className="flex items-center gap-2">
                          {t && (
                            <TeamLogo
                              tag={t.tag}
                              primaryColor={t.primaryColor}
                              secondaryColor={t.secondaryColor}
                              emblemStyle={t.emblemStyle}
                              size={20}
                            />
                          )}
                          <span className="font-semibold text-white">
                            {t?.name ?? row.teamId}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            [{t?.tag}]
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-slate-200 tabular-nums">
                        {row.wins}-{row.losses}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-400 tabular-nums">
                        {row.roundDiff >= 0 ? `+${row.roundDiff}` : row.roundDiff}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {row.qualified ? (
                          <span className="text-emerald-400 font-semibold">
                            {tournament.tier === 'RMR' ? 'Classificado ao Major' : 'Classificado Playoffs'}
                          </span>
                        ) : row.eliminated ? (
                          <span className="text-rose-400">Eliminado</span>
                        ) : (
                          <span className="text-amber-400">Rodada {tournament.swissRound}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Swiss Round Matches */}
          {swissRounds.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Confrontos da Fase Suíça (clique para abrir o placar ao vivo)
              </h3>
              {swissRounds.map((br) => (
                <div key={br.name} className="space-y-2">
                  <div className="text-xs font-mono text-amber-400 font-semibold">{br.name}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {br.matchIds.map((mid) => {
                      const m = matchesMap[mid];
                      if (!m) return null;
                      const activeMap = m.maps[m.currentMapIndex] ?? m.maps[0];
                      const scoreText =
                        m.status === 'scheduled'
                          ? formatBrtShort(m.scheduledAt)
                          : m.status === 'live'
                          ? `${activeMap?.scoreA ?? 0}:${activeMap?.scoreB ?? 0} · R${activeMap?.currentRound ?? 0}`
                          : m.format === 'MD3'
                          ? `${m.mapsWonA} - ${m.mapsWonB}`
                          : `${m.maps[0]?.scoreA ?? 0}:${m.maps[0]?.scoreB ?? 0}`;
                      return (
                        <button
                          key={mid}
                          type="button"
                          onClick={() => onOpenMatch(mid)}
                          className="text-left bg-[#0B0E14] hover:bg-[#161E2B] border border-slate-800 rounded p-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-white truncate">
                              {teamsMap[m.teamAId]?.tag ?? 'TBD'}
                            </span>
                            <span className="text-slate-500">vs</span>
                            <span className="font-semibold text-white truncate">
                              {teamsMap[m.teamBId]?.tag ?? 'TBD'}
                            </span>
                          </div>
                          <span
                            className={`font-mono font-semibold tabular-nums shrink-0 ${
                              m.status === 'live'
                                ? 'text-rose-400'
                                : m.status === 'finished'
                                ? 'text-emerald-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {scoreText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CLASSIC BRACKET TREE VIEW (WINNER + LOWER + GRAND FINAL) */}
      {hasSlots && (!hasSwiss || section === 'bracket') && (
        <div className="space-y-6">
          {/* UPPER / WINNER BRACKET + GRAND FINAL */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-emerald-400 uppercase tracking-wider font-mono">
                {hasDoubleElim
                  ? 'Chave Winner (Upper Bracket)'
                  : isTop4SingleElim
                  ? 'Playoffs Top 4 (MD3)'
                  : 'Chave Eliminatória'}
              </h3>
              {tournament.winnerId && teamsMap[tournament.winnerId] && (
                <div className="flex items-center gap-1.5 text-xs font-mono text-amber-400 font-semibold">
                  <Trophy className="w-3.5 h-3.5" />
                  Campeão: {teamsMap[tournament.winnerId].name} [{teamsMap[tournament.winnerId].tag}]
                </div>
              )}
            </div>

            {isTop4SingleElim ? (
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[520px] grid grid-cols-2 gap-6 items-stretch">
                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                      Semifinais (MD3)
                    </div>
                    <div className="space-y-4 flex-1 flex flex-col justify-around">
                      {winnerCols[0].map((sl) => (
                        <SlotNode
                          key={sl.slotId}
                          slot={sl}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-amber-400 border-b border-amber-500/30 pb-1">
                      Grande Final (MD3)
                    </div>
                    <div className="flex-1 flex flex-col justify-center">
                      {grandFinalSlot && (
                        <SlotNode
                          slot={grandFinalSlot}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div
                  className={`min-w-[720px] grid ${
                    hasDoubleElim ? 'grid-cols-4' : 'grid-cols-3'
                  } gap-4 items-stretch`}
                >
                  {/* Col 0: Quarterfinals */}
                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                      {hasDoubleElim ? 'Quartas Winner' : 'Quartas de Final'}
                    </div>
                    <div className="space-y-3 flex-1 flex flex-col justify-around">
                      {winnerCols[0].map((sl) => (
                        <SlotNode
                          key={sl.slotId}
                          slot={sl}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Col 1: Semifinals */}
                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                      {hasDoubleElim ? 'Semis Winner' : 'Semifinais'}
                    </div>
                    <div className="space-y-6 flex-1 flex flex-col justify-around">
                      {winnerCols[1].map((sl) => (
                        <SlotNode
                          key={sl.slotId}
                          slot={sl}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Col 2: Winner Final (for Double Elim) */}
                  {hasDoubleElim ? (
                    <div className="space-y-3 flex flex-col justify-around">
                      <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                        Final Winner
                      </div>
                      <div className="flex-1 flex flex-col justify-center">
                        {winnerCols[2].map((sl) => (
                          <SlotNode
                            key={sl.slotId}
                            slot={sl}
                            teamsMap={teamsMap}
                            matchesMap={matchesMap}
                            myTeamId={myTeamId}
                            onOpenMatch={onOpenMatch}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Col Final: Grand Final */}
                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-amber-400 border-b border-amber-500/30 pb-1">
                      Grande Final
                    </div>
                    <div className="flex-1 flex flex-col justify-center">
                      {grandFinalSlot && (
                        <SlotNode
                          slot={grandFinalSlot}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* LOWER BRACKET */}
          {hasDoubleElim && (
            <div className="space-y-3 pt-4 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-rose-400 uppercase tracking-wider font-mono">
                  Chave Lower (Repescagem — 1 derrota elimina)
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Campeão da Lower enfrenta o Campeão da Winner na Grande Final
                </span>
              </div>

              <div className="overflow-x-auto pb-2">
                <div className="min-w-[720px] grid grid-cols-4 gap-4 items-stretch">
                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                      Lower Rodada 1
                    </div>
                    <div className="space-y-3 flex-1 flex flex-col justify-around">
                      {lowerCols[0].map((sl) => (
                        <SlotNode
                          key={sl.slotId}
                          slot={sl}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                      Quartas Lower
                    </div>
                    <div className="space-y-3 flex-1 flex flex-col justify-around">
                      {lowerCols[1].map((sl) => (
                        <SlotNode
                          key={sl.slotId}
                          slot={sl}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                      Semifinal Lower
                    </div>
                    <div className="flex-1 flex flex-col justify-center">
                      {lowerCols[2].map((sl) => (
                        <SlotNode
                          key={sl.slotId}
                          slot={sl}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 flex flex-col justify-around">
                    <div className="text-[11px] font-mono text-slate-400 border-b border-slate-800 pb-1">
                      Final Lower
                    </div>
                    <div className="flex-1 flex flex-col justify-center">
                      {lowerCols[3].map((sl) => (
                        <SlotNode
                          key={sl.slotId}
                          slot={sl}
                          teamsMap={teamsMap}
                          matchesMap={matchesMap}
                          myTeamId={myTeamId}
                          onOpenMatch={onOpenMatch}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
