import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ChevronUp, ShoppingBasket, X } from 'lucide-react';
import type { FoodItem, LiveStatePayload } from '../shared/types';
import { computePersonalCost, formatBDT } from '../shared/types';

interface MealSummaryProps {
  state: LiveStatePayload;
  selectedQty: Record<string, number>;
  activePlatterName: string | null;
  authReady: boolean;
  submitting: boolean;
  onSubmitConfirmed: () => Promise<void>;
}

export function MealSummary({
  state,
  selectedQty,
  activePlatterName,
  authReady,
  submitting,
  onSubmitConfirmed,
}: MealSummaryProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { food_items, settings, my_response, budget } = state;

  const grouped = useMemo(() => {
    const breakfast: Array<{ item: FoodItem; qty: number }> = [];
    const lunch: Array<{ item: FoodItem; qty: number }> = [];
    const evening: Array<{ item: FoodItem; qty: number }> = [];

    for (const item of food_items) {
      const qty = selectedQty[item.item_id] || 0;
      if (qty <= 0) continue;
      if (item.category === 'breakfast') breakfast.push({ item, qty });
      else if (item.category === 'evening' || item.category === 'dessert') evening.push({ item, qty });
      else lunch.push({ item, qty });
    }
    return { breakfast, lunch, evening };
  }, [food_items, selectedQty]);

  const totalCount =
    grouped.breakfast.reduce((a, b) => a + b.qty, 0) +
    grouped.lunch.reduce((a, b) => a + b.qty, 0) +
    grouped.evening.reduce((a, b) => a + b.qty, 0);

  const mealTotal = computePersonalCost(selectedQty, food_items, settings.group_size);
  const totalWithWater = mealTotal + budget.water_share_per_person;

  const isUpdate = Boolean(my_response);

  function renderSection(title: string, rows: Array<{ item: FoodItem; qty: number }>) {
    if (rows.length === 0) return null;
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#246A42]">{title}</p>
        <ul className="mt-1.5 space-y-1 text-sm">
          {rows.map(({ item, qty }) => (
            <li key={item.item_id} className="flex items-baseline justify-between gap-2">
              <span className="text-[#1F3024]">
                {item.emoji ? `${item.emoji} ` : ''}
                {item.name} × {qty}
              </span>
              <span className="font-mono text-xs font-medium text-[#586B5D] tabular-nums shrink-0">
                {item.is_shared
                  ? `~${formatBDT((item.price * (item.planned_qty || 1)) / Math.max(1, settings.group_size))} split`
                  : formatBDT(item.price * qty)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <>
      {/* Desktop Sticky Right Rail Card */}
      <aside className="hidden lg:block lg:sticky lg:top-20">
        <div className="rounded-3xl border border-[#EAE1CE] bg-white p-5 space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-2 border-b border-[#EAE1CE] pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#E97834]">My Picnic Menu</p>
              <h3 className="font-display text-xl font-semibold text-[#1F3024]">
                {totalCount === 0 ? 'Nothing picked yet' : `${totalCount} item${totalCount === 1 ? '' : 's'} selected`}
              </h3>
            </div>
            {my_response && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4EC] px-2.5 py-1 text-[11px] font-semibold text-[#246A42]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {my_response.edit_count > 0 ? 'Updated' : 'Saved'}
              </span>
            )}
          </div>

          {totalCount === 0 ? (
            <p className="text-xs leading-relaxed text-[#586B5D]">
              Toss breakfast items into your basket, build a custom lunch plate, or tap a ready-made platter to see your live picnic estimate.
            </p>
          ) : (
            <div className="max-h-[42vh] space-y-3.5 overflow-y-auto pr-1">
              {renderSection('Breakfast', grouped.breakfast)}
              {renderSection(activePlatterName ? `Lunch · ${activePlatterName}` : 'Lunch & Drinks', grouped.lunch)}
              {renderSection('Evening', grouped.evening)}
            </div>
          )}

          <div className="space-y-1.5 border-t border-[#EAE1CE] pt-3 text-sm">
            <div className="flex justify-between text-xs text-[#586B5D]">
              <span>Shared water ({settings.water_litres}L ÷ {settings.group_size})</span>
              <span className="font-mono tabular-nums">{formatBDT(budget.water_share_per_person)}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-semibold text-[#1F3024]">Estimated Total</span>
              <span className="font-mono text-2xl font-bold text-[#246A42] tabular-nums">
                {formatBDT(totalWithWater)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!settings.voting_open || totalCount === 0 || submitting || !authReady}
            onClick={() => setConfirmOpen(true)}
            className="min-h-[48px] w-full rounded-xl bg-[#246A42] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1B5333] disabled:opacity-45"
          >
            {submitting
              ? 'Saving…'
              : !settings.voting_open
                ? 'Voting Closed'
                : !authReady
                  ? 'Connecting…'
                  : isUpdate
                    ? 'Update My Picnic Menu'
                    : 'Submit My Picnic Menu'}
          </button>

          <p className="text-center text-[11px] leading-snug text-[#586B5D]">
            One response per browser/device. Revisit anytime to edit your choices without creating duplicates.
          </p>
        </div>
      </aside>

      {/* Mobile Floating Summary Bar (above bottom nav, compact height) */}
      <div className="fixed bottom-16 left-0 right-0 z-30 px-3 pb-2 lg:hidden">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex min-h-[54px] w-full items-center justify-between rounded-2xl border border-[#246A42]/20 bg-[#1F3024] px-4 text-white shadow-lg active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F6C445] text-[#1F3024]">
              <ShoppingBasket className="h-4 w-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold leading-tight">
                {totalCount === 0 ? 'My Picnic Menu' : `${totalCount} item${totalCount === 1 ? '' : 's'} picked`}
                {my_response ? ' · Saved' : ''}
              </p>
              <p className="text-[10px] text-white/75 leading-tight">Tap to review & submit</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-base font-bold text-[#F6C445] tabular-nums">
              {formatBDT(totalWithWater)}
            </span>
            <ChevronUp className="h-4 w-4 text-white/80" />
          </div>
        </button>
      </div>

      {/* Mobile Bottom Sheet Drawer */}
      <AnimatePresence>
        {sheetOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSheetOpen(false)}
              className="absolute inset-0 bg-[#1F3024]/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="absolute bottom-0 left-0 right-0 max-h-[82vh] overflow-y-auto rounded-t-3xl bg-[#FFF9EF] p-5 pb-8 shadow-2xl"
            >
              <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#D8CEBA]" />
              <div className="flex items-start justify-between gap-2 border-b border-[#EAE1CE] pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#E97834]">My Picnic Menu</p>
                  <h3 className="font-display text-2xl font-semibold text-[#1F3024]">Live Summary</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close summary"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[#586B5D] hover:bg-[#FFF3CC]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {totalCount === 0 ? (
                  <p className="text-sm text-[#586B5D]">Pick breakfast items, lunch plates, or snacks to build your menu.</p>
                ) : (
                  <>
                    {renderSection('Breakfast', grouped.breakfast)}
                    {renderSection(activePlatterName ? `Lunch · ${activePlatterName}` : 'Lunch & Drinks', grouped.lunch)}
                    {renderSection('Evening', grouped.evening)}
                  </>
                )}

                <div className="space-y-1.5 border-t border-[#EAE1CE] pt-3">
                  <div className="flex justify-between text-xs text-[#586B5D]">
                    <span>Shared water ({settings.water_litres}L ÷ {settings.group_size})</span>
                    <span className="font-mono tabular-nums">{formatBDT(budget.water_share_per_person)}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-base font-semibold text-[#1F3024]">Estimated Total</span>
                    <span className="font-mono text-2xl font-bold text-[#246A42] tabular-nums">
                      {formatBDT(totalWithWater)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!settings.voting_open || totalCount === 0 || submitting || !authReady}
                  onClick={() => {
                    setSheetOpen(false);
                    setConfirmOpen(true);
                  }}
                  className="min-h-[48px] w-full rounded-xl bg-[#246A42] text-sm font-semibold text-white disabled:opacity-45"
                >
                  {!settings.voting_open
                    ? 'Voting Closed'
                    : isUpdate
                      ? 'Update My Picnic Menu'
                      : 'Submit My Picnic Menu'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Final Confirmation Dialog */}
      <AnimatePresence>
        {confirmOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F3024]/55 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-md rounded-3xl border border-[#EAE1CE] bg-[#FFF9EF] p-6 shadow-2xl space-y-4"
            >
              <h3 className="font-display text-2xl font-semibold text-[#1F3024]">
                {isUpdate ? 'Update Your Saved Menu?' : 'Ready to Submit Your Menu?'}
              </h3>
              <p className="text-sm text-[#586B5D]">
                {isUpdate
                  ? 'Your existing submission will be updated in place — no duplicate vote will be created.'
                  : 'Your vote is saved anonymously for this browser/device so you can revisit and edit it anytime.'}
              </p>

              <div className="max-h-48 space-y-2.5 overflow-y-auto rounded-2xl border border-[#EAE1CE] bg-white p-4">
                {renderSection('Breakfast', grouped.breakfast)}
                {renderSection('Lunch & Drinks', grouped.lunch)}
                {renderSection('Evening', grouped.evening)}
                <div className="flex justify-between border-t border-[#EAE1CE] pt-2 text-sm font-semibold text-[#1F3024]">
                  <span>Estimated Total (incl. water)</span>
                  <span className="font-mono text-[#246A42] tabular-nums">{formatBDT(totalWithWater)}</span>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="min-h-[46px] flex-1 rounded-xl border border-[#EAE1CE] bg-white text-sm font-semibold text-[#1F3024]"
                >
                  Keep Editing
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setConfirmOpen(false);
                    await onSubmitConfirmed();
                  }}
                  className="min-h-[46px] flex-1 rounded-xl bg-[#246A42] text-sm font-semibold text-white hover:bg-[#1B5333] disabled:opacity-50"
                >
                  {submitting ? 'Saving…' : isUpdate ? 'Save Changes' : 'Confirm Submit'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
