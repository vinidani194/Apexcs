import React, { useEffect, useMemo, useState } from 'react';
import {
  CityEconomyState,
  ClubAmbassadorSpec,
  ExpansionFundingSource,
  SponsorSlot,
  Team,
  TeamSponsor,
  WorldSnapshot,
} from '../../types/game.ts';
import { GLOBAL_CITIES, getCityById } from '../../lib/cities.ts';
import { getCountrySpec } from '../../lib/regions.ts';
import { authFetch } from '../../lib/firebase.ts';
import {
  Briefcase,
  Building2,
  Coins,
  Globe2,
  Landmark,
  MapPin,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';

interface DynamicSponsorOffer extends Omit<TeamSponsor, 'currentValue' | 'completed' | 'signedAt'> {
  slot: SponsorSlot;
}

interface NamingRightsOffer {
  id: string;
  sponsorName: string;
  arenaLabel: string;
  lumpSum: number;
  seasonalPayout: number;
  seasons: number;
}

interface FinancialSnapshot {
  weeklyPayroll: number;
  hqUpkeep: number;
  officesUpkeep: number;
  totalLoanDebt: number;
  luxuryTax: number;
  equityPctTotal: number;
  cityMerchMult: number;
  travelFatigueReductionPct: number;
  sponsorEffects: {
    gearDiscountPct: number;
    trainingAimBonus: number;
    merchBonusPct: number;
    resaleBonusPct: number;
    hasBetSponsor: boolean;
  };
}

interface CityCostMeta {
  openCost: number;
  weeklyUpkeep: number;
  relocateCost: number;
  hqUpkeep: number;
  competition: { multiplier: number; label: string };
}

interface FinanceHubPayload {
  sponsors: DynamicSponsorOffer[];
  namingRightsOffers: NamingRightsOffer[];
  financials: FinancialSnapshot | null;
  cities: CityEconomyState[];
  solidarityFundPool: number;
  payrollLuxuryThreshold: number;
  hqCityState: CityEconomyState | null;
  officeCostsByCity?: Record<string, CityCostMeta>;
}

interface ClubFinanceHubProps {
  world: WorldSnapshot;
  myTeam: Team;
  hqMediaHouse: number;
  busy: boolean;
  runAction: (url: string, body: Record<string, unknown>, successMsg: string) => Promise<boolean>;
}

const SLOT_LABELS: Record<SponsorSlot, { title: string; subtitle: string }> = {
  main: { title: 'Máster / Bet (Peito)', subtitle: 'Maior receita · Escolha entre Bet ou Marca Global' },
  peripherals: { title: 'Periféricos & Hardware', subtitle: 'Desconto na Loja de Gear + bônus de Mira' },
  agency: { title: 'Agência de Imagem', subtitle: 'Aumenta Merch e valor líquido em vendas de atletas' },
  local: { title: 'Parceiro da Cidade-Sede', subtitle: 'Escala com Economia, Hype e Oceano Azul da sede' },
};

const FUNDING_OPTIONS: { value: ExpansionFundingSource; label: string; hint: string }[] = [
  { value: 'cash', label: 'Caixa do Clube', hint: 'Debita diretamente do saldo atual' },
  { value: 'president', label: 'Bolso do Presidente', hint: 'Usa patrimônio pessoal (aumenta pressão)' },
  { value: 'investor', label: 'Investidor (Equity)', hint: 'Vende % societária para custear a expansão' },
  { value: 'loan', label: 'Empréstimo Bancário', hint: 'Parcelado em 4 temporadas (14% juros totais)' },
];

export const ClubFinanceHub: React.FC<ClubFinanceHubProps> = ({
  world,
  myTeam,
  hqMediaHouse,
  busy,
  runAction,
}) => {
  const [hub, setHub] = useState<FinanceHubPayload | null>(null);
  const [ambassadorCatalog, setAmbassadorCatalog] = useState<ClubAmbassadorSpec[]>([]);
  const [slotFilter, setSlotFilter] = useState<'all' | SponsorSlot>('all');
  const [officeCityId, setOfficeCityId] = useState<string>('');
  const [officeFunding, setOfficeFunding] = useState<ExpansionFundingSource>('cash');
  const [relocateCityId, setRelocateCityId] = useState<string>('');
  const [relocateFunding, setRelocateFunding] = useState<ExpansionFundingSource>('president');
  const [hubRefreshTick, setHubRefreshTick] = useState(0);

  useEffect(() => {
    let active = true;
    fetch('/api/club/ambassadors')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.ambassadors)) setAmbassadorCatalog(d.ambassadors);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    authFetch('/api/sponsors')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: FinanceHubPayload | null) => {
        if (active && data) setHub(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [myTeam.id, myTeam.cash, myTeam.hqCityId, myTeam.offices?.length, hubRefreshTick, world.serverTime]);

  const ownedOfficeIds = useMemo(
    () => new Set((myTeam.offices ?? []).map((o) => o.cityId)),
    [myTeam.offices]
  );

  const availableOfficeCities = useMemo(
    () => GLOBAL_CITIES.filter((c) => c.id !== myTeam.hqCityId && !ownedOfficeIds.has(c.id)),
    [myTeam.hqCityId, ownedOfficeIds]
  );

  const availableRelocateCities = useMemo(
    () => GLOBAL_CITIES.filter((c) => c.id !== myTeam.hqCityId),
    [myTeam.hqCityId]
  );

  useEffect(() => {
    if (!officeCityId || !availableOfficeCities.some((c) => c.id === officeCityId)) {
      setOfficeCityId(availableOfficeCities[0]?.id ?? '');
    }
  }, [availableOfficeCities, officeCityId]);

  useEffect(() => {
    if (!relocateCityId || !availableRelocateCities.some((c) => c.id === relocateCityId)) {
      setRelocateCityId(availableRelocateCities[0]?.id ?? '');
    }
  }, [availableRelocateCities, relocateCityId]);

  const executeAndReload = async (
    url: string,
    body: Record<string, unknown>,
    successMsg: string
  ) => {
    const ok = await runAction(url, body, successMsg);
    if (ok) setHubRefreshTick((v) => v + 1);
  };

  const hqSpec = myTeam.hqCityId ? getCityById(myTeam.hqCityId) : undefined;
  const hqState =
    hub?.hqCityState ??
    (world.cities ?? []).find((c) => c.cityId === myTeam.hqCityId) ??
    null;
  const financials = hub?.financials ?? null;
  const activeSponsors: Partial<Record<SponsorSlot, TeamSponsor>> = {
    ...(myTeam.sponsors ?? {}),
  };
  if (myTeam.activeSponsor && !activeSponsors.main && (!myTeam.activeSponsor.slot || myTeam.activeSponsor.slot === 'main')) {
    activeSponsors.main = myTeam.activeSponsor;
  }

  const offers = (hub?.sponsors ?? []).filter((sp) => {
    if (slotFilter !== 'all' && sp.slot !== slotFilter) return false;
    return !activeSponsors[sp.slot];
  });

  const officeCostMeta = officeCityId ? hub?.officeCostsByCity?.[officeCityId] : undefined;
  const relocateCostMeta = relocateCityId ? hub?.officeCostsByCity?.[relocateCityId] : undefined;
  const president = myTeam.president;
  const remainingPresCap = president
    ? Math.max(0, president.seasonalCap - president.injectedThisSeason)
    : 0;
  const equitySoldPct = financials?.equityPctTotal ??
    (myTeam.equityInvestors ?? []).reduce((s, i) => s + i.equityPct, 0);
  const luxuryThreshold = hub?.payrollLuxuryThreshold ?? world.payrollLuxuryThreshold ?? 260_000;
  const weeklyWages = financials?.weeklyPayroll ?? world.myPlayers.reduce((s, p) => s + p.salary, 0);
  const payrollPctOfCap = Math.min(140, Math.round((weeklyWages / Math.max(1, luxuryThreshold)) * 100));

  return (
    <div className="space-y-6">
      {/* Top Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-[11px] font-mono text-slate-400">SEDE PRINCIPAL (QG)</div>
          <div className="text-lg font-display font-bold text-white flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">{hqSpec?.name ?? 'Global'}</span>
          </div>
          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
            Econ <strong className="text-emerald-400">{Math.round(hqState?.economyIndex ?? hqSpec?.baseEconomy ?? 75)}/100</strong> · Hype{' '}
            <strong className="text-amber-400">{hqState?.hypeIndex ?? hqSpec?.baseHype ?? 70}</strong> ·{' '}
            {myTeam.offices?.length ?? 0}/3 filiais
          </div>
        </div>

        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-[11px] font-mono text-slate-400">WATCH PARTIES & MERCH</div>
          <div className="text-lg font-display font-bold text-emerald-400 font-mono tabular-nums">
            ${((myTeam.watchPartyRevenueTotal ?? 0) + (myTeam.merchRevenueTotal ?? 0)).toLocaleString('pt-BR')}
          </div>
          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
            Mult. Merch <strong className="text-white">{(financials?.cityMerchMult ?? 1).toFixed(2)}x</strong> · Viagem{' '}
            <strong className="text-sky-400">-{financials?.travelFatigueReductionPct ?? 0}% fadiga</strong>
          </div>
        </div>

        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-[11px] font-mono text-slate-400">BOLSO DO PRESIDENTE</div>
          <div className="text-lg font-display font-bold text-amber-400 font-mono tabular-nums">
            ${(president?.personalWealth ?? 0).toLocaleString('pt-BR')}
          </div>
          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
            Teto temp.: <strong className="text-white">${remainingPresCap.toLocaleString('pt-BR')}</strong> · Pressão{' '}
            <strong className={(president?.pressure ?? 0) >= 65 ? 'text-rose-400' : 'text-slate-200'}>
              {president?.pressure ?? 0}%
            </strong>
          </div>
        </div>

        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-1">
          <div className="text-[11px] font-mono text-slate-400">FAIR PLAY & FUNDO SOLIDÁRIO</div>
          <div className="text-lg font-display font-bold text-white font-mono tabular-nums">
            ${(hub?.solidarityFundPool ?? world.solidarityFundPool ?? 0).toLocaleString('pt-BR')}
          </div>
          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
            Folha/camp <strong className={weeklyWages > luxuryThreshold ? 'text-rose-400' : 'text-emerald-400'}>${weeklyWages.toLocaleString('pt-BR')}</strong> / ${luxuryThreshold.toLocaleString('pt-BR')}
          </div>
        </div>
      </div>

      {/* SECTION 0: Post-Tournament Financial Statement (Salários & Receitas por Campeonato) */}
      {myTeam.lastTournamentFinance && (() => {
        const rep = myTeam.lastTournamentFinance;
        const totalRescue = rep.rescues.reduce((s, r) => s + r.amount, 0);
        return (
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                  <Coins className="w-5 h-5 text-emerald-400" />
                  Extrato Pós-Campeonato · {rep.tournamentName}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Fechamento automático ao término do torneio ({rep.placementLabel} · {rep.tier}). Salários descontados por campeonato com receitas de prêmio, estádio, loja e patrocínios.
                </p>
              </div>
              <div className="text-right font-mono">
                <div className="text-[10px] text-slate-500">RESULTADO LÍQUIDO</div>
                <div
                  className={`text-xl font-bold tabular-nums ${
                    rep.netBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {rep.netBalance >= 0 ? '+' : '-'}$
                  {Math.abs(rep.netBalance).toLocaleString('pt-BR')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
              <div className="bg-[#0B0E14] border border-emerald-900/40 rounded-lg p-4 space-y-2">
                <div className="text-[11px] text-emerald-400 font-semibold flex items-center justify-between">
                  <span>RECEITAS DO TORNEIO</span>
                  <span className="tabular-nums">
                    +${rep.totalIncome.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Premiação ({rep.placementLabel})</span>
                  <span className="tabular-nums text-emerald-400">
                    +${rep.prizeIncome.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Bilheteria do Estádio</span>
                  <span className="tabular-nums text-emerald-400">
                    +${rep.arenaBoxOfficeIncome.toLocaleString('pt-BR')}
                  </span>
                </div>
                {rep.arenaPlayoffHostBonus > 0 && (
                  <div className="flex justify-between text-slate-300">
                    <span>Bônus Sede de Playoffs / Final</span>
                    <span className="tabular-nums text-amber-400">
                      +${rep.arenaPlayoffHostBonus.toLocaleString('pt-BR')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-300">
                  <span>Loja Oficial da Torcida</span>
                  <span className="tabular-nums text-emerald-400">
                    +${rep.fanStoreIncome.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Cota de Patrocínios</span>
                  <span className="tabular-nums text-emerald-400">
                    +${rep.sponsorIncome.toLocaleString('pt-BR')}
                  </span>
                </div>
              </div>

              <div className="bg-[#0B0E14] border border-rose-900/40 rounded-lg p-4 space-y-2">
                <div className="text-[11px] text-rose-400 font-semibold flex items-center justify-between">
                  <span>FOLHA & DESPESAS DO TORNEIO</span>
                  <span className="tabular-nums">
                    -${rep.totalExpenses.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Folha Salarial do Elenco (líquida)</span>
                  <span className="tabular-nums text-rose-400">
                    -${rep.netPayrollPaid.toLocaleString('pt-BR')}
                  </span>
                </div>
                {rep.agentSalaryRelief > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Alívio pago por Agentes Parceiros</span>
                    <span className="tabular-nums">
                      -${rep.agentSalaryRelief.toLocaleString('pt-BR')} economizados
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-300">
                  <span>Salário do Técnico</span>
                  <span className="tabular-nums text-rose-400">
                    -${rep.coachSalaryPaid.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>
                    Manutenção QG/Arena{' '}
                    {rep.cityCrisisMultiplier > 1.01
                      ? `(Crise ${rep.cityCrisisMultiplier.toFixed(2)}x)`
                      : ''}
                  </span>
                  <span className="tabular-nums text-rose-400">
                    -${rep.upkeepPaid.toLocaleString('pt-BR')}
                  </span>
                </div>
              </div>
            </div>

            {rep.rescues.length > 0 && (
              <div className="bg-amber-950/20 border border-amber-600/40 rounded-lg p-4 space-y-2">
                <div className="text-[11px] font-mono text-amber-400 font-semibold">
                  PACOTE DE APOIO NA FOLHA (+${totalRescue.toLocaleString('pt-BR')} · Moral e Blindagem preservadas)
                </div>
                <div className="space-y-1.5 text-xs text-slate-200">
                  {rep.rescues.map((r, idx) => (
                    <div key={`${r.source}_${idx}`} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong className="text-amber-300">{r.actorName}</strong>: {r.detail}
                      </span>
                      <span className="font-mono text-emerald-400 font-semibold tabular-nums">
                        +${r.amount.toLocaleString('pt-BR')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(myTeam.recentTournamentFinances?.length ?? 0) > 1 && (
              <div className="pt-2 border-t border-slate-800/70">
                <div className="text-[11px] font-mono text-slate-500 mb-2">HISTÓRICO RECENTE DE FECHAMENTOS</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] font-mono">
                  {(myTeam.recentTournamentFinances ?? []).slice(1, 4).map((hist) => (
                    <div
                      key={hist.tournamentId}
                      className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="truncate text-slate-300">
                        {hist.placementLabel} · {hist.tournamentName}
                      </span>
                      <span
                        className={`tabular-nums shrink-0 font-semibold ${
                          hist.netBalance >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {hist.netBalance >= 0 ? '+' : '-'}${Math.abs(hist.netBalance).toLocaleString('pt-BR')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* SECTION 1: 4-Slot Multi-Sponsor Portfolio */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-amber-400" />
              Carteira de Patrocínios (4 Categorias Exclusivas)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Combine um patrocinador Máster ou Bet no peito com marca de Periféricos, Agência de Imagem e Parceiro Local da sua cidade-sede.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-400 tabular-nums">
            Ativos: <strong className="text-amber-400">{Object.values(activeSponsors).filter(Boolean).length}/4</strong> slots
          </div>
        </div>

        {/* 4 Active Sponsor Slots */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {(['main', 'peripherals', 'agency', 'local'] as SponsorSlot[]).map((slot) => {
            const sp = activeSponsors[slot];
            const meta = SLOT_LABELS[slot];
            return (
              <div
                key={slot}
                className={`bg-[#0B0E14] border rounded-lg p-4 flex flex-col justify-between space-y-3 ${
                  sp ? 'border-emerald-600/50' : 'border-slate-800 border-dashed'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className={sp ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                      {meta.title}
                    </span>
                    {sp && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          executeAndReload(
                            '/api/sponsors/cancel',
                            { slot },
                            `Patrocínio ${sp.name} encerrado.`
                          )
                        }
                        title="Encerrar contrato"
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {sp ? (
                    <>
                      <div className="text-base font-display font-bold text-white leading-tight">
                        {sp.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {sp.sector}
                        {sp.isBet ? ' · Cláusula de Rebaixamento' : ''}
                      </div>
                      <div className="text-xs text-slate-300 pt-1">Meta: {sp.objectiveLabel}</div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-500 pt-1">{meta.subtitle}</div>
                  )}
                </div>

                {sp ? (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px] font-mono">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        {sp.completed ? 'Meta concluída' : `Progresso ${sp.currentValue}/${sp.targetValue}`}
                      </span>
                      <span className="text-amber-400 font-semibold tabular-nums">
                        +${Math.round(sp.weeklyPayout * (1 + hqMediaHouse * 0.1)).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    {(sp.gearDiscountPct || sp.merchBonusPct || sp.resaleBonusPct) && (
                      <div className="text-sky-400">
                        {sp.gearDiscountPct ? `-${sp.gearDiscountPct}% Loja Gear` : ''}
                        {sp.trainingAimBonus ? ` · +${sp.trainingAimBonus} Mira` : ''}
                        {sp.merchBonusPct ? `+${sp.merchBonusPct}% Merch` : ''}
                        {sp.resaleBonusPct ? ` · +${sp.resaleBonusPct}% Revenda` : ''}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-[11px] font-mono text-amber-400/80 pt-2 border-t border-slate-800/60">
                    Slot disponível — escolha abaixo
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Available Offers Filter & Grid */}
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono text-slate-300 font-semibold">
              Propostas Comerciais Disponíveis
            </div>
            <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#0B0E14] border border-slate-800 rounded">
              {(
                [
                  ['all', 'Todas'],
                  ['main', 'Máster & Bets'],
                  ['peripherals', 'Periféricos'],
                  ['agency', 'Agências'],
                  ['local', 'Local'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSlotFilter(k)}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                    slotFilter === k
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {offers.length === 0 ? (
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-4 text-xs text-slate-400 text-center">
              Todos os slots deste filtro já estão preenchidos nesta temporada.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {offers.map((sp) => (
                <div
                  key={sp.id}
                  className={`bg-[#0B0E14] border rounded-lg p-4 flex flex-col justify-between space-y-3 ${
                    sp.isBet ? 'border-amber-500/40' : 'border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-slate-400">{SLOT_LABELS[sp.slot].title}</span>
                      {sp.isBet && (
                        <span className="text-amber-400 font-semibold inline-flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3" /> BET
                        </span>
                      )}
                    </div>
                    <div className="text-base font-display font-bold text-white">{sp.name}</div>
                    <div className="text-[11px] font-mono text-slate-400">{sp.sector}</div>
                    <div className="text-xs text-slate-300 pt-1">Meta: {sp.objectiveLabel}</div>
                    {(sp.gearDiscountPct || sp.merchBonusPct || sp.resaleBonusPct) && (
                      <div className="text-[11px] font-mono text-sky-400">
                        Bônus:{' '}
                        {[
                          sp.gearDiscountPct ? `-${sp.gearDiscountPct}% Gear/Caixas` : null,
                          sp.trainingAimBonus ? `+${sp.trainingAimBonus} Mira no treino` : null,
                          sp.merchBonusPct ? `+${sp.merchBonusPct}% Merch` : null,
                          sp.resaleBonusPct ? `+${sp.resaleBonusPct}% Revenda atletas` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    {sp.isBet && (
                      <div className="text-[11px] text-amber-300/80">
                        Paga acima do mercado, mas rompe se cair de divisão (-2% torcida na assinatura).
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-slate-800 gap-2">
                    <div className="text-xs font-mono tabular-nums">
                      <span className="text-emerald-400 font-semibold block">
                        +${sp.signingBonus.toLocaleString('pt-BR')} luvas
                      </span>
                      <span className="text-slate-400 block">
                        +${sp.weeklyPayout.toLocaleString('pt-BR')} na meta
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        executeAndReload(
                          '/api/sponsors/sign',
                          { sponsorId: sp.id },
                          `Contrato assinado com ${sp.name}!`
                        )
                      }
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Assinar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: Global HQ, International Offices & Relocation */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-emerald-400" />
              Sede Global, Escritórios Internacionais & Mudança de Sede
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Abra até 3 filiais em outros países para revelar jovens locais, faturar Watch Parties globais (+12% merch por filial) e cortar fadiga em torneios internacionais.
            </p>
          </div>
          {myTeam.namingRights && (
            <div className="text-right font-mono text-xs">
              <div className="text-sky-400 font-semibold">{myTeam.namingRights.arenaLabel}</div>
              <div className="text-slate-400">
                Naming Rights · {myTeam.namingRights.seasonsLeft} temp. restantes (+18% Watch Party)
              </div>
            </div>
          )}
        </div>

        {/* Active Offices Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(myTeam.offices ?? []).length === 0 ? (
            <div className="md:col-span-3 bg-[#0B0E14] border border-slate-800 rounded p-4 text-xs text-slate-400">
              Nenhum escritório internacional aberto ainda. Use o formulário abaixo para expandir para outra região usando Caixa, Bolso do Presidente, Investidor ou Empréstimo.
            </div>
          ) : (
            (myTeam.offices ?? []).map((off) => {
              const cSpec = getCityById(off.cityId);
              const cState = (world.cities ?? []).find((c) => c.cityId === off.cityId);
              const curLv = off.level ?? 1;
              const isMax = curLv >= 10;
              const upgradeCost = Math.round(75_000 * Math.pow(1.68, curLv - 1));
              return (
                <div
                  key={off.cityId}
                  className="bg-[#0B0E14] border border-emerald-700/40 rounded-lg p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          {cSpec?.name ?? off.cityId} ({cSpec?.countryCode})
                        </span>
                        <span className="text-xs font-mono font-bold text-amber-400 tabular-nums">
                          Nv.{curLv}/10
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        Econ {Math.round(cState?.economyIndex ?? cSpec?.baseEconomy ?? 75)}/100 · Hype {cState?.hypeIndex ?? cSpec?.baseHype ?? 70}
                      </div>
                      <div className="text-[11px] font-mono text-emerald-400">
                        +{12 + (curLv - 1) * 4}% Merch · -{Math.min(20, 8 + curLv)}% Fadiga · Olheiro {cSpec?.countryCode}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        Custo: ${off.weeklyUpkeep.toLocaleString('pt-BR')}/temp.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        executeAndReload(
                          '/api/club/offices/close',
                          { cityId: off.cityId },
                          `Escritório em ${cSpec?.name ?? off.cityId} encerrado.`
                        )
                      }
                      className="text-xs font-mono text-rose-400 hover:text-rose-300 cursor-pointer shrink-0"
                    >
                      Fechar
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={busy || isMax || myTeam.cash < upgradeCost}
                    onClick={() =>
                      executeAndReload(
                        '/api/club/office/upgrade',
                        { cityId: off.cityId },
                        `Escritório de ${cSpec?.name ?? off.cityId} evoluído para Nv.${curLv + 1}!`
                      )
                    }
                    className="w-full py-1.5 rounded text-xs font-semibold bg-[#1B2332] hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 border border-slate-700 text-white transition-colors tabular-nums cursor-pointer"
                  >
                    {isMax
                      ? 'Escritório Nível Máximo (Nv.10)'
                      : `Evoluir p/ Nv.${curLv + 1} ($${upgradeCost.toLocaleString('pt-BR')})`}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Two Action Cards: Open International Office & Relocate HQ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
          {/* Open International Office */}
          <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-white flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-emerald-400" />
                Abrir Escritório Internacional ({myTeam.offices?.length ?? 0}/3)
              </h3>
              {officeCostMeta && (
                <span className="text-xs font-mono text-amber-400 font-bold tabular-nums">
                  ${officeCostMeta.openCost.toLocaleString('pt-BR')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Cidade da Filial
                </label>
                <select
                  value={officeCityId}
                  onChange={(e) => setOfficeCityId(e.target.value)}
                  className="w-full bg-[#121722] border border-slate-700 rounded px-2.5 py-2 text-xs text-white"
                >
                  {availableOfficeCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({getCountrySpec(c.countryCode)?.names.pt ?? c.countryCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Fonte de Financiamento
                </label>
                <select
                  value={officeFunding}
                  onChange={(e) => setOfficeFunding(e.target.value as ExpansionFundingSource)}
                  className="w-full bg-[#121722] border border-slate-700 rounded px-2.5 py-2 text-xs text-white"
                >
                  {FUNDING_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {officeCostMeta && (
              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                Manutenção: ${officeCostMeta.weeklyUpkeep.toLocaleString('pt-BR')}/temp. · Mercado:{' '}
                <strong className="text-slate-200">{officeCostMeta.competition.label}</strong>
              </div>
            )}

            <button
              type="button"
              disabled={busy || !officeCityId || (myTeam.offices?.length ?? 0) >= 3}
              onClick={() =>
                executeAndReload(
                  '/api/club/offices/open',
                  { cityId: officeCityId, fundingSource: officeFunding },
                  `Escritório internacional inaugurado em ${getCityById(officeCityId)?.name ?? officeCityId}!`
                )
              }
              className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
            >
              {(myTeam.offices?.length ?? 0) >= 3
                ? 'Limite de 3 Filiais Atingido'
                : `Inaugurar Escritório (${FUNDING_OPTIONS.find((f) => f.value === officeFunding)?.label})`}
            </button>
          </div>

          {/* Relocate HQ City */}
          <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-amber-400" />
                Mudar Cidade-Sede (QG Principal)
              </h3>
              {relocateCostMeta && (
                <span className="text-xs font-mono text-amber-400 font-bold tabular-nums">
                  ${relocateCostMeta.relocateCost.toLocaleString('pt-BR')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Nova Cidade-Sede
                </label>
                <select
                  value={relocateCityId}
                  onChange={(e) => setRelocateCityId(e.target.value)}
                  className="w-full bg-[#121722] border border-slate-700 rounded px-2.5 py-2 text-xs text-white"
                >
                  {availableRelocateCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({getCountrySpec(c.countryCode)?.names.pt ?? c.countryCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Fonte de Financiamento
                </label>
                <select
                  value={relocateFunding}
                  onChange={(e) => setRelocateFunding(e.target.value as ExpansionFundingSource)}
                  className="w-full bg-[#121722] border border-slate-700 rounded px-2.5 py-2 text-xs text-white"
                >
                  {FUNDING_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {relocateCostMeta && (
              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                Custo QG/temp.: ${relocateCostMeta.hqUpkeep.toLocaleString('pt-BR')} · Mercado:{' '}
                <strong className="text-slate-200">{relocateCostMeta.competition.label}</strong>
              </div>
            )}

            <button
              type="button"
              disabled={busy || !relocateCityId}
              onClick={() =>
                executeAndReload(
                  '/api/club/relocate',
                  { cityId: relocateCityId, fundingSource: relocateFunding },
                  `Sede transferida para ${getCityById(relocateCityId)?.name ?? relocateCityId}!`
                )
              }
              className="w-full py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-semibold rounded transition-colors cursor-pointer"
            >
              Transferir Sede ({FUNDING_OPTIONS.find((f) => f.value === relocateFunding)?.label})
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: President Pocket, Naming Rights, Equity, Loans & Anti-Snowball Fair Play */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: President Pocket & Naming Rights */}
        <div className="space-y-6">
          {/* President Pocket */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
                <Coins className="w-4 h-4 text-amber-400" />
                Presidência — Aporte do Próprio Bolso
              </h3>
              <span className="text-xs font-mono text-slate-400">
                {president?.name ?? myTeam.managerName}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs font-mono bg-[#0B0E14] border border-slate-800 rounded p-3 tabular-nums">
              <div>
                <div className="text-[10px] text-slate-500">PATRIMÔNIO</div>
                <div className="text-sm font-bold text-emerald-400">
                  ${(president?.personalWealth ?? 0).toLocaleString('pt-BR')}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">LIMITE TEMP.</div>
                <div className="text-sm font-bold text-white">
                  ${remainingPresCap.toLocaleString('pt-BR')}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">PRESSÃO</div>
                <div className="text-sm font-bold text-amber-400">
                  {president?.pressure ?? 0}%
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[50_000, 120_000, 250_000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={busy || amt > remainingPresCap || amt > (president?.personalWealth ?? 0)}
                  onClick={() =>
                    executeAndReload(
                      '/api/club/president/inject',
                      { amount: amt },
                      `Presidente aportou $${amt.toLocaleString('pt-BR')} no caixa do clube!`
                    )
                  }
                  className="flex-1 py-2 px-3 bg-[#1B2332] hover:bg-[#243044] disabled:opacity-40 border border-slate-700 text-white text-xs font-mono font-semibold rounded transition-colors cursor-pointer tabular-nums"
                >
                  Injetar +${(amt / 1000).toFixed(0)}k
                </button>
              ))}
            </div>
          </div>

          {/* Naming Rights */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400" />
              Naming Rights da Sede / Arena
            </h3>
            {myTeam.namingRights ? (
              <div className="bg-[#0B0E14] border border-sky-700/50 rounded p-4 space-y-1 text-xs font-mono">
                <div className="text-base font-display font-bold text-white">
                  {myTeam.namingRights.arenaLabel}
                </div>
                <div className="text-slate-400">
                  Marca: <strong className="text-sky-400">{myTeam.namingRights.sponsorName}</strong> ·{' '}
                  {myTeam.namingRights.seasonsLeft} temporadas restantes
                </div>
                <div className="text-emerald-400 tabular-nums">
                  +${myTeam.namingRights.seasonalPayout.toLocaleString('pt-BR')}/temp. + 18% bônus em Watch Parties
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(hub?.namingRightsOffers ?? []).map((nr) => (
                  <div
                    key={nr.id}
                    className="bg-[#0B0E14] border border-slate-800 rounded p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-white">{nr.arenaLabel}</div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        +${nr.lumpSum.toLocaleString('pt-BR')} imediatos · +${nr.seasonalPayout.toLocaleString('pt-BR')}/temp. ({nr.seasons} temp.)
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        executeAndReload(
                          '/api/club/naming-rights/sign',
                          { dealId: nr.id },
                          `Naming Rights fechado: ${nr.arenaLabel}!`
                        )
                      }
                      className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded cursor-pointer shrink-0"
                    >
                      Fechar Acordo
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Equity Investors, Bank Loans & Anti-Snowball Fair Play */}
        <div className="space-y-6">
          {/* Equity & Loans */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-400" />
                Investidores (Equity) & Linha de Crédito
              </h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Equity vendido: <strong className="text-amber-400">{equitySoldPct}% / 40%</strong>
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-mono text-slate-400">
                Vender participação minoritária (sócios recebem % de patrocínios/merch até você recomprar):
              </div>
              <div className="flex gap-2">
                {[10, 15, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={busy || equitySoldPct + pct > 40}
                    onClick={() =>
                      executeAndReload(
                        '/api/club/equity/sell',
                        { equityPct: pct },
                        `${pct}% de equity vendidos a fundo investidor!`
                      )
                    }
                    className="flex-1 py-1.5 px-2.5 bg-[#0B0E14] hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-emerald-400 text-xs font-mono font-semibold rounded cursor-pointer"
                  >
                    Vender {pct}%
                  </button>
                ))}
              </div>
            </div>

            {(myTeam.equityInvestors ?? []).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                {(myTeam.equityInvestors ?? []).map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-[#0B0E14] border border-slate-800 rounded p-3 flex items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div>
                      <div className="text-white font-semibold">
                        {inv.investorName} ({inv.equityPct}%)
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        Aporte: ${inv.amountRaised.toLocaleString('pt-BR')} · Recompra: ${inv.buybackCost.toLocaleString('pt-BR')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy || myTeam.cash < inv.buybackCost}
                      onClick={() =>
                        executeAndReload(
                          '/api/club/equity/buyback',
                          { investorId: inv.id },
                          `${inv.equityPct}% recomprados de ${inv.investorName}!`
                        )
                      }
                      className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-semibold rounded cursor-pointer shrink-0"
                    >
                      Recomprar
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-3 border-t border-slate-800">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-300 inline-flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-slate-400" />
                  Empréstimo Bancário (4 temp. · 14% juros)
                </span>
                <span className="text-slate-500">{(myTeam.loans ?? []).length}/2 ativos</span>
              </div>
              <div className="flex gap-2">
                {[100_000, 250_000, 500_000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={busy || (myTeam.loans ?? []).length >= 2}
                    onClick={() =>
                      executeAndReload(
                        '/api/club/loans/take',
                        { amount: amt },
                        `Empréstimo de $${amt.toLocaleString('pt-BR')} creditado no caixa!`
                      )
                    }
                    className="flex-1 py-1.5 px-2.5 bg-[#0B0E14] hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs font-mono font-semibold rounded cursor-pointer tabular-nums"
                  >
                    +${(amt / 1000).toFixed(0)}k
                  </button>
                ))}
              </div>
              {(myTeam.loans ?? []).map((loan) => (
                <div
                  key={loan.id}
                  className="bg-[#0B0E14] border border-slate-800 rounded p-3 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <div className="tabular-nums">
                    <div className="text-white">
                      Saldo devedor: <strong className="text-rose-400">${loan.remainingBalance.toLocaleString('pt-BR')}</strong>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      ${loan.installmentPerSeason.toLocaleString('pt-BR')}/temp. · {loan.bankName}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || myTeam.cash < loan.remainingBalance}
                    onClick={() =>
                      executeAndReload(
                        '/api/club/loans/repay',
                        { loanId: loan.id },
                        'Empréstimo quitado com sucesso!'
                      )
                    }
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold rounded cursor-pointer shrink-0"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Fair Play Financeiro & Anti-Snowball Parity */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
            <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-400" />
              Fair Play Financeiro & Mecanismos de Paridade
            </h3>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-400">Folha Salarial vs Teto de Imposto de Luxo</span>
                <span className={weeklyWages > luxuryThreshold ? 'text-rose-400 font-bold' : 'text-emerald-400 font-semibold'}>
                  ${weeklyWages.toLocaleString('pt-BR')} / ${luxuryThreshold.toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="h-2 bg-slate-800 rounded overflow-hidden">
                <div
                  className={`h-full ${weeklyWages > luxuryThreshold ? 'bg-rose-500' : 'bg-emerald-500'}`}
                  style={{ width: `${Math.min(100, payrollPctOfCap)}%` }}
                />
              </div>
              {financials && financials.luxuryTax > 0 ? (
                <div className="text-[11px] font-mono text-rose-400 tabular-nums">
                  Imposto de Luxo estimado na virada: -${financials.luxuryTax.toLocaleString('pt-BR')} (revertido ao Fundo Solidário das Divisões 3–5).
                </div>
              ) : (
                <div className="text-[11px] font-mono text-emerald-400">
                  Folha dentro do teto de Fair Play (Imposto de Luxo: $0).
                </div>
              )}
            </div>

            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1.5 text-[11px] text-slate-400 leading-relaxed">
              <div className="flex items-center gap-1.5 text-slate-200 font-mono font-semibold">
                <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
                Vantagens de Crescimento para Clubes em Ascensão
              </div>
              <div>
                • <strong className="text-slate-200">Fundo Solidário:</strong> 100% do Imposto de Luxo é dividido entre clubes das Divisões 3–5 no fim da temporada.
              </div>
              <div>
                • <strong className="text-slate-200">Fábrica de Joias + Cláusula de Revenda:</strong> Div 3–5 e cidades apaixonadas têm peneira até 35% mais barata e mantêm <strong className="text-emerald-400">20%</strong> sobre revendas futuras de crias da base.
              </div>
              <div>
                • <strong className="text-slate-200">Efeito Zebra & Anti-Monopólio:</strong> derrubar gigantes gera +80% de torcida e Hype na sede; estrelas 86+ OVR encostadas no banco pedem transferência após 6 jogos.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Streamers & Club Ambassadors */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              Streamers & Embaixadores do Clube ({myTeam.ambassadors?.length ?? 0}/2)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Contrate criadores de conteúdo e lendas do CS para transmitir seus jogos, gerar mídia diária em todas as divisões e acelerar a torcida.
            </p>
          </div>
        </div>

        {(myTeam.ambassadors ?? []).length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(myTeam.ambassadors ?? []).map((amb) => (
              <div
                key={amb.ambassadorId}
                className="bg-[#0B0E14] border border-amber-500/40 rounded-lg p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-white">
                    {amb.handle}{' '}
                    <span className="text-[11px] font-mono text-amber-400">· {amb.tier}</span>
                  </div>
                  <div className="text-[11px] font-mono text-emerald-400 tabular-nums">
                    +${amb.matchMediaBonus.toLocaleString('pt-BR')}/jogo · +{amb.fanbasePerMatch} fãs/jogo · +{amb.sponsorAppealBonusPct}% apelo
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                    Acumulado: ${amb.totalRevenueGenerated.toLocaleString('pt-BR')} mídia · +{amb.totalFansBrought.toLocaleString('pt-BR')} torcedores · Custo: ${amb.weeklyRetainer.toLocaleString('pt-BR')}/temp.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    executeAndReload(
                      '/api/club/ambassadors/release',
                      { ambassadorId: amb.ambassadorId },
                      `Contrato de ${amb.handle} encerrado.`
                    )
                  }
                  className="text-xs font-mono text-rose-400 hover:text-rose-300 cursor-pointer shrink-0"
                >
                  Encerrar
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {ambassadorCatalog.map((spec) => {
            const isSigned = (myTeam.ambassadors ?? []).some((a) => a.ambassadorId === spec.id);
            const atLimit = (myTeam.ambassadors?.length ?? 0) >= 2;
            return (
              <div
                key={spec.id}
                className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3.5 flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{spec.handle}</span>
                    <span className="text-[10px] font-mono text-amber-400">{spec.tier}</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {spec.realName} ({spec.nationality}) · {spec.specialty}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{spec.description}</p>
                  <div className="text-[11px] font-mono text-emerald-400 tabular-nums pt-1">
                    +${spec.matchMediaBonus.toLocaleString('pt-BR')}/jogo · +{spec.fanbasePerMatch} fãs/jogo
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                    Luvas: ${spec.signingFee.toLocaleString('pt-BR')} · ${spec.weeklyRetainer.toLocaleString('pt-BR')}/temp.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || isSigned || atLimit || myTeam.cash < spec.signingFee}
                  onClick={() =>
                    executeAndReload(
                      '/api/club/ambassadors/sign',
                      { ambassadorId: spec.id },
                      `${spec.handle} assinou como Embaixador do clube!`
                    )
                  }
                  className="w-full py-1.5 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 disabled:opacity-40 border border-slate-700 text-white text-xs font-semibold rounded transition-colors cursor-pointer"
                >
                  {isSigned
                    ? 'Já Contratado'
                    : atLimit
                    ? 'Limite 2/2 Atingido'
                    : `Assinar ($${Math.round(spec.signingFee / 1000)}k)`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
