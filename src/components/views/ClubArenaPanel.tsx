import React, { useMemo, useState } from 'react';
import {
  ARENA_MODULES_CATALOG,
  ARENA_SEAT_TIERS,
  ArenaModuleKey,
  ClubArenaState,
  Team,
  WorldSnapshot,
  getArenaSeatCapacity,
} from '../../types/game';
import { CITIES_BY_ID, GLOBAL_CITIES } from '../../lib/cities';
import { Building2, CheckCircle2, Coins, Hammer, KeyRound, MapPin, Shield, Sparkles, TrendingUp, Users } from 'lucide-react';

interface ClubArenaPanelProps {
  team: Team;
  world: WorldSnapshot;
  busyKey: string | null;
  onAction: (key: string, endpoint: string, body: Record<string, unknown>, successMsg: string) => Promise<void>;
}

function getArenaModuleLevel(arena: ClubArenaState, key: ArenaModuleKey): number {
  switch (key) {
    case 'seating':
      return arena.seatingLevel ?? 1;
    case 'stage':
      return arena.stageLevel ?? 1;
    case 'vip':
      return arena.vipLevel ?? 1;
    case 'merchMall':
      return arena.merchMallLevel ?? 1;
    case 'acoustics':
      return arena.acousticsLevel ?? 1;
  }
}

function getModuleCostClient(key: ArenaModuleKey, currentLevel: number): number {
  const spec = ARENA_MODULES_CATALOG.find((m) => m.key === key);
  if (!spec) return 999_999_999;
  return Math.round(spec.baseCost * Math.pow(spec.costMultiplier, Math.max(0, currentLevel)));
}

const BUILD_FROM_SCRATCH_BASE_COST = 280_000;

