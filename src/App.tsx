import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, BarChart3, Coffee, Lightbulb, Sunrise, UtensilsCrossed } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { FoodItem, LiveStatePayload, PredefinedPlatter, SuggestionCategory, VoteDirection } from './shared/types';
import { ASSETS } from './shared/types';
import { api, getStoredMemberId } from './lib/api';
import { ensureAnonymousUser } from './lib/firebase';
import { MemberPickerGate } from './components/MemberPickerGate';
import { BreakfastBucket } from './components/BreakfastBucket';
import { InteractiveLunchPlate } from './components/InteractiveLunchPlate';
import { PlatterSelector } from './components/PlatterSelector';
import { EveningFoodSelector } from './components/EveningFoodSelector';
import { MealSummary } from './components/MealSummary';
import { LiveVotingDashboard } from './components/LiveVotingDashboard';
import { SuggestionBoard } from './components/SuggestionBoard';
import { SunnyAdminPage } from './components/SunnyAdminPage';

type MainTab = 'breakfast' | 'lunch' | 'evening' | 'votes' | 'suggest';

const DRAFT_STORAGE_KEY = 'ramna_picnic_draft_v3';

const CONFETTI_COLORS = ['#246A42', '#E97834', '#F6C445', '#C84B78', '#2B79A8', '#7A54B8'];

