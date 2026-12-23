import React, { useState } from 'react';
import {
  FAN_STORE_CATALOG,
  FanStorePriceTier,
  FanStoreProductKey,
  Team,
} from '../../types/game.ts';
import { authFetch } from '../../lib/firebase.ts';
import { Globe2, ShoppingBag, Ticket, TrendingUp, Users } from 'lucide-react';

interface ClubFanStorePanelProps {
  myTeam: Team;
  onRefresh: () => void;
}

function getUpgradeCost(key: FanStoreProductKey, currentLevel: number): number {
  const spec = FAN_STORE_CATALOG.find((s) => s.key === key);
  if (!spec) return 50_000;
  if (currentLevel <= 0) return spec.unlockCost;
  return Math.round(spec.upgradeCostBase * Math.pow(1.65, currentLevel - 1));
}

export const ClubFanStorePanel: React.FC<ClubFanStorePanelProps> = ({
  myTeam,
  onRefresh,
}) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fs = myTeam.fanStore;
  const priceTier: FanStorePriceTier = fs?.priceTier ?? 'padrao';
  const totalRev = fs?.totalRevenue ?? 0;
  const seasonRev = fs?.seasonRevenue ?? 0;
  const socioMembers = fs?.socioMembers ?? 0;
  const unitsSold = fs?.unitsSoldTotal ?? 0;
  const byRegion = fs?.revenueByRegion ?? { AMERICAS: 0, EUROPE: 0, APAC: 0 };
  const regionSum = Math.max(1, byRegion.AMERICAS + byRegion.EUROPE + byRegion.APAC);
  const pctAm = Math.round((byRegion.AMERICAS / regionSum) * 100);
  const pctEu = Math.round((byRegion.EUROPE / regionSum) * 100);
  const pctAp = Math.max(0, 100 - pctAm - pctEu);

  const runPost = async (url: string, body: Record<string, unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await authFetch(url, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar Loja da Torcida.');
      setMsg({ type: 'ok', text: okText });
      onRefresh();
    } catch (err: unknown) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erro na operação.' });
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

      {/* KPI Strip + Pricing Policy */}
      <div className="bg-[#121722] border border-slate-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-display font-bold text-white flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-amber-400" />
              Loja Oficial da Torcida & Sócio-Torcedor
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Venda contínua o ano inteiro (independente do Major): Sócio-Torcedor, camisas, bonés, skins exclusivas, ingressos de jogos importantes, box colecionador e Watch Party VIP.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#0B0E14] border border-slate-800 rounded-md">
            {(
              [
                ['acessivel', 'Acessível (+Volume)'],
                ['padrao', 'Padrão'],
                ['premium', 'Premium (+Margem)'],
              ] as const
            ).map(([tier, label]) => (
              <button
                key={tier}
                type="button"
                disabled={busy}
                onClick={() =>
                  runPost('/api/club/fanstore/price', { priceTier: tier }, `Política de preços alterada para ${label}.`)
                }
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  priceTier === tier
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
          <div className="bg-[#0B0E14] border border-slate-800 rounded p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              RECEITA TOTAL DA LOJA
            </div>
            <div className="text-xl font-bold text-emerald-400 mt-1">
              ${totalRev.toLocaleString('pt-BR')}
            </div>
          </div>
          <div className="bg-[#0B0E14] border border-slate-800 rounded p-4">
            <div className="text-[11px] text-slate-400">RECEITA NA TEMPORADA</div>
            <div className="text-xl font-bold text-white mt-1">
              ${seasonRev.toLocaleString('pt-BR')}
            </div>
          </div>
          <div className="bg-[#0B0E14] border border-slate-800 rounded p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-400" />
              SÓCIOS-TORCEDORES
            </div>
            <div className="text-xl font-bold text-sky-400 mt-1">
              {socioMembers.toLocaleString('pt-BR')}
            </div>
          </div>
          <div className="bg-[#0B0E14] border border-slate-800 rounded p-4">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-amber-400" />
              ITENS & INGRESSOS VENDIDOS
            </div>
            <div className="text-xl font-bold text-amber-400 mt-1">
              {unitsSold.toLocaleString('pt-BR')}
            </div>
          </div>
        </div>

        {/* Regional Origin Breakdown */}
        <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Globe2 className="w-3.5 h-3.5 text-amber-400" />
              Origem Geográfica das Vendas (Abrir filiais em outras regiões expande a demanda!)
            </span>
            <span className="font-mono text-slate-400 tabular-nums">
              Américas {pctAm}% · Europa {pctEu}% · APAC {pctAp}%
            </span>
          </div>
          <div className="h-2.5 rounded overflow-hidden flex bg-slate-900 border border-slate-800">
            <div className="bg-emerald-500 h-full" style={{ width: `${pctAm}%` }} />
            <div className="bg-sky-500 h-full" style={{ width: `${pctEu}%` }} />
            <div className="bg-amber-500 h-full" style={{ width: `${pctAp}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums pt-1">
            <div className="text-emerald-400">
              Américas: ${byRegion.AMERICAS.toLocaleString('pt-BR')}
            </div>
            <div className="text-sky-400 text-center">
              Europa: ${byRegion.EUROPE.toLocaleString('pt-BR')}
            </div>
            <div className="text-amber-400 text-right">
              APAC: ${byRegion.APAC.toLocaleString('pt-BR')}
            </div>
          </div>
        </div>
      </div>

      {/* 7 Product Lines Catalog */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {FAN_STORE_CATALOG.map((spec) => {
          const lvl = fs?.productLevels?.[spec.key] ?? 0;
          const rev = fs?.revenueByCategory?.[spec.key] ?? 0;
          const isMax = lvl >= spec.maxLevel;
          const cost = getUpgradeCost(spec.key, lvl);
          const canAfford = myTeam.cash >= cost;

          return (
            <div
              key={spec.key}
              className="bg-[#121722] border border-slate-800 rounded-lg p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-400">{spec.category}</span>
                  <span className={lvl > 0 ? 'text-amber-400 font-semibold' : 'text-slate-500'}>
                    {lvl > 0 ? `Nv.${lvl}/${spec.maxLevel}` : 'Bloqueado'}
                  </span>
                </div>
                <h3 className="text-base font-display font-bold text-white">{spec.name}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{spec.description}</p>
                <div className="flex items-center justify-between text-xs font-mono pt-2 border-t border-slate-800/80 tabular-nums">
                  <span className="text-slate-400">Preço base: ${spec.unitPrice}</span>
                  <span className="text-emerald-400 font-semibold">
                    Faturado: ${rev.toLocaleString('pt-BR')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={busy || isMax || !canAfford}
                onClick={() =>
                  runPost(
                    '/api/club/fanstore/upgrade',
                    { productKey: spec.key },
                    lvl === 0
                      ? `${spec.name} lançado na Loja Oficial da Torcida!`
                      : `${spec.name} evoluído para Nv.${lvl + 1}!`
                  )
                }
                className="w-full py-2 px-4 bg-amber-500 hover:bg-amber-400 disabled:bg-[#1B2332] disabled:text-slate-500 text-slate-950 font-semibold text-xs rounded transition-colors whitespace-nowrap cursor-pointer"
              >
                {isMax
                  ? 'Nível Máximo (Nv.5)'
                  : lvl === 0
                  ? `Lançar Produto ($${cost.toLocaleString('pt-BR')})`
                  : `Evoluir Nv.${lvl + 1} ($${cost.toLocaleString('pt-BR')})`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
