import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Utensils } from 'lucide-react';
import type { CombinationImage, FoodItem } from '../shared/types';
import { findBestCombinationImage } from '../shared/types';

interface FoodCombinationRendererProps {
  selectedLunchIds: string[];
  allItems: FoodItem[];
  combinationImages: CombinationImage[];
  activePlatterName?: string | null;
}

export function FoodCombinationRenderer({
  selectedLunchIds,
  allItems,
  combinationImages,
  activePlatterName,
}: FoodCombinationRendererProps) {
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());
  const markFailed = (url: string) =>
    setFailedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });

  const itemMap = useMemo(() => new Map(allItems.map((i) => [i.item_id, i])), [allItems]);
  const selectedItems = useMemo(
    () => selectedLunchIds.map((id) => itemMap.get(id)).filter((i): i is FoodItem => Boolean(i)),
    [selectedLunchIds, itemMap],
  );

  // Separate drinks from plated food so drinks sit cleanly beside the plate
  const platedItems = selectedItems.filter((i) => i.category !== 'drinks');
  const drinkItems = selectedItems.filter((i) => i.category === 'drinks');

  const matchedCombo = useMemo(
    () => findBestCombinationImage(platedItems.map((i) => i.item_id), combinationImages),
    [platedItems, combinationImages],
  );

  const displayImageUrl =
    matchedCombo && matchedCombo.image_url && !failedUrls.has(matchedCombo.image_url)
      ? matchedCombo.image_url
      : matchedCombo?.fallback_image_url && !failedUrls.has(matchedCombo.fallback_image_url)
        ? matchedCombo.fallback_image_url
        : null;

  const baseItems = platedItems.filter((i) => i.category === 'lunch_base');
  const otherPlated = platedItems.filter((i) => i.category !== 'lunch_base');

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex w-full max-w-[360px] items-center justify-center py-2">
        {/* Big Beautiful Porcelain Dinner Plate */}
        <div className="dinner-plate-surface relative flex aspect-square w-[250px] items-center justify-center overflow-hidden rounded-full border-4 border-white sm:w-[290px]">
          {/* Subtle inner rim */}
          <div className="pointer-events-none absolute inset-4 rounded-full border border-[#EAE1CE]/80" />

          <AnimatePresence mode="wait">
            {platedItems.length === 0 ? (
              <motion.div
                key="empty-plate"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="flex flex-col items-center px-6 text-center"
              >
                <Utensils className="h-9 w-9 text-[#C4B8A0]" />
                <p className="mt-2 font-display text-lg font-semibold text-[#586B5D]">Your plate is ready</p>
                <p className="mt-0.5 text-xs text-[#8E9689]">Pick a base below or tap a ready-made platter</p>
              </motion.div>
            ) : displayImageUrl ? (
              <motion.div
                key={matchedCombo?.combo_id || displayImageUrl}
                initial={{ opacity: 0, scale: 0.86, rotate: -4 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                className="relative h-[86%] w-[86%] overflow-hidden rounded-full border-2 border-white shadow-inner"
              >
                <img
                  key={displayImageUrl}
                  src={displayImageUrl}
                  alt={matchedCombo?.name || 'Your custom picnic plate'}
                  referrerPolicy="no-referrer"
                  onError={() => markFailed(displayImageUrl)}
                  className="h-full w-full object-cover"
                />
              </motion.div>
            ) : (
              /* Fallback dynamic ingredient composition layout */
              <motion.div
                key="composed-plate"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="relative flex h-[80%] w-[80%] flex-col items-center justify-center gap-2 p-3"
              >
                {baseItems.length > 0 && (
                  <motion.div
                    layout
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#FFF3CC] shadow-sm"
                  >
                    {baseItems[0].image_url && !failedUrls.has(baseItems[0].image_url) ? (
                      <img
                        key={baseItems[0].image_url}
                        src={baseItems[0].image_url}
                        alt={baseItems[0].name}
                        referrerPolicy="no-referrer"
                        onError={() => markFailed(baseItems[0].image_url)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-4xl">{baseItems[0].emoji || '🍚'}</span>
                    )}
                  </motion.div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {otherPlated.map((item) => (
                    <motion.span
                      key={item.item_id}
                      layout
                      initial={{ scale: 0.4, y: -18, opacity: 0 }}
                      animate={{ scale: 1, y: 0, opacity: 1 }}
                      exit={{ scale: 0.4, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 20 }}
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-[#EAE1CE] bg-[#FFFDF7] text-2xl shadow-sm"
                      title={item.name}
                    >
                      {item.emoji || '🍽️'}
                    </motion.span>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Selected Drink Glass Floating Next to the Plate */}
        <AnimatePresence>
          {drinkItems.length > 0 && (
            <motion.div
              key="drink-cup"
              initial={{ scale: 0.4, x: 24, opacity: 0 }}
              animate={{ scale: 1, x: 0, opacity: 1 }}
              exit={{ scale: 0.4, x: 24, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 22 }}
              className="absolute bottom-3 right-0 flex flex-col items-center gap-1 rounded-2xl border border-[#EAE1CE] bg-white px-3 py-2 shadow-md sm:right-2"
            >
              <span className="text-2xl">{drinkItems[0].emoji || '🥤'}</span>
              <span className="text-[10px] font-semibold text-[#1F3024] max-w-[70px] truncate">
                {drinkItems.length > 1 ? `${drinkItems.length} drinks` : drinkItems[0].name}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Dynamic Caption under Plate */}
      <div className="mt-2 max-w-md text-center">
        <p className="text-sm font-semibold text-[#1F3024]">
          {platedItems.length === 0
            ? 'Empty Lunch Plate'
            : activePlatterName || matchedCombo?.name || `Custom Plate (${platedItems.length} items)`}
        </p>
        {selectedItems.length > 0 && (
          <p className="mt-0.5 text-xs text-[#586B5D]">
            {selectedItems.map((i) => i.name).join(' · ')}
          </p>
        )}
      </div>
    </div>
  );
}
