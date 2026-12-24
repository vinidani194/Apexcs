import React, { useEffect, useMemo, useState } from 'react';
import {
  COMPANY_PRESIDENT_STYLE_META,
  COACH_SPECIALTY_META,
  CSMap,
  FAN_STORE_CATALOG,
  HQ_BUILDINGS_CATALOG,
  HQBuildingKey,
  MANAGER_STYLE_META,
  OFFICIAL_MAPS,
  PLAYER_PERKS_CATALOG,
  Player,
  Team,
  TeamFullDetail,
  WorldSnapshot,
} from '../../types/game.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import { TeamJerseySvg } from '../TeamJerseySvg.tsx';
import { PlayerModal } from '../PlayerModal.tsx';
import { VrsSparkline } from '../PlayerCharts.tsx';
import { authFetch } from '../../lib/firebase.ts';
import { useI18n } from '../../lib/i18n.tsx';
import {
  VRS_MACRO_REGIONS,
  VrsMacroRegion,
  formatTeamRegionBadge,
  getCountrySpec,
  getVrsMacroRegion,
  getVrsMacroRegionSpec,
} from '../../lib/regions.ts';
import { GLOBAL_CITIES, getCityById } from '../../lib/cities.ts';
import { Award, Building2, Globe2, Mail, MapPin, Search, ShoppingBag, Sparkles, Swords, Trophy, UserCheck, Users, X } from 'lucide-react';

interface RankingViewProps {
  world: WorldSnapshot;
  onRefresh?: () => void;
  onOpenMatch?: (matchId: string) => void;
  onOpenLiveVeto?: (matchId: string) => void;
  onMessageTeam?: (teamId: string) => void;
}

