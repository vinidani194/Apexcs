import React, { useEffect, useState } from 'react';
import {
  ACADEMY_SCOUT_BASE_COSTS,
  CLUB_FUNDS_PACKAGES,
  CLUB_STORE_CATALOG,
  CSMap,
  CTFocus,
  FUNDS_TRANSFER_URL,
  GEAR_CRATE_CATALOG,
  GearCrateSpec,
  GearInventoryItem,
  HQ_BUILDINGS_CATALOG,
  HQBuildingKey,
  JerseyPattern,
  OFFICIAL_MAPS,
  PERIPHERAL_CATALOG,
  PLAYER_PERKS_CATALOG,
  PeripheralSpec,
  PreMatchStance,
  STAFF_LEVEL_COSTS,
  TRAINING_BASE_COSTS,
  TRFocus,
  TacticalStyle,
  Team,
  TeamStaff,
  TrainingFocus,
  WorldSnapshot,
} from '../../types/game.ts';
import { authFetch } from '../../lib/firebase.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { formatTeamRegionBadge } from '../../lib/regions.ts';
import { getCityById } from '../../lib/cities.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { TeamJerseySvg } from '../TeamJerseySvg.tsx';
import { PlayerModal } from '../PlayerModal.tsx';
import { ClubFinanceHub } from './ClubFinanceHub.tsx';
import { ManagerCareerPanel } from './ManagerCareerPanel.tsx';
import { ClubFanStorePanel } from './ClubFanStorePanel.tsx';
import { ClubArenaPanel } from './ClubArenaPanel.tsx';
import {
  Shield,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Building2,
  AlertTriangle,
  Users,
  ShoppingBag,
  ExternalLink,
  Copy,
  Check,
  Coins,
  Package,
  Trophy,
  Cpu,
  Sparkles,
  Shirt,
  Bot,
  Crosshair,
  Link2,
  UserPlus,
} from 'lucide-react';

interface MyTeamViewProps {
  world: WorldSnapshot;
  teamsMap: Record<string, Team>;
  onRefresh: () => void;
  onOpenAuth: () => void;
  onOpenDilemma?: () => void;
}

const STAFF_ROLES: {
  key: keyof TeamStaff;
  title: string;
  effect: string;
}[] = [
  {
    key: 'coachLevel',
    title: 'Treinador Principal (Coach)',
    effect: '+1.2% poder tático geral por nível em todas as partidas oficiais',
  },
  {
    key: 'analystLevel',
    title: 'Analista Tático (Anti-Strat)',
    effect: '+1.0% leitura de jogo e contra-ban automático inteligente no veto',
  },
  {
    key: 'psychologistLevel',
    title: 'Psicólogo Esportivo',
    effect: 'Reduz impacto de pressão no Palco LAN e evita queda brusca de moral',
  },
];

