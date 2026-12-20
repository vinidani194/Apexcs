import React, { useEffect, useMemo, useState } from 'react';
import {
  CSMap,
  HQ_BUILDINGS_CATALOG,
  HQBuildingKey,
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
import { Building2, Globe2, Mail, MapPin, Search, Sparkles, Swords, Trophy, Users, X } from 'lucide-react';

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
  const [regionTab, setRegionTab] = useState<'GLOBAL' | VrsMacroRegion | 'CITIES' | 'AWARDS'>('GLOBAL');
  const [divFilter, setDivFilter] = useState<number | 'ALL'>('ALL');
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [teamDetail, setTeamDetail] = useState<TeamFullDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [inspectedPlayer, setInspectedPlayer] = useState<Player | null>(null);
  const [scrimMap, setScrimMap] = useState<CSMap | 'LIVE_VETO'>('Mirage');
  const [scrimBusy, setScrimBusy] = useState(false);
  const [scrimMsg, setScrimMsg] = useState<string | null>(null);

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
    fetch(`/api/teams/${selectedTeamId}`)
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
      regionTab === 'GLOBAL' || regionTab === 'CITIES' || regionTab === 'AWARDS' || getVrsMacroRegion(team.region) === regionTab;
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
        countryLabel,
        clubCount,
        economyIndex,
        hype,
        costIndex,
        competition,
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
    regionTab !== 'GLOBAL' && regionTab !== 'CITIES' && regionTab !== 'AWARDS'
      ? getVrsMacroRegionSpec(regionTab)
      : null;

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
      fetch(`/api/teams/${selectedTeamId}`)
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
                {Object.values(selectedHq).reduce((s, v) => s + v, 0)}/25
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
                          lvl >= 5
                            ? 'text-amber-400'
                            : lvl >= 3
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
                          lvl >= 5 ? 'bg-amber-400' : lvl >= 3 ? 'bg-emerald-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${(lvl / spec.maxLevel) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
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

      {regionTab === 'AWARDS' ? (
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
      ) : regionTab === 'CITIES' ? (
        <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 bg-[#0F141D] flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono text-slate-300">
              Ranking Global de Cidades-Sede — Economia, Hype de Torcida e Oportunidades de Mercado
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Clique em uma cidade para filtrar clubes sediados lá
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-3">Cidade-Sede</th>
                  <th className="py-3 px-3 text-right">Economia</th>
                  <th className="py-3 px-3">Hype Local</th>
                  <th className="py-3 px-3 text-right">Custo QG</th>
                  <th className="py-3 px-3 text-right">Talento Base</th>
                  <th className="py-3 px-3 text-right">Clubes</th>
                  <th className="py-3 px-4 text-right">Mercado Local</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                {sortedCities.map((row, idx) => {
                  const isMyCity = myTeam?.hqCityId === row.spec.id;
                  const youthPct = row.spec.youthTalentBonus;
                  return (
                    <tr
                      key={row.spec.id}
                      onClick={() => {
                        setSearch(row.spec.name);
                        setRegionTab('GLOBAL');
                      }}
                      className={`cursor-pointer hover:bg-slate-800/30 transition-colors ${
                        isMyCity ? 'bg-amber-500/10' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 text-slate-400 tabular-nums">#{idx + 1}</td>
                      <td className="py-2.5 px-3 font-sans">
                        <div className="font-semibold text-white">
                          {row.spec.name}{' '}
                          {isMyCity && (
                            <span className="text-[11px] font-mono text-amber-400">· SUA SEDE</span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {row.countryLabel} ({row.spec.countryCode}) · {row.spec.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-400 tabular-nums">
                        {Math.round(row.economyIndex)}/100
                      </td>
                      <td className="py-2.5 px-3 min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-800 rounded overflow-hidden">
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${Math.min(100, Math.max(0, row.hype))}%` }}
                            />
                          </div>
                          <span className="text-amber-400 font-semibold tabular-nums w-8 text-right">
                            {row.hype}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-300 tabular-nums">
                        {row.costIndex.toFixed(2)}x
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-semibold tabular-nums ${
                          youthPct > 0 ? 'text-sky-400' : 'text-slate-400'
                        }`}
                      >
                        {youthPct >= 0 ? `+${youthPct}%` : `${youthPct}%`}
                      </td>
                      <td className="py-2.5 px-3 text-right text-white font-semibold tabular-nums">
                        {row.clubCount}
                      </td>
                      <td className={`py-2.5 px-4 text-right font-semibold ${row.competition.tone}`}>
                        {row.competition.label}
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
