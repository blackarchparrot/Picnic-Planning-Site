import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus, RotateCcw, Users } from 'lucide-react';
import type { FoodItem, FoodStat } from '../shared/types';
import { formatBDT } from '../shared/types';

interface BreakfastBucketProps {
  items: FoodItem[];
  foodStats: FoodStat[];
  selectedQty: Record<string, number>;
  groupSize: number;
  totalParticipants: number;
  votingOpen: boolean;
  onChangeQty: (item: FoodItem, delta: number) => void;
  onClearBreakfast: () => void;
}

interface FlyingChip {
  id: number;
  emoji: string;
  direction: 'in' | 'out';
}

export function BreakfastBucket({
  items,
  foodStats,
  selectedQty,
  groupSize,
  totalParticipants,
  votingOpen,
  onChangeQty,
  onClearBreakfast,
}: BreakfastBucketProps) {
  const [bucketBounce, setBucketBounce] = useState(0);
  const [flyingChips, setFlyingChips] = useState<FlyingChip[]>([]);
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());

  const statsMap = useMemo(() => new Map(foodStats.map((s) => [s.item_id, s])), [foodStats]);
  const breakfastItems = items.filter((i) => i.category === 'breakfast');
  const selectedList = breakfastItems
    .map((item) => ({ item, qty: selectedQty[item.item_id] || 0 }))
    .filter((entry) => entry.qty > 0);

  const totalCount = selectedList.reduce((acc, e) => acc + e.qty, 0);
  const totalCost = selectedList.reduce((acc, e) => {
    if (e.item.is_shared) {
      return acc + (e.item.price * (e.item.planned_qty || 1)) / Math.max(1, groupSize);
    }
    return acc + e.item.price * e.qty;
  }, 0);

  const moodMessage =
    totalCount === 0
      ? 'Tap items below to toss them into your picnic basket!'
      : totalCount <= 2
        ? 'Your breakfast bucket is getting delicious!'
        : totalCount <= 4
          ? 'Looking tasty! Perfect energy for Ramna Park.'
          : 'Now that is a sunny picnic breakfast feast!';

  function triggerAnimation(item: FoodItem, delta: number) {
    if (!votingOpen) return;
    const current = selectedQty[item.item_id] || 0;
    const next = current + delta;
    if (next < 0 || next > item.max_qty) return;

    onChangeQty(item, delta);
    setBucketBounce((c) => c + 1);

    const chipId = Date.now() + Math.random();
    const emoji = item.emoji || '🧺';
    setFlyingChips((prev) => [...prev.slice(-4), { id: chipId, emoji, direction: delta > 0 ? 'in' : 'out' }]);
    window.setTimeout(() => {
      setFlyingChips((prev) => prev.filter((c) => c.id !== chipId));
    }, 650);
  }

  return (
    <section className="space-y-5">
      {/* Interactive Picnic Basket Stage */}
      <div className="picnic-gingham relative overflow-hidden rounded-3xl border border-[#EAE1CE] bg-[#FFFDF7] p-5 sm:p-7">
        <div className="flex flex-col items-center text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#246A42]">
            Morning Picnic Bucket
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F3024] sm:text-3xl">
            Fill Your Breakfast Basket
          </h2>
          <p className="mt-1 text-sm text-[#586B5D]">{moodMessage}</p>

          {/* Animated Flying Token Layer */}
          <div className="pointer-events-none relative mt-2 h-8 w-full max-w-xs" aria-hidden="true">
            <AnimatePresence>
              {flyingChips.map((chip) => (
                <motion.span
                  key={chip.id}
                  initial={
                    chip.direction === 'in'
                      ? { y: 120, scale: 0.9, opacity: 1, x: (Math.random() - 0.5) * 140 }
                      : { y: 40, scale: 1.05, opacity: 1, x: 0 }
                  }
                  animate={
                    chip.direction === 'in'
                      ? { y: 26, scale: 0.85, opacity: 0.2, x: 0 }
                      : { y: -36, scale: 1.25, opacity: 0, x: (Math.random() - 0.5) * 110 }
                  }
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-1/2 top-0 -ml-4 text-3xl"
                >
                  {chip.emoji}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>

          {/* Cute Illustrated Woven Basket */}
          <motion.div
            key={bucketBounce}
            initial={bucketBounce > 0 ? { scale: 0.94, rotate: -1.5 } : false}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            className="relative flex w-full max-w-sm flex-col items-center"
          >
            {/* Items resting inside the basket opening */}
            <div className="relative z-10 -mb-5 flex min-h-[76px] w-[86%] flex-wrap items-end justify-center gap-1.5 px-3">
              <AnimatePresence mode="popLayout">
                {selectedList.length === 0 ? (
                  <motion.span
                    key="empty-hint"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="mb-3 text-xs font-medium text-[#8B7E64]"
                  >
                    Basket is empty right now
                  </motion.span>
                ) : (
                  selectedList.map(({ item, qty }) => (
                    <motion.button
                      key={item.item_id}
                      layout
                      type="button"
                      onClick={() => triggerAnimation(item, -1)}
                      initial={{ y: -42, scale: 0.5, opacity: 0, rotate: -12 }}
                      animate={{ y: 0, scale: 1, opacity: 1, rotate: (item.sort_order % 2 === 0 ? 4 : -4) }}
                      exit={{ y: -55, scale: 0.4, opacity: 0, rotate: 18 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                      title={`Remove 1 ${item.name}`}
                      className="relative flex h-12 min-w-[48px] items-center justify-center rounded-2xl border border-[#EAE1CE] bg-white px-2.5 text-2xl shadow-sm active:scale-95"
                    >
                      <span>{item.emoji || '🍴'}</span>
                      {qty > 1 && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#246A42] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                          ×{qty}
                        </span>
                      )}
                    </motion.button>
                  ))
                )}
              </AnimatePresence>
            </div>

            {/* Woven Basket SVG Body */}
            <svg
              viewBox="0 0 320 120"
              className="w-full max-w-[300px] drop-shadow-md"
              aria-hidden="true"
            >
              {/* Handle arc */}
              <path
                d="M 55 28 C 68 -28, 252 -28, 265 28"
                fill="none"
                stroke="#A46D39"
                strokeWidth="12"
                strokeLinecap="round"
              />
              {/* Basket body */}
              <path
                d="M 28 32 L 292 32 L 266 106 C 263 113 257 116 248 116 L 72 116 C 63 116 57 113 54 106 Z"
                fill="#E3B36C"
                stroke="#B9823C"
                strokeWidth="3"
              />
              {/* Horizontal weave lines */}
              <path d="M 38 56 L 282 56" stroke="#C9924A" strokeWidth="3" />
              <path d="M 46 80 L 274 80" stroke="#C9924A" strokeWidth="3" />
              <path d="M 55 102 L 265 102" stroke="#C9924A" strokeWidth="2.5" />
              {/* Vertical weave */}
              <path d="M 92 32 L 100 116" stroke="#C9924A" strokeWidth="2.5" strokeDasharray="10 6" />
              <path d="M 140 32 L 143 116" stroke="#C9924A" strokeWidth="2.5" strokeDasharray="10 6" />
              <path d="M 180 32 L 177 116" stroke="#C9924A" strokeWidth="2.5" strokeDasharray="10 6" />
              <path d="M 228 32 L 220 116" stroke="#C9924A" strokeWidth="2.5" strokeDasharray="10 6" />
              {/* Gingham rim ribbon */}
              <rect x="20" y="22" width="280" height="18" rx="9" fill="#246A42" />
              <rect x="34" y="26" width="252" height="4" rx="2" fill="#F6C445" opacity="0.85" />
            </svg>
          </motion.div>

          {/* Live Basket Tally Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-sm">
            <span className="font-medium text-[#586B5D] tabular-nums">
              <strong className="text-[#1F3024]">{totalCount}</strong> item{totalCount === 1 ? '' : 's'} in basket
            </span>
            <span aria-hidden="true" className="text-[#EAE1CE]">·</span>
            <span className="font-mono font-semibold text-[#246A42] tabular-nums">
              Breakfast est. {formatBDT(totalCost)}
            </span>
            {totalCount > 0 && votingOpen && (
              <button
                type="button"
                onClick={onClearBreakfast}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#586B5D] hover:bg-[#FFF3CC] hover:text-[#1F3024]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Empty
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Playful Tap-to-Pick Food Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {breakfastItems.map((item) => {
          const qty = selectedQty[item.item_id] || 0;
          const isPicked = qty > 0;
          const atMax = qty >= item.max_qty;
          const stat = statsMap.get(item.item_id);
          const votes = stat?.votes ?? 0;
          const pct = Math.max(0, Math.min(100, stat?.percentage ?? 0));

          return (
            <motion.div
              key={item.item_id}
              whileTap={{ scale: 0.97 }}
              className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-colors ${
                isPicked
                  ? 'border-[#246A42] bg-[#EAF4EC]/75 ring-1 ring-[#246A42]/40'
                  : 'border-[#EAE1CE] bg-white hover:border-[#F6C445]'
              }`}
            >
              <button
                type="button"
                onClick={() => triggerAnimation(item, atMax ? -qty : 1)}
                disabled={!votingOpen}
                className="flex flex-col items-center text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246A42] rounded-xl disabled:opacity-60"
              >
                <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-[#FFF3CC]/70 text-3xl">
                  {item.image_url && !failedImages.has(item.image_url) ? (
                    <img
                      key={item.image_url}
                      src={item.image_url}
                      alt={item.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => {
                          if (prev.has(item.image_url)) return prev;
                          const next = new Set(prev);
                          next.add(item.image_url);
                          return next;
                        })
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{item.emoji || '🧺'}</span>
                  )}
                </div>
                <p className="mt-2.5 text-sm font-semibold text-[#1F3024]">{item.name}</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#246A42] tabular-nums">
                  {formatBDT(item.price)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#586B5D] tabular-nums">
                  {item.is_shared
                    ? `Shared · split ÷${groupSize}`
                    : `Max ${item.max_qty} per person`}
                </p>

                <div className="mt-2 w-full space-y-1">
                  <div className="flex items-center justify-center gap-1 font-mono text-[11px] tabular-nums">
                    <Users className={`h-3 w-3 ${votes > 0 ? 'text-[#246A42]' : 'text-[#9BA69E]'}`} />
                    <motion.span
                      key={votes}
                      initial={{ scale: 1.25 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                      className={votes > 0 ? 'font-bold text-[#246A42]' : 'text-[#738277]'}
                    >
                      {votes}/{totalParticipants} {votes === 1 ? 'vote' : 'votes'}
                    </motion.span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EAF4EC]">
                    <motion.div
                      initial={false}
                      animate={{ scaleX: pct / 100 }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full origin-left rounded-full bg-[#246A42]"
                    />
                  </div>
                </div>
              </button>

              <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-[#EAE1CE]/70 pt-2.5">
                <button
                  type="button"
                  disabled={!votingOpen || qty <= 0}
                  onClick={() => triggerAnimation(item, -1)}
                  aria-label={`Remove one ${item.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#EAE1CE] bg-white text-[#1F3024] transition-colors hover:bg-[#FFEDE2] disabled:opacity-35"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-mono text-sm font-bold text-[#1F3024] tabular-nums">
                  {qty} / {item.max_qty}
                </span>
                <button
                  type="button"
                  disabled={!votingOpen || atMax}
                  onClick={() => triggerAnimation(item, 1)}
                  aria-label={`Add one ${item.name}`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#246A42] text-white transition-colors hover:bg-[#1B5333] disabled:opacity-35"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
