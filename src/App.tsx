import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Coffee, Lightbulb, Sunrise, UtensilsCrossed } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { FoodItem, LiveStatePayload, PredefinedPlatter, SuggestionCategory, VoteDirection } from './shared/types';
import { ASSETS } from './shared/types';
import { api } from './lib/api';
import { ensureAnonymousUser } from './lib/firebase';
import { BreakfastBucket } from './components/BreakfastBucket';
import { InteractiveLunchPlate } from './components/InteractiveLunchPlate';
import { PlatterSelector } from './components/PlatterSelector';
import { EveningFoodSelector } from './components/EveningFoodSelector';
import { MealSummary } from './components/MealSummary';
import { LiveVotingDashboard } from './components/LiveVotingDashboard';
import { SuggestionBoard } from './components/SuggestionBoard';
import { SunnyAdminPage } from './components/SunnyAdminPage';

type MainTab = 'breakfast' | 'lunch' | 'evening' | 'votes' | 'suggest';

const DRAFT_STORAGE_KEY = 'ramna_picnic_draft_v2';

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [activeTab, setActiveTab] = useState<MainTab>('breakfast');
  const [state, setState] = useState<LiveStatePayload | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Draft selections (persisted locally so navigating tabs never loses choices)
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) return JSON.parse(saved).items || {};
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const [activePlatterId, setActivePlatterId] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) return JSON.parse(saved).platterId || null;
    } catch {
      // ignore
    }
    return null;
  });

  function showToast(kind: 'ok' | 'err', text: string) {
    setToast({ kind, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 3600);
  }

  // Listen to browser navigation for /sunny SPA route
  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Persist draft selections locally
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ items: selectedQty, platterId: activePlatterId }));
    } catch {
      // ignore quota errors
    }
  }, [selectedQty, activePlatterId]);

  // Automatic Firebase Anonymous Authentication + Initial Live State Load
  const initSession = useCallback(async () => {
    setAuthError(null);
    try {
      const user = await ensureAnonymousUser();
      setUid(user.uid);
      setAuthReady(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Anonymous sign-in could not connect.');
    }
    try {
      const live = await api.getState();
      setState(live);
      if (live.my_response) {
        setSelectedQty(live.my_response.items);
        setActivePlatterId(live.my_response.selected_platter_id);
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not load picnic menu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void initSession();
  }, [initSession]);

  const refreshLiveState = useCallback(async () => {
    try {
      const live = await api.getState();
      setState((prev) => {
        if (!prev) return live;
        return {
          ...live,
          my_response: live.my_response ?? prev.my_response,
        };
      });
    } catch {
      // keep existing UI state if offline momentarily
    }
  }, []);

  // Real-time SSE updates (instant menu/photo/vote sync across all devices)
  useEffect(() => {
    if (loading) return;
    const url = uid ? `/api/events?uid=${encodeURIComponent(uid)}` : '/api/events';
    const source = new EventSource(url);
    source.addEventListener('state', (evt) => {
      try {
        const incoming = JSON.parse((evt as MessageEvent).data) as LiveStatePayload;
        setState((prev) => {
          if (!prev) return incoming;
          if (incoming.version < prev.version) return prev;
          return {
            ...incoming,
            my_response: incoming.my_response ?? prev.my_response,
          };
        });
      } catch {
        // ignore bad chunk
      }
    });
    source.onerror = () => {
      void refreshLiveState();
    };
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshLiveState();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      source.close();
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [loading, uid, refreshLiveState]);

  // Selection Handlers
  function handleChangeQty(item: FoodItem, delta: number) {
    setSelectedQty((prev) => {
      const current = prev[item.item_id] || 0;
      const next = Math.max(0, Math.min(item.max_qty, current + delta));
      const copy = { ...prev };
      if (next <= 0) delete copy[item.item_id];
      else copy[item.item_id] = next;
      return copy;
    });
    if (item.category === 'lunch_base' || item.category === 'lunch_protein' || item.category === 'lunch_extra') {
      setActivePlatterId(null);
    }
  }

  function handleSelectBase(item: FoodItem) {
    setSelectedQty((prev) => {
      const copy = { ...prev };
      const already = (copy[item.item_id] || 0) > 0;
      // Replace any previous lunch base when single-base mode is active
      if (!state?.settings.allow_multiple_lunch_bases) {
        for (const f of state?.food_items || []) {
          if (f.category === 'lunch_base') delete copy[f.item_id];
        }
      }
      if (!already) copy[item.item_id] = 1;
      return copy;
    });
    setActivePlatterId(null);
  }

  function handleSelectPlatter(platter: PredefinedPlatter) {
    setSelectedQty((prev) => {
      const copy = { ...prev };
      // Clear existing lunch items before loading the ready-made platter
      for (const f of state?.food_items || []) {
        if (f.category === 'lunch_base' || f.category === 'lunch_protein' || f.category === 'lunch_extra' || f.category === 'drinks') {
          delete copy[f.item_id];
        }
      }
      for (const id of platter.ingredient_ids) {
        copy[id] = 1;
      }
      return copy;
    });
    setActivePlatterId(platter.platter_id);
    showToast('ok', `${platter.name} loaded onto your plate! Feel free to customize.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleClearCategory(categories: FoodItem['category'][]) {
    setSelectedQty((prev) => {
      const copy = { ...prev };
      for (const f of state?.food_items || []) {
        if (categories.includes(f.category)) delete copy[f.item_id];
      }
      return copy;
    });
    if (categories.includes('lunch_base')) setActivePlatterId(null);
  }

  async function handleSubmitConfirmed() {
    if (!state) return;
    setSubmitting(true);
    try {
      const res = state.my_response
        ? await api.updateResponse(selectedQty, activePlatterId)
        : await api.submitResponse(selectedQty, activePlatterId);
      setState(res.state);
      showToast(
        'ok',
        state.my_response
          ? 'Updated! Your picnic choices were saved without adding a duplicate vote.'
          : 'Submitted! Your anonymous picnic menu is locked in — revisit anytime to edit.',
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not save your menu.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSuggestion(payload: {
    name: string;
    category: SuggestionCategory;
    estimated_price: number;
    description: string;
  }) {
    const res = await api.createSuggestion(payload);
    setState(res.state);
  }

  async function handleVoteSuggestion(suggestionId: string, vote: VoteDirection | null) {
    const res = await api.voteSuggestion(suggestionId, vote);
    setState(res.state);
  }

  // Private /sunny admin route
  if (pathname === '/sunny' || pathname.startsWith('/sunny/')) {
    return (
      <SunnyAdminPage
        onMenuChanged={() => {
          void refreshLiveState();
        }}
        onBackHome={() => {
          window.history.pushState({}, '', '/');
          setPathname('/');
          void refreshLiveState();
        }}
      />
    );
  }

  if (loading || !state) {
    return (
      <div className="min-h-screen bg-[#FFF9EF] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-2xl font-semibold text-[#1F3024]">Ramna Picnic Planner</p>
          <p className="text-sm text-[#586B5D]">Setting up the picnic blanket…</p>
        </div>
      </div>
    );
  }

  const activePlatterName =
    state.platters.find((p) => p.platter_id === activePlatterId)?.name || null;

  const NAV_TABS: Array<{ id: MainTab; label: string; Icon: typeof Sunrise }> = [
    { id: 'breakfast', label: 'Breakfast', Icon: Sunrise },
    { id: 'lunch', label: 'Lunch', Icon: UtensilsCrossed },
    { id: 'evening', label: 'Evening', Icon: Coffee },
    { id: 'votes', label: 'Votes', Icon: BarChart3 },
    { id: 'suggest', label: 'Suggest', Icon: Lightbulb },
  ];

  const showMealRail = activeTab === 'breakfast' || activeTab === 'lunch' || activeTab === 'evening';

  return (
    <div className="min-h-screen bg-[#FFF9EF] text-[#1F3024] pb-36 lg:pb-12">
      {/* Clean Mobile-First Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#EAE1CE] bg-[#FFF9EF]/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16">
          <button
            type="button"
            onClick={() => setActiveTab('breakfast')}
            className="font-display shrink-0 whitespace-nowrap text-lg font-semibold text-[#1F3024] sm:text-xl"
          >
            Ramna Picnic
          </button>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Main navigation">
            {NAV_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`whitespace-nowrap border-b-2 py-1 text-sm font-medium transition-colors ${
                  activeTab === t.id
                    ? 'border-[#246A42] text-[#1F3024]'
                    : 'border-transparent text-[#586B5D] hover:text-[#1F3024]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0 font-mono text-xs font-semibold text-[#246A42] tabular-nums">
            {state.response_count}/{state.total_participants} voted
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -24, opacity: 0 }}
            className="fixed left-1/2 top-16 z-50 w-[92vw] max-w-md -translate-x-1/2 rounded-2xl border border-[#246A42]/25 bg-[#1F3024] px-4 py-3 text-center text-xs font-medium text-white shadow-xl"
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-4 sm:pt-6">
        {/* Playful Compact Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-[#EAE1CE] bg-[#1F3024]">
          <img
            src={ASSETS.hero}
            alt="Sunny Ramna Park morning picnic blanket"
            referrerPolicy="no-referrer"
            className="h-44 w-full object-cover object-center sm:h-52"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#16251A]/90 via-[#16251A]/45 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-6">
            <p className="text-[11px] font-medium text-[#FFF3CC]">
              {state.settings.menu_finalized
                ? 'Menu Finalized'
                : state.settings.voting_open
                  ? 'Live · Pick your picnic feast'
                  : 'Voting Closed'}
              <span aria-hidden="true"> · </span>
              No login form needed
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-semibold text-white sm:text-3xl">
              Ramna Picnic Menu Builder
            </h1>
            <p className="mt-0.5 text-xs text-white/90 sm:text-sm">
              Fill your breakfast basket, build your lunch plate, or grab a ready-made platter.
            </p>
          </div>
        </section>

        {authError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-[#FFF3CC] px-4 py-3 text-xs text-[#5A4817]">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => void initSession()}
              className="rounded-lg bg-[#246A42] px-3 py-1.5 font-semibold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {/* Main View Area */}
        <div className={showMealRail ? 'grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start' : ''}>
          <div className="space-y-8 min-w-0">
            {activeTab === 'breakfast' && (
              <BreakfastBucket
                items={state.food_items}
                foodStats={state.food_stats}
                selectedQty={selectedQty}
                groupSize={state.settings.group_size}
                totalParticipants={state.total_participants}
                votingOpen={state.settings.voting_open}
                onChangeQty={handleChangeQty}
                onClearBreakfast={() => handleClearCategory(['breakfast'])}
              />
            )}

            {activeTab === 'lunch' && (
              <>
                <InteractiveLunchPlate
                  items={state.food_items}
                  foodStats={state.food_stats}
                  combinationImages={state.combination_images}
                  selectedQty={selectedQty}
                  activePlatterName={activePlatterName}
                  allowMultipleBases={state.settings.allow_multiple_lunch_bases}
                  totalParticipants={state.total_participants}
                  votingOpen={state.settings.voting_open}
                  onSelectBase={handleSelectBase}
                  onChangeQty={handleChangeQty}
                  onClearLunch={() =>
                    handleClearCategory(['lunch_base', 'lunch_protein', 'lunch_extra', 'drinks'])
                  }
                />

                <PlatterSelector
                  platters={state.platters}
                  foodItems={state.food_items}
                  platterStats={state.platter_stats}
                  activePlatterId={activePlatterId}
                  totalParticipants={state.total_participants}
                  votingOpen={state.settings.voting_open}
                  onSelectPlatter={handleSelectPlatter}
                />
              </>
            )}

            {activeTab === 'evening' && (
              <EveningFoodSelector
                items={state.food_items}
                foodStats={state.food_stats}
                selectedQty={selectedQty}
                totalParticipants={state.total_participants}
                votingOpen={state.settings.voting_open}
                onChangeQty={handleChangeQty}
              />
            )}

            {activeTab === 'votes' && <LiveVotingDashboard state={state} />}

            {activeTab === 'suggest' && (
              <SuggestionBoard
                state={state}
                authReady={authReady}
                onCreateSuggestion={handleCreateSuggestion}
                onVoteSuggestion={handleVoteSuggestion}
              />
            )}
          </div>

          {/* Live Summary (desktop rail + mobile floating sheet) */}
          {showMealRail && (
            <MealSummary
              state={state}
              selectedQty={selectedQty}
              activePlatterName={activePlatterName}
              authReady={authReady}
              submitting={submitting}
              onSubmitConfirmed={handleSubmitConfirmed}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 items-center border-t border-[#EAE1CE] bg-[#FFF9EF]/96 px-1 pb-safe backdrop-blur-md md:hidden"
        aria-label="Mobile navigation"
      >
        {NAV_TABS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                active ? 'text-[#246A42]' : 'text-[#586B5D]'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.75} />
              <span className={`text-[10px] leading-tight whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