export const MyTeamView: React.FC<MyTeamViewProps> = ({
  world,
  teamsMap,
  onRefresh,
  onOpenAuth,
  onOpenDilemma,
}) => {
  const { t } = useI18n();
  const myTeam = world.myTeamId ? teamsMap[world.myTeamId] : null;
  const [subTab, setSubTab] = useState<'roster' | 'tactics' | 'career' | 'arena' | 'fanstore' | 'hq' | 'brand' | 'academy' | 'finances' | 'store' | 'history'>('roster');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedFundsAmount, setSelectedFundsAmount] = useState<number>(5_000_000);
  const [customFundsInput, setCustomFundsInput] = useState<string>('15000000');
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [lastCrateDrop, setLastCrateDrop] = useState<{
    crate: GearCrateSpec;
    item: GearInventoryItem;
    spec: PeripheralSpec;
  } | null>(null);
  const [equipTargetByItem, setEquipTargetByItem] = useState<Record<string, string>>({});

  // Jersey Designer state
  const [jerseyPattern, setJerseyPattern] = useState<JerseyPattern>(myTeam?.jersey?.pattern ?? 'chevron');
  const [jerseyPrimary, setJerseyPrimary] = useState<string>(myTeam?.jersey?.primaryColor ?? myTeam?.primaryColor ?? '#F59E0B');
  const [jerseySecondary, setJerseySecondary] = useState<string>(myTeam?.jersey?.secondaryColor ?? myTeam?.secondaryColor ?? '#1E293B');
  const [jerseyAccent, setJerseyAccent] = useState<string>(myTeam?.jersey?.accentColor ?? '#F8FAFC');
  const [jerseyCollar, setJerseyCollar] = useState<string>(myTeam?.jersey?.collarColor ?? '#0F172A');
  const [jerseySponsor, setJerseySponsor] = useState<string>(myTeam?.jersey?.sponsorText ?? '');

  const [style, setStyle] = useState<TacticalStyle>(myTeam?.tactics.style ?? 'Equilibrado');
  const [aggression, setAggression] = useState<number>(myTeam?.tactics.aggression ?? 55);
  const [mapFocus, setMapFocus] = useState<CSMap>(myTeam?.tactics.mapFocus ?? 'Mirage');
  const [trainingFocus, setTrainingFocus] = useState<TrainingFocus>(
    myTeam?.tactics.trainingFocus ?? 'Mira & Reflexo'
  );
  const [preMatchStance, setPreMatchStance] = useState<PreMatchStance>(
    myTeam?.tactics.preMatchStance ?? 'Padrão'
  );
  const [ctFocus, setCtFocus] = useState<CTFocus>(myTeam?.tactics.ctFocus ?? 'Equilibrado');
  const [trFocus, setTrFocus] = useState<TRFocus>(myTeam?.tactics.trFocus ?? 'Default & Pickoff');
  const [vetoPickPriority, setVetoPickPriority] = useState<CSMap>(
    myTeam?.tactics.vetoPickPriority ?? 'Mirage'
  );
  const [vetoBanPriority, setVetoBanPriority] = useState<CSMap>(
    myTeam?.tactics.vetoBanPriority ?? 'Nuke'
  );
  const [antiStratTargetId, setAntiStratTargetId] = useState<string>('');

  useEffect(() => {
    if (myTeam) {
      setStyle(myTeam.tactics.style);
      setAggression(myTeam.tactics.aggression);
      setMapFocus(myTeam.tactics.mapFocus);
      setTrainingFocus(myTeam.tactics.trainingFocus);
      setPreMatchStance(myTeam.tactics.preMatchStance ?? 'Padrão');
      setCtFocus(myTeam.tactics.ctFocus ?? 'Equilibrado');
      setTrFocus(myTeam.tactics.trFocus ?? 'Default & Pickoff');
      setVetoPickPriority(myTeam.tactics.vetoPickPriority ?? myTeam.tactics.mapFocus ?? 'Mirage');
      setVetoBanPriority(myTeam.tactics.vetoBanPriority ?? 'Nuke');
      if (myTeam.jersey) {
        setJerseyPattern(myTeam.jersey.pattern);
        setJerseyPrimary(myTeam.jersey.primaryColor);
        setJerseySecondary(myTeam.jersey.secondaryColor);
        setJerseyAccent(myTeam.jersey.accentColor);
        setJerseyCollar(myTeam.jersey.collarColor);
        setJerseySponsor(myTeam.jersey.sponsorText ?? '');
      }
    }
  }, [myTeam?.id]);

  if (!myTeam) {
    return (
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-10 text-center max-w-xl mx-auto space-y-4">
        <Shield className="w-8 h-8 text-amber-400 mx-auto" />
        <h1 className="text-3xl font-display font-bold text-white">
          {t('team.noClubTitle')}
        </h1>
        <p className="text-sm text-slate-400">
          {t('team.noClubBody')}
        </p>
        <button
          onClick={onOpenAuth}
          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded transition-colors cursor-pointer"
        >
          {t('auth.continueGoogle')}
        </button>
      </div>
    );
  }

  const starters = world.myPlayers.filter((p) => p.isStarter);
  const bench = world.myPlayers.filter((p) => !p.isStarter);
  const weeklyWageBill = world.myPlayers.reduce((s, p) => s + p.salary, 0);
  const missingIGL = !starters.some((p) => p.role === 'IGL');
  const missingAWPer = !starters.some((p) => p.role === 'AWPer');

  const hqState = myTeam.hq ?? { bootcamp: 0, warRoom: 0, bioLab: 0, academyHub: 0, mediaHouse: 0 };
  const staffState = myTeam.staff ?? { coachLevel: 0, analystLevel: 0, psychologistLevel: 0 };
  const hqCitySpec = myTeam.hqCityId ? getCityById(myTeam.hqCityId) : undefined;
  const periphGearDiscountPct = myTeam.sponsors?.peripherals?.gearDiscountPct ?? 0;
  const bootcampCost = Math.round(TRAINING_BASE_COSTS.bootcamp * Math.max(0.4, 1 - hqState.bootcamp * 0.15));
  const youthDivDiscount = myTeam.division >= 4 ? 0.22 : myTeam.division === 3 ? 0.12 : 0;
  const youthCityDiscount = hqCitySpec && hqCitySpec.youthTalentBonus >= 18 ? 0.13 : 0;
  const youthCostFactor = Math.max(0.42, 1 - hqState.academyHub * 0.08 - youthDivDiscount - youthCityDiscount);
  const scoutStdCost = Math.round(ACADEMY_SCOUT_BASE_COSTS.standard * youthCostFactor);
  const scoutEliteCost = Math.round(ACADEMY_SCOUT_BASE_COSTS.elite * youthCostFactor);

  const autopilotCfg = {
    autoLineupAndTactics: myTeam.offlineAutopilot?.autoLineupAndTactics ?? true,
    autoTransfers: myTeam.offlineAutopilot?.autoTransfers ?? true,
    autoUpgradesAndSponsors: myTeam.offlineAutopilot?.autoUpgradesAndSponsors ?? true,
    autoRotateWhenOnline: myTeam.offlineAutopilot?.autoRotateWhenOnline ?? true,
    lastSummary: myTeam.offlineAutopilot?.lastSummary ?? null,
    lastRunAt: myTeam.offlineAutopilot?.lastRunAt,
  };
  const emergencyStarter = starters.find((p) => Boolean(p.injury) || p.fatigue >= 65) ?? null;
  const scheduledOppIds = new Set<string>();
  for (const m of [...world.liveMatches, ...world.upcomingMatches]) {
    if (m.teamAId === myTeam.id) scheduledOppIds.add(m.teamBId);
    else if (m.teamBId === myTeam.id) scheduledOppIds.add(m.teamAId);
  }
  const rivalCandidates = world.teams
    .filter((tm) => tm.id !== myTeam.id)
    .sort((a, b) => {
      const aSched = scheduledOppIds.has(a.id) ? 0 : 1;
      const bSched = scheduledOppIds.has(b.id) ? 0 : 1;
      if (aSched !== bSched) return aSched - bSched;
      const aSameDiv = a.division === myTeam.division ? 0 : 1;
      const bSameDiv = b.division === myTeam.division ? 0 : 1;
      if (aSameDiv !== bSameDiv) return aSameDiv - bSameDiv;
      return a.vrsRank - b.vrsRank;
    });
  const effectiveAntiStratTargetId =
    antiStratTargetId && rivalCandidates.some((r) => r.id === antiStratTargetId)
      ? antiStratTargetId
      : rivalCandidates[0]?.id ?? '';
  const antiStratCost = Math.max(
    4500,
    Math.round(12000 * Math.max(0.35, 1 - staffState.analystLevel * 0.14 - hqState.warRoom * 0.08))
  );
  const antiStratEdgePct = Number(
    Math.min(6.5, 3.5 + staffState.analystLevel * 0.65 + hqState.warRoom * 0.25).toFixed(1)
  );
  const activeAntiStratValid =
    myTeam.activeAntiStrat && myTeam.activeAntiStrat.expiresAt > world.serverTime
      ? myTeam.activeAntiStrat
      : null;

  const rosterById = new Map(world.myPlayers.map((p) => [p.id, p]));
  const activeDuos = [...(myTeam.duos ?? [])]
    .filter((d) => rosterById.has(d.playerAId) && rosterById.has(d.playerBId))
    .sort((a, b) => b.synergy - a.synergy)
    .slice(0, 6);

  const selectedPlayer = selectedPlayerId
    ? world.myPlayers.find((p) => p.id === selectedPlayerId) ?? null
    : null;

  const runAction = async (
    url: string,
    body: Record<string, unknown>,
    okMsg: string,
    rethrow = false
  ): Promise<boolean> => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(url, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha na operação.');
      setFeedback({ type: 'ok', text: okMsg });
      onRefresh();
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao executar ação.';
      setFeedback({
        type: 'err',
        text: message,
      });
      if (rethrow) {
        throw new Error(message);
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  const parsedCustomFunds = Math.max(100_000, Math.round(Number(customFundsInput.replace(/[^0-9]/g, '')) || 0));
  const selectedFundsPkg = CLUB_FUNDS_PACKAGES.find((p) => p.amountUsd === selectedFundsAmount) ?? null;
  const effectiveFundsRequest = selectedFundsAmount === -1 ? parsedCustomFunds : selectedFundsAmount;
  const fundsRequestMessage = `Olá! Quero adicionar fundos para minha equipe no ApexCS Manager: Clube ${myTeam.name} [${myTeam.tag}] · Manager: ${myTeam.managerName} · Valor desejado: $${effectiveFundsRequest.toLocaleString('pt-BR')}${selectedFundsPkg ? ` (${selectedFundsPkg.priceBrl})` : ' (valor personalizado)'}.`;

  const handleCopyFundsMessage = async () => {
    try {
      await navigator.clipboard.writeText(fundsRequestMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível copiar automaticamente. Selecione e copie o texto manualmente.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Warroom Header */}
      <div className="relative rounded-lg border border-slate-800 overflow-hidden bg-[#121722] p-6">
        <img
          src="/src/assets/images/tactical_warroom_bg_1797115623012.jpg"
          alt="Bootcamp Tático da Organização"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0E14] via-[#0B0E14]/85 to-transparent" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <TeamLogo
              tag={myTeam.tag}
              primaryColor={myTeam.primaryColor}
              secondaryColor={myTeam.secondaryColor}
              emblemStyle={myTeam.emblemStyle}
              size={56}
            />
            <TeamJerseySvg
              jersey={myTeam.jersey}
              tag={myTeam.tag}
              fallbackPrimary={myTeam.primaryColor}
              fallbackSecondary={myTeam.secondaryColor}
              size={54}
              className="hidden sm:block shrink-0"
            />
            <div>
              <h1 className="text-3xl font-display font-bold text-white">
                {myTeam.name} [{myTeam.tag}]
              </h1>
              <div className="text-xs font-mono text-slate-300 mt-0.5">
                {formatTeamRegionBadge(myTeam.region)}
                {hqCitySpec ? ` · Sede: ${hqCitySpec.name}` : ''}
                {myTeam.offices && myTeam.offices.length > 0 ? ` (+${myTeam.offices.length} filiais)` : ''}
                {' · '}Manager: {myTeam.managerName} · Técnico: {myTeam.coachName ?? 'Staff'} · {t('subbar.division')} {myTeam.division} · #{myTeam.vrsRank} VRS · {t('home.chemistry')} {myTeam.chemistry}%
              </div>
              {myTeam.namingRights && (
                <div className="text-[11px] font-mono text-sky-400 mt-0.5">
                  Arena Oficial: {myTeam.namingRights.arenaLabel} ({myTeam.namingRights.seasonsLeft} temp. restantes)
                </div>
              )}
              {myTeam.investorBacking && (
                <div className="text-[11px] font-mono text-emerald-400 mt-0.5">
                  Aporte Milionário: {myTeam.investorBacking.investorName} (+${(myTeam.investorBacking.amountInvested / 1_000_000).toFixed(2)}M)
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 font-mono text-right">
            <div>
              <div className="text-[11px] text-slate-400">TORCIDA</div>
              <div className="text-xl font-bold text-sky-400 tabular-nums">
                {(myTeam.fanbase ?? 1800).toLocaleString('pt-BR')}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">TÍTULOS</div>
              <div className="text-xl font-bold text-amber-400 tabular-nums">
                {myTeam.titlesWon}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">CAIXA DO CLUBE</div>
              <div className="text-xl font-bold text-emerald-400 tabular-nums">
                ${myTeam.cash.toLocaleString('pt-BR')}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">FOLHA SEMANAL</div>
              <div className="text-xl font-bold text-white tabular-nums">
                ${weeklyWageBill.toLocaleString('pt-BR')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Pending Manager Dilemma Callout */}
      {myTeam.activeDilemma && onOpenDilemma && (
        <div className="bg-[#151A2B] border border-violet-500/50 rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono text-violet-300 font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              EVENTO DE BASTIDORES AGUARDANDO DECISÃO · {myTeam.activeDilemma.category.toUpperCase()}
            </div>
            <div className="text-base font-display font-bold text-white">
              {myTeam.activeDilemma.title}
            </div>
            <div className="text-xs text-slate-300">
              {myTeam.activeDilemma.description}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenDilemma}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Decidir Agora
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
          {(
            [
              ['roster', t('team.tabRoster')],
              ['tactics', t('team.tabTactics')],
              ['career', 'Carreira & Técnico'],
              ['arena', 'Estádio & Arena'],
              ['fanstore', 'Loja da Torcida'],
              ['hq', t('team.tabHq')],
              ['brand', 'Torcida & Camisa'],
              ['academy', t('team.tabAcademy')],
              ['finances', t('team.tabFinances')],
              ['store', t('team.tabStore')],
              ['history', `${t('team.tabHistory')} (${myTeam.titlesWon})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSubTab(key)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === key
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {feedback && (
          <div
            className={`text-xs px-3 py-1.5 rounded border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {subTab === 'roster' && (
        <div className="space-y-4">
          {(missingIGL || missingAWPer) && (
            <div className="bg-amber-950/50 border border-amber-600/50 rounded px-4 py-3 text-xs text-amber-200 flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Alerta de Balanceamento Tático:{' '}
                {missingIGL ? 'Sua line titular está sem IGL (-3.4 poder de coordenação). ' : ''}
                {missingAWPer ? 'Sua line titular está sem AWPer (-2.2 poder em rounds armados).' : ''}
              </span>
            </div>
          )}

          {/* Automatic Offline Human AI Autopilot Strip */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Bot className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  Rotação Automática &amp; Piloto Automático IA (Offline)
                </div>
                <div className="text-[11px] text-slate-400">
                  {autopilotCfg.lastSummary
                    ? `Última ação da IA offline: ${autopilotCfg.lastSummary}`
                    : 'Offline, seu clube age com 100% da mesma autonomia dos clubes de IA: disputa leilões, mercado, sondagens, base, CT, Staff, Loja, Escritórios e Estádio.'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-300">
              {(
                [
                  ['autoRotateWhenOnline', 'Rodízio Auto (Jogos)'],
                  ['autoLineupAndTactics', 'Escalação & Táticas'],
                  ['autoTransfers', 'Mercado, Leilões & Base'],
                  ['autoUpgradesAndSponsors', 'Evoluções, Arena & Patrocínios'],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={autopilotCfg[field]}
                    onChange={(e) =>
                      runAction(
                        '/api/team/autopilot',
                        { [field]: e.target.checked },
                        'Preferências do Piloto Automático IA atualizadas!'
                      )
                    }
                    className="accent-amber-500 rounded cursor-pointer"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {myTeam.lastTournamentFinance && (() => {
            const rep = myTeam.lastTournamentFinance;
            const totalRescue = rep.rescues.reduce((s, r) => s + r.amount, 0);
            return (
              <div className="bg-[#121722] border border-slate-800 rounded-lg px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                <div className="space-y-0.5">
                  <div className="text-slate-300 font-sans font-semibold">
                    Último Fechamento ({rep.tournamentName} · {rep.placementLabel})
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    Receitas <span className="text-emerald-400">+${rep.totalIncome.toLocaleString('pt-BR')}</span>
                    {' · '}Folha & Custos <span className="text-rose-400">-${rep.totalExpenses.toLocaleString('pt-BR')}</span>
                    {totalRescue > 0 && (
                      <>
                        {' · '}Apoio Folha <span className="text-amber-400">+${totalRescue.toLocaleString('pt-BR')}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-bold tabular-nums ${
                      rep.netBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {rep.netBalance >= 0 ? '+' : '-'}$
                    {Math.abs(rep.netBalance).toLocaleString('pt-BR')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('finances')}
                    className="px-2.5 py-1 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 border border-slate-700 text-slate-200 text-[11px] font-semibold rounded transition-colors cursor-pointer"
                  >
                    Ver Extrato
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-display font-bold text-white">
                  Elenco Principal ({starters.length + bench.length}/10 · {starters.length} Titulares · {bench.length} Reservas)
                </h2>
                <span className="text-xs font-mono text-slate-400">
                  Reservas descansam no banco (-10 a -14% fadiga/jogo) · Clique no atleta para negociar ou rotacione direto na linha
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {emergencyStarter && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        '/api/market/standin/hire',
                        { role: emergencyStarter.role },
                        `Stand-in de emergência (${emergencyStarter.role}) contratado por 24h!`
                      )
                    }
                    className="px-3 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Stand-in 24h ({emergencyStarter.role})
                  </button>
                )}
                {bench.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setFeedback(null);
                      try {
                        const res = await authFetch('/api/team/lineup/rotate', { method: 'POST' });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Erro ao rotacionar.');
                        setFeedback({ type: 'ok', text: data.summary || 'Rotatividade aplicada!' });
                        onRefresh();
                      } catch (err: unknown) {
                        setFeedback({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Erro ao rotacionar.',
                        });
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Rotacionar Cansados (Auto)
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                    <th className="py-2.5 px-4">Jogador & Perks</th>
                    <th className="py-2.5 px-3">Função</th>
                    <th className="py-2.5 px-3 text-right">OVR</th>
                    <th className="py-2.5 px-3 text-right">Setup</th>
                    <th className="py-2.5 px-3 text-right">Moral / Fadiga</th>
                    <th className="py-2.5 px-3 text-right">Passe / Multa</th>
                    <th className="py-2.5 px-3 text-right">Salário/camp</th>
                    <th className="py-2.5 px-4 text-right">Status & Rotação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                  {[...starters, ...bench].map((p) => {
                    const proGearCount = p.gear
                      ? [p.gear.mouseId, p.gear.keyboardId, p.gear.headsetId, p.gear.monitorId].filter(
                          (id) => (PERIPHERAL_CATALOG.find((s) => s.id === id)?.tier ?? 0) >= 1
                        ).length
                      : 0;
                    const perkLabels = (p.perks ?? [])
                      .map((id) => PLAYER_PERKS_CATALOG[id]?.shortLabel)
                      .filter(Boolean);
                    const buyoutVal = p.buyoutClause ?? Math.round(p.marketValue * 1.75);
                    const isShielded = Boolean(
                      p.teamId && p.protectedTeamId && p.protectedTeamId === p.teamId
                    );
                    const shieldLabel =
                      p.acquisitionSource === 'auction'
                        ? 'LEILÃO'
                        : p.acquisitionSource === 'transfer'
                        ? 'COMPRA'
                        : 'FA';
                    const agentPayShare =
                      (p.agentSalarySharePct ?? 0) > 0 && (p.agentSalaryTournamentsLeft ?? 0) > 0
                        ? p.agentSalarySharePct ?? 0
                        : 0;
                    const effectiveSalary =
                      agentPayShare > 0 ? Math.round(p.salary * (1 - agentPayShare / 100)) : p.salary;
                    const fmtShortUsd = (v: number) =>
                      v >= 1_000_000_000
                        ? `$${(v / 1_000_000_000).toFixed(2)}B`
                        : v >= 1_000_000
                        ? `$${(v / 1_000_000).toFixed(2)}M`
                        : `$${Math.round(v / 1000)}k`;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedPlayerId(p.id)}
                        className="cursor-pointer hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-4 font-sans">
                          <div className="font-semibold text-white">
                            {p.nickname}{' '}
                            <span className={p.isStarter ? 'text-[11px] font-mono text-amber-400' : 'text-[11px] font-mono text-slate-400'}>
                              {p.isStarter ? '· TITULAR' : '· RESERVA'}
                            </span>
                            {isShielded && (
                              <span
                                title="Contratado via Leilão, Agente Livre ou Compra de outro clube — blindado contra compras, sondagens, multas e pré-contratos de outros times."
                                className="text-[11px] font-mono text-cyan-400 font-semibold ml-1.5"
                              >
                                · BLINDADO ({shieldLabel})
                              </span>
                            )}
                            {p.isWonderkid && (
                              <span className="text-[11px] font-mono text-emerald-400 font-semibold ml-1.5">
                                · JOIA DA BASE
                              </span>
                            )}
                            {!p.isWonderkid && p.homegrownClubId === myTeam.id && (
                              <span
                                title="Formado na sua Base — 15% garantidos em vendas futuras entre outros clubes."
                                className="text-[11px] font-mono text-emerald-400/90 font-normal ml-1.5"
                              >
                                · BASE 15%
                              </span>
                            )}
                            {p.isStandIn && (
                              <span className="text-[11px] font-mono text-sky-400 font-semibold ml-1.5">
                                · STAND-IN 24H
                              </span>
                            )}
                            {p.loanedFromTeamId && (
                              <span className="text-[11px] font-mono text-violet-400 font-semibold ml-1.5">
                                · EMPRESTADO
                              </span>
                            )}
                            {p.loanAvailable && !p.loanedFromTeamId && (
                              <span className="text-[11px] font-mono text-amber-300 font-normal ml-1.5">
                                · DISP. EMPRÉSTIMO
                              </span>
                            )}
                            {perkLabels.length > 0 && (
                              <span className="text-[11px] font-mono text-sky-400 font-normal ml-1.5">
                                · {perkLabels.join(' / ')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.realName} · {p.age} anos · {p.potential}★
                            {p.personality ? ` · ${p.personality}` : ''}
                            {(p.agentEquityPct ?? 0) > 0 && (
                              <span className="text-amber-400/90 ml-1">
                                · Agente detém {p.agentEquityPct}% passe
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-300">{p.role}</td>
                        <td className="py-3 px-3 text-right font-bold text-amber-400 tabular-nums">{p.overall}</td>
                        <td className="py-3 px-3 text-right text-sky-400 tabular-nums">{proGearCount}/4 Pro</td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <span className="text-slate-300">{p.morale}%</span>
                          <span className="text-slate-600"> / </span>
                          <span className={p.fatigue >= 55 ? 'text-rose-400 font-semibold' : 'text-slate-300'}>
                            {p.fatigue}%
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          <span className="text-emerald-400">{fmtShortUsd(p.marketValue)}</span>
                          <span className="text-slate-500 ml-1">
                            · {p.contractSeasonsLeft ?? 2}T · {fmtShortUsd(buyoutVal)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right text-slate-300 tabular-nums">
                          <div>${effectiveSalary.toLocaleString('pt-BR')}</div>
                          {agentPayShare > 0 && (
                            <div
                              title={`${p.agentSalarySponsorName ?? 'Agente Parceiro'} arca com ${agentPayShare}% do salário por mais ${p.agentSalaryTournamentsLeft} campeonato(s).`}
                              className="text-[10px] text-emerald-400"
                            >
                              -{agentPayShare}% Agente ({p.agentSalaryTournamentsLeft}C)
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {p.injury ? (
                              <span className="text-rose-400 flex items-center gap-1">
                                <HeartPulse className="w-3.5 h-3.5" />
                                {p.injury.type}
                              </span>
                            ) : (
                              <span className="text-emerald-400">Apto</span>
                            )}
                            {!p.isStarter && !p.loanedFromTeamId && !p.isStandIn && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  runAction(
                                    '/api/market/loan/toggle',
                                    { playerId: p.id },
                                    p.loanAvailable
                                      ? `${p.nickname} removido da vitrine de empréstimos.`
                                      : `${p.nickname} disponibilizado para empréstimo de 1 temporada!`
                                  );
                                }}
                                className={`px-2 py-1 border text-[10px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                                  p.loanAvailable
                                    ? 'bg-violet-950/60 border-violet-600/60 text-violet-300 hover:bg-violet-900/60'
                                    : 'bg-[#121722] border-slate-700 text-slate-300 hover:border-violet-500 hover:text-violet-300'
                                }`}
                              >
                                {p.loanAvailable ? 'Tirar Empr.' : 'Emprestar'}
                              </button>
                            )}
                            {!p.isStarter && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  runAction(
                                    '/api/team/lineup/toggle',
                                    { playerId: p.id },
                                    `${p.nickname} entrou na lineup titular!`
                                  );
                                }}
                                className="px-2 py-1 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 border border-slate-700 text-slate-200 text-[10px] font-semibold rounded transition-colors cursor-pointer"
                              >
                                Escalar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bombsite Duos Chemistry Panel */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
                <Link2 className="w-4 h-4 text-amber-400" />
                Entrosamento de Duplas (Bombsite Duos)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                Titulares que jogam juntos ganham bônus real de troca de kill e retake em todas as competições
              </span>
            </div>
            {activeDuos.length === 0 ? (
              <p className="text-xs text-slate-400">
                Suas duplas de bombsite se formam automaticamente conforme os titulares disputam partidas oficiais juntos.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeDuos.map((d) => {
                  const pA = rosterById.get(d.playerAId)!;
                  const pB = rosterById.get(d.playerBId)!;
                  const tierLabel =
                    d.synergy >= 85
                      ? 'Lendários'
                      : d.synergy >= 60
                      ? 'Dupla Letal'
                      : d.synergy >= 30
                      ? 'Entrosados'
                      : 'Em Formação';
                  const tierColor =
                    d.synergy >= 85
                      ? 'text-amber-400'
                      : d.synergy >= 60
                      ? 'text-emerald-400'
                      : d.synergy >= 30
                      ? 'text-sky-400'
                      : 'text-slate-400';
                  return (
                    <div
                      key={`${d.playerAId}_${d.playerBId}`}
                      className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {pA.nickname} + {pB.nickname}
                        </span>
                        <span className={`text-[10px] font-mono font-semibold shrink-0 ${tierColor}`}>
                          {tierLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                        <span>
                          {pA.role} / {pB.role}
                        </span>
                        <span>
                          {d.matchesTogether} jogos · {d.synergy}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-[#121722] rounded overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${Math.min(100, d.synergy)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'tactics' && (
        <div className="space-y-6">
          {world.activeWeaponMeta && (
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="text-amber-400 font-bold">
                    PATCH DIÁRIO {world.activeWeaponMeta.patchVersion}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-white font-sans font-semibold">
                    {world.activeWeaponMeta.title}
                  </span>
                </div>
                <div className="text-xs text-slate-300">
                  {world.activeWeaponMeta.summary}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono pt-0.5">
                  <span className="text-emerald-400">▲ {world.activeWeaponMeta.buffedNote}</span>
                  <span className="text-rose-400">▼ {world.activeWeaponMeta.nerfedNote}</span>
                </div>
              </div>
              <div className="text-right font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                <div>Estilos em alta:</div>
                <div className="text-amber-300 font-semibold">
                  {world.activeWeaponMeta.favoredStyles.join(' · ')}
                </div>
              </div>
            </div>
          )}
          {myTeam.lastTournamentReview && (
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <h2 className="text-base font-display font-bold text-white">
                    Estudo Pós-Torneio · {myTeam.lastTournamentReview.tournamentName}
                  </h2>
                  <span
                    className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                      myTeam.lastTournamentReview.grade === 'Crítico'
                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        : myTeam.lastTournamentReview.grade === 'Abaixo'
                        ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                        : myTeam.lastTournamentReview.grade === 'Excelente'
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                    }`}
                  >
                    Campanha: {myTeam.lastTournamentReview.grade}
                  </span>
                </div>
                <div className="text-xs font-mono text-emerald-400 font-semibold tabular-nums whitespace-nowrap shrink-0">
                  +{myTeam.lastTournamentReview.tacticalEdgePct.toFixed(1)}% poder tático no próximo campeonato
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {myTeam.lastTournamentReview.focusLesson}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs font-mono tabular-nums">
                <div className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500 uppercase">Campanha</div>
                  <div className="text-white font-semibold">
                    {myTeam.lastTournamentReview.wins}V - {myTeam.lastTournamentReview.losses}D
                  </div>
                </div>
                <div className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500 uppercase">Mapa Estudado</div>
                  <div className="text-amber-400 font-semibold">
                    {myTeam.lastTournamentReview.mapToImprove} (+1.0% extra)
                  </div>
                </div>
                <div className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500 uppercase">Função Prioritária</div>
                  <div className="text-sky-400 font-semibold">
                    {myTeam.lastTournamentReview.weakestRole ?? 'Geral'}
                  </div>
                </div>
                <div className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500 uppercase">Colocação</div>
                  <div className="text-white font-semibold">
                    #{myTeam.lastTournamentReview.placement}/{myTeam.lastTournamentReview.totalTeams} ({myTeam.lastTournamentReview.tier})
                  </div>
                </div>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
              <h2 className="text-2xl font-display font-bold text-white">
                Estratégia Pré-Jogo & Treino
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Estilo de Jogo</label>
                  <select
                    value={style}
                    onChange={(e) => setStyle(e.target.value as TacticalStyle)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    <option value="Equilibrado">Equilibrado</option>
                    <option value="Execute Rápido">Execute Rápido</option>
                    <option value="Default Controlado">Default Controlado</option>
                    <option value="Retake Coordenado">Retake Coordenado</option>
                    <option value="Double AWP">Double AWP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Postura Pré-Partida</label>
                  <select
                    value={preMatchStance}
                    onChange={(e) => setPreMatchStance(e.target.value as PreMatchStance)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    <option value="Padrão">Padrão</option>
                    <option value="Anti-Eco Agressivo">Anti-Eco Agressivo</option>
                    <option value="Stack no Bombsite">Stack no Bombsite</option>
                    <option value="Lurker Tático">Lurker Tático</option>
                    <option value="Controle de Meio">Controle de Meio</option>
                    <option value="Ritmo Lento & Late Execute">Ritmo Lento & Late Execute</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Foco Lado CT</label>
                  <select
                    value={ctFocus}
                    onChange={(e) => setCtFocus(e.target.value as CTFocus)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    <option value="Equilibrado">Equilibrado</option>
                    <option value="Retake Rápido">Retake Rápido</option>
                    <option value="Crossfire Fechado">Crossfire Fechado</option>
                    <option value="Agressão Avançada">Agressão Avançada</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Foco Lado TR</label>
                  <select
                    value={trFocus}
                    onChange={(e) => setTrFocus(e.target.value as TRFocus)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    <option value="Default & Pickoff">Default & Pickoff</option>
                    <option value="Split Bomb">Split Bomb</option>
                    <option value="Rush Coordenado">Rush Coordenado</option>
                    <option value="Fake & Rotação">Fake & Rotação</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Prioridade Pick (Veto)</label>
                  <select
                    value={vetoPickPriority}
                    onChange={(e) => setVetoPickPriority(e.target.value as CSMap)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    {OFFICIAL_MAPS.map((m) => (
                      <option key={m} value={m}>
                        {m} ({myTeam.mapMastery[m]}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Ban Prioritário (Veto)</label>
                  <select
                    value={vetoBanPriority}
                    onChange={(e) => setVetoBanPriority(e.target.value as CSMap)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    {OFFICIAL_MAPS.map((m) => (
                      <option key={m} value={m}>
                        {m} ({myTeam.mapMastery[m]}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                  <span>Agressividade Tática</span>
                  <span className="font-mono text-amber-400 tabular-nums">{aggression}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={95}
                  value={aggression}
                  onChange={(e) => setAggression(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Mapa de Treino</label>
                  <select
                    value={mapFocus}
                    onChange={(e) => setMapFocus(e.target.value as CSMap)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    {OFFICIAL_MAPS.map((m) => (
                      <option key={m} value={m}>
                        {m} (Domínio {myTeam.mapMastery[m]}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Foco de Treinamento</label>
                  <select
                    value={trainingFocus}
                    onChange={(e) => setTrainingFocus(e.target.value as TrainingFocus)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    <option value="Mira & Reflexo">Mira & Reflexo</option>
                    <option value="Utilitários & Execuções">Utilitários & Execuções</option>
                    <option value="Noção & Demo Review">Noção & Demo Review</option>
                    <option value="Recuperação & Descanso">Recuperação & Descanso (Cura Lesões)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      '/api/team/tactics',
                      {
                        style,
                        aggression,
                        mapFocus,
                        trainingFocus,
                        preMatchStance,
                        ctFocus,
                        trFocus,
                        vetoPickPriority,
                        vetoBanPriority,
                      },
                      'Estratégia pré-jogo e vetos salvos!'
                    )
                  }
                  className="px-4 py-2 bg-[#1B2332] hover:bg-[#243044] border border-slate-700 text-white text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Salvar Estratégia
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      '/api/team/train',
                      { mode: 'standard' },
                      'Sessão de treino diário concluída!'
                    )
                  }
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Dumbbell className="w-3.5 h-3.5" />
                  Treino (${TRAINING_BASE_COSTS.standard.toLocaleString('pt-BR')})
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      '/api/team/train',
                      { mode: 'bootcamp' },
                      'Bootcamp intensivo concluído!'
                    )
                  }
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Bootcamp (${bootcampCost.toLocaleString('pt-BR')})
                </button>
              </div>
            </div>

            {/* Map Pool Mastery */}
            <div className="lg:col-span-6 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
              <h2 className="text-2xl font-display font-bold text-white">
                Domínio do Map Pool Oficial
              </h2>
              <div className="space-y-3">
                {OFFICIAL_MAPS.map((m) => {
                  const val = myTeam.mapMastery[m] ?? 65;
                  return (
                    <div key={m} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className={m === mapFocus ? 'text-amber-400 font-semibold' : 'text-slate-200'}>
                          {m} {m === mapFocus ? '(Treino)' : m === vetoPickPriority ? '(Pick #1)' : m === vetoBanPriority ? '(Ban #1)' : ''}
                        </span>
                        <span className="text-slate-400 tabular-nums">{val}/100</span>
                      </div>
                      <div className="h-2 bg-[#0B0E14] rounded overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${val}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Coaching Staff Section */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-400" />
                Comissão Técnica (Staff)
              </h2>
              <span className="text-xs font-mono text-slate-400">
                Nível máximo {STAFF_LEVEL_COSTS.length} por função · Impacto direto no simulador
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {STAFF_ROLES.map((sr) => {
                const maxStaffLv = STAFF_LEVEL_COSTS.length;
                const lvl = staffState[sr.key] ?? 0;
                const cost = STAFF_LEVEL_COSTS[lvl] ?? STAFF_LEVEL_COSTS[maxStaffLv - 1];
                const isMax = lvl >= maxStaffLv;
                return (
                  <div
                    key={sr.key}
                    className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">{sr.title}</span>
                        <span className="text-xs font-mono text-amber-400 font-semibold tabular-nums">
                          Nível {lvl}/{maxStaffLv}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{sr.effect}</p>
                    </div>
                    <button
                      disabled={busy || isMax}
                      onClick={() =>
                        runAction(
                          '/api/team/staff/hire',
                          { role: sr.key },
                          `${sr.title} promovido ao Nível ${lvl + 1}!`
                        )
                      }
                      className="w-full py-2 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 disabled:opacity-45 border border-slate-700 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                    >
                      {isMax
                        ? 'Nível Máximo Atingido'
                        : `Contratar Nível ${lvl + 1} ($${cost.toLocaleString('pt-BR')})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Opponent Anti-Strat Preparation */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                  <Crosshair className="w-5 h-5 text-amber-400" />
                  Anti-Strat de Adversário (Estudo de Demo)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Estude as tendências de um rival específico por 24h: garante +{antiStratEdgePct}% de vantagem nos 6 primeiros rounds de cada half contra esse clube em qualquer torneio.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Custo c/ Analista Nv.{staffState.analystLevel} &amp; Sala Tática Nv.{hqState.warRoom}:{' '}
                <strong className="text-emerald-400">${antiStratCost.toLocaleString('pt-BR')}</strong>
              </span>
            </div>

            {activeAntiStratValid && (
              <div className="bg-emerald-950/40 border border-emerald-700/50 rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-emerald-300">
                  Anti-Strat Ativo contra{' '}
                  <strong className="text-white">
                    [{activeAntiStratValid.targetTeamTag}] {activeAntiStratValid.targetTeamName}
                  </strong>{' '}
                  (+{activeAntiStratValid.edgePct.toFixed(1)}% nos 6 primeiros rounds de cada half)
                </span>
                <span className="text-slate-400 tabular-nums">
                  Válido até{' '}
                  {new Date(activeAntiStratValid.expiresAt).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <select
                value={effectiveAntiStratTargetId}
                onChange={(e) => setAntiStratTargetId(e.target.value)}
                className="flex-1 min-w-[240px] bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
              >
                {rivalCandidates.map((tm) => (
                  <option key={tm.id} value={tm.id}>
                    {scheduledOppIds.has(tm.id) ? '[PRÓXIMO JOGO] ' : ''}
                    [{tm.tag}] {tm.name} · Div {tm.division} · #{tm.vrsRank} VRS
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !effectiveAntiStratTargetId}
                onClick={() =>
                  runAction(
                    '/api/team/antistrat',
                    { targetTeamId: effectiveAntiStratTargetId },
                    'Relatório de Anti-Strat preparado por 24h!'
                  )
                }
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Preparar Anti-Strat (${antiStratCost.toLocaleString('pt-BR')})
              </button>
            </div>
          </div>
        </div>
      )}

      {subTab === 'hq' && (
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-amber-400" />
                Quartel-General (QG) & Infraestrutura do Clube
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Construa e evolua edifícios até o Nível 5. Organizações rivais de IA também expandem suas sedes ao longo das temporadas.
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-400 tabular-nums">
              Saldo Disponível: ${myTeam.cash.toLocaleString('pt-BR')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {HQ_BUILDINGS_CATALOG.map((spec) => {
              const lvl = hqState[spec.key as HQBuildingKey] ?? 0;
              const isMax = lvl >= spec.maxLevel;
              const nextCost = Math.round(spec.baseCost * Math.pow(spec.costMultiplier, lvl));
              return (
                <div
                  key={spec.key}
                  className="bg-[#0B0E14] border border-slate-800 rounded-lg p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-base font-display font-bold text-white">
                        {spec.name}
                      </span>
                      <span className="text-xs font-mono text-amber-400 font-semibold tabular-nums">
                        Nv. {lvl}/{spec.maxLevel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">{spec.subtitle}</div>
                    <div className="h-1.5 bg-[#121722] rounded overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${(lvl / spec.maxLevel) * 100}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400 pt-1">
                      {spec.effectPerLevel}
                    </div>
                  </div>

                  <button
                    disabled={busy || isMax}
                    onClick={() =>
                      runAction(
                        '/api/team/hq/upgrade',
                        { key: spec.key },
                        `${spec.name} evoluído para o Nível ${lvl + 1}!`
                      )
                    }
                    className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-400 disabled:bg-[#1B2332] disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded transition-colors cursor-pointer"
                  >
                    {isMax
                      ? 'Infraestrutura Completa (Nv. 5)'
                      : lvl === 0
                      ? `Construir Nível 1 ($${nextCost.toLocaleString('pt-BR')})`
                      : `Melhorar p/ Nível ${lvl + 1} ($${nextCost.toLocaleString('pt-BR')})`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'brand' && (() => {
        const fanFavCount = starters.filter((p) => p.perks?.includes('fan_favorite')).length;
        const capsules = myTeam.stickerCapsules ?? [];
        const totalStickerRoyalties = capsules.reduce((s, c) => s + c.royaltyEarned, 0);
        const patternOptions: { id: JerseyPattern; label: string }[] = [
          { id: 'classic', label: 'Clássica' },
          { id: 'stripes', label: 'Listrada' },
          { id: 'chevron', label: 'Chevron Pro' },
          { id: 'diagonal', label: 'Faixa Diagonal' },
          { id: 'split', label: 'Meio a Meio' },
          { id: 'gradient', label: 'Degradê LAN' },
        ];
        return (
          <div className="space-y-6">
            {/* Fanbase & Merchandising KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Torcida Fiel (Fanbase)</div>
                <div className="text-2xl font-display font-bold text-sky-400 font-mono tabular-nums mt-1">
                  {(myTeam.fanbase ?? 1800).toLocaleString('pt-BR')}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Cresce com vitórias, títulos e estrelas
                </div>
              </div>
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Merchandising Acumulado</div>
                <div className="text-2xl font-display font-bold text-emerald-400 font-mono tabular-nums mt-1">
                  ${(myTeam.merchRevenueTotal ?? 0).toLocaleString('pt-BR')}
                </div>
                <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                  Último jogo: +${(myTeam.lastMerchPayout ?? 0).toLocaleString('pt-BR')}
                </div>
              </div>
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Multiplicador Comercial</div>
                <div className="text-2xl font-display font-bold text-amber-400 font-mono tabular-nums mt-1">
                  +{hqState.mediaHouse * 14 + fanFavCount * 20}%
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Estúdio Nv.{hqState.mediaHouse}/5 · {fanFavCount} Ídolo(s) da Torcida
                </div>
              </div>
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Royalties de Stickers (Major)</div>
                <div className="text-2xl font-display font-bold text-violet-400 font-mono tabular-nums mt-1">
                  ${totalStickerRoyalties.toLocaleString('pt-BR')}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {capsules.length} cápsula(s) lançada(s)
                </div>
              </div>
            </div>

            {/* Interactive Jersey Designer */}
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                    <Shirt className="w-5 h-5 text-amber-400" />
                    Estúdio da Camisa Oficial & Merchandising
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Personalize o manto oficial do seu clube. Sua camisa aparece no seu Warroom e no Perfil Público do Ranking.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5 bg-[#0B0E14] border border-slate-800 rounded-lg p-6 flex flex-col items-center justify-center space-y-3">
                  <TeamJerseySvg
                    jersey={{
                      pattern: jerseyPattern,
                      primaryColor: jerseyPrimary,
                      secondaryColor: jerseySecondary,
                      accentColor: jerseyAccent,
                      collarColor: jerseyCollar,
                      sponsorText: jerseySponsor,
                    }}
                    tag={myTeam.tag}
                    size={195}
                  />
                  <div className="text-xs font-mono text-slate-400">
                    Manto Oficial · {myTeam.name} [{myTeam.tag}]
                  </div>
                </div>

                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-2">Modelo da Camisa</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {patternOptions.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setJerseyPattern(opt.id)}
                          className={`px-3 py-2 text-xs font-semibold rounded border transition-colors cursor-pointer ${
                            jerseyPattern === opt.id
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-[#0B0E14] text-slate-300 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(
                      [
                        ['Cor Principal', jerseyPrimary, setJerseyPrimary],
                        ['Cor Secundária', jerseySecondary, setJerseySecondary],
                        ['Cor de Detalhe', jerseyAccent, setJerseyAccent],
                        ['Gola & Mangas', jerseyCollar, setJerseyCollar],
                      ] as const
                    ).map(([label, val, setter]) => (
                      <label
                        key={label}
                        className="bg-[#0B0E14] border border-slate-800 rounded p-2.5 flex flex-col gap-1.5 cursor-pointer"
                      >
                        <span className="text-[11px] text-slate-400">{label}</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={val}
                            onChange={(e) => setter(e.target.value)}
                            className="w-7 h-7 rounded border border-slate-700 bg-transparent cursor-pointer"
                          />
                          <span className="text-[11px] font-mono text-slate-200 uppercase">
                            {val}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">
                      Patrocinador / Estampa no Peito (opcional, máx. 22 caracteres)
                    </label>
                    <input
                      type="text"
                      maxLength={22}
                      value={jerseySponsor}
                      onChange={(e) => setJerseySponsor(e.target.value)}
                      placeholder="Ex: HYPERX, APEX LABS ou deixe vazio para usar a TAG"
                      className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          '/api/team/jersey',
                          {
                            pattern: jerseyPattern,
                            primaryColor: jerseyPrimary,
                            secondaryColor: jerseySecondary,
                            accentColor: jerseyAccent,
                            collarColor: jerseyCollar,
                            sponsorText: jerseySponsor,
                          },
                          'Camisa oficial do clube atualizada e lançada para a torcida!'
                        )
                      }
                      className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded transition-colors cursor-pointer"
                    >
                      Salvar Camisa Oficial
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Major Sticker Capsules Gallery */}
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-400" />
                    Cápsulas de Stickers & Royalties do Major
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Todas as 16 equipes classificadas para o Major (via VRS Regional ou RMR) recebem automaticamente sua Cápsula Oficial de Stickers com royalties milionários — e bônus extra ao chegar nos Playoffs (Legends) ou levantar o troféu (Champions).
                  </p>
                </div>
              </div>

              {capsules.length === 0 ? (
                <div className="bg-[#0B0E14] border border-slate-800 rounded p-6 text-center text-xs text-slate-400">
                  Classifique-se para o ApexCS Major (Dia 6 da temporada) para desbloquear a primeira Cápsula de Stickers Holo/Gold da sua organização e faturar royalties!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {capsules.map((cap) => {
                    const tierColor =
                      cap.tier === 'Champions'
                        ? 'text-amber-400 border-amber-500/60'
                        : cap.tier === 'Legends'
                        ? 'text-violet-400 border-violet-500/50'
                        : cap.tier === 'Challengers'
                        ? 'text-sky-400 border-sky-500/40'
                        : 'text-emerald-400 border-slate-700';
                    return (
                      <div
                        key={cap.id}
                        className={`bg-[#0B0E14] border rounded-lg p-4 space-y-2 ${tierColor}`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="font-bold uppercase">
                            CÁPSULA {cap.tier}
                          </span>
                          <span className="text-slate-400">Temp. {cap.seasonNumber}</span>
                        </div>
                        <div className="text-sm font-semibold text-white">
                          {cap.tournamentName}
                        </div>
                        <div className="text-xs font-mono text-emerald-400 tabular-nums pt-1 border-t border-slate-800/80">
                          Royalties creditados: +${cap.royaltyEarned.toLocaleString('pt-BR')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {subTab === 'academy' && (
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-amber-400" />
                Categoria de Base & Revelação de Newgens
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Invista em olheiros para revelar jovens talentos (16–18 anos). Campus da Base no QG aumenta o OVR inicial e reduz custos.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                disabled={busy}
                onClick={() =>
                  runAction(
                    '/api/academy/scout',
                    { tier: 'standard' },
                    'Olheiro regional revelou 3 jovens promessas!'
                  )
                }
                className="px-4 py-2 bg-[#1B2332] hover:bg-[#243044] border border-slate-700 text-white text-xs font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer"
              >
                Olheiro Regional (${scoutStdCost.toLocaleString('pt-BR')})
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  runAction(
                    '/api/academy/scout',
                    { tier: 'elite' },
                    'Peneira Global revelou 3 talentos de elite!'
                  )
                }
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded whitespace-nowrap shrink-0 cursor-pointer"
              >
                Peneira Global (${scoutEliteCost.toLocaleString('pt-BR')})
              </button>
            </div>
          </div>

          {myTeam.academyPipeline.length === 0 ? (
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-8 text-center text-xs text-slate-400">
              Sua categoria de base ainda não possui prospectos avaliados nesta janela. Contrate um olheiro acima para revelar jovens promessas.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {myTeam.academyPipeline.map((pr) => (
                <div
                  key={pr.id}
                  className={`bg-[#0B0E14] border rounded-lg p-4 space-y-3 ${
                    pr.isWonderkid ? 'border-amber-500/60' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-base font-semibold text-white">
                        {pr.nickname}
                        {pr.isWonderkid && (
                          <span className="ml-2 text-[11px] font-mono text-amber-400 font-bold">
                            · JOIA GERACIONAL
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {pr.age} anos · {pr.role} · {pr.potential}★ Potencial
                      </div>
                    </div>
                    <div className="text-xl font-display font-bold text-amber-400 font-mono tabular-nums">
                      {pr.overall}
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 space-y-0.5">
                    <div>
                      Mira {pr.attributes.aim} · Refl {pr.attributes.reflex} · Noção {pr.attributes.gameSense} · Salário ${pr.salary.toLocaleString('pt-BR')}/sem
                    </div>
                    <div className="text-emerald-400">
                      Valor de Mercado: ${pr.marketValue.toLocaleString('pt-BR')}
                    </div>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        '/api/academy/promote',
                        { prospectId: pr.id },
                        `${pr.nickname} foi promovido para o elenco principal!`
                      )
                    }
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                  >
                    Promover ao Elenco Principal
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'finances' && (
        <ClubFinanceHub
          world={world}
          myTeam={myTeam}
          hqMediaHouse={hqState.mediaHouse}
          busy={busy}
          runAction={runAction}
        />
      )}

      {subTab === 'store' && (
        <div className="space-y-6">
          {/* Funds Purchase Section */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                  <Coins className="w-5 h-5 text-amber-400" />
                  Compra de Fundos para a Equipe
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Escolha um pacote de injeção financeira (5M, 10M, 20M) ou informe o valor personalizado de acordo com a necessidade do seu clube.
                </p>
              </div>
              <span className="text-xs font-mono text-emerald-400 tabular-nums">
                Caixa Atual: ${myTeam.cash.toLocaleString('pt-BR')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CLUB_FUNDS_PACKAGES.map((pkg) => {
                const active = selectedFundsAmount === pkg.amountUsd;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedFundsAmount(pkg.amountUsd)}
                    className={`text-left rounded-lg border p-4 transition-colors cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-amber-500/10 border-amber-500 text-white'
                        : 'bg-[#0B0E14] border-slate-800 hover:border-slate-700 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-amber-400">{pkg.highlight}</span>
                      <span className="text-emerald-400 font-bold tabular-nums">{pkg.priceBrl}</span>
                    </div>
                    <div className="text-lg font-display font-bold font-mono tabular-nums text-white">
                      {pkg.label}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Crédito direto no caixa do clube
                    </div>
                  </button>
                );
              })}

              <div
                onClick={() => setSelectedFundsAmount(-1)}
                className={`rounded-lg border p-4 transition-colors cursor-pointer space-y-2 ${
                  selectedFundsAmount === -1
                    ? 'bg-amber-500/10 border-amber-500'
                    : 'bg-[#0B0E14] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="text-amber-400">Valor Sob Medida</span>
                  <span className="text-slate-400">A combinar</span>
                </div>
                <input
                  type="number"
                  min={100000}
                  step={500000}
                  value={customFundsInput}
                  onFocus={() => setSelectedFundsAmount(-1)}
                  onChange={(e) => {
                    setSelectedFundsAmount(-1);
                    setCustomFundsInput(e.target.value);
                  }}
                  placeholder="Ex: 15000000"
                  className="w-full bg-[#121722] border border-slate-700 rounded px-2.5 py-1.5 text-sm font-mono text-white tabular-nums focus:outline-none focus:border-amber-500"
                />
                <div className="text-[11px] text-slate-400">
                  Informe qualquer quantia desejada
                </div>
              </div>
            </div>

            <div className="bg-[#0B0E14] border border-amber-500/40 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-mono text-amber-400">
                    INSTRUÇÃO OFICIAL DE ENVIO · PACOTE SELECIONADO: ${effectiveFundsRequest.toLocaleString('pt-BR')}
                    {selectedFundsPkg ? ` (${selectedFundsPkg.priceBrl})` : ''}
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-white leading-relaxed">
                    Para adicionar fundos para a equipe chame pelo link{' '}
                    <a
                      href={FUNDS_TRANSFER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-amber-400 hover:text-amber-300 underline break-all"
                    >
                      {FUNDS_TRANSFER_URL}
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>{' '}
                    informando o valor que deseja.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyFundsMessage}
                    className="px-3.5 py-2 bg-[#1B2332] hover:bg-[#253044] border border-slate-700 text-white text-xs font-semibold rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedMsg ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Mensagem Copiada
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copiar Dados do Pedido
                      </>
                    )}
                  </button>
                  <a
                    href={FUNDS_TRANSFER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    Chamar no WhatsApp
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              <div className="bg-[#121722] border border-slate-800 rounded p-3 text-xs font-mono text-slate-300 select-all">
                {fundsRequestMessage}
              </div>
            </div>
          </div>

          {/* Instant Team Upgrades Store */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-amber-400" />
                  Loja de Melhorias Imediatas do Time
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Invista o caixa do clube em pacotes de preparação imediata, recuperação médica e evolução individual sem cooldown.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab('tactics')}
                  className="px-3 py-1.5 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-800 text-xs text-slate-300 rounded whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ir p/ Staff
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('hq')}
                  className="px-3 py-1.5 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-800 text-xs text-slate-300 rounded whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ir p/ QG & Edifícios
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {CLUB_STORE_CATALOG.map((item) => {
                const canAfford = myTeam.cash >= item.price;
                return (
                  <div
                    key={item.id}
                    className="bg-[#0B0E14] border border-slate-800 rounded-lg p-5 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-amber-400">{item.category}</span>
                        <span className="text-emerald-400 font-bold tabular-nums">
                          ${item.price.toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <h3 className="text-lg font-display font-bold text-white">{item.name}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">{item.description}</p>
                      <div className="text-xs font-mono text-emerald-400 pt-1">
                        {item.effectSummary}
                      </div>
                    </div>

                    <button
                      disabled={busy || !canAfford}
                      onClick={() =>
                        runAction(
                          '/api/team/store/buy',
                          { itemId: item.id },
                          `${item.name} adquirido e aplicado ao elenco!`
                        )
                      }
                      className="w-full py-2 px-4 bg-amber-500 hover:bg-amber-400 disabled:bg-[#1B2332] disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded transition-colors cursor-pointer"
                    >
                      {canAfford
                        ? `Comprar Melhoria ($${item.price.toLocaleString('pt-BR')})`
                        : `Saldo Insuficiente ($${item.price.toLocaleString('pt-BR')})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5-Tier Equipment & Peripherals Crates */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                  <Package className="w-5 h-5 text-amber-400" />
                  Caixas de Equipamentos & Periféricos (5 Níveis)
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Abra caixas do nível Normal até Lendário para sortear Mouse, Teclado, Headset ou Monitor de alto desempenho e equipar nos seus atletas. Peças Épicas e Lendárias são exclusivas das caixas.
                </p>
              </div>
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                Inventário: {(myTeam.gearInventory ?? []).length}/60 itens
              </div>
            </div>

            {lastCrateDrop && (
              <div className="bg-[#0B0E14] border border-amber-500/50 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-amber-400">
                      RESULTADO DA {lastCrateDrop.crate.name.toUpperCase()} · NÍVEL {lastCrateDrop.spec.tier} ({lastCrateDrop.spec.rarity})
                    </div>
                    <div className="text-xl font-display font-bold text-white">
                      {lastCrateDrop.spec.name}
                    </div>
                    <div className="text-xs font-mono text-emerald-400">
                      Slot: {lastCrateDrop.spec.slot.toUpperCase()} · {lastCrateDrop.spec.bonusSummary}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastCrateDrop(null)}
                    className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                  >
                    Fechar destaque
                  </button>
                </div>

                {(myTeam.gearInventory ?? []).some((i) => i.uid === lastCrateDrop.item.uid) &&
                  world.myPlayers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                      <select
                        value={equipTargetByItem[lastCrateDrop.item.uid] ?? starters[0]?.id ?? world.myPlayers[0]?.id ?? ''}
                        onChange={(e) =>
                          setEquipTargetByItem((prev) => ({
                            ...prev,
                            [lastCrateDrop.item.uid]: e.target.value,
                          }))
                        }
                        className="bg-[#121722] border border-slate-700 rounded px-3 py-1.5 text-xs text-white"
                      >
                        {[...starters, ...bench].map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            {pl.nickname} ({pl.role}{pl.isStarter ? ' · Titular' : ' · Reserva'})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          const targetPid =
                            equipTargetByItem[lastCrateDrop.item.uid] ?? starters[0]?.id ?? world.myPlayers[0]?.id;
                          if (!targetPid) return;
                          const ok = await runAction(
                            '/api/team/inventory/equip',
                            { itemUid: lastCrateDrop.item.uid, playerId: targetPid },
                            `${lastCrateDrop.spec.name} equipado com sucesso!`
                          );
                          if (ok) setLastCrateDrop(null);
                        }}
                        className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Equipar Agora no Atleta
                      </button>
                    </div>
                  )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
              {GEAR_CRATE_CATALOG.map((crate) => {
                const effectivePrice = Math.max(
                  2000,
                  Math.round(crate.price * (1 - periphGearDiscountPct / 100))
                );
                const canAfford = myTeam.cash >= effectivePrice;
                const levelBorder =
                  crate.level === 5
                    ? 'border-amber-500/50'
                    : crate.level === 4
                    ? 'border-violet-500/50'
                    : crate.level === 3
                    ? 'border-sky-500/50'
                    : crate.level === 2
                    ? 'border-emerald-500/50'
                    : 'border-slate-700';
                const levelText =
                  crate.level === 5
                    ? 'text-amber-400'
                    : crate.level === 4
                    ? 'text-violet-400'
                    : crate.level === 3
                    ? 'text-sky-400'
                    : crate.level === 2
                    ? 'text-emerald-400'
                    : 'text-slate-200';
                return (
                  <div
                    key={crate.id}
                    className={`bg-[#0B0E14] border ${levelBorder} rounded-lg p-4 flex flex-col justify-between space-y-4`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className={`font-semibold ${levelText}`}>
                          Nível {crate.level} · {crate.rarity}
                        </span>
                        <span className="text-emerald-400 font-bold tabular-nums">
                          ${effectivePrice.toLocaleString('pt-BR')}
                          {periphGearDiscountPct > 0 && (
                            <span className="text-[10px] text-sky-400 ml-1">(-{periphGearDiscountPct}%)</span>
                          )}
                        </span>
                      </div>
                      <h3 className="text-base font-display font-bold text-white leading-snug">
                        {crate.name}
                      </h3>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {crate.description}
                      </p>

                      <div className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px] font-mono tabular-nums">
                        {([
                          [1, 'Normal', 'text-slate-300'],
                          [2, 'Incomum', 'text-emerald-400'],
                          [3, 'Raro', 'text-sky-400'],
                          [4, 'Épico', 'text-violet-400'],
                          [5, 'Lendário', 'text-amber-400'],
                        ] as const)
                          .filter(([lvl]) => crate.odds[lvl] > 0)
                          .map(([lvl, label, cls]) => (
                            <div key={lvl} className="flex items-center justify-between">
                              <span className={cls}>{label}</span>
                              <span className="text-slate-300">{crate.odds[lvl]}%</span>
                            </div>
                          ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy || !canAfford}
                      onClick={async () => {
                        setBusy(true);
                        setFeedback(null);
                        try {
                          const res = await authFetch('/api/team/store/open-crate', {
                            method: 'POST',
                            body: JSON.stringify({ crateId: crate.id }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data.error || 'Falha ao abrir caixa.');
                          setLastCrateDrop({
                            crate: data.crate,
                            item: data.item,
                            spec: data.spec,
                          });
                          setFeedback({
                            type: 'ok',
                            text: `Você abriu ${crate.name} e ganhou ${data.spec.name} (${data.spec.rarity})!`,
                          });
                          onRefresh();
                        } catch (err: unknown) {
                          setFeedback({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Erro ao abrir caixa.',
                          });
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-400 disabled:bg-[#1B2332] disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {canAfford
                        ? `Abrir ($${effectivePrice.toLocaleString('pt-BR')})`
                        : 'Saldo Insuficiente'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Club Peripheral Inventory */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-amber-400" />
                  Inventário de Periféricos do Clube ({(myTeam.gearInventory ?? []).length})
                </h3>
                <span className="text-[11px] text-slate-400">
                  Ao equipar uma peça, o equipamento anterior (Nv.1+) volta automaticamente para o inventário.
                </span>
              </div>

              {(myTeam.gearInventory ?? []).length === 0 ? (
                <div className="bg-[#0B0E14] border border-slate-800 rounded p-4 text-xs text-slate-400">
                  Nenhum equipamento guardado no inventário ainda. Abra qualquer uma das 5 caixas acima para começar a colecionar peças de Normal até Lendário.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(myTeam.gearInventory ?? []).map((inv) => {
                    const spec = PERIPHERAL_CATALOG.find((s) => s.id === inv.specId);
                    if (!spec) return null;
                    const resaleValue = Math.max(1000, Math.round(spec.price * 0.45));
                    const targetPid =
                      equipTargetByItem[inv.uid] ?? starters[0]?.id ?? world.myPlayers[0]?.id ?? '';
                    const rarityCls =
                      spec.tier === 5
                        ? 'text-amber-400'
                        : spec.tier === 4
                        ? 'text-violet-400'
                        : spec.tier === 3
                        ? 'text-sky-400'
                        : spec.tier === 2
                        ? 'text-emerald-400'
                        : 'text-slate-200';
                    const slotLabel =
                      spec.slot === 'mouse'
                        ? 'Mouse'
                        : spec.slot === 'keyboard'
                        ? 'Teclado'
                        : spec.slot === 'headset'
                        ? 'Headset'
                        : 'Monitor';

                    return (
                      <div
                        key={inv.uid}
                        className="bg-[#0B0E14] border border-slate-800 rounded p-3.5 space-y-2.5 flex flex-col justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="text-slate-400">{slotLabel}</span>
                            <span className={`font-semibold ${rarityCls}`}>
                              Nv.{spec.tier} · {spec.rarity}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-white">{spec.name}</div>
                          <div className="text-[11px] font-mono text-emerald-400">
                            {spec.bonusSummary}
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-800/80">
                          <select
                            value={targetPid}
                            onChange={(e) =>
                              setEquipTargetByItem((prev) => ({
                                ...prev,
                                [inv.uid]: e.target.value,
                              }))
                            }
                            className="w-full bg-[#121722] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white"
                          >
                            {[...starters, ...bench].map((pl) => (
                              <option key={pl.id} value={pl.id}>
                                {pl.nickname} ({pl.role}{pl.isStarter ? ' · Titular' : ' · Reserva'})
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy || !targetPid}
                              onClick={() =>
                                runAction(
                                  '/api/team/inventory/equip',
                                  { itemUid: inv.uid, playerId: targetPid },
                                  `${spec.name} (${spec.rarity}) equipado!`
                                )
                              }
                              className="flex-1 py-1.5 px-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Equipar
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction(
                                  '/api/team/inventory/sell',
                                  { itemUid: inv.uid },
                                  `${spec.name} vendido por $${resaleValue.toLocaleString('pt-BR')}!`
                                )
                              }
                              className="py-1.5 px-3 bg-[#1B2332] hover:bg-rose-950/70 border border-slate-700 text-slate-300 hover:text-rose-200 text-xs font-mono rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Vender +${resaleValue.toLocaleString('pt-BR')}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'history' && (() => {
        const history = myTeam.tournamentHistory ?? [];
        const podiums = history.filter((h) => h.placement <= 3).length;
        const bestFinish = history.length > 0 ? Math.min(...history.map((h) => h.placement)) : null;
        const totalPrize = history.reduce((sum, h) => sum + (h.prizeWon ?? 0), 0);

        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Títulos Conquistados</div>
                <div className="text-2xl font-display font-bold text-amber-400 font-mono tabular-nums mt-1">
                  {myTeam.titlesWon}
                </div>
              </div>
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Campeonatos Disputados</div>
                <div className="text-2xl font-display font-bold text-white font-mono tabular-nums mt-1">
                  {history.length}
                </div>
              </div>
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Pódios (Top 3)</div>
                <div className="text-2xl font-display font-bold text-emerald-400 font-mono tabular-nums mt-1">
                  {podiums}
                </div>
              </div>
              <div className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                <div className="text-xs text-slate-400">Melhor Posição · Premiação</div>
                <div className="text-xl font-display font-bold text-sky-400 font-mono tabular-nums mt-1">
                  {bestFinish ? `${bestFinish}º` : '—'} · ${totalPrize.toLocaleString('pt-BR')}
                </div>
              </div>
            </div>

            <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  Histórico de Campeonatos da Organização
                </h2>
                <span className="text-xs font-mono text-slate-400">
                  Colocação oficial em Divisões, Copas, Showdowns, Masters e Majors
                </span>
              </div>

              {history.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Sua equipe ainda não finalizou nenhum campeonato. Assim que terminar sua primeira copa (Open, Brawl, Showdown, Masters, Major) ou encerrar a temporada da Divisão {myTeam.division}, sua colocação oficial e títulos aparecerão registrados aqui.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                        <th className="py-2.5 px-4">Campeonato</th>
                        <th className="py-2.5 px-3">Tier</th>
                        <th className="py-2.5 px-3">Temporada</th>
                        <th className="py-2.5 px-3">Posição Final</th>
                        <th className="py-2.5 px-4 text-right">Premiação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                      {history.map((rec) => {
                        const posCls = rec.isTitle
                          ? 'text-amber-400 font-bold'
                          : rec.placement === 2
                          ? 'text-sky-400 font-semibold'
                          : rec.placement === 3
                          ? 'text-emerald-400 font-semibold'
                          : 'text-slate-300';
                        return (
                          <tr key={`${rec.tournamentId}_${rec.finishedAt}`} className="hover:bg-slate-800/20">
                            <td className="py-2.5 px-4 font-sans font-semibold text-white">
                              {rec.tournamentName}
                            </td>
                            <td className="py-2.5 px-3 text-slate-400">{rec.tier}</td>
                            <td className="py-2.5 px-3 text-slate-400 tabular-nums">
                              Temp. {rec.seasonNumber}
                            </td>
                            <td className={`py-2.5 px-3 tabular-nums ${posCls}`}>
                              {rec.placementLabel}{' '}
                              <span className="text-slate-500 font-normal">
                                / {rec.totalTeams} times
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right text-emerald-400 tabular-nums">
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
        );
      })()}

      {subTab === 'career' && (
        <ManagerCareerPanel
          world={world}
          myTeam={myTeam}
          teamsMap={teamsMap}
          onRefresh={onRefresh}
        />
      )}

      {subTab === 'arena' && (
        <ClubArenaPanel
          team={myTeam}
          world={world}
          busyKey={busy ? 'arena_busy' : null}
          onAction={async (_key, endpoint, body, msg) => {
            await runAction(endpoint, body, msg);
          }}
        />
      )}

      {subTab === 'fanstore' && (
        <ClubFanStorePanel
          myTeam={myTeam}
          onRefresh={onRefresh}
        />
      )}

      {selectedPlayer && (
        <PlayerModal
          player={selectedPlayer}
          team={myTeam}
          isMyPlayer
          onRenewContract={async (pid, tier, buyoutClause) => {
            await runAction(
              '/api/team/player/renew',
              { playerId: pid, tier, buyoutClause },
              'Contrato renovado e multa rescisória atualizada!',
              true
            );
          }}
          onToggleStarter={async (pid) => {
            const ok = await runAction(
              '/api/team/lineup/toggle',
              { playerId: pid },
              'Escalação atualizada!',
              true
            );
            if (ok) setSelectedPlayerId(null);
          }}
          onSell={async (pid) => {
            const ok = await runAction(
              '/api/market/sell',
              { playerId: pid, mode: 'sell' },
              'Atleta negociado no mercado!',
              true
            );
            if (ok) setSelectedPlayerId(null);
          }}
          onBuyGear={async (pid, specId) => {
            await runAction(
              '/api/team/player/gear',
              { playerId: pid, specId },
              'Periférico equipado!',
              true
            );
          }}
          onEquipInventoryGear={async (itemUid, pid) => {
            await runAction(
              '/api/team/inventory/equip',
              { itemUid, playerId: pid },
              'Periférico do inventário equipado!',
              true
            );
          }}
          onClose={() => setSelectedPlayerId(null)}
        />
      )}
    </div>
  );
};
