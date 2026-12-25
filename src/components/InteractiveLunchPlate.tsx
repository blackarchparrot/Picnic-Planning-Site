import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Minus, Plus, RotateCcw, Users } from 'lucide-react';
import type { CombinationImage, FoodCategory, FoodItem, FoodStat } from '../shared/types';
import { formatBDT } from '../shared/types';
import { FoodCombinationRenderer } from './FoodCombinationRenderer';

interface InteractiveLunchPlateProps {
  items: FoodItem[];
  foodStats: FoodStat[];
  combinationImages: CombinationImage[];
  selectedQty: Record<string, number>;
  activePlatterName: string | null;
  allowMultipleBases: boolean;
  totalParticipants: number;
  votingOpen: boolean;
  onSelectBase: (item: FoodItem) => void;
  onChangeQty: (item: FoodItem, delta: number) => void;
  onClearLunch: () => void;
}

type LunchSubCategory = 'lunch_base' | 'lunch_protein' | 'lunch_extra' | 'drinks';

const LUNCH_TABS: Array<{ id: LunchSubCategory; label: string; helper: string }> = [
  { id: 'lunch_base', label: 'Rice & Base', helper: 'Choose your main base' },
  { id: 'lunch_protein', label: 'Proteins', helper: 'Add one or more main dishes' },
  { id: 'lunch_extra', label: 'Extras', helper: 'Crunchy sides, salad & dips' },
  { id: 'drinks', label: 'Drinks', helper: 'Cool refreshments beside your plate' },
];