export const RankingView: React.FC<RankingViewProps> = ({
  world,
  onRefresh,
  onOpenMatch,
  onOpenLiveVeto,
  onMessageTeam,
}) => {
  const { lang, t } = useI18n();
  const [search, setSearch] = useState('');
  const [regionTab, setRegionTab] = useState<'GLOBAL' | VrsMacroRegion | 'CITIES' | 'COMPANIES' | 'AWARDS' | 'SALES' | 'MANAGERS'>('GLOBAL');
  const [divFilter, setDivFilter] = useState<number | 'ALL'>('ALL');
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [teamDetail, setTeamDetail] = useState<TeamFullDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const [scrimMap, setScrimMap] = useState<CSMap | 'LIVE_VETO'>('Mirage');
  const [scrimBusy, setScrimBusy] = useState(false);
  const [scrimMsg, setScrimMsg] = useState<string | null>(null);
  const [reliefBusyId, setReliefBusyId] = useState<string | null>(null);
  const [reliefMsg, setReliefMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const myTeam = world.myTeamId ? world.teams.find((team) => team.id === world.myTeamId) : null;
  const snapshotSelectedTeam: Team | null = selectedTeamId
    ? world.teams.find((team) => team.id === selectedTeamId) ?? null
    : null;
  const selectedTeam: Team | null =
    teamDetail && teamDetail.team.id === selectedTeamId
      ? teamDetail.team
      : snapshotSelectedTeam;

  useEffect(() => {
    if (!selectedTeamId) {
      setTeamDetail(null);
      setInspectedPlayer(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    authFetch(`/api/teams/${selectedTeamId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: TeamFullDetail | null) => {
        if (active && data) setTeamDetail(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTeamId, world.serverTime]);

  useEffect(() => {
    if (selectedTeam && !selectedTeam.isHuman && scrimMap === 'LIVE_VETO') {
      setScrimMap('Mirage');
    }
  }, [selectedTeam?.id, selectedTeam?.isHuman, scrimMap]);

  // Compute Valve-style regional VRS rank & Major/RMR qualification zone per team
  const regionalMeta = useMemo(() => {
    const byRegion: Record<VrsMacroRegion, Team[]> = {
      AMERICAS: [],
      EUROPE: [],
      APAC: [],
    };
    const sortedAll = [...world.teams].sort((a, b) => a.vrsRank - b.vrsRank);
    for (const tm of sortedAll) {
      byRegion[getVrsMacroRegion(tm.region)].push(tm);
    }
    const map = new Map<
      string,
      {
        macro: VrsMacroRegion;
        regionalRank: number;
        zone: 'MAJOR' | 'RMR' | 'REGIONAL_CUP' | 'NONE';
      }
    >();
    for (const spec of VRS_MACRO_REGIONS) {
      byRegion[spec.id].forEach((tm, idx) => {
        const regRank = idx + 1;
        const zone =
          regRank <= spec.directMajorSlots
            ? 'MAJOR'
            : regRank <= spec.directMajorSlots + spec.rmrSlots
            ? 'RMR'
            : regRank <= 8
            ? 'REGIONAL_CUP'
            : 'NONE';
        map.set(tm.id, { macro: spec.id, regionalRank: regRank, zone });
      });
    }
    return { byRegion, map };
  }, [world.teams]);

  const filtered = world.teams.filter((team) => {
    const matchesRegion =
      regionTab === 'GLOBAL' ||
      regionTab === 'CITIES' ||
      regionTab === 'AWARDS' ||
      regionTab === 'SALES' ||
      regionTab === 'MANAGERS' ||
      getVrsMacroRegion(team.region) === regionTab;
    const matchesDiv = divFilter === 'ALL' || team.division === divFilter;
    const q = search.trim().toLowerCase();
    const countryName = getCountrySpec(team.region)?.names[lang]?.toLowerCase() ?? '';
    const cityName = team.hqCityId ? getCityById(team.hqCityId)?.name.toLowerCase() ?? '' : '';
    const matchesSearch =
      !q ||
      team.name.toLowerCase().includes(q) ||
      team.tag.toLowerCase().includes(q) ||
      team.region.toLowerCase().includes(q) ||
      countryName.includes(q) ||
      cityName.includes(q);
    return matchesRegion && matchesDiv && matchesSearch;
  });

  const sortedCities = useMemo(() => {
    const statesById = new Map((world.cities ?? []).map((c) => [c.cityId, c]));
    const q = search.trim().toLowerCase();
    return GLOBAL_CITIES.map((spec) => {
      const state = statesById.get(spec.id);
      const clubCount = world.teams.filter((tm) => tm.hqCityId === spec.id).length;
      const economyIndex = state?.economyIndex ?? spec.baseEconomy;
      const hype = state?.hypeIndex ?? spec.baseHype;
      const costIndex = spec.costIndex;
      const countryLabel = getCountrySpec(spec.countryCode)?.names[lang] ?? spec.countryCode;
      const competition =
        clubCount <= 1
          ? { label: 'Oceano Azul (+35%)', tone: 'text-emerald-400' }
          : clubCount === 2
          ? { label: 'Dérbi Local (+20%)', tone: 'text-amber-400' }
          : clubCount <= 5
          ? { label: 'Equilibrado', tone: 'text-slate-300' }
          : { label: 'Saturado (-12%)', tone: 'text-rose-400' };
      return {
        spec,
        state,
        countryLabel,
        clubCount,
        economyIndex,
        hype,
        costIndex,
        competition,
        economicStatus: state?.economicStatus ?? 'estavel',
        crisisSeverity: state?.crisisSeverity ?? 0,
        crisisReason: state?.crisisReason ?? null,
        upkeepCostMultiplier: state?.upkeepCostMultiplier ?? 1,
        reliefInvestedTotal: state?.reliefInvestedTotal ?? 0,
        score: economyIndex * 1.2 + hype,
      };
    })
      .filter(
        (row) =>
          !q ||
          row.spec.name.toLowerCase().includes(q) ||
          row.countryLabel.toLowerCase().includes(q) ||
          row.spec.countryCode.toLowerCase().includes(q)
      )
      .sort((a, b) => b.score - a.score);
  }, [world.cities, world.teams, search, lang]);

  const activeRegionSpec =
    regionTab !== 'GLOBAL' &&
    regionTab !== 'CITIES' &&
    regionTab !== 'COMPANIES' &&
    regionTab !== 'AWARDS' &&
    regionTab !== 'SALES' &&
    regionTab !== 'MANAGERS'
      ? getVrsMacroRegionSpec(regionTab)
      : null;

  const handleCityRelief = async (cityId: string, amount: number) => {
    setReliefBusyId(`${cityId}_${amount}`);
    setReliefMsg(null);
    try {
      const res = await authFetch('/api/city/relief', {
        method: 'POST',
        body: JSON.stringify({ cityId, amount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao investir em fomento local.');
      const cName = getCityById(cityId)?.name ?? cityId;
      setReliefMsg({
        type: 'ok',
        text: data.recovered
          ? `Crise superada em ${cName}! Seu clube ganhou +${Number(data.fanGain ?? 0).toLocaleString('pt-BR')} fãs e reputação!`
          : `Fomento de $${amount.toLocaleString('pt-BR')} aplicado em ${cName} (-${data.severityReduced ?? 0} pts de severidade · +${Number(data.fanGain ?? 0).toLocaleString('pt-BR')} fãs).`,
      });
      onRefresh?.();
    } catch (err: unknown) {
      setReliefMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao investir em fomento local.',
      });
    } finally {
      setReliefBusyId(null);
    }
  };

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
      if (data.match?.liveVeto?.status === 'active' && data.match?.id && onOpenLiveVeto) {
        onOpenLiveVeto(data.match.id);
      } else if (data.match?.id && onOpenMatch) {
        onOpenMatch(data.match.id);
      } else {
        setScrimMsg(
          scrimMap === 'LIVE_VETO'
            ? 'Scrim MD3 com Map Veto ao Vivo iniciado!'
            : `Treino Scrim em ${scrimMap} agendado para iniciar em segundos!`
        );
      }
    } catch (err: unknown) {
      setScrimMsg(err instanceof Error ? err.message : 'Erro ao desafiar equipe.');
    } finally {
      setScrimBusy(false);
    }
  };

  const handleBuyout = async (playerId: string) => {
    const res = await authFetch('/api/market/buyout', {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao pagar multa rescisória.');
    setScrimMsg(
      `Multa de $${Number(data.buyoutFee).toLocaleString('pt-BR')} paga! ${data.player.nickname} contratado da [${data.sellerTag}].`
    );
    setInspectedPlayer(null);
    onRefresh?.();
    if (selectedTeamId) {
      authFetch(`/api/teams/${selectedTeamId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: TeamFullDetail | null) => {
          if (d) setTeamDetail(d);
        })
        .catch(() => {});
    }
  };

  const selectedHistory = selectedTeam?.tournamentHistory ?? [];
  const selectedPodiums = selectedHistory.filter((h) => h.placement <= 3).length;
  const selectedBestFinish =
    selectedHistory.length > 0 ? Math.min(...selectedHistory.map((h) => h.placement)) : null;
  const selectedHq = selectedTeam?.hq ?? {
    bootcamp: 0,
    warRoom: 0,
    bioLab: 0,
    academyHub: 0,
    mediaHouse: 0,
  };
  const selectedRoster = (teamDetail?.team.id === selectedTeamId ? teamDetail.players : []).sort(
    (a, b) => Number(b.isStarter) - Number(a.isStarter) || b.overall - a.overall
  );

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

      {/* Global + Regional Valve VRS Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
          <button
            type="button"
            onClick={() => setRegionTab('GLOBAL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              regionTab === 'GLOBAL'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            VRS Global ({world.teams.length})
          </button>
          {VRS_MACRO_REGIONS.map((spec) => {
            const count = regionalMeta.byRegion[spec.id].length;
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => setRegionTab(spec.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  regionTab === spec.id
                    ? 'bg-[#1E293B] text-amber-400 border border-amber-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {spec.names[lang]} ({count}) · {spec.directMajorSlots}+{spec.rmrSlots}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setRegionTab('CITIES')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              regionTab === 'CITIES'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>Cidades & Economia ({GLOBAL_CITIES.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setRegionTab('AWARDS')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              regionTab === 'AWARDS'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Prêmios & Grand Slam</span>
          </button>
          <button
            type="button"
            onClick={() => setRegionTab('SALES')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              regionTab === 'SALES'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Vendas & Origem</span>
          </button>
          <button
            type="button"
            onClick={() => setRegionTab('COMPANIES')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              regionTab === 'COMPANIES'
                ? 'bg-cyan-400 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Empresas ({(world.companies ?? []).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setRegionTab('MANAGERS')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              regionTab === 'MANAGERS'
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Managers</span>
          </button>
        </div>

        <div className="text-xs font-mono text-slate-400">
          {regionTab === 'CITIES' ? (
            <span>
              Economia viva · Vitórias elevam <span className="text-amber-400 font-semibold">Hype & Patrocínio Local</span> · Fundo Solidário:{' '}
              <span className="text-emerald-400 font-semibold tabular-nums">
                ${(world.solidarityFundPool ?? 0).toLocaleString('pt-BR')}
              </span>
            </span>
          ) : activeRegionSpec ? (
            <span>
              <span className="text-amber-400 font-semibold">Top {activeRegionSpec.directMajorSlots}</span> Major Direto ·{' '}
              <span className="text-sky-400 font-semibold">
                #{activeRegionSpec.directMajorSlots + 1}–#{activeRegionSpec.directMajorSlots + activeRegionSpec.rmrSlots}
              </span>{' '}
              RMR Play-In ·{' '}
              <span className="text-emerald-400 font-semibold">Top 8</span> {activeRegionSpec.cupName}
            </span>
          ) : (
            <span>
              Vagas do Major por Região: <span className="text-amber-400 font-semibold">6 Américas · 4 Europa · 2 APAC</span> + 4 via RMR
            </span>
          )}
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
            <div className="flex items-center gap-4">
              <TeamLogo
                tag={selectedTeam.tag}
                primaryColor={selectedTeam.primaryColor}
                secondaryColor={selectedTeam.secondaryColor}
                emblemStyle={selectedTeam.emblemStyle}
                size={46}
              />
              <TeamJerseySvg
                jersey={selectedTeam.jersey}
                tag={selectedTeam.tag}
                fallbackPrimary={selectedTeam.primaryColor}
                fallbackSecondary={selectedTeam.secondaryColor}
                size={46}
                className="shrink-0"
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
                <div className="text-[11px] font-mono text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span>Técnico: <strong className="text-slate-200">{selectedTeam.coachName ?? 'Staff Interno'}</strong></span>
                  <span>·</span>
                  <span>Torcida: <strong className="text-amber-400 tabular-nums">{(selectedTeam.fanbase ?? 1800).toLocaleString('pt-BR')}</strong></span>
                  {selectedTeam.recentForm && selectedTeam.recentForm.length > 0 && (
                    <>
                      <span>·</span>
                      <span>
                        Forma:{' '}
                        {selectedTeam.recentForm.map((f, idx) => (
                          <span
                            key={idx}
                            className={`font-bold mr-1 ${f === 'W' ? 'text-emerald-400' : 'text-rose-400'}`}
                          >
                            {f === 'W' ? 'V' : 'D'}
                          </span>
                        ))}
                      </span>
                    </>
                  )}
                </div>
                {selectedTeam.hqCityId && (
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-amber-400" />
                      Sede:{' '}
                      <strong className="text-slate-200">
                        {getCityById(selectedTeam.hqCityId)?.name ?? selectedTeam.hqCityId}
                      </strong>
                    </span>
                    {selectedTeam.namingRights && (
                      <>
                        <span>·</span>
                        <span>
                          Arena: <strong className="text-sky-300">{selectedTeam.namingRights.arenaLabel}</strong>
                        </span>
                      </>
                    )}
                    {selectedTeam.offices && selectedTeam.offices.length > 0 && (
                      <>
                        <span>·</span>
                        <span>
                          Filiais:{' '}
                          <strong className="text-emerald-400">
                            {selectedTeam.offices
                              .map((o) => getCityById(o.cityId)?.name ?? o.cityId)
                              .join(', ')}
                          </strong>
                        </span>
                      </>
                    )}
                  </div>
                )}
                {selectedTeam.sponsors && Object.values(selectedTeam.sponsors).filter(Boolean).length > 0 && (
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Patrocínios:{' '}
                    <span className="text-slate-200">
                      {Object.values(selectedTeam.sponsors)
                        .filter((s): s is NonNullable<typeof s> => Boolean(s))
                        .map((s) => s.name)
                        .join(' · ')}
                    </span>
                  </div>
                )}
                {selectedTeam.investorBacking && (
                  <div className="text-[11px] font-mono text-emerald-400 mt-0.5">
                    Investidor Milionário: {selectedTeam.investorBacking.investorName} (+${(selectedTeam.investorBacking.amountInvested / 1_000_000).toFixed(2)}M · T{selectedTeam.investorBacking.seasonNumber})
                  </div>
                )}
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
                <div className="flex flex-wrap items-center gap-2">
                  {selectedTeam.isHuman && onMessageTeam && (
                    <button
                      type="button"
                      onClick={() => onMessageTeam(selectedTeam.id)}
                      className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold rounded flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      Mensagem
                    </button>
                  )}
                  <select
                    value={scrimMap}
                    onChange={(e) => setScrimMap(e.target.value as CSMap | 'LIVE_VETO')}
                    className="bg-[#0B0E14] border border-slate-700 rounded px-2 py-1 text-xs text-white"
                  >
                    {selectedTeam.isHuman && (
                      <option value="LIVE_VETO">Map Veto ao Vivo (MD3)</option>
                    )}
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
                    {scrimMap === 'LIVE_VETO' ? 'Desafiar c/ Veto' : t('rank.challengeScrim')}
                  </button>
                </div>
              )}

              <button
                onClick={() => setSelectedTeamId(null)}
                aria-label="Fechar perfil da equipe"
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

          {/* HQ Building Levels (Live for both AI and Human Teams) */}
          <div className="p-4 border-b border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-amber-400" />
                Infraestrutura & Edifícios do QG
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                Nível Total do QG:{' '}
                {Object.values(selectedHq).reduce((s, v) => s + v, 0)}/50
                {selectedTeam?.arena && (
                  <span className="text-amber-300 ml-3">
                    · Estádio: {selectedTeam.arena.name} ({selectedTeam.arena.capacity.toLocaleString('pt-BR')} lugares)
                  </span>
                )}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {HQ_BUILDINGS_CATALOG.map((spec) => {
                const lvl = selectedHq[spec.key as HQBuildingKey] ?? 0;
                return (
                  <div
                    key={spec.key}
                    className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-slate-200 truncate" title={spec.name}>
                        {spec.name}
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          lvl >= 8
                            ? 'text-amber-400'
                            : lvl >= 4
                            ? 'text-emerald-400'
                            : lvl >= 1
                            ? 'text-sky-400'
                            : 'text-slate-500'
                        }`}
                      >
                        Nv.{lvl}/{spec.maxLevel}
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#121722] rounded overflow-hidden border border-slate-800/80">
                      <div
                        className={`h-full ${
                          lvl >= 8 ? 'bg-amber-400' : lvl >= 4 ? 'bg-emerald-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${(lvl / spec.maxLevel) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Manager Career, Head Coach & Head-to-Head (H2H) */}
          <div className="p-4 border-b border-slate-800 grid grid-cols-1 lg:grid-cols-3 gap-3 bg-[#0E131D]">
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-amber-400" />
                <span>Manager no Comando</span>
              </div>
              {(() => {
                const mgrStyle = teamDetail?.managerCareer?.styleBonus ?? selectedTeam.managerStyle ?? 'Tático';
                return (
                  <>
                    <div className="text-sm font-semibold text-white">
                      {teamDetail?.managerCareer?.name ?? (selectedTeam.isHuman ? selectedTeam.managerName : 'Diretoria IA')}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                      Nv.{teamDetail?.managerCareer?.level ?? selectedTeam.managerLevel ?? 1} · Rep {teamDetail?.managerCareer?.reputation ?? selectedTeam.managerReputation ?? 40}/100 ·{' '}
                      <span className="text-amber-300">{mgrStyle}</span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {MANAGER_STYLE_META[mgrStyle]?.summary}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                <span>Head Coach</span>
              </div>
              {teamDetail?.coach ? (
                <>
                  <div className="text-sm font-semibold text-white">
                    {teamDetail.coach.name} <span className="text-amber-400 font-mono">{teamDetail.coach.rating} OVR</span>
                  </div>
                  <div className="text-[11px] font-mono text-sky-300">
                    {teamDetail.coach.specialty} · {teamDetail.coach.nationality} · {teamDetail.coach.titlesWon} títulos
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {COACH_SPECIALTY_META[teamDetail.coach.specialty]?.effectSummary}
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-500 pt-1">
                  {selectedTeam.coachRating ? `Coach ${selectedTeam.coachRating} OVR · ${selectedTeam.coachSpecialty ?? 'Tático'}` : 'Sem Head Coach contratado'}
                </div>
              )}
            </div>

            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1">
              <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5 text-rose-400" />
                <span>
                  {myTeam && myTeam.id !== selectedTeam.id
                    ? `Confronto Direto (H2H) vs ${myTeam.tag}`
                    : 'Maior Rivalidade H2H'}
                </span>
              </div>
              {(() => {
                if (myTeam && myTeam.id !== selectedTeam.id) {
                  const h2h = teamDetail?.h2hVsMyTeam;
                  const total = h2h ? h2h.winsA + h2h.winsB : 0;
                  if (!h2h || total === 0) {
                    return (
                      <div className="text-xs text-slate-500 pt-1">
                        Nenhum confronto oficial entre {myTeam.tag} e {selectedTeam.tag} ainda.
                      </div>
                    );
                  }
                  const isSelectedA = h2h.teamAId === selectedTeam.id;
                  const selWins = isSelectedA ? h2h.winsA : h2h.winsB;
                  const myWins = isSelectedA ? h2h.winsB : h2h.winsA;
                  return (
                    <>
                      <div className="text-sm font-mono font-bold text-white tabular-nums">
                        {myTeam.tag} <span className="text-amber-400">{myWins}</span> —{' '}
                        <span className="text-sky-400">{selWins}</span> {selectedTeam.tag}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {total} jogos · Mapas {isSelectedA ? h2h.mapsWonB : h2h.mapsWonA}-
                        {isSelectedA ? h2h.mapsWonA : h2h.mapsWonB}
                      </div>
                    </>
                  );
                }
                const topRival = teamDetail?.topRivalH2H?.[0];
                if (!topRival || topRival.totalMatches === 0) {
                  return (
                    <div className="text-xs text-slate-500 pt-1">
                      Nenhum confronto oficial registrado ainda.
                    </div>
                  );
                }
                return (
                  <>
                    <div className="text-sm font-mono font-bold text-white tabular-nums">
                      {selectedTeam.tag} <span className="text-amber-400">{topRival.winsFor}</span> —{' '}
                      <span className="text-sky-400">{topRival.winsAgainst}</span> {topRival.opponentTag}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                      {topRival.totalMatches} jogos oficiais contra {topRival.opponentName}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Major Sticker Capsules (if any) */}
          {selectedTeam.stickerCapsules && selectedTeam.stickerCapsules.length > 0 && (
            <div className="px-4 py-3 border-b border-slate-800 bg-[#0F141D] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-400 font-semibold">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Cápsulas de Stickers do Major ({selectedTeam.stickerCapsules.length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-300">
                {selectedTeam.stickerCapsules.slice(0, 4).map((cap) => (
                  <span key={cap.id}>
                    T{cap.seasonNumber} · <strong className="text-amber-400">{cap.tier}</strong> (+${cap.royaltyEarned.toLocaleString('pt-BR')})
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Live Team Roster & Direct Buyout Access */}
          <div className="p-4 border-b border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-amber-400" />
                Elenco Oficial ({selectedRoster.length} atletas)
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                Clique em um atleta para ver Perks, Contrato ou Pagar Multa Rescisória
              </span>
            </div>

            {detailLoading && selectedRoster.length === 0 ? (
              <div className="bg-[#0B0E14] border border-slate-800 rounded p-4 text-xs text-slate-400">
                Carregando elenco oficial...
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-800 rounded">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0B0E14] text-[11px] font-mono text-slate-400">
                      <th className="py-2 px-3">Atleta</th>
                      <th className="py-2 px-2">Função</th>
                      <th className="py-2 px-2">Perks & Perfil</th>
                      <th className="py-2 px-2 text-right">OVR</th>
                      <th className="py-2 px-2 text-right">Contrato</th>
                      <th className="py-2 px-3 text-right">Multa Rescisória</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                    {selectedRoster.map((pl) => {
                      const perkShort = (pl.perks ?? [])
                        .map((id) => PLAYER_PERKS_CATALOG[id]?.shortLabel)
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <tr
                          key={pl.id}
                          onClick={() => setInspectedPlayer(pl)}
                          className="cursor-pointer hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-2 px-3 font-sans">
                            <span className="font-semibold text-white">{pl.nickname}</span>
                            <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                              {pl.isStarter ? 'TITULAR' : 'RES'}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-slate-300">{pl.role}</td>
                          <td className="py-2 px-2 text-[11px]">
                            <span className="text-slate-400">{pl.personality ?? 'Profissional'}</span>
                            {perkShort && (
                              <span className="text-amber-400 ml-1.5">· {perkShort}</span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-bold text-amber-400 tabular-nums">
                            {pl.overall}
                          </td>
                          <td className="py-2 px-2 text-right text-slate-300 tabular-nums">
                            {pl.contractSeasonsLeft ?? 2}T
                          </td>
                          <td className="py-2 px-3 text-right text-rose-300 tabular-nums">
                            ${(pl.buyoutClause ?? Math.round(pl.marketValue * 2.2)).toLocaleString('pt-BR')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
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

      {regionTab === 'SALES' ? (
        <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-emerald-400" />
                Ranking Global de Vendas &amp; Origem da Torcida
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Receita da Loja Oficial (Sócio-Torcedor, Camisas, Bonés, Skins, Ingressos VIP) e de qual região vêm os compradores.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {(world.salesRanking ?? []).length} clubes ranqueados
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-3">Clube &amp; Sede</th>
                  <th className="py-2.5 px-3">Top Produto</th>
                  <th className="py-2.5 px-3 text-right">Sócios</th>
                  <th className="py-2.5 px-3 text-right">Unidades</th>
                  <th className="py-2.5 px-3">Origem das Vendas (AM · EU · APAC)</th>
                  <th className="py-2.5 px-3 text-right">Temp. Atual</th>
                  <th className="py-2.5 px-4 text-right">Faturamento Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                {(world.salesRanking ?? [])
                  .filter((row) => {
                    const q = search.trim().toLowerCase();
                    if (!q) return true;
                    const cityName = row.hqCityId ? getCityById(row.hqCityId)?.name.toLowerCase() ?? '' : '';
                    return (
                      row.teamName.toLowerCase().includes(q) ||
                      row.teamTag.toLowerCase().includes(q) ||
                      cityName.includes(q) ||
                      row.region.toLowerCase().includes(q)
                    );
                  })
                  .map((row, idx) => {
                    const topSpec = FAN_STORE_CATALOG.find((s) => s.key === row.topProductKey);
                    const cityLabel = row.hqCityId ? getCityById(row.hqCityId)?.name ?? row.region : row.region;
                    const totalReg = Math.max(
                      1,
                      row.revenueByRegion.AMERICAS + row.revenueByRegion.EUROPE + row.revenueByRegion.APAC
                    );
                    const pAm = Math.round((row.revenueByRegion.AMERICAS / totalReg) * 100);
                    const pEu = Math.round((row.revenueByRegion.EUROPE / totalReg) * 100);
                    const pAp = Math.max(0, 100 - pAm - pEu);
                    const isMine = row.teamId === world.myTeamId;
                    return (
                      <tr
                        key={row.teamId}
                        onClick={() => setSelectedTeamId(row.teamId)}
                        className={`cursor-pointer hover:bg-slate-800/30 transition-colors ${
                          isMine ? 'bg-amber-500/5' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4 font-bold text-slate-300 tabular-nums">#{idx + 1}</td>
                        <td className="py-2.5 px-3 font-sans">
                          <div className="font-semibold text-white">
                            [{row.teamTag}] {row.teamName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {cityLabel} · {row.region} · {row.fanbase.toLocaleString('pt-BR')} fãs
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-amber-300 font-sans">
                          {topSpec?.name ?? 'Camisas Oficiais'}
                        </td>
                        <td className="py-2.5 px-3 text-right text-sky-400 tabular-nums">
                          {row.socioMembers.toLocaleString('pt-BR')}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">
                          {row.unitsSoldTotal.toLocaleString('pt-BR')}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2 text-[11px] tabular-nums">
                            <span className="text-amber-400">AM {pAm}%</span>
                            <span className="text-sky-400">EU {pEu}%</span>
                            <span className="text-emerald-400">AP {pAp}%</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-200 tabular-nums">
                          ${row.seasonRevenue.toLocaleString('pt-BR')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-emerald-400 tabular-nums">
                          ${row.totalRevenue.toLocaleString('pt-BR')}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      ) : regionTab === 'MANAGERS' ? (
        <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                <Award className="w-5 h-5 text-sky-400" />
                Ranking Global de Managers (Humanos &amp; IA)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Carreiras ativas ranqueadas por Reputação, Nível, Títulos e Estilo de Gestão — com trocas reais de clube.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              Top {(world.managersTop ?? []).length} managers
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                  <th className="py-2.5 px-4">#</th>
                  <th className="py-2.5 px-3">Manager</th>
                  <th className="py-2.5 px-3">Clube Atual</th>
                  <th className="py-2.5 px-3">Estilo</th>
                  <th className="py-2.5 px-2 text-right">Nível</th>
                  <th className="py-2.5 px-2 text-right">Rep.</th>
                  <th className="py-2.5 px-2 text-right">Títulos</th>
                  <th className="py-2.5 px-3 text-right">Clubes</th>
                  <th className="py-2.5 px-4 text-right">V-D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                {(world.managersTop ?? [])
                  .filter((m) => {
                    const q = search.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      m.name.toLowerCase().includes(q) ||
                      m.styleBonus.toLowerCase().includes(q) ||
                      (m.currentTeamId &&
                        (world.teams.find((tm) => tm.id === m.currentTeamId)?.name.toLowerCase().includes(q) ?? false))
                    );
                  })
                  .map((m, idx) => {
                    const club = m.currentTeamId
                      ? world.teams.find((tm) => tm.id === m.currentTeamId)
                      : null;
                    const isMine = world.myManagerCareer?.id === m.id;
                    return (
                      <tr
                        key={m.id}
                        onClick={() => club && setSelectedTeamId(club.id)}
                        className={`cursor-pointer hover:bg-slate-800/30 transition-colors ${
                          isMine ? 'bg-amber-500/5' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4 font-bold text-slate-300 tabular-nums">#{idx + 1}</td>
                        <td className="py-2.5 px-3 font-sans">
                          <span className="font-semibold text-white">{m.name}</span>
                          <span className="ml-2 text-[10px] font-mono text-slate-500">
                            {m.isHuman ? 'HUMANO' : 'IA'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-sans text-slate-300">
                          {club ? `[${club.tag}] ${club.name}` : 'Livre'}
                        </td>
                        <td className="py-2.5 px-3 text-amber-300">{m.styleBonus}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-white tabular-nums">Nv.{m.level}</td>
                        <td className="py-2.5 px-2 text-right text-sky-400 tabular-nums">{m.reputation}</td>
                        <td className="py-2.5 px-2 text-right text-amber-400 tabular-nums">{m.titlesWon}</td>
                        <td className="py-2.5 px-3 text-right text-slate-400 tabular-nums">{m.clubsHistory.length}</td>
                        <td className="py-2.5 px-4 text-right text-slate-300 tabular-nums">
                          {m.wins}-{m.losses}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      ) : regionTab === 'AWARDS' ? (
        <div className="space-y-6">
          {/* Grand Slam & Regional King Race */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  ApexCS Grand Slam — Edição #{world.grandSlam?.editionNumber ?? 1}
                </h2>
                <span className="text-xs font-mono text-amber-400 font-bold">$1.000.000</span>
              </div>
              <p className="text-xs text-slate-400">
                Vença 4 títulos de Masters ou Major dentro de uma janela de 10 torneios para conquistar a barra de ouro. Impedir um rival com 3/4 na final rende $150.000 de Bônus Spoiler!
              </p>
              {(() => {
                const recent = world.grandSlam?.recentWinners ?? [];
                const tally = new Map<string, { tag: string; name: string; count: number }>();
                for (const w of recent) {
                  const cur = tally.get(w.teamId) ?? { tag: w.teamTag, name: w.teamName, count: 0 };
                  cur.count += 1;
                  tally.set(w.teamId, cur);
                }
                const leaders = Array.from(tally.entries()).sort((a, b) => b[1].count - a[1].count);
                if (leaders.length === 0) {
                  return (
                    <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 text-xs font-mono text-slate-400">
                      Corrida aberta: nenhum título de Masters/Major registrado nesta edição ainda.
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {leaders.slice(0, 5).map(([tid, info]) => (
                      <div key={tid} className="bg-[#0B0E14] border border-slate-800 rounded p-2.5 flex items-center justify-between text-xs font-mono">
                        <span className="text-white font-semibold">
                          [{info.tag}] {info.name}
                        </span>
                        <span className={info.count >= 3 ? 'text-amber-400 font-bold' : 'text-emerald-400'}>
                          {info.count}/4 títulos
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-400" />
                  Rei da Região — Temporada {world.seasonNumber}
                </h2>
                <span className="text-xs font-mono text-emerald-400 font-bold">$250.000</span>
              </div>
              <p className="text-xs text-slate-400">
                Vença 3 Copas Regionais (22:15 BRT) dentro da mesma temporada para faturar a Coroa Regional (+$250k e +12.000 torcedores).
              </p>
              {(() => {
                const counts = Object.entries(world.grandSlam?.regionalKingSeasonCounts ?? {})
                  .map(([tid, c]) => ({ tid, count: c, team: world.teams.find((x) => x.id === tid) }))
                  .filter((x) => x.count > 0)
                  .sort((a, b) => b.count - a.count);
                if (counts.length === 0) {
                  return (
                    <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 text-xs font-mono text-slate-400">
                      Aguardando os vencedores das Copas Regionais desta temporada (22:15 BRT).
                    </div>
                  );
                }
                return (
                  <div className="space-y-2">
                    {counts.slice(0, 5).map((row) => (
                      <div key={row.tid} className="bg-[#0B0E14] border border-slate-800 rounded p-2.5 flex items-center justify-between text-xs font-mono">
                        <span className="text-white font-semibold">
                          [{row.team?.tag ?? '---'}] {row.team?.name ?? row.tid}
                        </span>
                        <span className={row.count >= 3 ? 'text-amber-400 font-bold' : 'text-emerald-400'}>
                          {row.count}/3 Copas Regionais
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Season Awards: Top 20 + Division 1-5 MVPs + Individual Trophies */}
          {(() => {
            const latestAwards = world.seasonAwardsHistory?.[0];
            if (!latestAwards) return null;
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[
                    { title: 'Revelação da Temporada (≤20a)', p: latestAwards.rookieOfSeason },
                    { title: 'Melhor IGL do Circuito', p: latestAwards.bestIgl },
                    { title: 'Melhor AWPer do Circuito', p: latestAwards.bestAwper },
                  ].map((card) => (
                    <div key={card.title} className="bg-[#121722] border border-slate-800 rounded-lg p-4">
                      <div className="text-[11px] font-mono text-slate-400">{card.title}</div>
                      <div className="text-lg font-display font-bold text-white mt-1">
                        {card.p ? `${card.p.nickname} [${card.p.teamTag}]` : '—'}
                      </div>
                      {card.p && (
                        <div className="text-xs font-mono text-amber-400 tabular-nums mt-0.5">
                          {card.p.overall} OVR · Rating {card.p.avgRating.toFixed(2)} · {card.p.adr} ADR
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* MVPs per Division 1..5 */}
                <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
                  <h3 className="text-lg font-display font-bold text-white">
                    MVP por Divisão (Div. 1 a Div. 5) — Temporada {latestAwards.seasonNumber}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {[1, 2, 3, 4, 5].map((div) => {
                      const mvp = latestAwards.divisionMvps[div];
                      return (
                        <div key={div} className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1">
                          <div className="text-[11px] font-mono text-amber-400 font-semibold">MVP Divisão {div}</div>
                          <div className="text-sm font-bold text-white truncate">
                            {mvp ? mvp.nickname : '—'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            {mvp ? `[${mvp.teamTag}] · ${mvp.role}` : 'Sem dados'}
                          </div>
                          {mvp && (
                            <div className="text-[11px] font-mono text-emerald-400 tabular-nums">
                              {mvp.overall} OVR · {mvp.avgRating.toFixed(2)} RTG
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Official Top 20 Players of the Season */}
                <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 bg-[#0F141D] flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-display font-bold text-white">
                      Top 20 Melhores Jogadores — Temporada {latestAwards.seasonNumber}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400">
                      Jogadores no Top 20 recebem +12% de valorização permanente de mercado
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                          <th className="py-2.5 px-4">#</th>
                          <th className="py-2.5 px-3">Jogador</th>
                          <th className="py-2.5 px-3">Clube</th>
                          <th className="py-2.5 px-3">Função</th>
                          <th className="py-2.5 px-3 text-right">OVR</th>
                          <th className="py-2.5 px-3 text-right">Rating</th>
                          <th className="py-2.5 px-3 text-right">ADR</th>
                          <th className="py-2.5 px-4 text-right">Divisão</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                        {latestAwards.top20.map((p) => (
                          <tr key={p.playerId} className="hover:bg-slate-800/30">
                            <td className="py-2 px-4 font-bold text-amber-400 tabular-nums">#{p.rank}</td>
                            <td className="py-2 px-3 font-sans font-semibold text-white">
                              {p.nickname} <span className="text-[11px] font-mono text-slate-500">({p.nationality} · {p.age}a)</span>
                            </td>
                            <td className="py-2 px-3 text-slate-300">
                              [{p.teamTag}] {p.teamName}
                            </td>
                            <td className="py-2 px-3 text-slate-400">{p.role}</td>
                            <td className="py-2 px-3 text-right font-bold text-amber-400 tabular-nums">{p.overall}</td>
                            <td className="py-2 px-3 text-right font-semibold text-emerald-400 tabular-nums">
                              {p.avgRating.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-300 tabular-nums">{p.adr.toFixed(1)}</td>
                            <td className="py-2 px-4 text-right text-slate-400">Div {p.division}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      ) : regionTab === 'COMPANIES' ? (
        <div className="space-y-4">
          <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                <Building2 className="w-5 h-5 text-cyan-400" />
                Empresas &amp; Holdings Autônomas do Circuito
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Cada empresa possui cidade-sede, 3–4 escritórios regionais, saldo próprio e um Presidente que decide autonomamente onde investir: patrocínios, Naming Rights de arenas, fomento a cidades em crise e expansão corporativa.
              </p>
            </div>
            <span className="text-xs font-mono text-cyan-400 tabular-nums">
              {(world.companies ?? []).length} holdings ativas
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(world.companies ?? []).map((comp) => {
              const hqCity = getCityById(comp.hqCityId);
              const styleMeta = COMPANY_PRESIDENT_STYLE_META[comp.presidentStyle];
              const accentColor =
                comp.presidentStyle === 'Agressivo'
                  ? '#f59e0b'
                  : comp.presidentStyle === 'Magnata de Arenas'
                  ? '#06b6d4'
                  : comp.presidentStyle === 'Caçador de Hype'
                  ? '#ec4899'
                  : comp.presidentStyle === 'Formador de Base'
                  ? '#10b981'
                  : '#6366f1';
              const logs = comp.investmentsLog ?? [];
              return (
                <div
                  key={comp.id}
                  className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: accentColor }}
                        />
                        <h3 className="text-base font-bold text-white">
                          {comp.name} <span className="font-mono text-slate-400 text-xs">[{comp.tag}]</span>
                        </h3>
                        <span className="text-xs font-mono font-bold text-amber-400 tabular-nums">
                          Nv.{comp.level}/15
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        {comp.sector} · Sede: <span className="text-slate-200">{hqCity?.name ?? comp.hqCityId}</span>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-[10px] text-slate-500">SALDO DISPONÍVEL</div>
                      <div className="text-base font-bold text-emerald-400">
                        ${comp.cash.toLocaleString('pt-BR')}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Investido: ${comp.totalInvested.toLocaleString('pt-BR')}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1">
                      <div className="text-[10px] font-mono uppercase text-slate-500">Presidente &amp; Perfil</div>
                      <div className="font-semibold text-white">{comp.presidentName}</div>
                      <div className="text-cyan-300 font-mono text-[11px]">{comp.presidentStyle}</div>
                      <div className="text-[11px] text-slate-400">{styleMeta?.summary}</div>
                    </div>
                    <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1">
                      <div className="text-[10px] font-mono uppercase text-slate-500">
                        Escritórios Regionais ({comp.officeCityIds.length})
                      </div>
                      <div className="text-slate-200 font-medium leading-relaxed">
                        {comp.officeCityIds.length === 0
                          ? 'Apenas sede principal'
                          : comp.officeCityIds
                              .map((cid) => {
                                const cs = getCityById(cid);
                                return cs ? `${cs.name} (${cs.countryCode})` : cid;
                              })
                              .join(' · ')}
                      </div>
                      <div className="text-[11px] text-slate-400 pt-1">
                        Clubes apoiados: <span className="text-white font-mono">{comp.sponsoredTeamIds.length}</span>
                        {' · '}Naming Rights:{' '}
                        <span className="text-cyan-300 font-mono">{(comp.arenaNamingTeamIds ?? []).length}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono uppercase text-slate-400">
                      Últimas Decisões do Presidente
                    </div>
                    {logs.length === 0 ? (
                      <div className="text-xs text-slate-500 bg-[#0B0E14] border border-slate-800 rounded p-2.5">
                        Avaliando oportunidades em clubes, arenas e cidades-sede do circuito...
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {logs.slice(0, 4).map((inv) => (
                          <div
                            key={inv.id}
                            className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-300">
                              <span className="text-white font-semibold">{inv.targetLabel}</span> — {inv.note}
                            </span>
                            <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                              ${inv.amount.toLocaleString('pt-BR')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : regionTab === 'CITIES' ? (
        <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 bg-[#0F141D] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono text-slate-300">
              Cidades-Sede — Economia Viva, Crises Locais (Custo Extra) &amp; Programas de Fomento
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              Cidades em Recessão/Crise aumentam custos dos clubes lá sediados. Invista em Fomento para recuperar a cidade e ganhar fãs!
            </div>
          </div>
          {reliefMsg && (
            <div
              className={`px-4 py-2.5 text-xs font-medium border-b border-slate-800 ${
                reliefMsg.type === 'ok'
                  ? 'bg-emerald-500/10 text-emerald-300'
                  : 'bg-rose-500/10 text-rose-300'
              }`}
            >
              {reliefMsg.text}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-3">Cidade-Sede</th>
                  <th className="py-3 px-3">Ciclo Econômico</th>
                  <th className="py-3 px-3 text-right">Economia</th>
                  <th className="py-3 px-3">Hype Local</th>
                  <th className="py-3 px-3 text-right">Custo Oper.</th>
                  <th className="py-3 px-3 text-right">Clubes</th>
                  <th className="py-3 px-4 text-right">Fomento Local</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                {sortedCities.map((row, idx) => {
                  const isMyCity = myTeam?.hqCityId === row.spec.id;
                  const isInCrisis = row.economicStatus === 'crise' || row.economicStatus === 'recessao';
                  const statusTone =
                    row.economicStatus === 'crise'
                      ? 'text-rose-400 font-bold'
                      : row.economicStatus === 'recessao'
                      ? 'text-amber-400 font-bold'
                      : row.economicStatus === 'boom'
                      ? 'text-emerald-400 font-bold'
                      : 'text-slate-300';
                  const statusLabel =
                    row.economicStatus === 'crise'
                      ? `CRISE (${row.crisisSeverity}%)`
                      : row.economicStatus === 'recessao'
                      ? `RECESSÃO (${row.crisisSeverity}%)`
                      : row.economicStatus === 'boom'
                      ? 'BOOM ECONÔMICO'
                      : 'ESTÁVEL';
                  const extraPct = Math.round((row.upkeepCostMultiplier - 1) * 100);
                  return (
                    <tr
                      key={row.spec.id}
                      className={`hover:bg-slate-800/30 transition-colors ${
                        isMyCity ? 'bg-amber-500/10' : isInCrisis ? 'bg-rose-500/5' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 text-slate-400 tabular-nums">#{idx + 1}</td>
                      <td
                        className="py-2.5 px-3 font-sans cursor-pointer"
                        onClick={() => {
                          setSearch(row.spec.name);
                          setRegionTab('GLOBAL');
                        }}
                      >
                        <div className="font-semibold text-white">
                          {row.spec.name}{' '}
                          {isMyCity && (
                            <span className="text-[11px] font-mono text-amber-400">· SUA SEDE</span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {row.countryLabel} ({row.spec.countryCode}) · Talento {row.spec.youthTalentBonus >= 0 ? `+${row.spec.youthTalentBonus}%` : `${row.spec.youthTalentBonus}%`}
                        </div>
                        {row.crisisReason && isInCrisis && (
                          <div className="text-[11px] font-sans text-rose-300/90 mt-0.5 max-w-md">
                            {row.crisisReason}
                          </div>
                        )}
                      </td>
                      <td className={`py-2.5 px-3 whitespace-nowrap ${statusTone}`}>
                        <div>{statusLabel}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {extraPct > 0
                            ? `Custos +${extraPct}%`
                            : extraPct < 0
                            ? `Custos ${extraPct}%`
                            : 'Custos normais'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-400 tabular-nums">
                        {Math.round(row.economyIndex)}/100
                      </td>
                      <td className="py-2.5 px-3 min-w-[125px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-800 rounded overflow-hidden">
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${Math.min(100, Math.max(0, row.hype))}%` }}
                            />
                          </div>
                          <span className="text-amber-400 font-semibold tabular-nums w-7 text-right">
                            {row.hype}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">
                        {(row.costIndex * row.upkeepCostMultiplier).toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-3 text-right text-white font-semibold tabular-nums">
                        {row.clubCount}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {myTeam ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={reliefBusyId !== null || myTeam.cash < 50_000}
                              onClick={() => handleCityRelief(row.spec.id, 50_000)}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              +$50k
                            </button>
                            <button
                              type="button"
                              disabled={reliefBusyId !== null || myTeam.cash < 150_000}
                              onClick={() => handleCityRelief(row.spec.id, 150_000)}
                              className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 border border-emerald-500/40 disabled:opacity-40 text-emerald-300 text-[11px] font-semibold cursor-pointer"
                            >
                              +$150k
                            </button>
                          </div>
                        ) : (
                          <span className={`font-semibold ${row.competition.tone}`}>
                            {row.competition.label}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                  <th className="py-3 px-4">{regionTab === 'GLOBAL' ? t('rank.colPos') : 'REG.'}</th>
                  <th className="py-3 px-3">{t('rank.colTeam')}</th>
                  <th className="py-3 px-3">{t('rank.colDiv')}</th>
                  <th className="py-3 px-3">Vaga VRS</th>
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
                  const meta = regionalMeta.map.get(team.id);
                  const regSpec = meta ? getVrsMacroRegionSpec(meta.macro) : null;
                  const hqCityName = team.hqCityId ? getCityById(team.hqCityId)?.name : null;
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
                        {regionTab === 'GLOBAL' ? (
                          `#${team.vrsRank}`
                        ) : (
                          <div>
                            <span className="text-white">#{meta?.regionalRank ?? '—'}</span>
                            <div className="text-[10px] font-normal text-slate-500">
                              Global #{team.vrsRank}
                            </div>
                          </div>
                        )}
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
                              {team.investorBacking && (
                                <span className="text-[11px] font-mono text-emerald-400 ml-1">
                                  · INVESTIDOR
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
                              {hqCityName ? ` · ${hqCityName}` : ''}
                              {regSpec ? ` · ${regSpec.names[lang]} #${meta?.regionalRank}` : ''}
                              {lastCamp ? ` · ${lastCamp.placementLabel} (${lastCamp.tier})` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">{t('subbar.division')} {team.division}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {meta?.zone === 'MAJOR' ? (
                          <span className="text-amber-400 font-semibold">Major Direto</span>
                        ) : meta?.zone === 'RMR' ? (
                          <span className="text-sky-400 font-semibold">RMR Play-In</span>
                        ) : meta?.zone === 'REGIONAL_CUP' ? (
                          <span className="text-emerald-400">Copa Regional</span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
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
      )}

      {inspectedPlayer && selectedTeam && (
        <PlayerModal
          player={inspectedPlayer}
          team={selectedTeam}
          isMyPlayer={selectedTeam.id === world.myTeamId}
          canBuyout={Boolean(
            world.myTeamId &&
              selectedTeam.id !== world.myTeamId &&
              !world.rosterLockActive
          )}
          canInquire={Boolean(
            world.myTeamId &&
              selectedTeam.id !== world.myTeamId &&
              !world.rosterLockActive
          )}
          onBuyout={handleBuyout}
          onOfferSent={onRefresh}
          onClose={() => setInspectedPlayer(null)}
        />
      )}
    </div>
  );
};
