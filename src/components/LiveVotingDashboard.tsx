import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { FoodCategory, LiveStatePayload } from '../shared/types';
import { CATEGORY_LABELS, formatBDT } from '../shared/types';

interface LiveVotingDashboardProps {
  state: LiveStatePayload;
}

type FilterKey = 'all' | 'breakfast' | 'lunch' | 'evening';

export function LiveVotingDashboard({ state }: LiveVotingDashboardProps) {
  const { food_stats, platter_stats, response_count, total_participants, budget, suggestions } = state;
  const [filter, setFilter] = useState<FilterKey>('all');
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const markFailed = (url: string) =>
    setFailedImages((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });

  const topPlatters = useMemo(
    () => [...platter_stats].sort((a, b) => b.votes - a.votes),
    [platter_stats],
  );

  const topByCats = (cats: FoodCategory[]) =>
    [...food_stats]
      .filter((s) => cats.includes(s.category) && s.votes > 0)
      .sort((a, b) => b.votes - a.votes)[0] || null;

  const filteredStats = useMemo(() => {
    const list = food_stats.filter((s) => {
      if (filter === 'all') return true;
      if (filter === 'breakfast') return s.category === 'breakfast';
      if (filter === 'evening') return s.category === 'evening' || s.category === 'dessert';
      return s.category === 'lunch_base' || s.category === 'lunch_protein' || s.category === 'lunch_extra' || s.category === 'drinks';
    });
    return [...list].sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
  }, [food_stats, filter]);

  const topBreakfast = topByCats(['breakfast']);
  const topMain = topByCats(['lunch_protein', 'lunch_base']);
  const topEvening = topByCats(['evening', 'dessert']);

  return (
    <div className="space-y-6">
      {/* Live Header Card */}
      <div className="picnic-gingham rounded-3xl border border-[#EAE1CE] bg-white p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#246A42]">Live Community Voting</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F3024] sm:text-3xl">
              {response_count} out of {total_participants} voted
            </h2>
            <p className="mt-1 text-xs text-[#586B5D]">
              Updates live across everyone’s screen. Editing a menu updates the existing vote instead of adding a new one.
            </p>
          </div>
          <div className="rounded-2xl border border-[#EAE1CE] bg-[#FFF3CC]/75 px-4 py-3 text-left sm:text-right">
            <p className="text-[11px] font-medium text-[#6B5416]">Projected Group Budget</p>
            <p className="font-mono text-2xl font-bold text-[#1F3024] tabular-nums">
              {formatBDT(budget.projected_grand_total)}
            </p>
            <p className="font-mono text-[11px] text-[#6B5416] tabular-nums">
              Est. {formatBDT(budget.projected_per_person)} / person incl. water
            </p>
          </div>
        </div>

        {/* Anonymous limitation transparency note */}
        <p className="mt-4 border-t border-[#EAE1CE]/80 pt-3 text-[11px] text-[#586B5D]">
          No names, emails, or phone numbers are collected. Anonymous identities are device/browser-specific.
        </p>
      </div>

      {/* Quick Winners Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#EAE1CE] bg-white p-4">
          <p className="text-xs font-medium text-[#586B5D]">Top Breakfast Pick</p>
          <p className="mt-1 font-display text-xl font-semibold text-[#1F3024]">
            {topBreakfast ? topBreakfast.name : 'Waiting for votes'}
          </p>
          {topBreakfast && (
            <p className="mt-0.5 font-mono text-xs text-[#246A42] tabular-nums">
              {topBreakfast.votes} picks · {topBreakfast.percentage.toFixed(1)}%
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-[#EAE1CE] bg-white p-4">
          <p className="text-xs font-medium text-[#586B5D]">Top Lunch Dish</p>
          <p className="mt-1 font-display text-xl font-semibold text-[#1F3024]">
            {topMain ? topMain.name : 'Waiting for votes'}
          </p>
          {topMain && (
            <p className="mt-0.5 font-mono text-xs text-[#246A42] tabular-nums">
              {topMain.votes} picks · {topMain.percentage.toFixed(1)}%
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-[#EAE1CE] bg-white p-4">
          <p className="text-xs font-medium text-[#586B5D]">Top Evening Favorite</p>
          <p className="mt-1 font-display text-xl font-semibold text-[#1F3024]">
            {topEvening ? topEvening.name : 'Waiting for votes'}
          </p>
          {topEvening && (
            <p className="mt-0.5 font-mono text-xs text-[#246A42] tabular-nums">
              {topEvening.votes} picks · {topEvening.percentage.toFixed(1)}%
            </p>
          )}
        </div>
      </div>

      {/* Popular Ready-Made Platters */}
      {topPlatters.some((p) => p.votes > 0) && (
        <section className="rounded-3xl border border-[#EAE1CE] bg-white p-5 sm:p-6">
          <h3 className="font-display text-xl font-semibold text-[#1F3024]">Most Popular Platters</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {topPlatters
              .filter((p) => p.votes > 0)
              .map((p) => (
                <div key={p.platter_id} className="flex items-center gap-3 rounded-2xl border border-[#EAE1CE] bg-[#FFF9EF] p-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FFF3CC]/50 text-2xl">
                    {p.image_url && !failedImages.has(p.image_url) ? (
                      <img
                        key={p.image_url}
                        src={p.image_url}
                        alt={p.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() => markFailed(p.image_url)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>🍱</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#1F3024]">{p.name}</p>
                    <p className="font-mono text-xs text-[#246A42] tabular-nums">
                      {p.votes} vote{p.votes === 1 ? '' : 's'} ({p.percentage.toFixed(1)}%)
                    </p>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Ranked Food Breakdown */}
      <section className="rounded-3xl border border-[#EAE1CE] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-[#EAE1CE] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-xl font-semibold text-[#1F3024]">Food Popularity</h3>
          <div className="hide-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-[#EAF4EC] p-1">
            {(['all', 'breakfast', 'lunch', 'evening'] as FilterKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[36px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold capitalize transition-colors ${
                  filter === key ? 'bg-white text-[#1F3024] shadow-xs' : 'text-[#586B5D]'
                }`}
              >
                {key}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {filteredStats.map((stat) => (
            <div key={stat.item_id} className="flex items-center gap-3">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#FFF3CC]/50">
                {stat.image_url && !failedImages.has(stat.image_url) ? (
                  <img
                    key={stat.image_url}
                    src={stat.image_url}
                    alt={stat.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => markFailed(stat.image_url)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-lg">🍴</div>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-[#1F3024]">
                    {stat.name}{' '}
                    <span className="text-xs font-normal text-[#586B5D]">
                      · {CATEGORY_LABELS[stat.category]} · {formatBDT(stat.price)}
                    </span>
                  </p>
                  <p className="font-mono text-xs font-semibold text-[#246A42] tabular-nums">
                    {stat.votes} picked ({stat.percentage.toFixed(1)}%)
                  </p>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[#EAF4EC]">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: Math.max(0, Math.min(1, stat.percentage / 100)) }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full origin-left rounded-full bg-[#246A42]"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Top Community Suggestions Preview */}
      {suggestions.length > 0 && (
        <section className="rounded-3xl border border-[#EAE1CE] bg-white p-5 sm:p-6">
          <h3 className="font-display text-xl font-semibold text-[#1F3024]">Community Suggestions</h3>
          <div className="mt-3 divide-y divide-[#EAE1CE]/70">
            {suggestions.slice(0, 6).map((s) => (
              <div key={s.suggestion_id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#1F3024]">{s.name}</p>
                  <p className="text-xs text-[#586B5D] capitalize">
                    {s.category} · {formatBDT(s.estimated_price)} · {s.status}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs font-semibold text-[#246A42] tabular-nums">
                  +{s.upvotes} / -{s.downvotes}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