export function InteractiveLunchPlate({
  items,
  foodStats,
  combinationImages,
  selectedQty,
  activePlatterName,
  allowMultipleBases,
  totalParticipants,
  votingOpen,
  onSelectBase,
  onChangeQty,
  onClearLunch,
}: InteractiveLunchPlateProps) {
  const [subTab, setSubTab] = useState<LunchSubCategory>('lunch_base');
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const statsMap = useMemo(() => new Map(foodStats.map((s) => [s.item_id, s])), [foodStats]);

  const lunchCategories: FoodCategory[] = ['lunch_base', 'lunch_protein', 'lunch_extra', 'drinks'];
  const lunchItems = useMemo(() => items.filter((i) => lunchCategories.includes(i.category)), [items]);

  const selectedLunchIds = useMemo(
    () => lunchItems.filter((i) => (selectedQty[i.item_id] || 0) > 0).map((i) => i.item_id),
    [lunchItems, selectedQty],
  );

  const lunchTotal = useMemo(
    () =>
      lunchItems.reduce((acc, i) => {
        const qty = selectedQty[i.item_id] || 0;
        return acc + qty * i.price;
      }, 0),
    [lunchItems, selectedQty],
  );

  const visibleItems = lunchItems.filter((i) => i.category === subTab);
  const currentTabMeta = LUNCH_TABS.find((t) => t.id === subTab)!;

  return (
    <section className="space-y-6 rounded-3xl border border-[#EAE1CE] bg-white p-5 sm:p-7">
      <div className="flex flex-col items-center text-center">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#E97834]">
          Build Your Own Lunch
        </p>
        <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F3024] sm:text-3xl">
          Customize Your Picnic Plate
        </h2>
      </div>

      {/* Live Interactive Plate */}
      <FoodCombinationRenderer
        selectedLunchIds={selectedLunchIds}
        allItems={items}
        combinationImages={combinationImages}
        activePlatterName={activePlatterName}
      />

      {/* Lunch Total & Quick Clear */}
      <div className="flex flex-wrap items-center justify-center gap-4 border-y border-[#EAE1CE]/80 py-3 text-sm">
        <span className="font-medium text-[#586B5D] tabular-nums">
          <strong className="text-[#1F3024]">{selectedLunchIds.length}</strong> lunch item{selectedLunchIds.length === 1 ? '' : 's'}
        </span>
        <span aria-hidden="true" className="text-[#EAE1CE]">·</span>
        <span className="font-mono font-semibold text-[#246A42] tabular-nums">
          Lunch est. {formatBDT(lunchTotal)}
        </span>
        {selectedLunchIds.length > 0 && votingOpen && (
          <button
            type="button"
            onClick={onClearLunch}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#586B5D] hover:bg-[#FFEDE2] hover:text-[#1F3024]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Plate
          </button>
        )}
      </div>

      {/* Horizontal Category Selector */}
      <div className="space-y-3">
        <div className="hide-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-xl bg-[#FFF3CC]/55 p-1">
          {LUNCH_TABS.map((tab) => {
            const count = lunchItems.filter((i) => i.category === tab.id && (selectedQty[i.item_id] || 0) > 0).length;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[42px] flex-1 shrink-0 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'bg-white text-[#1F3024] shadow-xs'
                    : 'text-[#586B5D] hover:text-[#1F3024]'
                }`}
              >
                {tab.label}
                {count > 0 && <span className="ml-1.5 font-mono text-[11px] text-[#246A42] tabular-nums">({count})</span>}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#586B5D]">
          {currentTabMeta.helper}
          {subTab === 'lunch_base' && !allowMultipleBases && ' · Pick 1 base (tapping another replaces it)'}
        </p>

        {/* Ingredient Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {visibleItems.map((item) => {
            const qty = selectedQty[item.item_id] || 0;
            const isSelected = qty > 0;
            const isSingleBase = item.category === 'lunch_base' && !allowMultipleBases;
            const stat = statsMap.get(item.item_id);
            const votes = stat?.votes ?? 0;
            const pct = Math.max(0, Math.min(100, stat?.percentage ?? 0));

            return (
              <motion.div
                key={item.item_id}
                whileTap={{ scale: 0.97 }}
                className={`flex flex-col overflow-hidden rounded-2xl border transition-colors ${
                  isSelected
                    ? 'border-[#246A42] bg-[#EAF4EC]/65 ring-1 ring-[#246A42]/35'
                    : 'border-[#EAE1CE] bg-[#FFF9EF]/50 hover:border-[#E97834]/60'
                }`}
              >
                <button
                  type="button"
                  disabled={!votingOpen}
                  onClick={() => {
                    if (isSingleBase) {
                      onSelectBase(item);
                    } else if (qty === 0) {
                      onChangeQty(item, 1);
                    } else {
                      onChangeQty(item, -qty);
                    }
                  }}
                  className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#246A42] disabled:opacity-60"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#FFF3CC]/45">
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
                      <div className="flex h-full w-full items-center justify-center text-4xl">
                        {item.emoji || '🍽️'}
                      </div>
                    )}
                    <div
                      className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
                        isSelected
                          ? 'border-[#246A42] bg-[#246A42] text-white'
                          : 'border-white/80 bg-white/80 text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <div className="flex items-baseline justify-between gap-1">
                        <p className="text-sm font-semibold text-[#1F3024] truncate">{item.name}</p>
                        <span className="shrink-0 font-mono text-xs font-semibold text-[#246A42] tabular-nums">
                          {formatBDT(item.price)}
                        </span>
                      </div>
                      {item.description && (
                        <p className="mt-0.5 text-[11px] leading-snug text-[#586B5D] line-clamp-2">{item.description}</p>
                      )}
                    </div>

                    <div className="mt-2.5 space-y-1">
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
                </button>

                {!isSingleBase && item.max_qty > 1 && isSelected && votingOpen && (
                  <div className="flex items-center justify-between border-t border-[#EAE1CE]/70 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => onChangeQty(item, -1)}
                      aria-label={`Decrease ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE1CE] bg-white"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-xs font-bold text-[#1F3024] tabular-nums">×{qty}</span>
                    <button
                      type="button"
                      disabled={qty >= item.max_qty}
                      onClick={() => onChangeQty(item, 1)}
                      aria-label={`Increase ${item.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#246A42] text-white disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
