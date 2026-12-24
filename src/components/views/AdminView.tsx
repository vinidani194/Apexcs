import React, { useEffect, useMemo, useState } from 'react';
import {
  NewsItem,
  Player,
  PlayerRole,
  Team,
  TeamFullDetail,
  WorldSnapshot,
} from '../../types/game.ts';
import { authFetch } from '../../lib/firebase.ts';
import { TeamLogo } from '../TeamLogo.tsx';
import {
  AdminCareerCoachStorePanel,
  AdminCompaniesCitiesPanel,
  AdminCustomPlayerPanel,
  AdminWorldSuperControls,
} from './AdminSuperPanels.tsx';
import {
  ShieldCheck,
  Coins,
  Wrench,
  Trophy,
  Gavel,
  Newspaper,
  Users,
  Play,
  FastForward,
  Sparkles,
  RefreshCw,
} from 'lucide-react';

interface AdminViewProps {
  world: WorldSnapshot;
  teamsMap: Record<string, Team>;
  onRefresh: () => void;
  onOpenMatch: (matchId: string) => void;
}

const ROLES: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];

export const AdminView: React.FC<AdminViewProps> = ({
  world,
  teamsMap,
  onRefresh,
  onOpenMatch,
}) => {
  const [subTab, setSubTab] = useState<'funds' | 'roster' | 'career' | 'companies' | 'events' | 'world'>('funds');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Team selector state (prioritize human clubs first)
  const sortedTeams = useMemo(() => {
    return [...world.teams].sort((a, b) => {
      if (a.isHuman !== b.isHuman) return a.isHuman ? -1 : 1;
      return a.vrsRank - b.vrsRank;
    });
  }, [world.teams]);

  const [teamFilter, setTeamFilter] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    () => world.myTeamId ?? sortedTeams[0]?.id ?? ''
  );

  const filteredTeams = useMemo(() => {
    const q = teamFilter.trim().toLowerCase();
    if (!q) return sortedTeams;
    return sortedTeams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.tag.toLowerCase().includes(q) ||
        t.managerName.toLowerCase().includes(q)
    );
  }, [sortedTeams, teamFilter]);

  const selectedTeam = teamsMap[selectedTeamId] ?? sortedTeams[0] ?? null;

  // Funds controls
  const [fundsAmount, setFundsAmount] = useState<string>('5000000');
  const [fundsMode, setFundsMode] = useState<'add' | 'set'>('add');
  const [announceFunds, setAnnounceFunds] = useState(true);
  const [fundsNote, setFundsNote] = useState('');

  // Team attribute controls
  const [vrsInput, setVrsInput] = useState<string>('');
  const [divInput, setDivInput] = useState<string>('1');
  const [chemInput, setChemInput] = useState<string>('90');
  const [mapMasteryInput, setMapMasteryInput] = useState<string>('88');

  // Selected team detail (players)
  const [teamDetail, setTeamDetail] = useState<TeamFullDetail | null>(null);
  const [selectedFaId, setSelectedFaId] = useState<string>('');

  // Auction creator
  const [aucNick, setAucNick] = useState('');
  const [aucOvr, setAucOvr] = useState('88');
  const [aucRole, setAucRole] = useState<PlayerRole>('AWPer');
  const [aucBid, setAucBid] = useState('75000');
  const [aucDuration, setAucDuration] = useState('15');

  // Tournament spawner
  const [cupTier, setCupTier] = useState<
    'Open' | 'Contender' | 'Brawl' | 'Showdown' | 'Premier' | 'Regional' | 'Masters' | 'RMR' | 'Major'
  >('Brawl');
  const [cupStartNow, setCupStartNow] = useState(false);

  // News publisher
  const [newsCat, setNewsCat] = useState<NewsItem['category']>('TEMPORADA');
  const [newsHeadline, setNewsHeadline] = useState('');
  const [newsBody, setNewsBody] = useState('');
  const [confirmResetVrs, setConfirmResetVrs] = useState(false);

  useEffect(() => {
    if (selectedTeam) {
      setVrsInput(String(selectedTeam.vrsPoints));
      setDivInput(String(selectedTeam.division));
      setChemInput(String(selectedTeam.chemistry));
    }
  }, [selectedTeam?.id]);

  const loadSelectedTeamDetail = async (teamId: string) => {
    if (!teamId) return;
    try {
      const res = await fetch(`/api/teams/${teamId}`);
      if (res.ok) {
        const data: TeamFullDetail = await res.json();
        setTeamDetail(data);
      }
    } catch {
      // Ignore network hiccup
    }
  };

  useEffect(() => {
    if (selectedTeam?.id) {
      loadSelectedTeamDetail(selectedTeam.id);
    }
  }, [selectedTeam?.id, world.serverTime]);

  useEffect(() => {
    if (!selectedFaId && world.freeAgents.length > 0) {
      setSelectedFaId(world.freeAgents[0].id);
    }
  }, [world.freeAgents, selectedFaId]);

  const runAdmin = async (
    url: string,
    body: Record<string, unknown>,
    okMsg: string
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await authFetch(url, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha na operação administrativa.');
      setFeedback({ type: 'ok', text: okMsg });
      onRefresh();
      if (selectedTeam?.id) {
        loadSelectedTeamDetail(selectedTeam.id);
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro administrativo.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (!world.isAdmin) {
    return (
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-10 text-center max-w-xl mx-auto space-y-3">
        <ShieldCheck className="w-8 h-8 text-rose-400 mx-auto" />
        <h1 className="text-2xl font-display font-bold text-white">Acesso Restrito</h1>
        <p className="text-xs text-slate-400">
          Esta área é reservada exclusivamente à conta administradora do servidor.
        </p>
      </div>
    );
  }

  const humanTeams = world.teams.filter((t) => t.isHuman);
  const controllableMatches = [...world.liveMatches, ...world.upcomingMatches].slice(0, 18);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-amber-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            PAINEL ADMINISTRATIVO DO SERVIDOR
          </div>
          <h1 className="text-3xl font-display font-bold text-white">
            Central ADM — Fundos, Equipes, Mercado & Eventos
          </h1>
          <p className="text-xs text-slate-400">
            Envie fundos ($5M / $10M / sob medida), ajuste equipes e atletas, dispare campeonatos e controle partidas em tempo real.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 font-mono text-right text-xs">
          <div className="bg-[#0B0E14] border border-slate-800 rounded px-3.5 py-2">
            <div className="text-[10px] text-slate-500">CLUBES HUMANOS</div>
            <div className="text-base font-bold text-emerald-400 tabular-nums">
              {humanTeams.length}
            </div>
          </div>
          <div className="bg-[#0B0E14] border border-slate-800 rounded px-3.5 py-2">
            <div className="text-[10px] text-slate-500">AO VIVO</div>
            <div className="text-base font-bold text-amber-400 tabular-nums">
              {world.liveMatches.length} jogos
            </div>
          </div>
          <div className="bg-[#0B0E14] border border-slate-800 rounded px-3.5 py-2">
            <div className="text-[10px] text-slate-500">TEMPORADA</div>
            <div className="text-base font-bold text-white tabular-nums">
              T{world.seasonNumber}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation + Feedback */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#121722] border border-slate-800 rounded-md">
          {(
            [
              ['funds', 'Fundos & Equipes'],
              ['roster', 'Jogadores, Custom & 90+'],
              ['career', 'Carreira, Técnicos & Lojas'],
              ['companies', 'Empresas & Cidades'],
              ['events', 'Torneios, Partidas & Leilões'],
              ['world', 'Mundo, Meta, Showmatch & Backup'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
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
            className={`text-xs px-3.5 py-2 rounded border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Global Team Target Picker (visible on Funds & Roster tabs) */}
      {(subTab === 'funds' || subTab === 'roster') && (
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-4">
              <label className="block text-xs text-slate-400 mb-1">
                Filtrar Equipe (Nome, Tag ou Manager)
              </label>
              <input
                type="text"
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                placeholder="Ex: FNX, Fúria, nome do manager..."
                className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="lg:col-span-8">
              <label className="block text-xs text-slate-400 mb-1">
                Equipe Selecionada ({filteredTeams.length} encontradas · Clubes humanos no topo)
              </label>
              <select
                value={selectedTeam?.id ?? ''}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
              >
                {filteredTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.isHuman ? '[HUMANO] ' : '[IA] '}
                    [{t.tag}] {t.name} · Manager: {t.managerName} · Div {t.division} · #{t.vrsRank} VRS · Caixa ${t.cash.toLocaleString('pt-BR')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTeam && (
            <div className="bg-[#0B0E14] border border-slate-800 rounded p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <TeamLogo
                  tag={selectedTeam.tag}
                  primaryColor={selectedTeam.primaryColor}
                  secondaryColor={selectedTeam.secondaryColor}
                  emblemStyle={selectedTeam.emblemStyle}
                  size={44}
                />
                <div>
                  <div className="text-lg font-display font-bold text-white">
                    {selectedTeam.name} [{selectedTeam.tag}]{' '}
                    <span className="text-xs font-mono text-amber-400">
                      {selectedTeam.isHuman ? '· JOGADOR REAL' : '· IA'}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-400">
                    Manager: {selectedTeam.managerName} · Divisão {selectedTeam.division} · #{selectedTeam.vrsRank} VRS ({selectedTeam.vrsPoints} pts) · Química {selectedTeam.chemistry}%
                  </div>
                </div>
              </div>
              <div className="text-right font-mono">
                <div className="text-[10px] text-slate-500">CAIXA ATUAL DA EQUIPE</div>
                <div className="text-xl font-bold text-emerald-400 tabular-nums">
                  ${selectedTeam.cash.toLocaleString('pt-BR')}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'funds' && selectedTeam && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Send / Set Money */}
          <div className="lg:col-span-6 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
            <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
              <Coins className="w-5 h-5 text-amber-400" />
              Enviar Dinheiro para Equipe
            </h2>

            <div className="flex flex-wrap gap-2">
              {[
                { label: '+$1M', val: 1_000_000 },
                { label: '+$5M', val: 5_000_000 },
                { label: '+$10M', val: 10_000_000 },
                { label: '+$25M', val: 25_000_000 },
                { label: '+$500k', val: 500_000 },
                { label: '-$500k', val: -500_000 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setFundsMode('add');
                    setFundsAmount(String(preset.val));
                  }}
                  className="px-3 py-1.5 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-700 text-xs font-mono text-amber-400 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Modo de Operação</label>
                <select
                  value={fundsMode}
                  onChange={(e) => setFundsMode(e.target.value as 'add' | 'set')}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                >
                  <option value="add">Adicionar / Subtrair do Caixa Atual</option>
                  <option value="set">Definir Caixa Exato</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Valor (USD)</label>
                <input
                  type="number"
                  value={fundsAmount}
                  onChange={(e) => setFundsAmount(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Observação / Motivo (opcional)
              </label>
              <input
                type="text"
                value={fundsNote}
                onChange={(e) => setFundsNote(e.target.value)}
                placeholder="Ex: Pedido Diplomacia $10M confirmado"
                className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={announceFunds}
                onChange={(e) => setAnnounceFunds(e.target.checked)}
                className="accent-amber-500"
              />
              Publicar aporte financeiro no Jornal Dinâmico
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin(
                  '/api/admin/team/funds',
                  {
                    teamId: selectedTeam.id,
                    amount: Number(fundsAmount),
                    mode: fundsMode,
                    announceInNews: announceFunds,
                    note: fundsNote,
                  },
                  `Caixa de [${selectedTeam.tag}] atualizado!`
                )
              }
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded transition-colors cursor-pointer"
            >
              {fundsMode === 'add'
                ? `Enviar $${Number(fundsAmount || 0).toLocaleString('pt-BR')} para [${selectedTeam.tag}]`
                : `Definir Caixa de [${selectedTeam.tag}] em $${Number(fundsAmount || 0).toLocaleString('pt-BR')}`}
            </button>
          </div>

          {/* Full Team Editor */}
          <div className="lg:col-span-6 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
            <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
              <Wrench className="w-5 h-5 text-amber-400" />
              Ajuste Estrutural & Competitivo da Equipe
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Pontos VRS</label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={vrsInput}
                  onChange={(e) => setVrsInput(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Divisão (1–5)</label>
                <select
                  value={divInput}
                  onChange={(e) => setDivInput(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white"
                >
                  {[1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>
                      Divisão {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Química (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={chemInput}
                  onChange={(e) => setChemInput(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Map Pool (%)</label>
                <input
                  type="number"
                  min={50}
                  max={99}
                  value={mapMasteryInput}
                  onChange={(e) => setMapMasteryInput(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/team/update',
                    {
                      teamId: selectedTeam.id,
                      vrsPoints: Number(vrsInput),
                      division: Number(divInput),
                      chemistry: Number(chemInput),
                    },
                    `VRS, Divisão e Química de [${selectedTeam.tag}] atualizados!`
                  )
                }
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded whitespace-nowrap shrink-0 cursor-pointer"
              >
                Aplicar VRS / Divisão / Química
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/team/update',
                    {
                      teamId: selectedTeam.id,
                      setAllMapMastery: Number(mapMasteryInput),
                    },
                    `Todos os 7 mapas de [${selectedTeam.tag}] definidos para ${mapMasteryInput}%!`
                  )
                }
                className="px-4 py-2 bg-[#1B2332] hover:bg-[#253044] border border-slate-700 text-white font-semibold text-xs rounded whitespace-nowrap shrink-0 cursor-pointer"
              >
                Aplicar Maestria nos 7 Mapas
              </button>
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="text-xs font-mono text-slate-400">ATALHOS DE INFRAESTRUTURA & ELENCO</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/team/update',
                      { teamId: selectedTeam.id, healRoster: true },
                      `Elenco de [${selectedTeam.tag}] curado e com 100% de moral!`
                    )
                  }
                  className="py-2 px-3 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-700 text-xs text-emerald-400 font-semibold rounded cursor-pointer"
                >
                  Curar Elenco + 100% Moral
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/team/update',
                      { teamId: selectedTeam.id, maxHq: true },
                      `Todos os 5 edifícios do QG de [${selectedTeam.tag}] elevados ao Nível 5!`
                    )
                  }
                  className="py-2 px-3 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-700 text-xs text-amber-400 font-semibold rounded cursor-pointer"
                >
                  Maximizar QG (Todos Nv. 5)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/team/update',
                      { teamId: selectedTeam.id, maxStaff: true },
                      `Comissão técnica de [${selectedTeam.tag}] elevada ao Nível 3!`
                    )
                  }
                  className="py-2 px-3 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-700 text-xs text-sky-400 font-semibold rounded cursor-pointer"
                >
                  Maximizar Staff (Todos Nv. 3)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/team/update',
                      { teamId: selectedTeam.id, maxGear: true },
                      `Todo elenco de [${selectedTeam.tag}] equipado com Periféricos Tier 3!`
                    )
                  }
                  className="py-2 px-3 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-700 text-xs text-white font-semibold rounded cursor-pointer"
                >
                  Equipar Setup Tier 3 em Todos
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'roster' && selectedTeam && (
        <div className="space-y-6">
          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-400" />
                Atletas de [{selectedTeam.tag}] ({teamDetail?.players.length ?? 0}/7)
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedFaId}
                  onChange={(e) => setSelectedFaId(e.target.value)}
                  className="bg-[#0B0E14] border border-slate-800 rounded px-2.5 py-1.5 text-xs font-mono text-white max-w-xs"
                >
                  {world.freeAgents.map((fa) => (
                    <option key={fa.id} value={fa.id}>
                      {fa.nickname} ({fa.overall} OVR · {fa.role})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !selectedFaId}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/player/update',
                      { playerId: selectedFaId, assignToTeamId: selectedTeam.id },
                      `Agente Livre transferido para [${selectedTeam.tag}]!`
                    )
                  }
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Transferir Agente Livre p/ Clube
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0F141D] text-[11px] font-mono text-slate-400">
                    <th className="py-2.5 px-4">Jogador</th>
                    <th className="py-2.5 px-3">Função</th>
                    <th className="py-2.5 px-3 text-right">OVR</th>
                    <th className="py-2.5 px-3 text-right">Mira / Refl / Noção</th>
                    <th className="py-2.5 px-3 text-right">Fadiga / Moral</th>
                    <th className="py-2.5 px-4 text-right">Ações ADM</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs font-mono">
                  {(teamDetail?.players ?? []).map((p: Player) => (
                    <tr key={p.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-sans">
                        <div className="font-semibold text-white">
                          {p.nickname}{' '}
                          <span className="text-[11px] font-mono text-amber-400">
                            {p.isStarter ? '· TITULAR' : '· RESERVA'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.realName} · {p.age} anos
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-300">{p.role}</td>
                      <td className="py-3 px-3 text-right font-bold text-amber-400 tabular-nums">
                        {p.overall}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-300 tabular-nums">
                        {p.attributes.aim} / {p.attributes.reflex} / {p.attributes.gameSense}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-300 tabular-nums">
                        {p.fatigue}% / {p.morale}%
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAdmin(
                                '/api/admin/player/update',
                                { playerId: p.id, boostAllBy: 3 },
                                `${p.nickname} recebeu +3 em todos os atributos!`
                              )
                            }
                            className="px-2 py-1 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 border border-slate-700 rounded text-[11px] text-white cursor-pointer"
                          >
                            +3 Atr
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAdmin(
                                '/api/admin/player/update',
                                { playerId: p.id, heal: true },
                                `${p.nickname} totalmente recuperado!`
                              )
                            }
                            className="px-2 py-1 bg-[#1B2332] hover:bg-emerald-600 border border-slate-700 rounded text-[11px] text-emerald-300 hover:text-white cursor-pointer"
                          >
                            Curar
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAdmin(
                                '/api/admin/player/update',
                                { playerId: p.id, assignToTeamId: null },
                                `${p.nickname} movido para Agentes Livres.`
                              )
                            }
                            className="px-2 py-1 bg-rose-950/60 hover:bg-rose-800 border border-rose-800/70 rounded text-[11px] text-rose-200 cursor-pointer"
                          >
                            Liberar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <AdminCustomPlayerPanel
            world={world}
            sortedTeams={sortedTeams}
            selectedTeam={selectedTeam}
            selectedTeamPlayers={teamDetail?.players ?? []}
            busy={busy}
            runAdmin={runAdmin}
            onRefresh={onRefresh}
            setFeedback={setFeedback}
          />
        </div>
      )}

      {subTab === 'career' && (
        <AdminCareerCoachStorePanel
          world={world}
          sortedTeams={sortedTeams}
          selectedTeam={selectedTeam}
          busy={busy}
          runAdmin={runAdmin}
          onRefresh={onRefresh}
          setFeedback={setFeedback}
        />
      )}

      {subTab === 'companies' && (
        <AdminCompaniesCitiesPanel
          world={world}
          sortedTeams={sortedTeams}
          selectedTeam={selectedTeam}
          busy={busy}
          runAdmin={runAdmin}
          onRefresh={onRefresh}
          setFeedback={setFeedback}
        />
      )}

      {subTab === 'events' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Spawn Tournament */}
            <div className="lg:col-span-6 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
              <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                Abrir Campeonato / Regional / RMR / Major Agora
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Formato / Tier</label>
                  <select
                    value={cupTier}
                    onChange={(e) => setCupTier(e.target.value as typeof cupTier)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    <option value="Open">Open (Div 5 · Suíça 8 clubes 2V/2D + Top 4 MD3)</option>
                    <option value="Contender">Contender (Div 4 · Suíça 8 clubes 2V/2D + Top 4 MD3)</option>
                    <option value="Brawl">Brawl (Div 3 · Suíça 8 clubes 2V/2D + Top 4 MD3)</option>
                    <option value="Showdown">Showdown (Div 2 · Suíça 8 clubes 2V/2D + Top 4 MD3)</option>
                    <option value="Premier">Premier (Div 1 · Suíça 8 clubes 2V/2D + Top 4 MD3)</option>
                    <option value="Regional">Copas Regionais (AM / EU / APAC · 3 torneios simultâneos)</option>
                    <option value="Masters">Masters Elite (Top 16 VRS · Suíça 3V/3D + Playoffs)</option>
                    <option value="RMR">Major RMR Play-In (Suíça 8 clubes 2V/2D · 4 vagas)</option>
                    <option value="Major">Major Championship (16 clubes · Suíça + Playoffs LAN)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs text-slate-300 pb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cupStartNow}
                      onChange={(e) => setCupStartNow(e.target.checked)}
                      className="accent-amber-500"
                    />
                    Iniciar imediatamente (sem janela de inscrição)
                  </label>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/tournament/spawn',
                    { tier: cupTier, startNow: cupStartNow },
                    `Torneio ${cupTier} criado com sucesso!`
                  )
                }
                className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded transition-colors cursor-pointer"
              >
                Criar Torneio {cupTier}
              </button>
            </div>

            {/* Create Special Auction */}
            <div className="lg:col-span-6 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
              <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                <Gavel className="w-5 h-5 text-amber-400" />
                Criar Leilão de Jogador Estrela
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nickname (opcional)</label>
                  <input
                    type="text"
                    value={aucNick}
                    onChange={(e) => setAucNick(e.target.value)}
                    placeholder="Ex: ColdPrime"
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Função</label>
                  <select
                    value={aucRole}
                    onChange={(e) => setAucRole(e.target.value as PlayerRole)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">OVR (65–96)</label>
                  <input
                    type="number"
                    min={65}
                    max={96}
                    value={aucOvr}
                    onChange={(e) => setAucOvr(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Lance Inicial ($)</label>
                  <input
                    type="number"
                    min={5000}
                    value={aucBid}
                    onChange={(e) => setAucBid(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Duração (min)</label>
                  <input
                    type="number"
                    min={2}
                    max={120}
                    value={aucDuration}
                    onChange={(e) => setAucDuration(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs font-mono text-white tabular-nums"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/auction/create',
                    {
                      nickname: aucNick,
                      role: aucRole,
                      baseOvr: Number(aucOvr),
                      startBid: Number(aucBid),
                      durationMinutes: Number(aucDuration),
                    },
                    'Leilão especial publicado no Mercado!'
                  )
                }
                className="w-full py-2.5 px-4 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 border border-slate-700 text-white font-semibold text-xs rounded transition-colors cursor-pointer"
              >
                Publicar Leilão Ao Vivo
              </button>
            </div>
          </div>

          {/* Live / Scheduled Matches Controller */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-xl font-display font-bold text-white">
                Controle Direto de Partidas (Ao Vivo & Próximas)
              </h2>
              <span className="text-xs font-mono text-slate-400">
                Iniciar agora, avançar round ou finalizar partida
              </span>
            </div>
            <div className="divide-y divide-slate-800/70">
              {controllableMatches.map((m) => {
                const tA = teamsMap[m.teamAId];
                const tB = teamsMap[m.teamBId];
                const activeMap = m.maps[m.currentMapIndex] ?? m.maps[0];
                return (
                  <div
                    key={m.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenMatch(m.id)}
                      className="text-left hover:text-amber-400 transition-colors cursor-pointer"
                    >
                      <div className="font-mono text-[11px] text-slate-400">
                        {m.status === 'live' ? 'AO VIVO' : 'AGENDADA'} · {m.tournamentName} · {m.stageLabel}
                      </div>
                      <div className="font-semibold text-white">
                        {tA?.tag ?? m.teamAId} vs {tB?.tag ?? m.teamBId}{' '}
                        <span className="font-mono text-amber-400 tabular-nums ml-2">
                          {activeMap?.scoreA ?? 0}:{activeMap?.scoreB ?? 0} ({activeMap?.mapName})
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-2">
                      {m.status === 'scheduled' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAdmin(
                              '/api/admin/match/control',
                              { matchId: m.id, action: 'start_now' },
                              'Partida iniciada ao vivo!'
                            )
                          }
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          Iniciar
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAdmin(
                            '/api/admin/match/control',
                            { matchId: m.id, action: 'advance_round' },
                            'Round processado!'
                          )
                        }
                        className="px-2.5 py-1.5 bg-[#1B2332] hover:bg-[#253044] border border-slate-700 text-white rounded whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        +1 Round
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAdmin(
                            '/api/admin/match/control',
                            { matchId: m.id, action: 'finish_now' },
                            'Partida concluída!'
                          )
                        }
                        className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FastForward className="w-3 h-3" />
                        Finalizar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'world' && (
        <div className="space-y-6">
          <AdminWorldSuperControls
            world={world}
            sortedTeams={sortedTeams}
            selectedTeam={selectedTeam}
            busy={busy}
            runAdmin={runAdmin}
            onRefresh={onRefresh}
            setFeedback={setFeedback}
          />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Global World Actions */}
            <div className="lg:col-span-5 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
              <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                Ações Globais do Universo 24/7
              </h2>
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/world/action',
                      { action: 'spawn_free_agents' },
                      '8 novos Agentes Livres (74–88 OVR) adicionados!'
                    )
                  }
                  className="w-full py-2.5 px-4 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-700 text-left text-xs text-white font-semibold rounded flex items-center justify-between cursor-pointer"
                >
                  <span>Gerar Nova Safra de 8 Agentes Livres</span>
                  <span className="font-mono text-amber-400">74–88 OVR</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/world/action',
                      { action: 'heal_all_world' },
                      'Todos os atletas do servidor foram curados!'
                    )
                  }
                  className="w-full py-2.5 px-4 bg-[#0B0E14] hover:bg-[#1B2332] border border-slate-700 text-left text-xs text-emerald-400 font-semibold rounded flex items-center justify-between cursor-pointer"
                >
                  <span>Curar Lesões & Zerar Fadiga em Todo Servidor</span>
                  <span className="font-mono">80 clubes</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAdmin(
                      '/api/admin/world/action',
                      { action: 'trigger_season_rollover' },
                      'Virada de temporada concluída! Hall da Fama atualizado.'
                    )
                  }
                  className="w-full py-2.5 px-4 bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800/70 text-left text-xs text-rose-200 font-semibold rounded flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5" />
                    Forçar Encerramento & Virada de Temporada
                  </span>
                  <span className="font-mono">T{world.seasonNumber} → T{world.seasonNumber + 1}</span>
                </button>

                {!confirmResetVrs ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmResetVrs(true)}
                    className="w-full py-2.5 px-4 bg-[#0B0E14] hover:bg-amber-950/40 border border-amber-500/40 text-left text-xs text-amber-300 font-semibold rounded flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5" />
                      Zerar Ranking Mundial VRS
                    </span>
                    <span className="font-mono text-amber-400">80 clubes → 0 pts</span>
                  </button>
                ) : (
                  <div className="bg-amber-950/30 border border-amber-500/50 rounded p-3 space-y-2.5">
                    <div className="text-xs text-amber-200 leading-relaxed">
                      Confirmar reset do Ranking Mundial VRS? Todos os 80 clubes serão zerados para{' '}
                      <span className="font-mono font-bold text-white">0 pts</span>.
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          await runAdmin(
                            '/api/admin/world/action',
                            { action: 'reset_vrs_ranking' },
                            'Ranking Mundial VRS zerado! Todos os 80 clubes agora têm 0 pts.'
                          );
                          setConfirmResetVrs(false);
                        }}
                        className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded whitespace-nowrap cursor-pointer"
                      >
                        Confirmar Reset VRS
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmResetVrs(false)}
                        className="py-2 px-3 bg-[#0B0E14] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs rounded whitespace-nowrap cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Publish Official News */}
            <div className="lg:col-span-7 bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-4">
              <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
                <Newspaper className="w-5 h-5 text-amber-400" />
                Publicar Comunicado no Jornal Dinâmico
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Categoria</label>
                  <select
                    value={newsCat}
                    onChange={(e) => setNewsCat(e.target.value as NewsItem['category'])}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  >
                    <option value="TEMPORADA">TEMPORADA</option>
                    <option value="MERCADO">MERCADO</option>
                    <option value="MAJOR">MAJOR</option>
                    <option value="RANKING">RANKING</option>
                    <option value="ZEBRA">ZEBRA</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Manchete</label>
                  <input
                    type="text"
                    value={newsHeadline}
                    onChange={(e) => setNewsHeadline(e.target.value)}
                    placeholder="Ex: Janela de investimentos aberta para a Temporada!"
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Corpo da Notícia</label>
                <textarea
                  rows={3}
                  value={newsBody}
                  onChange={(e) => setNewsBody(e.target.value)}
                  placeholder="Descreva o anúncio oficial para todos os managers acompanharem na página inicial..."
                  className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-xs text-white"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  runAdmin(
                    '/api/admin/world/action',
                    {
                      action: 'publish_news',
                      payload: { category: newsCat, headline: newsHeadline, body: newsBody },
                    },
                    'Comunicado publicado no Jornal Dinâmico!'
                  );
                  setNewsHeadline('');
                  setNewsBody('');
                }}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded cursor-pointer"
              >
                Publicar Comunicado Oficial
              </button>
            </div>
          </div>

          {/* Audit Log */}
          <div className="bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-xl font-display font-bold text-white">
                Histórico de Ações ADM
              </h2>
              <span className="text-xs font-mono text-slate-400">
                Últimas {world.adminLogs?.length ?? 0} ações registradas
              </span>
            </div>
            {(world.adminLogs ?? []).length === 0 ? (
              <div className="p-6 text-xs text-slate-400 text-center">
                Nenhuma ação administrativa registrada ainda nesta temporada.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/70 text-xs font-mono">
                {(world.adminLogs ?? []).map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-amber-400 font-semibold">{log.action}</span>
                      <span className="text-slate-300 ml-2">· {log.details}</span>
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      {log.adminEmail} · {new Date(log.timestamp).toLocaleTimeString('pt-BR')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
