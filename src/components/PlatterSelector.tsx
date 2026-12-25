import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Users } from 'lucide-react';
import type { FoodItem, PlatterStat, PredefinedPlatter } from '../shared/types';
import { computePlatterPrice, formatBDT } from '../shared/types';

interface PlatterSelectorProps {
  platters: PredefinedPlatter[];
  foodItems: FoodItem[];
  platterStats: PlatterStat[];
  activePlatterId: string | null;
  totalParticipants: number;
  votingOpen: boolean;
  onSelectPlatter: (platter: PredefinedPlatter) => void;
}

export function PlatterSelector({
  platters,
  foodItems,
  platterStats,
  activePlatterId,
  totalParticipants,
  votingOpen,
  onSelectPlatter,
}: PlatterSelectorProps) {
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const itemNameMap = new Map(foodItems.map((i) => [i.item_id, i.name]));
  const statsMap = useMemo(() => new Map(platterStats.map((s) => [s.platter_id, s])), [platterStats]);

  if (platters.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="px-0.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#246A42]">Quick Pick Platters</p>
        <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#1F3024]">
          Too hungry to customize? Pick a ready-made platter!
        </h2>
        <p className="mt-1 text-sm text-[#586B5D]">
          Selecting any platter loads all its ingredients onto your plate — you can still tweak it afterwards.
        </p>
      </div>

      {/* Horizontal snap scroll on mobile, clean grid on tablet/desktop */}
      <div className="hide-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {platters.map((platter) => {
          const isSelected = activePlatterId === platter.platter_id;
          const totalPrice = computePlatterPrice(platter, foodItems);
          const ingredientNames = platter.ingredient_ids.map((id) => itemNameMap.get(id) || id).filter(Boolean);
          const stat = statsMap.get(platter.platter_id);
          const votes = stat?.votes ?? 0;
          const pct = Math.max(0, Math.min(100, stat?.percentage ?? 0));

          return (
            <motion.article
              key={platter.platter_id}
              whileTap={{ scale: 0.98 }}
              className={`flex w-[80vw] max-w-[310px] shrink-0 snap-center flex-col overflow-hidden rounded-2xl border bg-white transition-all sm:w-auto sm:max-w-none ${
                isSelected
                  ? 'border-[#246A42] ring-2 ring-[#246A42]/30'
                  : 'border-[#EAE1CE] hover:border-[#E97834]/60'
              }`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#FFF3CC]/40">
                {platter.image_url && !failedImages.has(platter.image_url) ? (
                  <img
                    key={platter.image_url}
                    src={platter.image_url}
                    alt={platter.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => {
                        if (prev.has(platter.image_url)) return prev;
                        const next = new Set(prev);
                        next.add(platter.image_url);
                        return next;
                      })
                    }
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-4xl">🍱</div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-[#1F3024]">{platter.name}</h3>
                    <span className="shrink-0 font-mono text-base font-semibold text-[#246A42] tabular-nums">
                      {formatBDT(totalPrice)}
                    </span>
                  </div>
                  {platter.description && (
                    <p className="mt-1 text-xs leading-relaxed text-[#586B5D]">{platter.description}</p>
                  )}
                  <p className="mt-2.5 text-[11px] font-medium text-[#586B5D]">
                    Includes: <span className="text-[#1F3024]">{ingredientNames.join(', ')}</span>
                  </p>

                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <motion.span
                        key={votes}
                        initial={{ scale: 1.2 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                        className={`inline-flex items-center gap-1 ${votes > 0 ? 'font-bold text-[#246A42]' : 'text-[#738277]'}`}
                      >
                        <Users className="h-3 w-3" />
                        {votes}/{totalParticipants} {votes === 1 ? 'vote' : 'votes'}
                      </motion.span>
                      {votes > 0 && <span className="text-[#586B5D]">{Math.round(pct)}%</span>}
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
                </div>

                <button
                  type="button"
                  disabled={!votingOpen}
                  onClick={() => onSelectPlatter(platter)}
                  className={`mt-4 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-50 ${
                    isSelected
                      ? 'bg-[#EAF4EC] text-[#246A42]'
                      : 'bg-[#E97834] text-white hover:bg-[#D56623]'
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="h-4 w-4" />
                      Loaded on Your Plate
                    </>
                  ) : (
                    'Select This Platter'
                  )}
                </button>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
