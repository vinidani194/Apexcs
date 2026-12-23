import React, { useState } from 'react';
import {
  COACH_SPECIALTY_META,
  CoachProfile,
  MANAGER_STYLE_META,
  ManagerCareerProfile,
  ManagerJobOffer,
  ManagerStyleBonus,
  Team,
  WorldSnapshot,
} from '../../types/game.ts';
import { authFetch } from '../../lib/firebase.ts';
import { Award, Briefcase, Check, RefreshCw, Shield, Trophy, UserCheck, X } from 'lucide-react';

interface ManagerCareerPanelProps {
  world: WorldSnapshot;
  myTeam: Team;
  teamsMap: Record<string, Team>;
  onRefresh: () => void;
}

const STYLES: ManagerStyleBonus[] = [
  'Tático',
  'Gestor Financeiro',
  'Formador de Base',
  'Caçador de Títulos',
  'Estrategista LAN',
];

export const ManagerCareerPanel: React.FC<ManagerCareerPanelProps> = ({
  world,
  myTeam,
  teamsMap,
  onRefresh,
}) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const career: ManagerCareerProfile | null = world.myManagerCareer ?? null;
  const offers: ManagerJobOffer[] = world.myJobOffers ?? [];
  const coaches: CoachProfile[] = world.coaches ?? [];
  const myCoach = myTeam.coachId ? coaches.find((c) => c.id === myTeam.coachId) ?? null : null;
  const topManagers = (world.managersTop ?? []).slice(0, 12);

  const level = career?.level ?? myTeam.managerLevel ?? 1;
  const xp = career?.xp ?? 0;
  const xpNext = Math.max(180, level * 260);
  const xpPct = Math.min(100, Math.round((xp / xpNext) * 100));
  const rep = career?.reputation ?? myTeam.managerReputation ?? 35;
  const activeStyle: ManagerStyleBonus = career?.styleBonus ?? myTeam.managerStyle ?? 'Tático';

  const runPost = async (url: string, body: Record<string, unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await authFetch(url, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha na operação.');
      setMsg({ type: 'ok', text: okText });
      onRefresh();
    } catch (err: unknown) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro ao executar ação.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`text-xs px-4 py-2.5 rounded border ${
            msg.type === 'ok'
              ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
              : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Career Overview + Active Coach */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-amber-400">
                CARREIRA DE MANAGER · {career?.isHuman ? 'HUMANO' : 'PERFIL'}
              </div>
              <h2 className="text-2xl font-display font-bold text-white mt-0.5">
                {career?.name ?? myTeam.managerName}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Clube atual: {myTeam.name} [{myTeam.tag}] · Divisão {myTeam.division} · #{myTeam.vrsRank} VRS
              </p>
            </div>
            <div className="flex items-center gap-5 font-mono tabular-nums text-right">
              <div>
                <div className="text-[11px] text-slate-400">NÍVEL</div>
                <div className="text-2xl font-bold text-amber-400">Nv.{level}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">REPUTAÇÃO</div>
                <div className="text-2xl font-bold text-emerald-400">{rep}/100</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">TÍTULOS</div>
                <div className="text-2xl font-bold text-white">{career?.titlesWon ?? myTeam.titlesWon}</div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
              <span>Progresso de XP para Nv.{Math.min(30, level + 1)}</span>
              <span>
                {xp} / {xpNext} XP ({xpPct}%)
              </span>
            </div>
            <div className="h-2 bg-[#0B0E14] rounded overflow-hidden border border-slate-800">
              <div className="h-full bg-amber-500 transition-all" style={{ width: `${xpPct}%` }} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1 font-mono tabular-nums text-xs">
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500">JOGOS COMANDADOS</div>
              <div className="text-base font-bold text-white mt-0.5">{career?.matchesManaged ?? 0}</div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500">VITÓRIAS / DERROTAS</div>
              <div className="text-base font-bold text-emerald-400 mt-0.5">
                {career?.wins ?? 0}V - {career?.losses ?? 0}D
              </div>
            </div>
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-[10px] text-slate-500">CLUBES NA CARREIRA</div>
              <div className="text-base font-bold text-sky-400 mt-0.5">
                {career?.clubsHistory?.length ?? 1}
              </div>
            </div>
          </div>

          {/* Manager Archetype / Style Selector */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="text-xs font-semibold text-white">
              Especialidade do Manager (Impacto direto nas partidas e finanças)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STYLES.map((st) => {
                const isSelected = activeStyle === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={busy || isSelected}
                    onClick={() =>
                      runPost('/api/career/style', { styleBonus: st }, `Especialidade alterada para ${st}!`)
                    }
                    className={`text-left p-3 rounded border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500/50 text-white'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{MANAGER_STYLE_META[st].label}</span>
                      {isSelected && <span className="text-[10px] font-mono text-amber-400">ATIVO</span>}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                      {MANAGER_STYLE_META[st].summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Active Head Coach Card */}
        <div className="lg:col-span-5 bg-[#121722] border border-slate-800 rounded-lg p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-400" />
                Técnico Principal (Head Coach)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Mercado de Técnicos
              </span>
            </div>

            {myCoach ? (
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-base font-bold text-white">{myCoach.name}</div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5">
                      {myCoach.nationality} · {myCoach.age} anos · {COACH_SPECIALTY_META[myCoach.specialty].label}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-2xl font-bold text-amber-400">{myCoach.rating}</div>
                    <div className="text-[10px] text-slate-500">OVR TÉCNICO</div>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {COACH_SPECIALTY_META[myCoach.specialty].effectSummary}
                </p>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-1">
                  <div className="bg-[#121722] border border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-500">TÁTICA</div>
                    <div className="text-white font-semibold">{myCoach.tacticalSkill}</div>
                  </div>
                  <div className="bg-[#121722] border border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-500">MOTIVAÇÃO</div>
                    <div className="text-white font-semibold">{myCoach.motivationSkill}</div>
                  </div>
                  <div className="bg-[#121722] border border-slate-800 rounded px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-500">SCOUTING</div>
                    <div className="text-white font-semibold">{myCoach.scoutingSkill}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-slate-400 pt-2 border-t border-slate-800 tabular-nums">
                  <span>Salário: ${myCoach.salary.toLocaleString('pt-BR')}/sem</span>
                  <span>Contrato: {myCoach.contractSeasonsLeft} temp.</span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runPost('/api/coaches/fire', {}, 'Técnico dispensado. Contrate outro na aba Mercado → Técnicos.')}
                  className="w-full py-2 px-3 bg-rose-950/60 hover:bg-rose-900/60 border border-rose-800/60 text-rose-300 text-xs font-semibold rounded transition-colors cursor-pointer"
                >
                  Demitir Técnico Atual
                </button>
              </div>
            ) : (
              <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-5 text-center space-y-2">
                <Shield className="w-6 h-6 text-slate-500 mx-auto" />
                <div className="text-sm font-semibold text-white">Sem Técnico Principal</div>
                <p className="text-xs text-slate-400">
                  Vá em Mercado → aba Técnicos para contratar um Head Coach livre ou pagar multa em um técnico rival.
                </p>
              </div>
            )}
          </div>

          <div className="text-xs text-slate-400 border-t border-slate-800 pt-3">
            Dica: O nível do Manager + especialidade do Técnico somam bônus reais em cada round CT/TR, diferenciando clubes além dos jogadores e táticas.
          </div>
        </div>
      </div>

      {/* Job Offers / Club Switching */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-display font-bold text-white flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-amber-400" />
              Propostas de Clubes & Troca de Organização
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Conforme sua Reputação e Nível sobem, clubes de divisões maiores ou projetos ricos convidam você para assumir o comando — mantendo todo o seu histórico e XP de carreira.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runPost('/api/career/offers/request', {}, 'Mercado de propostas consultado! Veja os convites disponíveis abaixo.')
            }
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Procurar Convites de Clubes
          </button>
        </div>

        {offers.length === 0 ? (
          <div className="bg-[#0B0E14] border border-slate-800 rounded p-5 text-xs text-slate-400">
            Nenhum convite ativo no momento. Clique em "Procurar Convites de Clubes" ou vença jogos e títulos para atrair clubes maiores!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-amber-400 font-semibold">Divisão {offer.fromDivision}</span>
                    <span className="text-slate-400 tabular-nums">#{offer.fromVrsRank} VRS</span>
                  </div>
                  <div className="text-base font-display font-bold text-white">
                    {offer.fromTeamName} [{offer.fromTeamTag}]
                  </div>
                  <div className="text-xs font-mono text-emerald-400 tabular-nums">
                    Caixa: ${offer.fromCash.toLocaleString('pt-BR')} · Bônus +${offer.signingBonus.toLocaleString('pt-BR')}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{offer.reason}</p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runPost(
                        '/api/career/offers/respond',
                        { offerId: offer.id, action: 'accept' },
                        `Você assumiu o comando da ${offer.fromTeamName} [${offer.fromTeamTag}]!`
                      )
                    }
                    className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Assumir Clube
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runPost(
                        '/api/career/offers/respond',
                        { offerId: offer.id, action: 'reject' },
                        'Convite recusado.'
                      )
                    }
                    className="py-2 px-3 bg-[#1B2332] hover:bg-slate-800 text-slate-300 text-xs font-semibold rounded transition-colors cursor-pointer"
                    aria-label="Recusar convite"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Career History & Global Top Managers (Human + AI) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            Histórico de Clubes Comandados
          </h3>
          <div className="divide-y divide-slate-800 text-xs font-mono">
            {(career?.clubsHistory ?? []).map((h, idx) => (
              <div key={`${h.teamId}_${idx}`} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-sans font-semibold text-white">
                    {h.teamName} [{h.teamTag}]
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Divisão {h.division} · {h.leftAt ? 'Passagem anterior' : 'Clube atual'}
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-emerald-400">{h.wins}V</div>
                  <div className="text-amber-400">{h.titles} título(s)</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
          <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            Top Managers do Circuito (Humanos & IA)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 px-2">Manager</th>
                  <th className="py-2 px-2">Clube</th>
                  <th className="py-2 px-2">Estilo</th>
                  <th className="py-2 px-2 text-right">Nível</th>
                  <th className="py-2 pl-2 text-right">Rep.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {topManagers.map((m, idx) => {
                  const tm = m.currentTeamId ? teamsMap[m.currentTeamId] : null;
                  const isMe = m.id === career?.id;
                  return (
                    <tr key={m.id} className={isMe ? 'bg-amber-500/10' : ''}>
                      <td className="py-2 pr-2 text-slate-400">{idx + 1}</td>
                      <td className="py-2 px-2 font-sans font-semibold text-white">
                        {m.name}{' '}
                        {m.isHuman && <span className="text-[10px] font-mono text-amber-400">(Real)</span>}
                      </td>
                      <td className="py-2 px-2 text-slate-300">
                        {tm ? `[${tm.tag}] D${tm.division}` : 'Livre'}
                      </td>
                      <td className="py-2 px-2 text-slate-400">{m.styleBonus}</td>
                      <td className="py-2 px-2 text-right text-sky-400">Nv.{m.level}</td>
                      <td className="py-2 pl-2 text-right font-bold text-emerald-400">{m.reputation}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