function ConfettiBurst({ triggerKey }: { triggerKey: number }) {
  if (triggerKey <= 0) return null;
  const pieces = Array.from({ length: 18 }, (_, i) => {
    const angle = (i / 18) * Math.PI * 2;
    const dist = 70 + (i % 3) * 42;
    return {
      id: `${triggerKey}-${i}`,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 40,
      rotate: (i % 2 === 0 ? 1 : -1) * (120 + i * 24),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 6 + (i % 3) * 3,
    };
  });

  return (
    <div
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none fixed left-1/2 top-1/3 z-50 -translate-x-1/2 -translate-y-1/2"
    >
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: p.y + 80, scale: [0, 1.25, 0.8], opacity: [1, 1, 0], rotate: p.rotate }}
          transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
          style={{
            backgroundColor: p.color,
            width: p.size,
            height: p.size,
          }}
          className="absolute block rounded-full"
        />
      ))}
    </div>
  );
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [activeTab, setActiveTab] = useState<MainTab>('breakfast');
  const [state, setState] = useState<LiveStatePayload | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [switchingMember, setSwitchingMember] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Draft selections (scoped per active member so switching members never leaks drafts)
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.memberId && parsed.memberId === getStoredMemberId()) {
          return parsed.items || {};
        }
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const [activePlatterId, setActivePlatterId] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.memberId && parsed.memberId === getStoredMemberId()) {
          return parsed.platterId || null;
        }
      }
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

  // Persist draft locally for the active member
  useEffect(() => {
    const activeMember = state?.my_participant?.id;
    if (!activeMember) return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ memberId: activeMember, items: selectedQty, platterId: activePlatterId }),
      );
    } catch {
      // ignore quota errors
    }
  }, [state?.my_participant?.id, selectedQty, activePlatterId]);

  const mergeIncomingState = useCallback((prev: LiveStatePayload | null, incoming: LiveStatePayload): LiveStatePayload => {
    if (!prev) return incoming;
    if (incoming.version < prev.version) return prev;
    const prevMemberId = prev.my_participant?.id;
    const refreshedMember =
      incoming.my_participant ??
      (prevMemberId ? incoming.participants.find((p) => p.id === prevMemberId) || prev.my_participant : null);
    return {
      ...incoming,
      my_participant: refreshedMember,
      my_response: incoming.my_response ?? (prevMemberId && refreshedMember?.has_voted ? prev.my_response : null),
    };
  }, []);

  // Load initial live state (and attempt anonymous Firebase auth silently in background)
  const initSession = useCallback(async () => {
    void ensureAnonymousUser()
      .then(() => setAuthReady(true))
      .catch(() => {
        // Selected member ID cookie/header works cross-browser even without anonymous Firebase auth
      });

    try {
      const live = await api.getState();
      setState(live);
      if (live.my_participant) {
        if (live.my_response) {
          setSelectedQty(live.my_response.items);
          setActivePlatterId(live.my_response.selected_platter_id);
        }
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
      setState((prev) => mergeIncomingState(prev, live));
    } catch {
      // keep existing UI state if offline momentarily
    }
  }, [mergeIncomingState]);

  // Real-time SSE updates (instant menu/photo/vote/box-color sync across all devices)
  useEffect(() => {
    if (loading) return;
    const source = new EventSource('/api/events');
    source.addEventListener('state', (evt) => {
      try {
        const incoming = JSON.parse((evt as MessageEvent).data) as LiveStatePayload;
        setState((prev) => mergeIncomingState(prev, incoming));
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
  }, [loading, refreshLiveState, mergeIncomingState]);

  // Member Selection & Box Color Handlers
  async function handleSelectMember(participantId: string) {
    try {
      const res = await api.selectParticipant(participantId);
      setState(res.state);
      // Always load that exact member's saved vote (never carry over previous person's draft)
      if (res.state.my_response) {
        setSelectedQty({ ...res.state.my_response.items });
        setActivePlatterId(res.state.my_response.selected_platter_id);
      } else {
        setSelectedQty({});
        setActivePlatterId(null);
      }
      setSwitchingMember(false);
      if (res.participant) {
        showToast(
          'ok',
          res.state.my_response
            ? `Welcome back, ${res.participant.name}! Your saved vote is loaded.`
            : `Welcome, ${res.participant.name}! Pick your picnic meal below.`,
        );
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not select member.');
    }
  }

  async function handleChangeMemberColor(participantId: string, hex: string) {
    try {
      const res = await api.updateParticipantColor(participantId, hex);
      setState(res.state);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update box color.');
    }
  }

  async function handleChangeMemberEmoji(participantId: string, emoji: string) {
    try {
      const res = await api.updateParticipantEmoji(participantId, emoji);
      setState(res.state);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update emoji.');
    }
  }

  async function handleSwitchMember() {
    setSwitchingMember(true);
    try {
      await api.logoutParticipant();
      setState((prev) => (prev ? { ...prev, my_participant: null, my_response: null } : prev));
      setSelectedQty({});
      setActivePlatterId(null);
    } finally {
      setSwitchingMember(false);
    }
  }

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
      const wasUpdate = Boolean(state.my_response);
      const res = wasUpdate
        ? await api.updateResponse(selectedQty, activePlatterId)
        : await api.submitResponse(selectedQty, activePlatterId);
      setState(res.state);
      setConfettiKey((k) => k + 1);
      showToast(
        'ok',
        wasUpdate
          ? `Updated, ${state.my_participant?.name || 'friend'}! Your single vote is saved.`
          : `Yay ${state.my_participant?.name || 'friend'}! Your picnic menu is locked in.`,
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

  function navigateTo(nextPath: string) {
    window.history.pushState({}, '', nextPath);
    setPathname(nextPath);
  }

  // Private /sunny admin route
  if (pathname === '/sunny' || pathname.startsWith('/sunny/')) {
    return (
      <MotionConfig reducedMotion="user">
        <SunnyAdminPage
          onMenuChanged={() => {
            void refreshLiveState();
          }}
          onBackHome={() => {
            navigateTo('/');
            void refreshLiveState();
          }}
        />
      </MotionConfig>
    );
  }

  if (loading || !state) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#FFF9EF] flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center space-y-2"
          >
            <p className="font-display text-2xl font-semibold text-[#1F3024]">Ramna Picnic Planner</p>
            <p className="text-sm text-[#586B5D]">Setting up the picnic blanket…</p>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  // 8-Member Colored Box Entry Gate BEFORE entering the site
  if (!state.my_participant) {
    return (
      <MotionConfig reducedMotion="user">
        <MemberPickerGate
          participants={state.participants}
          responseCount={state.response_count}
          totalParticipants={state.total_participants}
          currentMemberId={null}
          onSelectMember={handleSelectMember}
          onChangeColor={handleChangeMemberColor}
          onChangeEmoji={handleChangeMemberEmoji}
        />
      </MotionConfig>
    );
  }

  const activeMember = state.my_participant;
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
  const actionReady = Boolean(activeMember || authReady);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#FFF9EF] text-[#1F3024] pb-36 lg:pb-12">
        <ConfettiBurst triggerKey={confettiKey} />

        {/* Clean Mobile-First Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[#EAE1CE] bg-[#FFF9EF]/92 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16">
            <button
              type="button"
              onClick={() => setActiveTab('breakfast')}
              className="font-display shrink-0 whitespace-nowrap text-lg font-semibold text-[#1F3024] sm:text-xl"
            >
              Ramna Picnic
            </button>

            <nav className="hidden items-center gap-6 md:flex" aria-label="Main navigation">
              {NAV_TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`relative whitespace-nowrap py-1.5 text-sm font-medium transition-colors ${
                      active ? 'text-[#1F3024]' : 'text-[#586B5D] hover:text-[#1F3024]'
                    }`}
                  >
                    {t.label}
                    {active && (
                      <motion.span
                        layoutId="desktop-nav-underline"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#246A42]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                disabled={switchingMember}
                onClick={() => void handleSwitchMember()}
                title="Switch member or customize your box"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#EAE1CE] bg-white px-2.5 text-xs font-semibold text-[#1F3024] shadow-2xs transition-colors hover:border-[#246A42]"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeMember.color }}
                />
                {activeMember.emoji && <span className="leading-none">{activeMember.emoji}</span>}
                <span className="max-w-[78px] truncate sm:max-w-none">{activeMember.name}</span>
                <ArrowLeftRight className="h-3 w-3 text-[#586B5D]" />
              </button>

              <motion.div
                key={state.response_count}
                initial={{ scale: 1.15 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                className="hidden sm:block shrink-0 font-mono text-xs font-semibold text-[#246A42] tabular-nums"
              >
                {state.response_count}/{state.total_participants} voted
              </motion.div>
            </div>
          </div>
        </header>

        {/* Toast Notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ y: -24, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -24, opacity: 0, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="fixed left-1/2 top-16 z-50 w-[92vw] max-w-md -translate-x-1/2 rounded-2xl border border-[#246A42]/25 bg-[#1F3024] px-4 py-3 text-center text-xs font-medium text-white shadow-xl"
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>

        <main className="mx-auto max-w-6xl space-y-6 px-4 pt-4 sm:pt-6">
          {/* Playful Compact Hero Banner */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="relative overflow-hidden rounded-3xl border border-[#EAE1CE] bg-[#1F3024]"
          >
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
                    ? `Live · ${state.response_count}/${state.total_participants} voted`
                    : 'Voting Closed'}
                <span aria-hidden="true"> · </span>
                Hi, {activeMember.name}
              </p>
              <h1 className="mt-0.5 font-display text-2xl font-semibold text-white sm:text-3xl">
                Ramna Picnic Menu Builder
              </h1>
              <p className="mt-0.5 text-xs text-white/90 sm:text-sm">
                Fill your breakfast basket, build your lunch plate, or grab a ready-made platter.
              </p>
            </div>
          </motion.section>

          {/* Main View Area with Smooth Tab Transitions */}
          <div className={showMealRail ? 'grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start' : ''}>
            <div className="space-y-8 min-w-0">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="space-y-8"
                >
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
                      authReady={actionReady}
                      onCreateSuggestion={handleCreateSuggestion}
                      onVoteSuggestion={handleVoteSuggestion}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Live Summary (desktop rail + mobile floating sheet) */}
            {showMealRail && (
              <MealSummary
                state={state}
                selectedQty={selectedQty}
                activePlatterName={activePlatterName}
                authReady={actionReady}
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
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                  active ? 'text-[#246A42]' : 'text-[#586B5D]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-x-2 top-0 h-0.5 rounded-full bg-[#246A42]"
                  />
                )}
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.75} />
                <span className={`text-[10px] leading-tight whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </MotionConfig>
  );
}
