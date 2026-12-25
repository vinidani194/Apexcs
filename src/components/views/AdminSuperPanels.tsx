import React, { useEffect, useRef, useState } from 'react';
import {
  COACH_SPECIALTY_META,
  COMPANY_PRESIDENT_STYLE_META,
  CSMap,
  CoachSpecialty,
  CompanyPresidentStyle,
  DAILY_WEAPON_META_CATALOG,
  DailyWeaponMetaId,
  GlobalCircuitEventId,
  MANAGER_STYLE_META,
  ManagerStyleBonus,
  OFFICIAL_MAPS,
  PLAYER_PERKS_CATALOG,
  Player,
  PlayerPerkId,
  PlayerPersonality,
  PlayerRole,
  Team,
  WorldSnapshot,
} from '../../types/game';
import { GLOBAL_CITIES, getCityById } from '../../lib/cities';
import { authFetch } from '../../lib/firebase';
import {
  AlertTriangle,
  Award,
  Building2,
  Dices,
  Download,
  Flame,
  Gauge,
  Globe2,
  Lock,
  Play,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Swords,
  Unlock,
  Upload,
  UserPlus,
  Wrench,
} from 'lucide-react';

const ROLES: PlayerRole[] = ['IGL', 'AWPer', 'Entry', 'Rifler', 'Lurker'];
const PERSONALITIES: PlayerPersonality[] = [
  'Profissional',
  'Competitivo',
  'Frio',
  'Carismático',
  'Instável',
  'Veterano',
];
const PERKS_LIST = Object.values(PLAYER_PERKS_CATALOG);
const MANAGER_STYLES = Object.keys(MANAGER_STYLE_META) as ManagerStyleBonus[];
const COACH_SPECIALTIES = Object.keys(COACH_SPECIALTY_META) as CoachSpecialty[];
const PRESIDENT_STYLES = Object.keys(COMPANY_PRESIDENT_STYLE_META) as CompanyPresidentStyle[];
const GLOBAL_EVENTS: { id: GlobalCircuitEventId; label: string }[] = [
  { id: 'patch_awp_buff', label: 'Patch AWP Buff' },
  { id: 'patch_rifle_entry_meta', label: 'Patch Rifles & Entry' },
  { id: 'patch_force_buy_meta', label: 'Patch Eco & Force-Buy' },
  { id: 'event_viewership_boom', label: 'Boom de Audiência & Mídia' },
  { id: 'event_academy_week', label: 'Semana de Base & Promessas' },
  { id: 'event_hardware_expo', label: 'Expo Hardware (-15% Gear)' },
];

const MAX_BUYOUT_USD = 1_000_000_000;

function formatBuyoutShort(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return 'Automática';
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) {
    const m = val / 1_000_000;
    return `$${Number.isInteger(m) ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (val >= 1_000) return `$${Math.round(val / 1_000)}k`;
  return `$${Math.round(val)}`;
}

const BuyoutSliderControl: React.FC<{
  label: string;
  value: string;
  onChange: (next: string) => void;
  hint?: string;
}> = ({ label, value, onChange, hint }) => {
  const numeric = Math.max(0, Math.min(MAX_BUYOUT_USD, Math.round(Number(value) || 0)));
  const presets: { label: string; amount: number }[] = [
    { label: 'Auto', amount: 0 },
    { label: '$500M', amount: 500_000_000 },
    { label: '$650M', amount: 650_000_000 },
    { label: '$800M', amount: 800_000_000 },
    { label: '$1B', amount: 1_000_000_000 },
  ];

  return (
    <div className="bg-[#0B0E14] border border-slate-800 rounded-md p-3 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300 font-semibold">{label}</span>
        <span className="font-mono font-bold text-amber-300 tabular-nums">
          {numeric > 0
            ? `${formatBuyoutShort(numeric)} ($${numeric.toLocaleString('pt-BR')})`
            : 'Automática (padrão do OVR)'}
        </span>
      </div>
      <div className="space-y-1">
        <input
          type="range"
          min={0}
          max={MAX_BUYOUT_USD}
          step={5_000_000}
          value={numeric}
          onChange={(e) => onChange(e.target.value)}
          className="w-full accent-amber-400 cursor-pointer"
        />
        <div className="flex justify-between text-[10px] font-mono text-slate-500">
          <span>Auto</span>
          <span>$250M</span>
          <span>$500M</span>
          <span>$750M</span>
          <span>$1B</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          min={0}
          max={MAX_BUYOUT_USD}
          step={1_000_000}
          value={value}
          onChange={(e) => {
            const raw = e.target.value;
            if (raw === '') {
              onChange('');
              return;
            }
            const parsed = Math.max(0, Math.min(MAX_BUYOUT_USD, Math.round(Number(raw) || 0)));
            onChange(String(parsed));
          }}
          placeholder="0 = Automática (até 1.000.000.000)"
          className="flex-1 min-w-[170px] bg-[#121722] border border-slate-700 rounded px-2.5 py-1 text-white font-mono tabular-nums"
        />
        <div className="flex flex-wrap gap-1">
          {presets.map((p) => {
            const active = numeric === p.amount;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => onChange(String(p.amount))}
                className={`px-2 py-1 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                    : 'bg-[#121722] border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>
      <p className="text-[11px] text-slate-400">
        {hint ??
          'Define apenas a multa rescisória (até $1B) — não altera preço de mercado, lance inicial nem salário.'}
      </p>
    </div>
  );
};

interface CommonProps {
  world: WorldSnapshot;
  sortedTeams: Team[];
  selectedTeam: Team | null;
  busy: boolean;
  runAdmin: (url: string, body: Record<string, unknown>, okMsg: string) => Promise<void>;
  onRefresh: () => void;
  setFeedback: (fb: { type: 'ok' | 'err'; text: string } | null) => void;
}

