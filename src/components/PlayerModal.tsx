import React, { useState } from 'react';
import {
  AGENT_PROFILE_META,
  GearSlot,
  PERIPHERAL_CATALOG,
  PLAYER_PERKS_CATALOG,
  Player,
  PlayerInquiryReport,
  Team,
} from '../types/game.ts';
import { authFetch } from '../lib/firebase.ts';
import { AttributeRadarChart } from './PlayerCharts.tsx';
import {
  X,
  Activity,
  HeartPulse,
  Award,
  DollarSign,
  Cpu,
  FileSignature,
  Sparkles,
  ShieldAlert,
  Briefcase,
  Handshake,
  Send,
  Flame,
} from 'lucide-react';

interface PlayerModalProps {
  player: Player;
  team?: Team;
  isMyPlayer?: boolean;
  canBuy?: boolean;
  canBuyout?: boolean;
  canInquire?: boolean;
  onBuy?: (playerId: string) => void;
  onBuyout?: (playerId: string) => Promise<void> | void;
  onRenewContract?: (
    playerId: string,
    tier: 'standard' | 'protected' | 'armored',
    buyoutClause?: number
  ) => Promise<void> | void;
  onToggleStarter?: (playerId: string) => void;
  onSell?: (playerId: string) => void;
  onBuyGear?: (playerId: string, specId: string) => Promise<void> | void;
  onEquipInventoryGear?: (itemUid: string, playerId: string) => Promise<void> | void;
  onOfferSent?: () => void;
  onClose: () => void;
}

const SLOT_LABELS: { slot: GearSlot; label: string; gearKey: 'mouseId' | 'keyboardId' | 'headsetId' | 'monitorId' }[] = [
  { slot: 'mouse', label: 'Mouse', gearKey: 'mouseId' },
  { slot: 'keyboard', label: 'Teclado', gearKey: 'keyboardId' },
  { slot: 'headset', label: 'Headset', gearKey: 'headsetId' },
  { slot: 'monitor', label: 'Monitor', gearKey: 'monitorId' },
];

