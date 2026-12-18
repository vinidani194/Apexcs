import React, { useEffect, useState } from 'react';
import {
  authFetch,
  loadManagerAccount,
  logOut,
  saveManagerAndClubToFirestore,
  signInWithGoogle,
} from '../lib/firebase.ts';
import {
  getCountriesByRegion,
  getCountrySpec,
  REGION_SPECS,
  RegionId,
} from '../lib/regions.ts';
import {
  GLOBAL_CITIES,
  getCityById,
  pickDefaultCityForCountry,
} from '../lib/cities.ts';
import { LANGUAGE_OPTIONS, useI18n } from '../lib/i18n.tsx';
import { TeamLogo } from './TeamLogo.tsx';
import { Shield, AlertTriangle, LogOut, Globe, MapPin } from 'lucide-react';

interface AuthScreenProps {
  existingUid: string | null;
  existingEmail: string | null;
  existingDisplayName?: string | null;
  onNeedsTeamCreation: (displayName?: string | null) => void;
  onComplete: () => void;
  onClose?: () => void;
}

const COLOR_PRESETS = [
  '#F59E0B',
  '#10B981',
  '#38BDF8',
  '#E11D48',
  '#EA580C',
  '#2563EB',
  '#A3E635',
  '#14B8A6',
];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  existingUid,
  existingEmail,
  existingDisplayName,
  onNeedsTeamCreation,
  onComplete,
  onClose,
}) => {
  const { lang, setLang, t } = useI18n();
  const [managerName, setManagerName] = useState(existingDisplayName || '');
  const [teamName, setTeamName] = useState('');
  const [teamTag, setTeamTag] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<RegionId>('SA');
  const [countryCode, setCountryCode] = useState<string>('BR');
  const [hqCityId, setHqCityId] = useState<string>(() => pickDefaultCityForCountry('BR', 0).id);
  const [primaryColor, setPrimaryColor] = useState(COLOR_PRESETS[0]);
  const [emblemStyle, setEmblemStyle] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const regionCountries = getCountriesByRegion(selectedRegion);
  const selectedCountry = getCountrySpec(countryCode) ?? regionCountries[0];
  const selectedCity = getCityById(hqCityId) ?? GLOBAL_CITIES[0];

  useEffect(() => {
    if (existingDisplayName && !managerName) {
      setManagerName(existingDisplayName);
    }
  }, [existingDisplayName, managerName]);

  const handleRegionChange = (nextRegion: RegionId) => {
    setSelectedRegion(nextRegion);
    const list = getCountriesByRegion(nextRegion);
    if (list.length > 0 && !list.some((c) => c.code === countryCode)) {
      const nextCode = list[0].code;
      setCountryCode(nextCode);
      setHqCityId(pickDefaultCityForCountry(nextCode, 0).id);
    }
  };

  const handleCountryChange = (nextCode: string) => {
    setCountryCode(nextCode);
    setHqCityId(pickDefaultCityForCountry(nextCode, 0).id);
  };

  const createClubOnServerAndFirestore = async (
    uid: string,
    userEmail: string,
    mgrName: string
  ) => {
    const cleanTag =
      teamTag
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 5) ||
      teamName
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4) ||
      'APEX';

    const res = await authFetch('/api/auth/register-team', {
      method: 'POST',
      body: JSON.stringify({
        managerName: mgrName,
        teamName,
        teamTag: cleanTag,
        primaryColor,
        emblemStyle,
        countryCode,
        hqCityId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao registrar organização no servidor.');
    }

    await saveManagerAndClubToFirestore({
      uid,
      email: userEmail,
      managerName: mgrName,
      teamId: data.team.id,
      teamName: data.team.name,
      teamTag: data.team.tag,
      primaryColor,
      emblemStyle,
      division: data.team.division ?? 5,
    });
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const cred = await signInWithGoogle();
      let hasTeam = false;

      try {
        const mgr = await loadManagerAccount(cred.user.uid);
        if (mgr) {
          await authFetch('/api/auth/register-team', {
            method: 'POST',
            body: JSON.stringify({
              managerName: mgr.managerName,
              teamName: mgr.teamName,
              teamTag: mgr.teamTag,
              primaryColor: '#F59E0B',
              emblemStyle: 0,
            }),
          });
          hasTeam = true;
        }
      } catch {
        // Fallback to server check below
      }

      if (!hasTeam) {
        const worldRes = await authFetch('/api/world');
        if (worldRes.ok) {
          const worldData = await worldRes.json();
          if (worldData?.myTeamId) {
            hasTeam = true;
          }
        }
      }

      if (hasTeam) {
        onComplete();
      } else {
        if (!managerName && cred.user.displayName) {
          setManagerName(cred.user.displayName);
        }
        onNeedsTeamCreation(cred.user.displayName);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Login com Google cancelado antes da confirmação.');
      } else {
        setErrorMsg(msg || 'Falha ao autenticar com Google.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingUid) return;

    setBusy(true);
    setErrorMsg(null);

    try {
      if (managerName.trim().length < 2) {
        throw new Error('Informe o nome do manager (mínimo 2 caracteres).');
      }
      if (teamName.trim().length < 2) {
        throw new Error('Informe o nome da equipe (mínimo 2 caracteres).');
      }
      await createClubOnServerAndFirestore(
        existingUid,
        existingEmail || 'manager@apexcs.gg',
        managerName.trim()
      );
      onComplete();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar organização.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await logOut();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0E14]/95 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-4xl w-full bg-[#131924] border border-slate-800 rounded-lg overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Visual Showcase */}
        <div className="lg:col-span-5 relative min-h-[240px] flex flex-col justify-between p-6 bg-[#0F141E] border-b lg:border-b-0 lg:border-r border-slate-800">
          <img
            src="/src/assets/images/manager_avatar_default_1797115623125.jpg"
            alt="Head Coach e Manager de Esports"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/75 to-transparent" />
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="font-display text-2xl font-bold tracking-wide text-white">
              ApexCS Manager
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="text-xs text-slate-400 hover:text-white underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('auth.backSpectator')}
              </button>
            )}
          </div>

          <div className="relative z-10 space-y-3 mt-12">
            <h2 className="text-3xl font-display font-bold text-white leading-tight text-balance">
              {t('auth.heroTitle')}
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              {t('auth.heroBody')}
            </p>
            <div className="pt-2 border-t border-slate-800/80 flex items-center gap-3 text-xs text-slate-400 font-mono">
              <span>{t('auth.heroDivs')}</span>
              <span>·</span>
              <span>MR12 + OT</span>
              <span>·</span>
              <span>{t('auth.heroTz')}</span>
            </div>
          </div>
        </div>

        {/* Right Content */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-5">
          {/* Compact Language Switcher inside Auth modal */}
          <div className="flex items-center justify-end gap-1.5">
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            <div className="inline-flex items-center gap-1 p-0.5 bg-[#0B0E14] border border-slate-800 rounded">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                    lang === opt.code
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="bg-rose-950/50 border border-rose-800/70 rounded p-3 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!existingUid ? (
            <div className="space-y-6 py-2">
              <div className="space-y-2">
                <h3 className="text-2xl font-display font-bold text-white">
                  {t('auth.entryTitle')}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {t('auth.entryBody')}
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-3 py-3 px-5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#0F172A"
                    d="M21.35 11.1H12.18v2.98h5.27c-.23 1.47-1.68 4.3-5.27 4.3-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.44l2.53-2.44C16.8 4.1 14.7 3.2 12.18 3.2 7.1 3.2 3 7.35 3 12.5s4.1 9.3 9.18 9.3c5.3 0 8.82-3.73 8.82-8.98 0-.6-.06-1.18-.15-1.72Z"
                  />
                </svg>
                <span>{busy ? t('auth.connectingGoogle') : t('auth.continueGoogle')}</span>
              </button>

              <div className="bg-[#0B0E14] border border-slate-800 rounded p-3 text-xs text-slate-400 space-y-1">
                <div className="text-slate-200 font-medium">{t('auth.howItWorks')}</div>
                <div>{t('auth.howStep1')}</div>
                <div>{t('auth.howStep2')}</div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreateTeam} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-2xl font-display font-bold text-white">
                    {t('auth.createTitle')}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {t('auth.connectedAs')}{' '}
                    <span className="text-slate-200 font-medium">{existingEmail || 'Google'}</span>.{' '}
                    {t('auth.defineClub')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSwitchGoogleAccount}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('auth.switchAccount')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    {t('auth.managerName')}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    placeholder="Ex: zewsBR"
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    {t('auth.teamName')}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Ex: Rio Strikers"
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    {t('auth.teamTag')}
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    value={teamTag}
                    onChange={(e) => setTeamTag(e.target.value.toUpperCase())}
                    placeholder="RIO"
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-sm font-mono text-white uppercase focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Region, Country & HQ City Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    {t('auth.region')}
                  </label>
                  <select
                    value={selectedRegion}
                    onChange={(e) => handleRegionChange(e.target.value as RegionId)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {REGION_SPECS.map((reg) => (
                      <option key={reg.id} value={reg.id}>
                        {reg.names[lang]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    {t('auth.country')}
                  </label>
                  <select
                    value={countryCode}
                    onChange={(e) => handleCountryChange(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    {regionCountries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.names[lang]} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Cidade-Sede (QG)
                  </label>
                  <select
                    value={hqCityId}
                    onChange={(e) => setHqCityId(e.target.value)}
                    className="w-full bg-[#0B0E14] border border-slate-800 rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  >
                    <optgroup label="Recomendadas na Região">
                      {GLOBAL_CITIES.filter((c) => c.regionId === selectedRegion).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.countryCode})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Outras Sedes Globais">
                      {GLOBAL_CITIES.filter((c) => c.regionId !== selectedRegion).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({getCountrySpec(c.countryCode)?.names[lang] ?? c.countryCode})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>

              {selectedCity && (
                <div className="bg-[#0B0E14] border border-slate-800/90 rounded px-3 py-2 text-[11px] font-mono text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-200">
                    <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <strong>{selectedCity.name}</strong> ({getCountrySpec(selectedCity.countryCode)?.names[lang] ?? selectedCity.countryCode})
                  </span>
                  <span className="tabular-nums">
                    Economia <strong className="text-emerald-400">{selectedCity.baseEconomy}/100</strong> · Custo <strong className="text-slate-200">{selectedCity.costIndex.toFixed(2)}x</strong> · Hype <strong className="text-amber-400">{selectedCity.baseHype}</strong> · Base <strong className="text-sky-400">+{selectedCity.youthTalentBonus}%</strong>
                  </span>
                </div>
              )}

              {/* Crest Preview + Color & Emblem selector */}
              <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0B0E14] border border-slate-800 rounded p-3">
                <div className="flex items-center gap-3">
                  <TeamLogo
                    tag={teamTag || teamName.slice(0, 4) || 'CLUB'}
                    primaryColor={primaryColor}
                    emblemStyle={emblemStyle}
                    size={44}
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {teamName || t('auth.yourOrg')}{' '}
                      {selectedCountry && (
                        <span className="text-xs font-mono text-slate-400 font-normal ml-1">
                          {selectedCountry.flag} {selectedCountry.code}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400">
                      {t('auth.debutSummary')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    {COLOR_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setPrimaryColor(c)}
                        aria-label={`Color ${c}`}
                        className={`w-5 h-5 rounded border transition-transform cursor-pointer ${
                          primaryColor === c ? 'border-white scale-110' : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmblemStyle((prev) => (prev + 1) % 6)}
                    className="px-2.5 py-1 text-xs font-medium bg-[#151C28] border border-slate-700 rounded text-slate-200 hover:border-amber-500 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t('auth.changeCrest')}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                <span>{busy ? t('auth.creatingClub') : t('auth.submitCreate')}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
