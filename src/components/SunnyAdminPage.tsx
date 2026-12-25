import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Download, ImagePlus, KeyRound, Link2, Loader2, Lock, Minus, Pencil, Plus, Trash2, UserCheck, X } from 'lucide-react';
import type { AdminOverviewPayload, AnonymousSubmissionView, FoodItem, ParticipantProfile, PollSettings, PredefinedPlatter } from '../shared/types';
import { formatBDT } from '../shared/types';
import { api } from '../lib/api';
import { isValidImageUrl } from '../lib/firebase';
import { AdminFoodManager } from './AdminFoodManager';
import { CombinationImageManager } from './CombinationImageManager';

interface SunnyAdminPageProps {
  onBackHome: () => void;
  onMenuChanged?: () => void;
}

type AdminTab = 'foods' | 'combos' | 'platters' | 'submissions' | 'suggestions' | 'settings';

export function SunnyAdminPage({ onBackHome, onMenuChanged }: SunnyAdminPageProps) {
  const [authenticated, setAuthenticated] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('foods');
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<PollSettings | null>(null);
  const [resetText, setResetText] = useState('');

  // New platter form
  const [platterName, setPlatterName] = useState('');
  const [platterDesc, setPlatterDesc] = useState('');
  const [platterPrice, setPlatterPrice] = useState('');
  const [platterIngs, setPlatterIngs] = useState<string[]>([]);
  const [platterImg, setPlatterImg] = useState('');
  const [platterPreviewFailed, setPlatterPreviewFailed] = useState(false);
  const [uploadingPlatter, setUploadingPlatter] = useState(false);

  const platterUrlValid = isValidImageUrl(platterImg);

  function showFeedback(kind: 'ok' | 'err', text: string) {
    setFeedback({ kind, text });
    window.setTimeout(() => setFeedback((prev) => (prev?.text === text ? null : prev)), 4000);
  }

  async function loadOverview() {
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
      setSettingsDraft(data.settings);
      onMenuChanged?.();
    } catch (err) {
      showFeedback('err', err instanceof Error ? err.message : 'Unable to load admin overview.');
    }
  }

  useEffect(() => {
    api
      .getAdminStatus()
      .then((s) => {
        setAuthenticated(s.admin_authenticated);
        setConfigured(s.admin_configured);
        if (s.admin_authenticated) void loadOverview();
      })
      .finally(() => setLoadingStatus(false));
  }, []);

  async function handleAuth(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    try {
      if (!configured) {
        await api.claimAdminPassword(password);
        setConfigured(true);
        setAuthenticated(true);
      } else {
        await api.loginAdmin(password);
        setAuthenticated(true);
      }
      setPassword('');
      await loadOverview();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  }

  if (loadingStatus) {
    return (
      <div className="min-h-screen bg-[#FFF9EF] flex items-center justify-center p-6">
        <p className="text-sm text-[#586B5D]">Loading customization studio…</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#FFF9EF] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#EAE1CE] bg-white p-6 sm:p-8 shadow-sm">
          <button
            type="button"
            onClick={onBackHome}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#586B5D] hover:text-[#246A42]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Picnic App
          </button>

          <h1 className="font-display text-2xl font-semibold text-[#1F3024]">
            {configured ? 'Admin Studio' : 'Set Up Admin Password'}
          </h1>
          <p className="mt-1 text-sm text-[#586B5D]">
            {configured
              ? 'Enter the server-verified admin password to customize food items, combination images, platters, and live voting controls.'
              : 'First-time setup: create the admin password for /sunny (hashed securely on the server). You can also set SUNNY_ADMIN_PASSWORD in Secrets.'}
          </p>

          <form onSubmit={handleAuth} className="mt-5 space-y-4">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#586B5D]" />
              <input
                type="password"
                required
                minLength={configured ? 1 : 6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Admin password"
                className="min-h-[46px] w-full rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] pl-10 pr-4 text-sm focus:border-[#246A42] focus:bg-white focus:outline-none"
              />
            </div>

            {authError && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{authError}</p>
            )}

            <button
              type="submit"
              className="min-h-[46px] w-full rounded-xl bg-[#246A42] text-sm font-semibold text-white hover:bg-[#1B5333]"
            >
              {configured ? 'Unlock /sunny' : 'Set Password & Unlock'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const itemNameMap = new Map((overview?.food_items || []).map((i) => [i.item_id, i.name]));

  return (
    <div className="min-h-screen bg-[#FFF9EF] pb-16">
      <header className="sticky top-0 z-30 border-b border-[#EAE1CE] bg-[#FFF9EF]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#EAE1CE] bg-white text-[#1F3024]"
              aria-label="Back to picnic app"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <h1 className="font-display text-lg font-semibold text-[#1F3024] whitespace-nowrap">
              Picnic Studio (/sunny)
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/api/admin/export-csv"
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#EAE1CE] bg-white px-3 text-xs font-semibold text-[#1F3024]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
            <button
              type="button"
              onClick={async () => {
                await api.logoutAdmin();
                setAuthenticated(false);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#EAE1CE] bg-white px-3 text-xs font-semibold text-[#586B5D]"
            >
              <Lock className="h-3.5 w-3.5" />
              Lock
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5">
        {/* Scrollable Admin Tabs */}
        <div className="hide-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-[#EAF4EC] p-1">
          {(
            [
              ['foods', 'Food Items'],
              ['combos', 'Combo Images'],
              ['platters', 'Platters'],
              ['submissions', `Votes (${overview?.response_count ?? 0})`],
              ['suggestions', `Suggestions (${overview?.suggestions.length ?? 0})`],
              ['settings', 'Controls'],
            ] as Array<[AdminTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                tab === id ? 'bg-white text-[#1F3024] shadow-xs' : 'text-[#586B5D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {overview && overview.rtdb_status !== 'connected' && (
          <div className="rounded-2xl border border-amber-300 bg-[#FFF3CC] px-4 py-3 text-xs leading-relaxed text-[#5A4817]">
            <p className="font-semibold text-[#3F310A]">
              {overview.rtdb_status === 'error'
                ? 'Firebase Realtime Database sync error'
                : 'Firebase Realtime Database is not connected yet'}
            </p>
            <p className="mt-0.5">
              {overview.rtdb_status === 'error'
                ? overview.rtdb_error || 'Check your Firebase credentials in Secrets.'
                : 'Data is currently saving to the local server file only (which resets on redeploy). Add FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_DATABASE_SECRET in AI Studio Secrets so every vote and edit saves permanently to Firebase (ramna-477f6).'}
            </p>
          </div>
        )}

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'border-[#246A42]/30 bg-[#EAF4EC] text-[#1F3024]'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {overview && tab === 'foods' && (
          <AdminFoodManager items={overview.food_items} onChanged={loadOverview} onFeedback={showFeedback} />
        )}

        {overview && tab === 'combos' && (
          <CombinationImageManager
            combinations={overview.combination_images}
            foodItems={overview.food_items}
            onChanged={loadOverview}
            onFeedback={showFeedback}
          />
        )}

        {overview && tab === 'platters' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleanUrl = platterImg.trim();
                if (!isValidImageUrl(cleanUrl)) {
                  showFeedback('err', 'Platter image URL must start with https:// or http:// (or leave blank).');
                  return;
                }
                try {
                  await api.createPlatter({
                    name: platterName.trim(),
                    description: platterDesc.trim(),
                    ingredient_ids: platterIngs,
                    image_url: cleanUrl,
                    price_override: platterPrice ? Number(platterPrice) : null,
                  });
                  setPlatterName('');
                  setPlatterDesc('');
                  setPlatterPrice('');
                  setPlatterIngs([]);
                  setPlatterImg('');
                  setPlatterPreviewFailed(false);
                  await loadOverview();
                  showFeedback('ok', 'Added new ready-made platter!');
                } catch (err) {
                  showFeedback('err', err instanceof Error ? err.message : 'Failed to create platter.');
                }
              }}
              className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-4"
            >
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1F3024]">Add Ready-Made Platter</h3>
                <p className="text-xs text-[#586B5D]">
                  Upload a photo directly from your device or paste an external <span className="font-mono">https://</span> URL.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  required
                  placeholder="Platter name"
                  value={platterName}
                  onChange={(e) => setPlatterName(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Price override (optional)"
                  value={platterPrice}
                  onChange={(e) => setPlatterPrice(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 font-mono text-sm tabular-nums"
                />
                <label className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#246A42] bg-[#EAF4EC]/70 px-3 text-xs font-semibold text-[#246A42] hover:bg-[#EAF4EC]">
                  {uploadingPlatter ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                  {uploadingPlatter ? 'Uploading…' : platterImg ? 'Replace Photo' : 'Upload Platter Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    disabled={uploadingPlatter}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingPlatter(true);
                      try {
                        const url = await api.uploadFoodImage(file);
                        setPlatterImg(url);
                        setPlatterPreviewFailed(false);
                        showFeedback('ok', 'Platter photo uploaded!');
                      } catch (err) {
                        showFeedback('err', err instanceof Error ? err.message : 'Upload failed.');
                      } finally {
                        setUploadingPlatter(false);
                      }
                    }}
                  />
                </label>
                <div className="relative sm:col-span-3">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#586B5D]" />
                  <input
                    type="text"
                    inputMode="url"
                    value={platterImg}
                    onChange={(e) => {
                      setPlatterImg(e.target.value);
                      setPlatterPreviewFailed(false);
                    }}
                    placeholder="Or paste platter image URL (https://...)"
                    className={`min-h-[42px] w-full rounded-xl border bg-[#FFF9EF] pl-9 pr-8 text-xs ${
                      platterUrlValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
                    }`}
                  />
                  {platterImg && (
                    <button
                      type="button"
                      aria-label="Clear platter image URL"
                      onClick={() => {
                        setPlatterImg('');
                        setPlatterPreviewFailed(false);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#586B5D]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <input
                  placeholder="Short description"
                  value={platterDesc}
                  onChange={(e) => setPlatterDesc(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm sm:col-span-3"
                />
              </div>

              {(platterImg.trim() || !platterUrlValid) && (
                <div className="flex items-center gap-3 rounded-xl border border-[#EAE1CE] bg-[#FFF9EF]/70 p-2.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#FFF3CC]/70 text-xl">
                    {platterUrlValid && platterImg.trim() && !platterPreviewFailed ? (
                      <img
                        src={platterImg.trim()}
                        alt="Platter preview"
                        referrerPolicy="no-referrer"
                        onError={() => setPlatterPreviewFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>🍱</span>
                    )}
                  </div>
                  <p className={`text-xs ${!platterUrlValid || platterPreviewFailed ? 'text-red-700' : 'text-[#586B5D]'}`}>
                    {!platterUrlValid
                      ? 'Invalid image URL. Use an https:// or http:// link.'
                      : platterPreviewFailed
                        ? 'Preview failed to load — guests will see the fallback platter icon.'
                        : 'Platter image URL ready!'}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {overview.food_items
                  .filter((i) => i.category !== 'breakfast' && i.category !== 'evening')
                  .map((i) => {
                    const active = platterIngs.includes(i.item_id);
                    return (
                      <button
                        key={i.item_id}
                        type="button"
                        onClick={() =>
                          setPlatterIngs((prev) =>
                            prev.includes(i.item_id) ? prev.filter((x) => x !== i.item_id) : [...prev, i.item_id],
                          )
                        }
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium ${
                          active ? 'border-[#246A42] bg-[#246A42] text-white' : 'border-[#EAE1CE] bg-[#FFF9EF]'
                        }`}
                      >
                        {i.name}
                      </button>
                    );
                  })}
              </div>
              <button
                type="submit"
                disabled={!platterUrlValid}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#246A42] px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Save Platter
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {overview.platters.map((p) => (
                <EditablePlatterCard
                  key={p.platter_id}
                  platter={p}
                  itemNameMap={itemNameMap}
                  onChanged={loadOverview}
                  onFeedback={showFeedback}
                />
              ))}
            </div>
          </div>
        )}

        {overview && tab === 'submissions' && (
          <AdminVotesManager
            submissions={overview.submissions}
            participants={overview.participants}
            foodItems={overview.food_items}
            onChanged={loadOverview}
            onFeedback={showFeedback}
          />
        )}

        {overview && tab === 'suggestions' && (
          <AdminSuggestionsManager
            suggestions={overview.suggestions}
            onChanged={loadOverview}
            onFeedback={showFeedback}
          />
        )}

        {settingsDraft && tab === 'settings' && (
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-4">
              <h3 className="font-display text-xl font-semibold text-[#1F3024]">Live Picnic Controls</h3>
              <label className="flex items-center justify-between gap-4 text-sm">
                <span>Voting Open</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.voting_open}
                  onChange={async (e) => {
                    await api.updateSettings({ voting_open: e.target.checked });
                    await loadOverview();
                    showFeedback('ok', 'Voting status updated live.');
                  }}
                  className="h-5 w-5 accent-[#246A42]"
                />
              </label>
              <label className="flex items-center justify-between gap-4 border-t border-[#EAE1CE] pt-3 text-sm">
                <span>Menu Finalized Banner</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.menu_finalized}
                  onChange={async (e) => {
                    await api.updateSettings({ menu_finalized: e.target.checked });
                    await loadOverview();
                    showFeedback('ok', 'Menu finalized state updated.');
                  }}
                  className="h-5 w-5 accent-[#246A42]"
                />
              </label>
              <label className="flex items-center justify-between gap-4 border-t border-[#EAE1CE] pt-3 text-sm">
                <span>Allow Multiple Rice/Main Bases</span>
                <input
                  type="checkbox"
                  checked={settingsDraft.allow_multiple_lunch_bases}
                  onChange={async (e) => {
                    await api.updateSettings({ allow_multiple_lunch_bases: e.target.checked });
                    await loadOverview();
                    showFeedback('ok', 'Lunch base selection rule updated.');
                  }}
                  className="h-5 w-5 accent-[#246A42]"
                />
              </label>
              <div className="grid grid-cols-3 gap-3 border-t border-[#EAE1CE] pt-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#586B5D]">Water (৳)</label>
                  <input
                    type="number"
                    value={settingsDraft.water_budget}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, water_budget: Number(e.target.value) })}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#586B5D]">Group Size</label>
                  <input
                    type="number"
                    value={settingsDraft.group_size}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, group_size: Number(e.target.value) })}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#586B5D]">Collection / p</label>
                  <input
                    type="number"
                    value={settingsDraft.recommended_collection_per_person}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        recommended_collection_per_person: Number(e.target.value),
                      })
                    }
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await api.updateSettings({
                    water_budget: settingsDraft.water_budget,
                    group_size: settingsDraft.group_size,
                    recommended_collection_per_person: settingsDraft.recommended_collection_per_person,
                  });
                  await loadOverview();
                  showFeedback('ok', 'Budget settings saved.');
                }}
                className="min-h-[42px] rounded-xl bg-[#246A42] px-4 text-xs font-semibold text-white"
              >
                Save Settings
              </button>
            </section>

            <section className="rounded-2xl border border-red-200 bg-red-50/40 p-5 space-y-3">
              <h3 className="font-display text-xl font-semibold text-red-900">Reset All Responses</h3>
              <p className="text-xs text-red-900/80">
                Type <strong>RESET</strong> to clear submitted votes while preserving your menu, platters, and combo images.
              </p>
              <div className="flex gap-2">
                <input
                  value={resetText}
                  onChange={(e) => setResetText(e.target.value)}
                  placeholder="Type RESET"
                  className="min-h-[42px] flex-1 rounded-xl border border-red-200 bg-white px-3 font-mono text-sm uppercase"
                />
                <button
                  type="button"
                  disabled={resetText.trim() !== 'RESET'}
                  onClick={async () => {
                    await api.resetPoll(resetText, false);
                    setResetText('');
                    await loadOverview();
                    showFeedback('ok', 'All votes cleared.');
                  }}
                  className="min-h-[42px] rounded-xl bg-red-700 px-4 text-xs font-semibold text-white disabled:opacity-40"
                >
                  Reset
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-3 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#1F3024]">Firebase Database Sync</h3>
                  <p className="text-xs text-[#586B5D]">
                    {overview?.rtdb_status === 'connected'
                      ? `Connected to ramna-477f6 · Last synced ${overview.rtdb_last_sync_at ? new Date(overview.rtdb_last_sync_at).toLocaleTimeString() : 'just now'}`
                      : overview?.rtdb_status === 'error'
                        ? overview.rtdb_error || 'Sync failed — check credentials.'
                        : 'Waiting for FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_DATABASE_SECRET in AI Studio Secrets.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.syncFirebaseNow();
                      await loadOverview();
                      showFeedback('ok', 'Synced all data to Firebase Realtime Database!');
                    } catch (err) {
                      showFeedback('err', err instanceof Error ? err.message : 'Firebase sync failed.');
                    }
                  }}
                  className="min-h-[38px] rounded-xl border border-[#246A42] bg-[#EAF4EC] px-3.5 text-xs font-semibold text-[#246A42] hover:bg-[#DCEFE0]"
                >
                  Sync to Firebase Now
                </button>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function AdminVotesManager({
  submissions,
  participants,
  foodItems,
  onChanged,
  onFeedback,
}: {
  submissions: AnonymousSubmissionView[];
  participants: ParticipantProfile[];
  foodItems: FoodItem[];
  onChanged: () => Promise<void>;
  onFeedback: (kind: 'ok' | 'err', text: string) => void;
}) {
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editItems, setEditItems] = useState<Record<string, number>>({});
  const [addItemId, setAddItemId] = useState<string>('');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [assignTargets, setAssignTargets] = useState<Record<string, string>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const itemMap = new Map(foodItems.map((i) => [i.item_id, i]));
  const activeItems = foodItems.filter((i) => i.active);
  const subByUid = new Map(submissions.map((s) => [s.uid, s]));
  const guestSubmissions = submissions.filter((s) => s.is_guest);

  function startEdit(uid: string, initialItems: Record<string, number>) {
    setConfirmDeleteUid(null);
    setConfirmClearAll(false);
    setEditingUid(uid);
    setEditItems({ ...initialItems });
    setAddItemId('');
  }

  function adjustQty(itemId: string, delta: number) {
    const maxQty = itemMap.get(itemId)?.max_qty ?? 5;
    setEditItems((prev) => {
      const next = (prev[itemId] || 0) + delta;
      const copy = { ...prev };
      if (next <= 0) delete copy[itemId];
      else copy[itemId] = Math.min(maxQty, next);
      return copy;
    });
  }

  async function saveEdit(uid: string, displayName: string, isNew: boolean) {
    setBusyUid(uid);
    try {
      await api.updateAdminResponse(uid, editItems);
      setEditingUid(null);
      await onChanged();
      onFeedback('ok', isNew ? `Added vote for ${displayName}!` : `Updated ${displayName}'s vote live!`);
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Could not save vote.');
    } finally {
      setBusyUid(null);
    }
  }

  async function handleAssign(uid: string) {
    const target = assignTargets[uid];
    if (!target) {
      onFeedback('err', 'Choose a member first.');
      return;
    }
    setBusyUid(uid);
    try {
      await api.assignAdminResponse(uid, target);
      await onChanged();
      onFeedback('ok', `Assigned vote to ${participants.find((p) => p.id === target)?.name || target}!`);
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Could not reassign vote.');
    } finally {
      setBusyUid(null);
    }
  }

  async function handleDelete(uid: string, displayName: string) {
    setBusyUid(uid);
    try {
      await api.deleteAdminResponse(uid);
      setConfirmDeleteUid(null);
      await onChanged();
      onFeedback('ok', `Deleted ${displayName}'s vote.`);
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Could not delete vote.');
    } finally {
      setBusyUid(null);
    }
  }

  async function handleClearAll() {
    setBusyUid('__all__');
    try {
      await api.resetPoll('RESET', false);
      setConfirmClearAll(false);
      setEditingUid(null);
      await onChanged();
      onFeedback('ok', 'All votes have been cleared.');
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Could not clear votes.');
    } finally {
      setBusyUid(null);
    }
  }

  function renderInlineEditor(uid: string, displayName: string, isNew: boolean) {
    const isBusy = busyUid === uid;
    const availableToAdd = activeItems.filter((i) => !editItems[i.item_id]);

    return (
      <div className="rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] p-3.5 space-y-3">
        {Object.keys(editItems).length === 0 ? (
          <p className="text-xs text-[#586B5D]">Pick items below to build {displayName}’s vote.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(editItems).map(([id, qty]) => {
              const info = itemMap.get(id);
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#EAE1CE] bg-white px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#1F3024]">
                      {info?.name || id}
                    </p>
                    <p className="font-mono text-[10px] text-[#586B5D]">
                      {formatBDT(info?.price || 0)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => adjustQty(id, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-[#EAE1CE] bg-[#FFF9EF]"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center font-mono text-xs font-bold tabular-nums">{qty}</span>
                    <button
                      type="button"
                      onClick={() => adjustQty(id, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-[#246A42] text-white"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {availableToAdd.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={addItemId}
              onChange={(e) => setAddItemId(e.target.value)}
              className="min-h-[36px] flex-1 rounded-lg border border-[#EAE1CE] bg-white px-2.5 text-xs"
            >
              <option value="">+ Add food item…</option>
              {availableToAdd.map((item) => (
                <option key={item.item_id} value={item.item_id}>
                  {item.name} ({formatBDT(item.price)})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!addItemId}
              onClick={() => {
                if (!addItemId) return;
                adjustQty(addItemId, 1);
                setAddItemId('');
              }}
              className="min-h-[36px] rounded-lg border border-[#246A42] bg-white px-3 text-xs font-semibold text-[#246A42] disabled:opacity-40"
            >
              Add
            </button>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-[#EAE1CE] pt-2.5">
          <button
            type="button"
            onClick={() => setEditingUid(null)}
            className="min-h-[36px] rounded-lg border border-[#EAE1CE] bg-white px-3 text-xs font-semibold text-[#586B5D]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy || Object.keys(editItems).length === 0}
            onClick={() => void saveEdit(uid, displayName, isNew)}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#246A42] px-3.5 text-xs font-semibold text-white disabled:opacity-40"
          >
            <Check className="h-3.5 w-3.5" />
            {isNew ? 'Save Vote' : 'Save Changes'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* All 8 Members Overview & Manager */}
      <section className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1F3024]">
              Everyone’s Votes ({submissions.length}/{participants.length})
            </h3>
            <p className="text-xs text-[#586B5D]">
              View, add, edit, or delete votes for each of the 8 picnic members live.
            </p>
          </div>

          {submissions.length > 0 && (
            !confirmClearAll ? (
              <button
                type="button"
                disabled={busyUid === '__all__'}
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All Votes
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1">
                <span className="text-[11px] font-semibold text-red-800">Clear all {submissions.length}?</span>
                <button
                  type="button"
                  disabled={busyUid === '__all__'}
                  onClick={() => void handleClearAll()}
                  className="rounded-md bg-red-700 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#586B5D]"
                >
                  Cancel
                </button>
              </div>
            )
          )}
        </div>

        <div className="divide-y divide-[#EAE1CE]/80">
          {participants.map((member) => {
            const sub = subByUid.get(member.id);
            const isEditing = editingUid === member.id;
            const isConfirmingDelete = confirmDeleteUid === member.id;
            const isBusy = busyUid === member.id;

            return (
              <div key={member.id} className="py-3.5 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/10"
                        style={{ backgroundColor: member.color }}
                      />
                      {member.emoji && <span className="text-sm leading-none">{member.emoji}</span>}
                      <span className="font-display text-base font-semibold text-[#1F3024]">
                        {member.name}
                      </span>
                      {sub ? (
                        <>
                          <span className="rounded-md bg-[#EAF4EC] px-1.5 py-0.5 text-[10px] font-semibold text-[#246A42] capitalize">
                            {sub.status}
                          </span>
                          <span className="font-mono text-sm font-semibold text-[#246A42] tabular-nums">
                            {formatBDT(sub.estimated_cost)}
                          </span>
                        </>
                      ) : (
                        <span className="text-[11px] font-medium text-[#8B7E64]">
                          No vote yet
                        </span>
                      )}
                    </div>

                    {sub && (
                      <p className="text-xs leading-relaxed text-[#586B5D]">
                        {Object.entries(sub.items)
                          .map(([id, qty]) => `${itemMap.get(id)?.name || id} ×${qty}`)
                          .join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => (isEditing ? setEditingUid(null) : startEdit(member.id, sub?.items || {}))}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                        sub
                          ? 'border border-[#EAE1CE] bg-white text-[#1F3024] hover:border-[#246A42]'
                          : 'bg-[#246A42] text-white hover:bg-[#1B5333]'
                      }`}
                    >
                      {sub ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      {isEditing ? 'Close' : sub ? 'Edit' : 'Add Vote'}
                    </button>

                    {sub && (
                      !isConfirmingDelete ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingUid(null);
                            setConfirmDeleteUid(member.id);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                          <span className="text-[11px] font-semibold text-red-800">Sure?</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(member.id, member.name)}
                            className="rounded-md bg-red-700 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUid(null)}
                            className="rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#586B5D]"
                          >
                            Cancel
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>

                {isEditing && renderInlineEditor(member.id, member.name, !sub)}
              </div>
            );
          })}
        </div>
      </section>

      {/* Guest / Imported Entries (shown only when present) */}
      {guestSubmissions.length > 0 && (
        <section className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#1F3024]">
              Unassigned Guest Entries ({guestSubmissions.length})
            </h3>
            <p className="text-xs text-[#586B5D]">
              Assign any guest vote to one of the 8 members or remove it.
            </p>
          </div>
          <div className="divide-y divide-[#EAE1CE]/80">
            {guestSubmissions.map((s) => {
              const isEditing = editingUid === s.uid;
              const isConfirmingDelete = confirmDeleteUid === s.uid;
              const isBusy = busyUid === s.uid;
              return (
                <div key={s.uid} className="py-3.5 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="h-3 w-3 shrink-0 rounded-full bg-[#8A8374]" />
                        <span className="font-display text-base font-semibold text-[#1F3024]">
                          {s.participant_name}
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#246A42] tabular-nums">
                          {formatBDT(s.estimated_cost)}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#586B5D]">
                        {Object.entries(s.items)
                          .map(([id, qty]) => `${itemMap.get(id)?.name || id} ×${qty}`)
                          .join(', ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`Assign ${s.participant_name} to a member`}
                          value={assignTargets[s.uid] || ''}
                          onChange={(e) => setAssignTargets((prev) => ({ ...prev, [s.uid]: e.target.value }))}
                          className="min-h-[34px] rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2 text-xs text-[#1F3024]"
                        >
                          <option value="">Assign to…</option>
                          {participants.map((p) => (
                            <option key={p.id} value={p.id} disabled={p.has_voted}>
                              {p.name}{p.has_voted ? ' (voted)' : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isBusy || !assignTargets[s.uid]}
                          onClick={() => void handleAssign(s.uid)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#246A42] px-2.5 text-xs font-semibold text-white disabled:opacity-40"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Assign
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => (isEditing ? setEditingUid(null) : startEdit(s.uid, s.items))}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#EAE1CE] bg-white px-2.5 text-xs font-semibold text-[#1F3024] hover:border-[#246A42]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {isEditing ? 'Close' : 'Edit'}
                      </button>
                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingUid(null);
                            setConfirmDeleteUid(s.uid);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                          <span className="text-[11px] font-semibold text-red-800">Sure?</span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(s.uid, s.participant_name)}
                            className="rounded-md bg-red-700 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUid(null)}
                            className="rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#586B5D]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  {isEditing && renderInlineEditor(s.uid, s.participant_name, false)}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function AdminSuggestionsManager({
  suggestions,
  onChanged,
  onFeedback,
}: {
  suggestions: AdminOverviewPayload['suggestions'];
  onChanged: () => Promise<void>;
  onFeedback: (kind: 'ok' | 'err', text: string) => void;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <section className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-3">
      <h3 className="font-display text-xl font-semibold text-[#1F3024]">
        Suggested Foods ({suggestions.length})
      </h3>
      {suggestions.length === 0 ? (
        <p className="text-sm text-[#586B5D]">No community suggestions yet.</p>
      ) : (
        <div className="divide-y divide-[#EAE1CE]/70">
          {suggestions.map((sug) => {
            const confirming = confirmDeleteId === sug.suggestion_id;
            return (
              <div key={sug.suggestion_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#1F3024]">
                    {sug.name}{' '}
                    <span className="font-mono text-xs text-[#246A42]">{formatBDT(sug.estimated_price)}</span>
                  </p>
                  <p className="text-xs text-[#586B5D] capitalize">
                    {sug.category} · {sug.status} · +{sug.upvotes} / -{sug.downvotes}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.updateSuggestionStatus(sug.suggestion_id, 'approved', true);
                      await onChanged();
                      onFeedback('ok', 'Approved and added to official menu.');
                    }}
                    className="min-h-[36px] rounded-lg bg-[#246A42] px-3 text-xs font-semibold text-white"
                  >
                    Approve & Add
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.updateSuggestionStatus(sug.suggestion_id, 'rejected', false);
                      await onChanged();
                      onFeedback('ok', 'Suggestion rejected.');
                    }}
                    className="min-h-[36px] rounded-lg border border-amber-200 px-3 text-xs font-semibold text-amber-800"
                  >
                    Reject
                  </button>
                  {!confirming ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(sug.suggestion_id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                      <span className="text-[11px] font-semibold text-red-800">Sure?</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteAdminSuggestion(sug.suggestion_id);
                          setConfirmDeleteId(null);
                          await onChanged();
                          onFeedback('ok', 'Suggestion deleted.');
                        }}
                        className="rounded-md bg-red-700 px-2 py-1 text-[11px] font-semibold text-white"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#586B5D]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function EditablePlatterCard({
  platter,
  itemNameMap,
  onChanged,
  onFeedback,
}: {
  platter: PredefinedPlatter;
  itemNameMap: Map<string, string>;
  onChanged: () => Promise<void>;
  onFeedback: (kind: 'ok' | 'err', text: string) => void;
}) {
  const [urlDraft, setUrlDraft] = useState(platter.image_url);
  const [imgFailed, setImgFailed] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setUrlDraft(platter.image_url);
    setImgFailed(false);
  }, [platter.image_url]);

  const urlValid = isValidImageUrl(urlDraft);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#EAE1CE] bg-white">
      <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-[#FFF3CC]/45">
        {urlValid && urlDraft.trim() && !imgFailed ? (
          <img
            key={urlDraft.trim()}
            src={urlDraft.trim()}
            alt={platter.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-4xl">🍱</span>
        )}
      </div>

      <div className="p-3.5 space-y-2.5">
        <div className="flex justify-between gap-2">
          <p className="font-semibold text-[#1F3024]">{platter.name}</p>
          <button
            type="button"
            onClick={async () => {
              try {
                await api.deletePlatter(platter.platter_id);
                await onChanged();
                onFeedback('ok', 'Platter removed.');
              } catch (err) {
                onFeedback('err', err instanceof Error ? err.message : 'Delete failed.');
              }
            }}
            aria-label={`Delete ${platter.name}`}
            className="text-[#586B5D] hover:text-red-700"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[11px] text-[#586B5D]">
          {platter.ingredient_ids.map((id) => itemNameMap.get(id) || id).join(', ')}
        </p>

        <div className="space-y-1.5 border-t border-[#EAE1CE]/70 pt-2">
          <label className="flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#246A42] bg-[#EAF4EC]/70 text-[11px] font-semibold text-[#246A42] hover:bg-[#EAF4EC]">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            {uploading ? 'Uploading & Saving…' : 'Upload New Photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploading(true);
                try {
                  const uploadedUrl = await api.uploadFoodImage(file);
                  await api.updatePlatter(platter.platter_id, { image_url: uploadedUrl });
                  setUrlDraft(uploadedUrl);
                  setImgFailed(false);
                  await onChanged();
                  onFeedback('ok', `Updated photo for ${platter.name} live!`);
                } catch (err) {
                  onFeedback('err', err instanceof Error ? err.message : 'Upload failed.');
                } finally {
                  setUploading(false);
                }
              }}
            />
          </label>

          <input
            type="text"
            inputMode="url"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              setImgFailed(false);
            }}
            placeholder="Platter image URL (https://...)"
            aria-label={`Image URL for ${platter.name}`}
            className={`min-h-[34px] w-full rounded-lg border bg-[#FFF9EF] px-2.5 text-[11px] ${
              urlValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
            }`}
          />
          <button
            type="button"
            disabled={!urlValid || uploading}
            onClick={async () => {
              try {
                await api.updatePlatter(platter.platter_id, { image_url: urlDraft.trim() });
                await onChanged();
                onFeedback('ok', `Updated photo URL for ${platter.name} live!`);
              } catch (err) {
                onFeedback('err', err instanceof Error ? err.message : 'Update failed.');
              }
            }}
            className="min-h-[34px] w-full rounded-lg bg-[#246A42] text-[11px] font-semibold text-white hover:bg-[#1B5333] disabled:opacity-50"
          >
            Update Image URL
          </button>
        </div>
      </div>
    </div>
  );
}