export const ClubArenaPanel: React.FC<ClubArenaPanelProps> = ({ team, world, busyKey, onAction }) => {
  const [buildName, setBuildName] = useState(`${team.name} Arena`);
  const [buildCityId, setBuildCityId] = useState(team.hqCityId || 'sao_paulo');
  const [marketFilter, setMarketFilter] = useState<'all' | 'available'>('available');

  const arena = team.arena ?? null;
  const listings = useMemo(() => {
    const raw = world.arenaListings ?? [];
    return raw.filter((l) => (marketFilter === 'available' ? !l.ownerTeamId : true));
  }, [world.arenaListings, marketFilter]);

  const teamsById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of world.teams) map.set(t.id, t);
    return map;
  }, [world.teams]);

  const buildCost = BUILD_FROM_SCRATCH_BASE_COST;
  const arenaCitySpec = arena ? CITIES_BY_ID[arena.cityId] : null;
  const maxSeats = ARENA_SEAT_TIERS[ARENA_SEAT_TIERS.length - 1];
  const seatPct = arena ? Math.min(100, Math.round((arena.capacity / maxSeats) * 100)) : 0;

  return (
    <div className="space-y-4">
      {/* Header Summary Strip */}
      <div className="bg-[#121722] border border-slate-800 rounded-md p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-amber-400 shrink-0" />
              <h3 className="text-base font-bold text-white">
                Estádio &amp; Arena de Esports do Clube
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Alugue uma arena pronta, compre um estádio icônico ou construa o seu do zero e evolua com dinheiro de{' '}
              <span className="text-slate-200 font-semibold">2.000 até 205.000+ lugares</span>. Estádios maiores geram
              bilheteria VIP, bônus de torcida em casa e atraem Naming Rights de grandes empresas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <div className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Caixa Disponível</div>
              <div className="text-sm font-bold text-emerald-400">${team.cash.toLocaleString('pt-BR')}</div>
            </div>
            {arena && (
              <div className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">Capacidade Atual</div>
                <div className="text-sm font-bold text-amber-300">
                  {arena.capacity.toLocaleString('pt-BR')} lugares
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Current Arena Control & Upgrades */}
      {arena ? (
        <div className="bg-[#121722] border border-slate-800 rounded-md p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-bold text-white">{arena.name}</span>
                <span className="text-xs font-semibold text-amber-400">
                  · {arena.mode === 'owned' ? 'PROPRIEDADE DO CLUBE' : 'ALUGADA'}
                </span>
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-500" />
                  {arenaCitySpec ? `${arenaCitySpec.name}, ${arenaCitySpec.countryCode}` : arena.cityId}
                </span>
              </div>
              {arena.namingSponsorName && (
                <div className="text-xs text-cyan-300 mt-1">
                  Naming Rights ativo: <span className="font-bold">{arena.namingSponsorName}</span> (+$
                  {(arena.namingPayoutPerSeason ?? 0).toLocaleString('pt-BR')}/temp)
                </div>
              )}
            </div>

            {arena.mode === 'owned' && (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  onAction(
                    'arena_toggle_rent',
                    '/api/club/arena/toggle-rental',
                    {},
                    arena.openForRental
                      ? 'Sublocação da arena desativada.'
                      : 'Arena liberada para sublocação (renda extra por temporada)!'
                  )
                }
                className={`px-3 py-1.5 rounded text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  arena.openForRental
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0B0E14] border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {arena.openForRental ? 'Sublocação Ativa (Renda Extra)' : 'Liberar p/ Sublocação'}
              </button>
            )}
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs tabular-nums">
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-slate-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-400" /> Lotação Máxima
              </div>
              <div className="text-lg font-bold text-white mt-1">
                {arena.capacity.toLocaleString('pt-BR')}
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded overflow-hidden mt-2">
                <div className="h-full bg-amber-400" style={{ width: `${Math.max(4, seatPct)}%` }} />
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Meta Megacoliseu: {maxSeats.toLocaleString('pt-BR')} lugares
              </div>
            </div>

            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-slate-400 flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-emerald-400" /> Bilheteria Acumulada
              </div>
              <div className="text-lg font-bold text-emerald-400 mt-1">
                ${(arena.totalTicketRevenue ?? 0).toLocaleString('pt-BR')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Eventos: {arena.hostedEventsCount ?? 0} · Sublocação: ${(arena.totalRentalIncome ?? 0).toLocaleString('pt-BR')}
              </div>
            </div>

            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-slate-400 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-cyan-400" /> Bônus Casa &amp; Acústica
              </div>
              <div className="text-lg font-bold text-cyan-300 mt-1">
                +{(arena.acousticsLevel * 0.32 + arena.stageLevel * 0.12 + (arena.capacity >= 100_000 ? 0.65 : 0.15)).toFixed(2)}%
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Palco Nv.{arena.stageLevel} · Acústica Nv.{arena.acousticsLevel}
              </div>
            </div>

            <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
              <div className="text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-rose-400" /> Custo Semanal
              </div>
              <div className="text-lg font-bold text-rose-300 mt-1">
                ${(arena.weeklyUpkeep ?? 0).toLocaleString('pt-BR')}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {arena.mode === 'owned'
                  ? 'Manutenção da obra'
                  : `Aluguel: $${(arena.rentPerSeason ?? 0).toLocaleString('pt-BR')}/temp`}
              </div>
            </div>
          </div>

          {/* 5 Upgradable Modules */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Obras e Expansões da Arena (Evolução com Dinheiro)
              </h4>
              {arena.mode === 'rented' && (
                <span className="text-xs text-amber-400">
                  Arena alugada — compre ou construa uma arena própria abaixo para expandir além de 100.000 lugares.
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {ARENA_MODULES_CATALOG.map((spec) => {
                const curLv = getArenaModuleLevel(arena, spec.key);
                const isMax = curLv >= spec.maxLevel;
                const nextCost = getModuleCostClient(spec.key, curLv);
                const canAfford = team.cash >= nextCost;
                const nextSeats = spec.key === 'seating' && !isMax ? getArenaSeatCapacity(curLv + 1) : null;

                return (
                  <div
                    key={spec.key}
                    className="bg-[#0B0E14] border border-slate-800 rounded p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">{spec.name}</span>
                        <span className="text-xs font-bold text-amber-400 tabular-nums whitespace-nowrap shrink-0">
                          Nv.{curLv}/{spec.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{spec.effectSummary}</p>
                      {nextSeats && (
                        <div className="text-[11px] text-amber-300 mt-1.5 font-semibold tabular-nums">
                          Próxima obra: {nextSeats.toLocaleString('pt-BR')} lugares
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      {isMax ? (
                        <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Nível Máximo Atingido
                        </span>
                      ) : (
                        <>
                          <span className="text-xs font-bold text-slate-200 tabular-nums">
                            ${nextCost.toLocaleString('pt-BR')}
                          </span>
                          <button
                            type="button"
                            disabled={busyKey !== null || arena.mode !== 'owned' || !canAfford}
                            onClick={() =>
                              onAction(
                                `arena_up_${spec.key}`,
                                '/api/club/arena/upgrade',
                                { moduleKey: spec.key },
                                `${spec.name} evoluído para Nv.${curLv + 1}!`
                              )
                            }
                            className={`px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                              arena.mode === 'owned' && canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {busyKey === `arena_up_${spec.key}` ? 'Expandindo...' : `Evoluir Nv.${curLv + 1}`}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-[#121722] border border-slate-800 rounded-md p-4 text-sm text-slate-300">
          Seu clube ainda joga em ginásios neutros do circuito. Escolha abaixo se deseja{' '}
          <span className="text-white font-semibold">Construir um Estádio Próprio do Zero</span>,{' '}
          <span className="text-white font-semibold">Comprar uma Arena Pronta</span> ou{' '}
          <span className="text-white font-semibold">Alugar</span> para começar a lucrar com bilheteria hoje mesmo.
        </div>
      )}

      {/* Build From Scratch */}
      <div className="bg-[#121722] border border-slate-800 rounded-md p-4">
        <div className="flex items-center gap-2 mb-3">
          <Hammer className="w-4 h-4 text-emerald-400" />
          <h4 className="text-sm font-bold text-white">Construir Estádio Próprio do Zero</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nome do Novo Estádio</label>
            <input
              type="text"
              value={buildName}
              onChange={(e) => setBuildName(e.target.value)}
              maxLength={42}
              placeholder="Ex: Imperial Esports Park"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Cidade da Construção</label>
            <select
              value={buildCityId}
              onChange={(e) => setBuildCityId(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.countryCode})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between md:justify-end gap-3">
            <div className="text-right tabular-nums">
              <div className="text-[10px] uppercase text-slate-500">Obra Inicial (2.000 lugares)</div>
              <div className="text-sm font-bold text-emerald-400">${buildCost.toLocaleString('pt-BR')}</div>
            </div>
            <button
              type="button"
              disabled={busyKey !== null || team.cash < buildCost || buildName.trim().length < 3}
              onClick={() =>
                onAction(
                  'arena_build',
                  '/api/club/arena/build',
                  { name: buildName.trim(), cityId: buildCityId },
                  `Estádio "${buildName.trim()}" inaugurado!`
                )
              }
              className={`px-4 py-2 rounded text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                team.cash >= buildCost && buildName.trim().length >= 3
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {busyKey === 'arena_build' ? 'Construindo...' : 'Construir Estádio'}
            </button>
          </div>
        </div>
      </div>

      {/* Global Arena Market (Rent or Buy) */}
      <div className="bg-[#121722] border border-slate-800 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <h4 className="text-sm font-bold text-white">Catálogo Global de Arenas &amp; Estádios</h4>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setMarketFilter('available')}
              className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                marketFilter === 'available'
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-400'
              }`}
            >
              Disponíveis p/ Compra
            </button>
            <button
              type="button"
              onClick={() => setMarketFilter('all')}
              className={`px-2.5 py-1 rounded border font-semibold cursor-pointer ${
                marketFilter === 'all'
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-400'
              }`}
            >
              Todas ({world.arenaListings?.length ?? 0})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
                <th className="py-2 pr-3">Arena</th>
                <th className="py-2 pr-3">Cidade</th>
                <th className="py-2 pr-3 text-right">Lugares</th>
                <th className="py-2 pr-3 text-right">Aluguel/Temp</th>
                <th className="py-2 pr-3 text-right">Compra</th>
                <th className="py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {listings.map((item) => {
                const cSpec = CITIES_BY_ID[item.cityId];
                const ownerTeam = item.ownerTeamId ? teamsById.get(item.ownerTeamId) : null;
                const ownedByOther = Boolean(item.ownerTeamId && item.ownerTeamId !== team.id);
                const ownedByMe = item.ownerTeamId === team.id;
                return (
                  <tr key={item.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-white">{item.name}</div>
                      <div className="text-[11px] text-slate-400">
                        Arquib. Nv.{item.seatingLevel} · Palco Nv.{item.stageLevel} · VIP Nv.{item.vipLevel}
                        {ownerTeam ? ` · Dono: [${ownerTeam.tag}]` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300 whitespace-nowrap">
                      {cSpec ? `${cSpec.name} (${cSpec.countryCode})` : item.cityId}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-bold text-amber-300 whitespace-nowrap">
                      {item.capacity.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-slate-300 whitespace-nowrap">
                      ${item.rentPerSeason.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-emerald-400 whitespace-nowrap">
                      ${item.buyPrice.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {ownedByMe ? (
                          <span className="text-emerald-400 font-semibold">Sua Arena</span>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busyKey !== null || arena?.mode === 'owned' || team.cash < item.rentPerSeason}
                              onClick={() =>
                                onAction(
                                  `rent_${item.id}`,
                                  '/api/club/arena/rent',
                                  { listingId: item.id },
                                  `Arena ${item.name} alugada com sucesso!`
                                )
                              }
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                              title={`Aluguel por temporada: $${item.rentPerSeason.toLocaleString('pt-BR')}`}
                            >
                              <KeyRound className="w-3 h-3" /> Alugar
                            </button>
                            {!ownedByOther && (
                              <button
                                type="button"
                                disabled={busyKey !== null || team.cash < item.buyPrice}
                                onClick={() =>
                                  onAction(
                                    `buy_${item.id}`,
                                    '/api/club/arena/buy',
                                    { listingId: item.id },
                                    `Estádio ${item.name} comprado definitivamente!`
                                  )
                                }
                                className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold cursor-pointer"
                              >
                                Comprar
                              </button>
                            )}
                          </>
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
    </div>
  );
};