function rarityTextClass(tier: number): string {
  switch (tier) {
    case 5:
      return 'text-amber-400';
    case 4:
      return 'text-violet-400';
    case 3:
      return 'text-sky-400';
    case 2:
      return 'text-emerald-400';
    case 1:
      return 'text-slate-200';
    default:
      return 'text-slate-400';
  }
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  player,
  team,
  isMyPlayer,
  canBuy,
  canBuyout,
  canInquire,
  onBuy,
  onBuyout,
  onRenewContract,
  onToggleStarter,
  onSell,
  onBuyGear,
  onEquipInventoryGear,
  onOfferSent,
  onClose,
}) => {
  const [gearBusyId, setGearBusyId] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [modalFeedback, setModalFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [inquiry, setInquiry] = useState<PlayerInquiryReport | null>(null);
  const [inquiryLoading, setInquiryLoading] = useState(false);
  const [offerDraft, setOfferDraft] = useState<number>(
    Math.round((player.buyoutClause ?? Math.round(player.marketValue * 2.2)) * 0.8 / 1000) * 1000
  );
  const [offerBusy, setOfferBusy] = useState(false);
  const [customBuyout, setCustomBuyout] = useState<number>(0);

  const fmtBuyoutShort = (v: number) => {
    if (v <= 0) return 'Padrão do plano';
    if (v >= 1_000_000_000) return `$${(v / 1_000_000_000).toFixed(2)}B`;
    if (v >= 1_000_000) {
      const m = v / 1_000_000;
      return `$${Number.isInteger(m) ? m.toFixed(0) : m.toFixed(1)}M`;
    }
    return `$${Math.round(v / 1_000)}k`;
  };

  const isShielded = Boolean(
    player.teamId &&
      player.protectedTeamId &&
      player.protectedTeamId === player.teamId
  );

  const showInquiryPanel =
    !isShielded &&
    (canInquire !== undefined
      ? canInquire && !isMyPlayer && Boolean(player.teamId) && !player.isStandIn && !player.loanedFromTeamId
      : !isMyPlayer && Boolean(player.teamId) && !player.isStandIn && !player.loanedFromTeamId);

  const avgRating =
    player.recentRatings.length > 0
      ? (
          player.recentRatings.reduce((a, b) => a + b, 0) /
          player.recentRatings.length
        ).toFixed(2)
      : '1.00';
  const kd =
    player.careerStats.deaths > 0
      ? (player.careerStats.kills / player.careerStats.deaths).toFixed(2)
      : '1.00';
  const adr =
    player.careerStats.totalRounds > 0
      ? Math.round(player.careerStats.totalDamage / player.careerStats.totalRounds)
      : 72;

  const runModalAction = async (fn: () => Promise<void> | void, okMessage?: string) => {
    setModalFeedback(null);
    setActionBusy(true);
    try {
      await fn();
      if (okMessage) {
        setModalFeedback({ type: 'ok', text: okMessage });
      }
    } catch (err: unknown) {
      setModalFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao executar operação.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleEquip = async (specId: string) => {
    if (!onBuyGear) return;
    setModalFeedback(null);
    setGearBusyId(specId);
    try {
      await onBuyGear(player.id, specId);
      setModalFeedback({ type: 'ok', text: 'Periférico equipado com sucesso!' });
    } catch (err: unknown) {
      setModalFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao equipar periférico.',
      });
    } finally {
      setGearBusyId(null);
    }
  };

  const handleInquire = async () => {
    setModalFeedback(null);
    setInquiryLoading(true);
    try {
      const res = await authFetch('/api/market/inquire', {
        method: 'POST',
        body: JSON.stringify({ playerId: player.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao sondar agente.');
      const rep: PlayerInquiryReport = data.report;
      setInquiry(rep);
      setOfferDraft(rep.estimatedClubAsk);
    } catch (err: unknown) {
      setModalFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao sondar agente do atleta.',
      });
    } finally {
      setInquiryLoading(false);
    }
  };

  const handleSendOffer = async () => {
    if (!offerDraft || offerDraft <= 0) return;
    setModalFeedback(null);
    setOfferBusy(true);
    try {
      const res = await authFetch('/api/market/offer', {
        method: 'POST',
        body: JSON.stringify({ playerId: player.id, offeredFee: offerDraft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar proposta.');
      if (data.outcome === 'accepted') {
        const relText = data.releasedPlayer
          ? ` (${data.releasedPlayer.nickname} foi dispensado para abrir vaga na função ${player.role}.)`
          : '';
        setModalFeedback({
          type: 'ok',
          text: `Proposta aceita! ${player.nickname} foi contratado por $${data.offer.offeredFee.toLocaleString('pt-BR')} (+$${data.offer.agentCommission.toLocaleString('pt-BR')} comissão).${relText}`,
        });
      } else if (data.outcome === 'countered') {
        setOfferDraft(data.offer.counterFee ?? offerDraft);
        setModalFeedback({
          type: 'ok',
          text: `[${data.offer.toTeamTag}] enviou contraproposta de $${(data.offer.counterFee ?? offerDraft).toLocaleString('pt-BR')}. Você pode ajustar e reenviar ou aceitar na aba Sondagens.`,
        });
      } else if (data.outcome === 'pending_human') {
        setModalFeedback({
          type: 'ok',
          text: `Proposta oficial de $${data.offer.offeredFee.toLocaleString('pt-BR')} enviada ao manager de [${data.offer.toTeamTag}]. Acompanhe na aba Sondagens.`,
        });
      } else {
        setModalFeedback({
          type: 'err',
          text: `[${data.offer.toTeamTag}] recusou a oferta de $${data.offer.offeredFee.toLocaleString('pt-BR')}. Tente se aproximar da pedida estimada ou da multa rescisória.`,
        });
      }
      onOfferSent?.();
    } catch (err: unknown) {
      setModalFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao enviar proposta.',
      });
    } finally {
      setOfferBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-3xl w-full max-h-[92vh] flex flex-col bg-[#121722] border border-slate-800 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#0F141D]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-display text-2xl font-bold text-white">
              {player.nickname}
            </span>
            <span className="text-xs font-mono text-amber-400">
              {player.overall} OVR · {player.role}
            </span>
            {player.personality && (
              <span className="text-xs font-mono text-sky-300">
                · {player.personality}
              </span>
            )}
            {player.loanedFromTeamId && (
              <span className="text-xs font-mono text-emerald-400 font-semibold">
                · EMPRESTADO (Temp.)
              </span>
            )}
            {player.isStandIn && (
              <span className="text-xs font-mono text-rose-400 font-semibold">
                · STAND-IN 24H
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar perfil do jogador"
            className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {modalFeedback && (
            <div
              className={`text-xs px-3.5 py-2.5 rounded border ${
                modalFeedback.type === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                  : 'bg-rose-950/60 border-rose-700/60 text-rose-300'
              }`}
            >
              {modalFeedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left: Radar & Ratings */}
            <div className="space-y-4">
              <div className="bg-[#0B0E14] border border-slate-800 rounded p-4">
                <AttributeRadarChart attributes={player.attributes} size={210} />
              </div>

              <div className="bg-[#0B0E14] border border-slate-800 rounded p-3">
                <div className="text-xs font-medium text-slate-400 mb-2">
                  Forma Recente (Rating 2.0 por mapa)
                </div>
                <div className="flex items-end gap-2 h-16">
                  {player.recentRatings.map((r, i) => {
                    const pct = Math.min(100, Math.max(20, ((r - 0.5) / 1.1) * 100));
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1">
                        <div className="w-full bg-slate-800/60 rounded-sm h-11 flex items-end overflow-hidden">
                          <div
                            className={`w-full ${
                              r >= 1.15
                                ? 'bg-emerald-500'
                                : r < 0.9
                                ? 'bg-rose-500'
                                : 'bg-amber-500'
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                          {r.toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Bio, Career & Status */}
            <div className="space-y-4">
              <div className="text-xs text-slate-400 space-y-1">
                <div className="text-sm font-semibold text-white">
                  {player.realName}
                  {player.isWonderkid && (
                    <span className="ml-2 text-xs font-mono text-emerald-400 font-semibold">
                      · JOIA DA BASE
                    </span>
                  )}
                </div>
                <div className="font-mono">
                  {player.nationality} · {player.age} anos · Potencial {player.potential}★
                  {player.personality ? ` · Perfil: ${player.personality}` : ''}
                </div>
                <div className="font-mono text-slate-300">
                  Clube: {team ? `${team.name} [${team.tag}]` : 'Agente Livre (Mercado)'}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-[#0B0E14] border border-slate-800 rounded p-3 text-center font-mono tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">RATING</div>
                  <div className="text-sm font-bold text-amber-400">{avgRating}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">K/D</div>
                  <div className="text-sm font-bold text-white">{kd}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">ADR</div>
                  <div className="text-sm font-bold text-white">{adr}</div>
                </div>
              </div>

              <div className="space-y-2 text-xs bg-[#0B0E14] border border-slate-800 rounded p-3 font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                    Passe / Salário
                  </span>
                  <span className="text-white tabular-nums">
                    ${(player.teamId ? player.askingPrice : player.marketValue).toLocaleString('pt-BR')} · ${player.salary.toLocaleString('pt-BR')}/sem
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-400" />
                    Moral / Fadiga
                  </span>
                  <span className="text-white tabular-nums">
                    {player.morale}% · {player.fatigue}% fadiga
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 text-rose-400" />
                    Departamento Médico
                  </span>
                  <span className={player.injury ? 'text-rose-400' : 'text-emerald-400'}>
                    {player.injury ? `${player.injury.type} (${player.injury.severity})` : 'Apto para jogar'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <FileSignature className="w-3.5 h-3.5 text-amber-400" />
                    Contrato / Multa Rescisória
                  </span>
                  <span className="text-white tabular-nums">
                    {player.teamId
                      ? `${player.contractSeasonsLeft ?? 2} temp. · $${(player.buyoutClause ?? Math.round(player.marketValue * 2.2)).toLocaleString('pt-BR')}`
                      : 'Sem vínculo ativo'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-sky-400" />
                    Clutches / Mapas
                  </span>
                  <span className="text-white tabular-nums">
                    {player.careerStats.clutchesWon} clutches · {player.careerStats.mapsPlayed} mapas
                  </span>
                </div>
              </div>

              {/* Player Agent Profile */}
              {player.agent && (
                <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      {player.agent.name}
                    </span>
                    <span className="text-[11px] font-mono text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                      {AGENT_PROFILE_META[player.agent.profile].label} · {player.agent.commissionPct}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {AGENT_PROFILE_META[player.agent.profile].summary}
                  </p>
                </div>
              )}

              {/* Player Perks */}
              {player.perks && player.perks.length > 0 && (
                <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 space-y-2">
                  <div className="text-[11px] font-mono text-amber-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    PERKS ÚNICOS DO ATLETA
                  </div>
                  <div className="space-y-1.5">
                    {player.perks.map((perkId) => {
                      const spec = PLAYER_PERKS_CATALOG[perkId];
                      if (!spec) return null;
                      const toneCls =
                        spec.tone === 'gold'
                          ? 'text-amber-400'
                          : spec.tone === 'emerald'
                          ? 'text-emerald-400'
                          : spec.tone === 'sky'
                          ? 'text-sky-400'
                          : spec.tone === 'violet'
                          ? 'text-violet-400'
                          : 'text-rose-400';
                      return (
                        <div key={perkId} className="text-xs border-t border-slate-800/70 pt-1.5 first:border-t-0 first:pt-0">
                          <span className={`font-semibold ${toneCls}`}>{spec.name}: </span>
                          <span className="text-slate-300">{spec.description}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {isShielded && (
                <div className="bg-cyan-950/30 border border-cyan-700/50 rounded-lg px-3.5 py-2.5 text-xs text-cyan-200">
                  <strong className="text-cyan-300 font-mono">
                    BLINDADO ({player.acquisitionSource === 'auction' ? 'LEILÃO' : player.acquisitionSource === 'transfer' ? 'TRANSFERÊNCIA' : 'AGENTE LIVRE'}):
                  </strong>{' '}
                  {isMyPlayer
                    ? 'Protegido contra compras, sondagens, multas e pré-contratos — nenhum outro clube pode comprá-lo do seu elenco.'
                    : 'Este atleta já foi contratado via Leilão, Agente Livre ou Transferência e não pode ser comprado novamente por nenhum outro time.'}
                </div>
              )}

              {/* Action buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                {canBuy && onBuy && !isShielded && (
                  <button
                    disabled={actionBusy}
                    onClick={() => runModalAction(() => onBuy(player.id))}
                    className="flex-1 py-2 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Contratar (${(player.teamId ? player.askingPrice : player.marketValue).toLocaleString('pt-BR')})
                  </button>
                )}
                {!isMyPlayer && canBuyout && onBuyout && player.teamId && !isShielded && (
                  <button
                    disabled={actionBusy}
                    onClick={() =>
                      runModalAction(
                        () => onBuyout(player.id),
                        `Multa rescisória paga! ${player.nickname} agora defende seu clube.`
                      )
                    }
                    className="flex-1 py-2 px-4 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-semibold text-xs rounded transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Pagar Multa Rescisória (${(player.buyoutClause ?? Math.round(player.marketValue * 2.2)).toLocaleString('pt-BR')})
                  </button>
                )}
                {isMyPlayer && onToggleStarter && (
                  <button
                    disabled={actionBusy}
                    onClick={() => runModalAction(() => onToggleStarter(player.id))}
                    className="flex-1 py-2 px-3 bg-[#1B2332] hover:bg-[#253044] disabled:opacity-50 border border-slate-700 text-white font-semibold text-xs rounded transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {player.isStarter ? 'Mover p/ Reserva' : 'Promover p/ Titular'}
                  </button>
                )}
                {isMyPlayer && onSell && (
                  <button
                    disabled={actionBusy}
                    onClick={() => runModalAction(() => onSell(player.id))}
                    className="py-2 px-3 bg-rose-950/60 hover:bg-rose-900/70 disabled:opacity-50 border border-rose-800/70 text-rose-200 font-semibold text-xs rounded transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Vender (${Math.round(player.marketValue * 0.85).toLocaleString('pt-BR')})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Contract Renewal Controls for Own Player */}
          {isMyPlayer && onRenewContract && (
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <FileSignature className="w-4 h-4 text-amber-400" />
                  Renovação de Contrato & Blindagem de Multa Rescisória
                </div>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  Atual: {player.contractSeasonsLeft ?? 2} temp. · Multa ${(player.buyoutClause ?? Math.round(player.marketValue * 2.2)).toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="bg-[#121722] border border-slate-800 rounded p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-300 font-semibold">
                    Escolher Multa Rescisória na Renovação (até $1B)
                  </span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {customBuyout > 0
                      ? `${fmtBuyoutShort(customBuyout)} ($${customBuyout.toLocaleString('pt-BR')})`
                      : 'Padrão do plano escolhido'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1_000_000_000}
                  step={5_000_000}
                  value={customBuyout}
                  onChange={(e) => setCustomBuyout(Number(e.target.value) || 0)}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-500">
                  <span>Plano</span>
                  <span>$250M</span>
                  <span>$500M</span>
                  <span>$750M</span>
                  <span>$1B</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={1_000_000_000}
                    step={1_000_000}
                    value={customBuyout || ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (!raw) {
                        setCustomBuyout(0);
                        return;
                      }
                      setCustomBuyout(
                        Math.max(0, Math.min(1_000_000_000, Math.round(Number(raw) || 0)))
                      );
                    }}
                    placeholder="0 = usar padrão do plano (até 1.000.000.000)"
                    className="flex-1 min-w-[160px] bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1 text-white font-mono tabular-nums"
                  />
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: 'Plano', amount: 0 },
                      { label: '$500M', amount: 500_000_000 },
                      { label: '$750M', amount: 750_000_000 },
                      { label: '$1B', amount: 1_000_000_000 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setCustomBuyout(preset.amount)}
                        className={`px-2 py-1 rounded border text-[11px] font-mono font-semibold cursor-pointer ${
                          customBuyout === preset.amount
                            ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                            : 'bg-[#0B0E14] border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  A multa personalizada protege o atleta sem alterar o preço de mercado nem o salário.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      tier: 'standard' as const,
                      label: 'Padrão (+2 Temp.)',
                      desc: 'Mantém multa base · +3% salário · +8% moral',
                      bonusFactor: 0.06,
                    },
                    {
                      tier: 'protected' as const,
                      label: 'Protegido (+2 Temp.)',
                      desc: '+25% multa rescisória · +10% salário · +8% moral',
                      bonusFactor: 0.12,
                    },
                    {
                      tier: 'armored' as const,
                      label: 'Blindado (+3 Temp.)',
                      desc: '+55% multa rescisória · +22% salário · +8% moral',
                      bonusFactor: 0.2,
                    },
                  ]
                ).map((opt) => {
                  const cost = Math.max(
                    12_000,
                    Math.round((player.marketValue * opt.bonusFactor) / 1000) * 1000
                  );
                  return (
                    <div
                      key={opt.tier}
                      className="bg-[#121722] border border-slate-800 rounded p-3 flex flex-col justify-between space-y-2.5"
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{opt.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{opt.desc}</div>
                      </div>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runModalAction(
                            () =>
                              onRenewContract(
                                player.id,
                                opt.tier,
                                customBuyout > 0 ? customBuyout : undefined
                              ),
                            `Contrato de ${player.nickname} renovado (${opt.label})!`
                          )
                        }
                        className="w-full py-1.5 px-2.5 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 disabled:opacity-45 border border-slate-700 text-slate-100 font-mono text-[11px] font-semibold rounded transition-colors cursor-pointer"
                      >
                        Luvas: ${cost.toLocaleString('pt-BR')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Club-to-Club Scouting & Direct Transfer Offer */}
          {showInquiryPanel && (
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Handshake className="w-4 h-4 text-amber-400" />
                  Sondagem de Clube & Proposta Direta
                </div>
                <button
                  type="button"
                  disabled={inquiryLoading || offerBusy}
                  onClick={handleInquire}
                  className="px-3 py-1.5 bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 disabled:opacity-45 border border-slate-700 text-slate-100 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {inquiryLoading
                    ? 'Consultando Agente...'
                    : inquiry
                    ? 'Atualizar Sondagem'
                    : 'Sondar Agente'}
                </button>
              </div>

              {!inquiry ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Consulte o representante de <strong className="text-slate-200">{player.nickname}</strong> para descobrir o interesse em defender seu clube, a postura do agente (facilitando ou dificultando), a comissão e a pedida estimada abaixo da multa rescisória.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                    <div className="bg-[#121722] border border-slate-800 rounded p-2.5">
                      <div className="text-[10px] text-slate-500">INTERESSE DO ATLETA</div>
                      <div className="flex items-center justify-between mt-1">
                        <span
                          className={`font-semibold ${
                            inquiry.interestLevel === 'Alto'
                              ? 'text-emerald-400'
                              : inquiry.interestLevel === 'Moderado'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {inquiry.interestLevel}
                        </span>
                        <span className="text-slate-300 tabular-nums">{inquiry.interestScore}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-sm mt-1.5 overflow-hidden">
                        <div
                          className={`h-full ${
                            inquiry.interestScore >= 65
                              ? 'bg-emerald-500'
                              : inquiry.interestScore >= 42
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.max(5, Math.min(100, inquiry.interestScore))}%` }}
                        />
                      </div>
                    </div>

                    <div className="bg-[#121722] border border-slate-800 rounded p-2.5">
                      <div className="text-[10px] text-slate-500">POSTURA DO AGENTE</div>
                      <div
                        className={`font-semibold mt-1 ${
                          inquiry.agentVerdict === 'Facilitando'
                            ? 'text-emerald-400'
                            : inquiry.agentVerdict === 'Dificultando'
                            ? 'text-rose-400'
                            : 'text-slate-200'
                        }`}
                      >
                        {inquiry.agentVerdict}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        Comissão: {inquiry.agentCommissionPct}%
                      </div>
                    </div>

                    <div className="bg-[#121722] border border-slate-800 rounded p-2.5">
                      <div className="text-[10px] text-slate-500">PEDIDA ESTIMADA / MULTA</div>
                      <div className="font-bold text-amber-400 mt-1 tabular-nums">
                        ${inquiry.estimatedClubAsk.toLocaleString('pt-BR')}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        Multa: ${inquiry.buyoutClause.toLocaleString('pt-BR')}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-slate-300 italic bg-[#121722] border border-slate-800/80 rounded px-3 py-2">
                    &ldquo;{inquiry.agentQuote}&rdquo; — <span className="not-italic text-slate-400">{inquiry.agent.name}</span>
                  </div>

                  {inquiry.hasBiddingWar && (
                    <div className="text-xs text-amber-300 bg-amber-950/40 border border-amber-600/40 rounded px-3 py-2 flex items-center gap-2">
                      <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Disputa de Mercado ativa: outros clubes monitoram este atleta e podem inflacionar a pedida.</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <span className="text-xs font-mono text-slate-400 whitespace-nowrap">Oferta ($):</span>
                      <input
                        type="number"
                        min={10000}
                        step={5000}
                        value={offerDraft}
                        onChange={(e) => setOfferDraft(Math.max(0, Number(e.target.value)))}
                        className="w-full bg-[#121722] border border-slate-700 rounded px-3 py-1.5 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap">
                      Total c/ comissão: $
                      {(
                        offerDraft +
                        Math.round(((offerDraft * inquiry.agentCommissionPct) / 100) / 1000) * 1000
                      ).toLocaleString('pt-BR')}
                    </div>
                    <button
                      type="button"
                      disabled={offerBusy || offerDraft <= 0}
                      onClick={handleSendOffer}
                      className="px-4 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-semibold text-xs rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {offerBusy ? 'Enviando...' : 'Enviar Proposta'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Peripherals / Setup */}
          <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-amber-400" />
                Periféricos & Setup Competitivo (Bônus Direto em Partidas)
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Normal · Incomum · Raro · Épico · Lendário
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SLOT_LABELS.map(({ slot, label, gearKey }) => {
                const currentId = player.gear?.[gearKey];
                const options = PERIPHERAL_CATALOG.filter((p) => p.slot === slot);
                const equipped = options.find((o) => o.id === currentId) ?? options[0];
                const directUpgrades = options.filter((o) => !o.crateOnly && o.tier > equipped.tier);
                const matchingInventory = (team?.gearInventory ?? [])
                  .map((inv) => ({
                    inv,
                    spec: PERIPHERAL_CATALOG.find((s) => s.id === inv.specId),
                  }))
                  .filter((x) => x.spec && x.spec.slot === slot);

                return (
                  <div
                    key={slot}
                    className="bg-[#121722] border border-slate-800 rounded p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-mono">{label}</span>
                      <span className={`font-mono font-semibold ${rarityTextClass(equipped.tier)}`}>
                        {equipped.tier > 0 ? `Nv.${equipped.tier} · ${equipped.rarity}` : 'Base'}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-white">{equipped.name}</div>
                      <div className="text-[11px] font-mono text-emerald-400">
                        {equipped.bonusSummary}
                      </div>
                    </div>

                    {isMyPlayer && onEquipInventoryGear && matchingInventory.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80">
                        {matchingInventory.slice(0, 3).map(({ inv, spec }) => (
                          <button
                            key={inv.uid}
                            disabled={gearBusyId !== null}
                            onClick={async () => {
                              setGearBusyId(inv.uid);
                              setModalFeedback(null);
                              try {
                                await onEquipInventoryGear(inv.uid, player.id);
                                setModalFeedback({
                                  type: 'ok',
                                  text: `${spec!.name} (${spec!.rarity}) equipado em ${player.nickname}!`,
                                });
                              } catch (err: unknown) {
                                setModalFeedback({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : 'Erro ao equipar item do inventário.',
                                });
                              } finally {
                                setGearBusyId(null);
                              }
                            }}
                            className="px-2 py-1 text-[11px] font-mono bg-[#0B0E14] hover:bg-amber-500 hover:text-slate-950 border border-amber-500/40 text-amber-300 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            title={spec!.bonusSummary}
                          >
                            Inventário: {spec!.rarity} ({spec!.bonusSummary})
                          </button>
                        ))}
                      </div>
                    )}

                    {isMyPlayer && onBuyGear && directUpgrades.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {directUpgrades.map((up) => (
                          <button
                            key={up.id}
                            disabled={gearBusyId !== null}
                            onClick={() => handleEquip(up.id)}
                            className="px-2 py-1 text-[11px] font-mono bg-[#1B2332] hover:bg-amber-500 hover:text-slate-950 border border-slate-700 text-slate-200 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            title={up.bonusSummary}
                          >
                            {up.rarity} · ${up.price.toLocaleString('pt-BR')} ({up.bonusSummary})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