export const AdminCustomPlayerPanel: React.FC<
  CommonProps & { selectedTeamPlayers: Player[] }
> = ({ sortedTeams, selectedTeam, selectedTeamPlayers, busy, runAdmin, setFeedback }) => {
  const [pack90Buyout, setPack90Buyout] = useState('550000000');

  const [nickname, setNickname] = useState('');
  const [realName, setRealName] = useState('');
  const [nationality, setNationality] = useState('BR');
  const [role, setRole] = useState<PlayerRole>('AWPer');
  const [age, setAge] = useState('19');
  const [potential, setPotential] = useState('5');
  const [aim, setAim] = useState('92');
  const [reflex, setReflex] = useState('91');
  const [gameSense, setGameSense] = useState('88');
  const [utility, setUtility] = useState('86');
  const [clutch, setClutch] = useState('90');
  const [personality, setPersonality] = useState<PlayerPersonality>('Frio');
  const [perks, setPerks] = useState<PlayerPerkId[]>(['clutch_minister', 'lan_monster']);
  const [destination, setDestination] = useState<'free_agent' | 'team' | 'auction'>('auction');
  const [destTeamId, setDestTeamId] = useState(selectedTeam?.id ?? sortedTeams[0]?.id ?? '');
  const [startBid, setStartBid] = useState('150000');
  const [durationMin, setDurationMin] = useState('15');
  const [customBuyout, setCustomBuyout] = useState('550000000');
  const [rolling, setRolling] = useState(false);

  // Existing player perks/contract quick editor
  const [editPlayerId, setEditPlayerId] = useState('');
  const [editPerks, setEditPerks] = useState<PlayerPerkId[]>([]);
  const [editPersonality, setEditPersonality] = useState<PlayerPersonality>('Profissional');
  const [editContract, setEditContract] = useState('2');
  const [editBuyout, setEditBuyout] = useState('0');
  const [editPreTeamId, setEditPreTeamId] = useState('');
  const lastSyncedPlayerIdRef = useRef<string>('');

  useEffect(() => {
    if (selectedTeamPlayers.length === 0) return;
    const target =
      selectedTeamPlayers.find((p) => p.id === editPlayerId) ?? selectedTeamPlayers[0];
    if (!target) return;
    if (target.id !== editPlayerId) {
      setEditPlayerId(target.id);
    }
    if (lastSyncedPlayerIdRef.current !== target.id) {
      lastSyncedPlayerIdRef.current = target.id;
      setEditPerks(target.perks ?? []);
      setEditPersonality(target.personality ?? 'Profissional');
      setEditContract(String(target.contractSeasonsLeft ?? 2));
      setEditBuyout(String(target.buyoutClause ?? 0));
    }
  }, [selectedTeam?.id, editPlayerId, selectedTeamPlayers]);

  const handleRollIdentity = async () => {
    setRolling(true);
    try {
      const res = await authFetch(
        `/api/admin/player/random-identity?nationality=${encodeURIComponent(nationality)}`
      );
      const data = await res.json();
      if (res.ok) {
        setNickname(data.nickname || '');
        setRealName(data.realName || '');
        if (data.nationality) setNationality(data.nationality);
      }
    } catch {
      setFeedback({ type: 'err', text: 'Não foi possível gerar identidade aleatória.' });
    } finally {
      setRolling(false);
    }
  };

  const togglePerk = (key: PlayerPerkId, list: PlayerPerkId[], setter: (v: PlayerPerkId[]) => void) => {
    if (list.includes(key)) {
      setter(list.filter((k) => k !== key));
    } else if (list.length < 4) {
      setter([...list, key]);
    }
  };

  const pack90BuyoutNum = Math.max(0, Math.min(MAX_BUYOUT_USD, Math.round(Number(pack90Buyout) || 0)));
  const customBuyoutNum = Math.max(0, Math.min(MAX_BUYOUT_USD, Math.round(Number(customBuyout) || 0)));

  return (
    <div className="space-y-4">
      {/* 1-Click Pack 90+ Banner */}
      <div className="bg-[#121722] border border-amber-500/30 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Pacote Instantâneo: Soltar Leilão 90+ (5 Posições)
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Gera automaticamente 5 superestrelas aleatórias 90–94 OVR (1 IGL, 1 AWPer, 1 Entry, 1 Rifler e 1 Lurker) e lança direto no Leilão do Mercado.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/auction/spawn-pack90',
                {
                  buyoutClause: pack90BuyoutNum > 0 ? pack90BuyoutNum : undefined,
                },
                pack90BuyoutNum > 0
                  ? `5 superestrelas 90+ OVR lançadas no leilão com multa de ${formatBuyoutShort(pack90BuyoutNum)}!`
                  : '5 superestrelas 90+ OVR (1 de cada posição) lançadas no leilão!'
              )
            }
            className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Soltar Leilão 90+ (5 Posições)
          </button>
        </div>

        <BuyoutSliderControl
          label="Multa Rescisória do Pacote 90+ (aplicada aos 5 atletas)"
          value={pack90Buyout}
          onChange={setPack90Buyout}
          hint="Escolhe a multa rescisória (até $1B) dos 5 jogadores enviados para o leilão sem alterar preço de mercado nem lance inicial."
        />
      </div>

      {/* Custom Player Creator from Scratch */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-emerald-400" />
              Criar Jogador Customizado do Zero + Editor de Perks
            </h3>
            <p className="text-xs text-slate-400">
              Escolha cada detalhe ou clique no dado para sortear Nick e Nome Real aleatórios automaticamente.
            </p>
          </div>
          <button
            type="button"
            disabled={rolling}
            onClick={handleRollIdentity}
            className="px-3 py-1.5 rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Dices className="w-4 h-4" />
            {rolling ? 'Sorteando...' : 'Gerar Nome & Nick Aleatório'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="lg:col-span-2">
            <label className="block text-slate-400 mb-1">Nickname (deixe vazio p/ aleatório)</label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ex: ZywOoBR / Fall3nKing"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-slate-400 mb-1">Nome Real</label>
            <input
              type="text"
              value={realName}
              onChange={(e) => setRealName(e.target.value)}
              placeholder="Ex: Lucas Oliveira"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">País (ISO)</label>
            <input
              type="text"
              value={nationality}
              onChange={(e) => setNationality(e.target.value.toUpperCase().slice(0, 2))}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Função</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as PlayerRole)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs font-mono">
          {[
            ['Idade', age, setAge],
            ['Potencial (1-5)', potential, setPotential],
            ['AIM', aim, setAim],
            ['REFLEX', reflex, setReflex],
            ['GAMESENSE', gameSense, setGameSense],
            ['UTILITY', utility, setUtility],
            ['CLUTCH', clutch, setClutch],
          ].map(([label, val, setter]) => (
            <div key={label as string}>
              <label className="block text-slate-400 mb-1 font-sans">{label as string}</label>
              <input
                type="number"
                value={val as string}
                onChange={(e) => (setter as React.Dispatch<React.SetStateAction<string>>)(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white tabular-nums"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-slate-400 mb-1.5">Perks Especiais (até 4)</label>
            <div className="flex flex-wrap gap-1.5">
              {PERKS_LIST.map((pk) => {
                const active = perks.includes(pk.id);
                return (
                  <button
                    key={pk.id}
                    type="button"
                    onClick={() => togglePerk(pk.id, perks, setPerks)}
                    className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#0B0E14] border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {pk.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Personalidade</label>
              <select
                value={personality}
                onChange={(e) => setPersonality(e.target.value as PlayerPersonality)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
              >
                {PERSONALITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Destino</label>
              <select
                value={destination}
                onChange={(e) => setDestination(e.target.value as 'free_agent' | 'team' | 'auction')}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
              >
                <option value="auction">Enviar p/ Leilão</option>
                <option value="team">Inserir direto no Clube</option>
                <option value="free_agent">Agente Livre (Mercado)</option>
              </select>
            </div>
            {destination === 'team' && (
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Clube Destino</label>
                <select
                  value={destTeamId}
                  onChange={(e) => setDestTeamId(e.target.value)}
                  className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
                >
                  {sortedTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.tag}] {t.name} {t.isHuman ? '(Humano)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {destination === 'auction' && (
              <>
                <div>
                  <label className="block text-slate-400 mb-1">Lance Inicial ($)</label>
                  <input
                    type="number"
                    value={startBid}
                    onChange={(e) => setStartBid(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Duração (min)</label>
                  <input
                    type="number"
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        <BuyoutSliderControl
          label="Multa Rescisória do Jogador (até $1B)"
          value={customBuyout}
          onChange={setCustomBuyout}
        />

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            runAdmin(
              '/api/admin/player/create',
              {
                nickname: nickname.trim() || undefined,
                realName: realName.trim() || undefined,
                nationality,
                role,
                age: Number(age),
                potential: Number(potential),
                attributes: {
                  aim: Number(aim),
                  reflex: Number(reflex),
                  gameSense: Number(gameSense),
                  utility: Number(utility),
                  clutch: Number(clutch),
                },
                perks,
                personality,
                destination,
                teamId: destination === 'team' ? destTeamId : undefined,
                auctionStartBid: Number(startBid),
                auctionDurationMinutes: Number(durationMin),
                buyoutClause: customBuyoutNum > 0 ? customBuyoutNum : undefined,
              },
              'Jogador customizado criado com sucesso!'
            )
          }
          className="px-4 py-2 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer"
        >
          Criar Jogador Customizado
        </button>
      </div>

      {/* Existing Player Perks & Pre-Contract Editor */}
      {selectedTeam && selectedTeamPlayers.length > 0 && (
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-white">
            Editor Avançado de Perks, Contrato &amp; Multa Rescisória — [{selectedTeam.tag}]
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Atleta do Clube</label>
              <select
                value={editPlayerId || selectedTeamPlayers[0]?.id}
                onChange={(e) => {
                  const pid = e.target.value;
                  setEditPlayerId(pid);
                  const found = selectedTeamPlayers.find((p) => p.id === pid);
                  if (found) {
                    setEditPerks(found.perks ?? []);
                    setEditPersonality(found.personality ?? 'Profissional');
                    setEditContract(String(found.contractSeasonsLeft ?? 2));
                    setEditBuyout(String(found.buyoutClause ?? 0));
                  }
                }}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
              >
                {selectedTeamPlayers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nickname} ({p.overall} OVR · {p.role})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Personalidade</label>
              <select
                value={editPersonality}
                onChange={(e) => setEditPersonality(e.target.value as PlayerPersonality)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
              >
                {PERSONALITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Temporadas Contrato (1-6)</label>
              <input
                type="number"
                value={editContract}
                onChange={(e) => setEditContract(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
              />
            </div>
          </div>

          <BuyoutSliderControl
            label="Multa Rescisória do Atleta Existente (até $1B)"
            value={editBuyout}
            onChange={setEditBuyout}
            hint="Use 0 (Auto) para voltar ao cálculo automático ou escolha até $1B. O preço de mercado do jogador permanece inalterado."
          />

          <div className="flex flex-wrap gap-1.5">
            {PERKS_LIST.map((pk) => {
              const active = editPerks.includes(pk.id);
              return (
                <button
                  key={pk.id}
                  type="button"
                  onClick={() => togglePerk(pk.id, editPerks, setEditPerks)}
                  className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-400'
                  }`}
                >
                  {pk.name}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin(
                  '/api/admin/player/update',
                  {
                    playerId: editPlayerId || selectedTeamPlayers[0]?.id,
                    perks: editPerks,
                    personality: editPersonality,
                    contractSeasonsLeft: Number(editContract),
                    buyoutClause: editBuyout !== '' ? Number(editBuyout) : undefined,
                  },
                  'Perks, contrato e multa rescisória do jogador atualizados!'
                )
              }
              className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
            >
              Salvar Perks &amp; Contrato
            </button>
            <select
              value={editPreTeamId}
              onChange={(e) => setEditPreTeamId(e.target.value)}
              className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              <option value="">Forçar Pré-Contrato para clube...</option>
              {sortedTeams
                .filter((t) => t.id !== selectedTeam.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.tag}] {t.name}
                  </option>
                ))}
            </select>
            {editPreTeamId && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/player/update',
                    {
                      playerId: editPlayerId || selectedTeamPlayers[0]?.id,
                      forcePreContractTeamId: editPreTeamId,
                    },
                    'Pré-contrato forçado aplicado!'
                  )
                }
                className="px-3 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
              >
                Aplicar Pré-Contrato
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin(
                  '/api/admin/player/update',
                  {
                    playerId: editPlayerId || selectedTeamPlayers[0]?.id,
                    clearPreContract: true,
                  },
                  'Pré-contrato cancelado!'
                )
              }
              className="px-3 py-1.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold cursor-pointer"
            >
              Cancelar Pré-Contrato
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminCareerCoachStorePanel: React.FC<CommonProps> = ({
  world,
  sortedTeams,
  selectedTeam,
  busy,
  runAdmin,
}) => {
  const [mgrLevel, setMgrLevel] = useState('15');
  const [mgrRep, setMgrRep] = useState('85');
  const [mgrXp, setMgrXp] = useState('1500');
  const [mgrStyle, setMgrStyle] = useState<ManagerStyleBonus>('Tático');
  const [offerFromId, setOfferFromId] = useState('');

  const [coachName, setCoachName] = useState('');
  const [coachNat, setCoachNat] = useState('BR');
  const [coachRating, setCoachRating] = useState('92');
  const [coachSpec, setCoachSpec] = useState<CoachSpecialty>('Tático');
  const [existingCoachId, setExistingCoachId] = useState(world.coaches?.[0]?.id ?? '');

  // Moderation & Club Super Boost
  const [fanbaseInput, setFanbaseInput] = useState('250000');
  const [renameName, setRenameName] = useState('');
  const [renameTag, setRenameTag] = useState('');
  const [renameMgr, setRenameMgr] = useState('');

  if (!selectedTeam) return null;

  return (
    <div className="space-y-4">
      {/* Manager Career Editor */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3 text-xs">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Award className="w-4 h-4 text-sky-400" />
          Editor de Carreira de Manager — [{selectedTeam.tag}] {selectedTeam.managerName}
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Nível (1–50)</label>
            <input
              type="number"
              value={mgrLevel}
              onChange={(e) => setMgrLevel(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Reputação (1–100)</label>
            <input
              type="number"
              value={mgrRep}
              onChange={(e) => setMgrRep(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Adicionar XP</label>
            <input
              type="number"
              value={mgrXp}
              onChange={(e) => setMgrXp(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-slate-400 mb-1">Estilo de Manager</label>
            <select
              value={mgrStyle}
              onChange={(e) => setMgrStyle(e.target.value as ManagerStyleBonus)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              {MANAGER_STYLES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/manager/update',
                {
                  teamId: selectedTeam.id,
                  level: Number(mgrLevel),
                  reputation: Number(mgrRep),
                  xpAdd: Number(mgrXp),
                  styleBonus: mgrStyle,
                },
                `Carreira de ${selectedTeam.managerName} atualizada!`
              )
            }
            className="px-3.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold cursor-pointer"
          >
            Atualizar Carreira
          </button>
          <select
            value={offerFromId}
            onChange={(e) => setOfferFromId(e.target.value)}
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          >
            <option value="">Enviar proposta de emprego de...</option>
            {sortedTeams
              .filter((t) => t.id !== selectedTeam.id && !t.isHuman)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.tag}] {t.name} (Div {t.division})
                </option>
              ))}
          </select>
          {offerFromId && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin(
                  '/api/admin/manager/update',
                  { teamId: selectedTeam.id, sendOfferFromTeamId: offerFromId },
                  'Proposta oficial de emprego enviada ao manager!'
                )
              }
              className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
            >
              Forçar Proposta de Clube
            </button>
          )}
        </div>
      </div>

      {/* Head Coach Creator & Assigner */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3 text-xs">
        <h3 className="text-base font-bold text-white">
          Mercado de Técnicos (Head Coach) — Criar ou Atribuir para [{selectedTeam.tag}]
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            value={coachName}
            onChange={(e) => setCoachName(e.target.value)}
            placeholder="Nome do Técnico (vazio = aleatório)"
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          />
          <input
            type="text"
            value={coachNat}
            onChange={(e) => setCoachNat(e.target.value.toUpperCase().slice(0, 2))}
            placeholder="País (BR/DK/SE)"
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
          />
          <input
            type="number"
            value={coachRating}
            onChange={(e) => setCoachRating(e.target.value)}
            placeholder="Rating (60-99)"
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
          />
          <select
            value={coachSpec}
            onChange={(e) => setCoachSpec(e.target.value as CoachSpecialty)}
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          >
            {COACH_SPECIALTIES.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/coach/manage',
                {
                  action: 'create_and_assign',
                  teamId: selectedTeam.id,
                  name: coachName || undefined,
                  nationality: coachNat,
                  rating: Number(coachRating),
                  specialty: coachSpec,
                },
                `Novo técnico criado e contratado para [${selectedTeam.tag}]!`
              )
            }
            className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
          >
            Criar &amp; Atribuir ao Clube
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/coach/manage',
                {
                  action: 'create_and_assign',
                  name: coachName || undefined,
                  nationality: coachNat,
                  rating: Number(coachRating),
                  specialty: coachSpec,
                },
                'Novo técnico elite adicionado livre no mercado!'
              )
            }
            className="px-3.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-white font-semibold cursor-pointer"
          >
            Criar Técnico Livre no Mercado
          </button>
          <select
            value={existingCoachId}
            onChange={(e) => setExistingCoachId(e.target.value)}
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          >
            {(world.coaches ?? []).slice(0, 40).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.rating} OVR · {c.specialty})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !existingCoachId}
            onClick={() =>
              runAdmin(
                '/api/admin/coach/manage',
                { action: 'assign', coachId: existingCoachId, teamId: selectedTeam.id },
                `Técnico atribuído à [${selectedTeam.tag}]!`
              )
            }
            className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
          >
            Atribuir Selecionado
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/coach/manage',
                { action: 'release', teamId: selectedTeam.id },
                `Técnico de [${selectedTeam.tag}] liberado.`
              )
            }
            className="px-3 py-1.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold cursor-pointer"
          >
            Demitir Técnico Atual
          </button>
        </div>
      </div>

      {/* Club Super Boosts, Fan Store, Arena & Moderation */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-emerald-400" />
            Loja, Arena 205k+, Torcida &amp; Moderação — [{selectedTeam.tag}]
          </h3>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/fanstore/boom',
                {},
                'Black Friday Global disparada! Todas as lojas faturaram forte!'
              )
            }
            className="px-3.5 py-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold cursor-pointer"
          >
            Disparar Boom Global nas Lojas
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/team/update',
                { teamId: selectedTeam.id, maxHq: true, maxStaff: true },
                `QG Nv.10 e Staff Nv.10 aplicados em [${selectedTeam.tag}]!`
              )
            }
            className="px-3 py-1.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-semibold cursor-pointer"
          >
            Maximizar QG (Nv.10) &amp; Staff (Nv.10)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/team/update',
                { teamId: selectedTeam.id, maxFanStore: true },
                `Loja da Torcida Nv.10 maximizada para [${selectedTeam.tag}]!`
              )
            }
            className="px-3 py-1.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-semibold cursor-pointer"
          >
            Maximizar Loja da Torcida (Nv.10)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/team/update',
                { teamId: selectedTeam.id, maxArena: true },
                `Megacoliseu 205.000 lugares ativado para [${selectedTeam.tag}]!`
              )
            }
            className="px-3 py-1.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-semibold cursor-pointer"
          >
            Maximizar Arena (205.000+ lugares)
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/team/update',
                { teamId: selectedTeam.id, clearLoans: true, clearDilemma: true },
                `Dívidas e dilemas de [${selectedTeam.tag}] limpos!`
              )
            }
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            Zerar Empréstimos &amp; Dilemas
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
          <div>
            <label className="block text-slate-400 mb-1">Definir Torcida (Fãs)</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                value={fanbaseInput}
                onChange={(e) => setFanbaseInput(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2 py-1.5 text-white font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/team/update',
                    { teamId: selectedTeam.id, fanbase: Number(fanbaseInput) },
                    'Torcida do clube atualizada!'
                  )
                }
                className="px-2.5 py-1.5 rounded bg-amber-500 text-slate-950 font-bold cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Renomear Clube</label>
            <input
              type="text"
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              placeholder={selectedTeam.name}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2 py-1.5 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Renomear Tag / Manager</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={renameTag}
                onChange={(e) => setRenameTag(e.target.value.toUpperCase().slice(0, 5))}
                placeholder={selectedTeam.tag}
                className="w-20 bg-[#0B0E14] border border-slate-700 rounded px-2 py-1.5 text-white font-mono"
              />
              <input
                type="text"
                value={renameMgr}
                onChange={(e) => setRenameMgr(e.target.value)}
                placeholder={selectedTeam.managerName}
                className="flex-1 bg-[#0B0E14] border border-slate-700 rounded px-2 py-1.5 text-white"
              />
            </div>
          </div>
          <div className="flex items-end gap-1.5">
            <button
              type="button"
              disabled={busy || (!renameName.trim() && !renameTag.trim() && !renameMgr.trim())}
              onClick={() =>
                runAdmin(
                  '/api/admin/team/update',
                  {
                    teamId: selectedTeam.id,
                    renameName: renameName.trim() || undefined,
                    renameTag: renameTag.trim() || undefined,
                    renameManager: renameMgr.trim() || undefined,
                  },
                  'Dados do clube moderados/atualizados!'
                )
              }
              className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white font-semibold cursor-pointer"
            >
              Salvar Moderação
            </button>
            {selectedTeam.isHuman && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/team/update',
                    { teamId: selectedTeam.id, releaseToAi: true },
                    `[${selectedTeam.tag}] liberado de volta para controle da IA.`
                  )
                }
                className="px-3 py-1.5 rounded bg-rose-600/80 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Liberar p/ IA
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const AdminCompaniesCitiesPanel: React.FC<CommonProps> = ({
  world,
  busy,
  runAdmin,
}) => {
  // Company Creator state
  const [compName, setCompName] = useState('');
  const [compTag, setCompTag] = useState('');
  const [compSector, setCompSector] = useState('Holding Esports & Hardware');
  const [compHq, setCompHq] = useState('sao_paulo');
  const [compOffices, setCompOffices] = useState<string[]>(['paris', 'los_angeles', 'seoul']);
  const [compPres, setCompPres] = useState('');
  const [compStyle, setCompStyle] = useState<CompanyPresidentStyle>('Agressivo');
  const [compCash, setCompCash] = useState('3500000');
  const [compLevel, setCompLevel] = useState('3');

  // City Crisis state
  const [cityId, setCityId] = useState(GLOBAL_CITIES[0]?.id ?? 'sao_paulo');
  const [crisisSeverity, setCrisisSeverity] = useState('70');
  const [crisisReason, setCrisisReason] = useState(
    'Crise energética e inflação local elevam custos de sede, escritório e arenas.'
  );

  const toggleOffice = (cid: string) => {
    if (cid === compHq) return;
    if (compOffices.includes(cid)) {
      setCompOffices(compOffices.filter((c) => c !== cid));
    } else if (compOffices.length < 4) {
      setCompOffices([...compOffices, cid]);
    }
  };

  return (
    <div className="space-y-4">
      {/* Create Autonomous Company / Holding */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-4 text-xs">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-cyan-400" />
            Criar Empresa / Holding Autônoma com Presidente
          </h3>
          <p className="text-slate-400 mt-0.5">
            Defina cidade-sede, até 4 escritórios regionais, Presidente, estilo e caixa. O Presidente decide sozinho onde investir no circuito!
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-slate-400 mb-1">Nome da Empresa</label>
            <input
              type="text"
              value={compName}
              onChange={(e) => setCompName(e.target.value)}
              placeholder="Ex: Hyperion Esports Corp"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Sigla (2-5)</label>
            <input
              type="text"
              value={compTag}
              onChange={(e) => setCompTag(e.target.value.toUpperCase().slice(0, 5))}
              placeholder="HYP"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-slate-400 mb-1">Nome do Presidente</label>
            <input
              type="text"
              value={compPres}
              onChange={(e) => setCompPres(e.target.value)}
              placeholder="Ex: Roberto Almeida"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Nível (1-15)</label>
            <input
              type="number"
              value={compLevel}
              onChange={(e) => setCompLevel(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Setor</label>
            <input
              type="text"
              value={compSector}
              onChange={(e) => setCompSector(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Cidade-Sede</label>
            <select
              value={compHq}
              onChange={(e) => {
                setCompHq(e.target.value);
                setCompOffices((prev) => prev.filter((c) => c !== e.target.value));
              }}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.countryCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Estilo do Presidente</label>
            <select
              value={compStyle}
              onChange={(e) => setCompStyle(e.target.value as CompanyPresidentStyle)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              {PRESIDENT_STYLES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Saldo Inicial ($)</label>
            <input
              type="number"
              value={compCash}
              onChange={(e) => setCompCash(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-400 mb-1.5">
            Escritórios Regionais ({compOffices.length}/4 selecionados)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {GLOBAL_CITIES.filter((c) => c.id !== compHq).map((c) => {
              const selected = compOffices.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleOffice(c.id)}
                  className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                    selected
                      ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300 font-semibold'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {c.name} ({c.countryCode})
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={busy || compName.trim().length < 2 || compTag.trim().length < 2}
          onClick={() =>
            runAdmin(
              '/api/admin/company/create',
              {
                name: compName.trim(),
                tag: compTag.trim(),
                sector: compSector,
                hqCityId: compHq,
                officeCityIds: compOffices,
                presidentName: compPres.trim() || 'Presidente Executivo',
                presidentStyle: compStyle,
                cash: Number(compCash),
                level: Number(compLevel),
              },
              `Empresa ${compName.trim()} criada no circuito!`
            )
          }
          className="px-4 py-2 rounded bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold cursor-pointer"
        >
          Criar Empresa Autônoma
        </button>
      </div>

      {/* Manage Active Companies */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3 text-xs">
        <h3 className="text-sm font-bold text-white">
          Holdings &amp; Empresas Ativas ({(world.companies ?? []).length})
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {(world.companies ?? []).map((comp) => {
            const hq = getCityById(comp.hqCityId);
            return (
              <div
                key={comp.id}
                className="bg-[#0B0E14] border border-slate-800 rounded p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-white">
                      {comp.name} [{comp.tag}] · <span className="text-amber-400">Nv.{comp.level}/15</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Pres. {comp.presidentName} ({comp.presidentStyle}) · Sede: {hq?.name ?? comp.hqCityId} +{' '}
                      {comp.officeCityIds.length} filiais
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-emerald-400 font-bold">${comp.cash.toLocaleString('pt-BR')}</div>
                    <div className="text-[10px] text-slate-500">Inv: ${comp.totalInvested.toLocaleString('pt-BR')}</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAdmin(
                        '/api/admin/company/manage',
                        { companyId: comp.id, cashDelta: 1_000_000 },
                        `+$1.000.000 injetados na ${comp.name}!`
                      )
                    }
                    className="px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-semibold cursor-pointer"
                  >
                    +$1M Caixa
                  </button>
                  <button
                    type="button"
                    disabled={busy || comp.level >= 15}
                    onClick={() =>
                      runAdmin(
                        '/api/admin/company/manage',
                        { companyId: comp.id, upgradeLevel: true },
                        `${comp.name} evoluída para Nv.${comp.level + 1}!`
                      )
                    }
                    className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-semibold cursor-pointer"
                  >
                    Evoluir Nível
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAdmin(
                        '/api/admin/company/manage',
                        { companyId: comp.id, triggerRound: true },
                        `Presidente ${comp.presidentName} executou rodada de investimentos!`
                      )
                    }
                    className="px-2.5 py-1 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
                  >
                    Rodar Investimento do Presidente
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* City Economic Crisis Manager */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3 text-xs">
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Globe2 className="w-4 h-4 text-rose-400" />
          Diretor de Crises Econômicas em Cidades
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Cidade-Alvo</label>
            <select
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              {GLOBAL_CITIES.map((c) => {
                const st = (world.cities ?? []).find((x) => x.cityId === c.id);
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.countryCode}) — {st?.economicStatus ?? 'estavel'}
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Severidade Crise (25–100)</label>
            <input
              type="number"
              value={crisisSeverity}
              onChange={(e) => setCrisisSeverity(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-slate-400 mb-1">Motivo da Crise</label>
            <input
              type="text"
              value={crisisReason}
              onChange={(e) => setCrisisReason(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/city/crisis',
                { cityId, action: 'trigger', severity: Number(crisisSeverity), reason: crisisReason },
                'Crise econômica disparada na cidade!'
              )
            }
            className="px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
          >
            Disparar Crise / Recessão
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/city/crisis',
                { cityId, action: 'resolve' },
                'Crise encerrada — cidade estabilizada!'
              )
            }
            className="px-3.5 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-white font-semibold cursor-pointer"
          >
            Estabilizar Cidade
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAdmin(
                '/api/admin/city/crisis',
                { cityId, action: 'boom' },
                'Boom Econômico ativado na cidade!'
              )
            }
            className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
          >
            Ativar Boom Econômico
          </button>
        </div>
      </div>
    </div>
  );
};

export const AdminWorldSuperControls: React.FC<CommonProps> = ({
  world,
  sortedTeams,
  busy,
  runAdmin,
  onRefresh,
  setFeedback,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);

  // Showmatch creator
  const [smTeamA, setSmTeamA] = useState(sortedTeams[0]?.id ?? '');
  const [smTeamB, setSmTeamB] = useState(sortedTeams[1]?.id ?? '');
  const [smFormat, setSmFormat] = useState<'MD1' | 'MD3'>('MD3');
  const [smLan, setSmLan] = useState(true);
  const [smMap, setSmMap] = useState<CSMap>('Mirage');
  const [smLabel, setSmLabel] = useState('');

  // Meta / Event / Solidarity
  const [selectedMetaId, setSelectedMetaId] = useState(
    world.activeWeaponMeta?.id ?? DAILY_WEAPON_META_CATALOG[0].id
  );
  const [selectedEventId, setSelectedEventId] = useState<string>(
    world.activeGlobalEvent?.id ?? GLOBAL_EVENTS[0].id
  );
  const [solidarityDelta, setSolidarityDelta] = useState('500000');

  const activeTournaments = world.tournaments.filter((t) => t.status !== 'finished');
  const openMatches = [...world.liveMatches, ...world.upcomingMatches].slice(0, 12);

  const handleDownloadBackup = async () => {
    try {
      const res = await authFetch('/api/admin/backup/export');
      if (!res.ok) throw new Error('Falha ao baixar backup.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `apexcs-world-backup-s${world.seasonNumber}-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({ type: 'ok', text: 'Backup world-state.json baixado com sucesso!' });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao exportar backup.',
      });
    }
  };

  const handleUploadRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreBusy(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await authFetch('/api/admin/backup/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao restaurar backup.');
      setFeedback({
        type: 'ok',
        text: `Backup restaurado! Temp. ${data.seasonNumber} · ${data.teamsCount} clubes · ${data.playersCount} atletas.`,
      });
      onRefresh();
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Arquivo JSON inválido para restauração.',
      });
    } finally {
      setRestoreBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Backup & Restore */}
      <div className="bg-[#121722] border border-emerald-500/30 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Download className="w-4 h-4 text-emerald-400" />
            Backup &amp; Restauração do Mundo (world-state.json)
          </h3>
          <p className="text-slate-400 mt-0.5">
            Baixe o save completo antes de subir updates no Discloud/GitHub, ou restaure um backup salvo com 1 clique (cria cópia de segurança automática antes de sobrescrever).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="px-3.5 py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Baixar Backup JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleUploadRestore}
            className="hidden"
          />
          <button
            type="button"
            disabled={restoreBusy}
            onClick={() => fileRef.current?.click()}
            className="px-3.5 py-2 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> {restoreBusy ? 'Restaurando...' : 'Restaurar Backup'}
          </button>
        </div>
      </div>

      {/* Round Speed, Roster Lock & Solidarity Fund */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Gauge className="w-4 h-4 text-amber-400" /> Velocidade dos Rounds
          </div>
          <div className="text-slate-400">
            Atual: <span className="text-amber-300 font-mono font-bold">{Math.round(world.roundDurationMs / 1000)}s/round</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[3000, 6000, 10000, 15000, 30000].map((ms) => (
              <button
                key={ms}
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdmin(
                    '/api/admin/world/config',
                    { roundDurationMs: ms },
                    `Velocidade alterada para ${ms / 1000}s por round!`
                  )
                }
                className={`px-2.5 py-1 rounded font-mono font-bold cursor-pointer ${
                  world.roundDurationMs === ms
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#0B0E14] border border-slate-700 text-slate-300 hover:border-amber-500'
                }`}
              >
                {ms / 1000}s
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="font-bold text-white flex items-center gap-1.5">
            {world.rosterLockActive ? (
              <Lock className="w-4 h-4 text-rose-400" />
            ) : (
              <Unlock className="w-4 h-4 text-emerald-400" />
            )}
            Controle Manual de Roster Lock
          </div>
          <div className="text-slate-400">
            Modo:{' '}
            <span className="text-white font-semibold">
              {world.manualRosterLock === true
                ? 'BLOQUEADO MANUAL'
                : world.manualRosterLock === false
                ? 'LIBERADO MANUAL'
                : 'Automático'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin('/api/admin/world/config', { manualRosterLock: null }, 'Roster Lock voltou para Automático.')
              }
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
            >
              Automático
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin('/api/admin/world/config', { manualRosterLock: true }, 'Roster Lock FORÇADO BLOQUEADO!')
              }
              className="px-2.5 py-1 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold cursor-pointer"
            >
              Travar Janela
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin('/api/admin/world/config', { manualRosterLock: false }, 'Roster Lock FORÇADO LIBERADO!')
              }
              className="px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-semibold cursor-pointer"
            >
              Destravar Janela
            </button>
          </div>
        </div>

        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Wrench className="w-4 h-4 text-emerald-400" /> Fundo de Solidariedade
          </div>
          <div className="text-slate-400 font-mono">
            Saldo atual: <span className="text-emerald-400 font-bold">${(world.solidarityFundPool ?? 0).toLocaleString('pt-BR')}</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="number"
              value={solidarityDelta}
              onChange={(e) => setSolidarityDelta(e.target.value)}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2 py-1 text-white font-mono"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin(
                  '/api/admin/world/config',
                  { solidarityAdd: Number(solidarityDelta) },
                  'Fundo de Solidariedade atualizado!'
                )
              }
              className="px-3 py-1 rounded bg-emerald-500 text-slate-950 font-bold whitespace-nowrap cursor-pointer"
            >
              Injetar
            </button>
          </div>
        </div>
      </div>

      {/* Meta Patch & Global Event Switcher */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-400" /> Forçar Patch Diário de Meta de Armas
          </div>
          <div className="flex gap-2">
            <select
              value={selectedMetaId}
              onChange={(e) => setSelectedMetaId(e.target.value as DailyWeaponMetaId)}
              className="flex-1 bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              {DAILY_WEAPON_META_CATALOG.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin('/api/admin/meta/set', { metaId: selectedMetaId }, 'Patch diário de Meta alterado!')
              }
              className="px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold whitespace-nowrap cursor-pointer"
            >
              Aplicar Patch
            </button>
          </div>
        </div>

        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-cyan-400" /> Forçar Evento Global do Circuito
          </div>
          <div className="flex gap-2">
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="flex-1 bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
            >
              {GLOBAL_EVENTS.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin('/api/admin/event/set', { eventId: selectedEventId }, 'Evento Global ativado!')
              }
              className="px-3 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
            >
              Ativar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAdmin('/api/admin/event/set', { eventId: null }, 'Evento Global desativado.')
              }
              className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>
      </div>

      {/* Showmatch Creator */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-5 space-y-3">
        <div className="font-bold text-white text-sm flex items-center gap-2">
          <Swords className="w-4 h-4 text-amber-400" />
          Criar Showmatch / Clássico Instantâneo Ao Vivo
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <select
            value={smTeamA}
            onChange={(e) => setSmTeamA(e.target.value)}
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          >
            {sortedTeams.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.tag}] {t.name}
              </option>
            ))}
          </select>
          <select
            value={smTeamB}
            onChange={(e) => setSmTeamB(e.target.value)}
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          >
            {sortedTeams.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.tag}] {t.name}
              </option>
            ))}
          </select>
          <select
            value={smFormat}
            onChange={(e) => setSmFormat(e.target.value as 'MD1' | 'MD3')}
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          >
            <option value="MD1">MD1</option>
            <option value="MD3">MD3</option>
          </select>
          <select
            value={smMap}
            onChange={(e) => setSmMap(e.target.value as CSMap)}
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          >
            {OFFICIAL_MAPS.map((mp) => (
              <option key={mp} value={mp}>
                {mp}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={smLabel}
            onChange={(e) => setSmLabel(e.target.value)}
            placeholder="Título (opcional)"
            className="bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={smLan}
              onChange={(e) => setSmLan(e.target.checked)}
              className="accent-amber-500"
            />
            Palco LAN com Torcida
          </label>
          <button
            type="button"
            disabled={busy || !smTeamA || !smTeamB || smTeamA === smTeamB}
            onClick={() =>
              runAdmin(
                '/api/admin/showmatch/create',
                {
                  teamAId: smTeamA,
                  teamBId: smTeamB,
                  format: smFormat,
                  isLanStage: smLan,
                  mapName: smMap,
                  label: smLabel.trim() || undefined,
                },
                'Showmatch criado e já está AO VIVO!'
              )
            }
            className="px-4 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" /> Iniciar Showmatch Agora
          </button>
        </div>
      </div>

      {/* Cancel Active Tournaments & Award W.O. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2">
          <div className="font-bold text-white flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-400" /> Encerrar / Cancelar Torneios Ativos
          </div>
          {activeTournaments.length === 0 ? (
            <div className="text-slate-500">Nenhum torneio ativo no momento.</div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {activeTournaments.slice(0, 10).map((t) => (
                <div
                  key={t.id}
                  className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-slate-200 truncate">
                    {t.name} ({t.status})
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAdmin(
                        '/api/admin/tournament/cancel',
                        { tournamentId: t.id },
                        `Torneio ${t.name} encerrado.`
                      )
                    }
                    className="px-2 py-1 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold shrink-0 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#121722] border border-slate-800 rounded-lg p-4 space-y-2">
          <div className="font-bold text-white flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-amber-400" /> Declarar Vitória por W.O. em Partidas
          </div>
          {openMatches.length === 0 ? (
            <div className="text-slate-500">Nenhuma partida aberta no momento.</div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {openMatches.map((m) => {
                const tA = sortedTeams.find((t) => t.id === m.teamAId);
                const tB = sortedTeams.find((t) => t.id === m.teamBId);
                return (
                  <div
                    key={m.id}
                    className="bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-300 truncate">
                      [{tA?.tag ?? 'A'}] vs [{tB?.tag ?? 'B'}] · {m.tournamentName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAdmin(
                            '/api/admin/match/wo',
                            { matchId: m.id, winnerTeamId: m.teamAId },
                            `W.O. concedido para [${tA?.tag ?? 'A'}]!`
                          )
                        }
                        className="px-2 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold cursor-pointer"
                      >
                        W.O. {tA?.tag ?? 'A'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAdmin(
                            '/api/admin/match/wo',
                            { matchId: m.id, winnerTeamId: m.teamBId },
                            `W.O. concedido para [${tB?.tag ?? 'B'}]!`
                          )
                        }
                        className="px-2 py-1 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold cursor-pointer"
                      >
                        W.O. {tB?.tag ?? 'B'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
