import { useState } from 'react';
import { motion } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';
import type { FoodItem } from '../shared/types';
import { formatBDT } from '../shared/types';

interface EveningFoodSelectorProps {
  items: FoodItem[];
  selectedQty: Record<string, number>;
  votingOpen: boolean;
  onChangeQty: (item: FoodItem, delta: number) => void;
}

export function EveningFoodSelector({ items, selectedQty, votingOpen, onChangeQty }: EveningFoodSelectorProps) {
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const eveningItems = items.filter((i) => i.category === 'evening' || i.category === 'dessert');
  const eveningTotal = eveningItems.reduce((acc, i) => acc + (selectedQty[i.item_id] || 0) * i.price, 0);

  return (
    <section className="space-y-4 rounded-3xl border border-[#EAE1CE] bg-gradient-to-br from-[#FFF9EF] via-[#FFF3CC]/45 to-[#FFEDE2]/45 p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#E97834]">Golden Hour Adda</p>
          <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#1F3024]">
            Evening Snacks & Coffee
          </h2>
          <p className="mt-0.5 text-sm text-[#586B5D]">
            Wind down under the Ramna trees with warm cups and crispy bites.
          </p>
        </div>
        <span className="font-mono text-sm font-semibold text-[#246A42] tabular-nums">
          Evening est. {formatBDT(eveningTotal)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {eveningItems.map((item) => {
          const qty = selectedQty[item.item_id] || 0;
          const active = qty > 0;
          return (
            <motion.div
              key={item.item_id}
              whileTap={{ scale: 0.98 }}
              className={`flex items-center gap-3.5 rounded-2xl border bg-white p-3 transition-colors ${
                active ? 'border-[#246A42] ring-1 ring-[#246A42]/35' : 'border-[#EAE1CE]'
              }`}
            >
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#FFF3CC]/50">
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
                  <div className="flex h-full w-full items-center justify-center text-3xl">
                    {item.emoji || '☕'}
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-[#1F3024] truncate">{item.name}</p>
                    <span className="font-mono text-sm font-semibold text-[#246A42] tabular-nums">
                      {formatBDT(item.price)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#586B5D] line-clamp-1">{item.description}</p>
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    disabled={!votingOpen || qty <= 0}
                    onClick={() => onChangeQty(item, -1)}
                    aria-label={`Remove ${item.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] text-[#1F3024] disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="font-mono text-sm font-bold text-[#1F3024] tabular-nums">
                    {qty} / {item.max_qty}
                  </span>
                  <button
                    type="button"
                    disabled={!votingOpen || qty >= item.max_qty}
                    onClick={() => onChangeQty(item, 1)}
                    aria-label={`Add ${item.name}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#246A42] text-white disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
