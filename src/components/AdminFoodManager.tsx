import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, ImagePlus, Link2, Loader2, Plus, Trash2, X } from 'lucide-react';
import type { FoodCategory, FoodItem } from '../shared/types';
import { CATEGORY_LABELS, formatBDT } from '../shared/types';
import { api } from '../lib/api';
import { isValidImageUrl } from '../lib/firebase';

interface AdminFoodManagerProps {
  items: FoodItem[];
  onChanged: () => Promise<void>;
  onFeedback: (kind: 'ok' | 'err', text: string) => void;
}

const ALL_CATEGORIES: FoodCategory[] = [
  'breakfast',
  'lunch_base',
  'lunch_protein',
  'lunch_extra',
  'drinks',
  'evening',
  'dessert',
];

export function AdminFoodManager({ items, onChanged, onFeedback }: AdminFoodManagerProps) {
  const [filterCat, setFilterCat] = useState<'all' | FoodCategory>('all');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState<FoodCategory>('lunch_protein');
  const [newPrice, setNewPrice] = useState('');
  const [newMaxQty, setNewMaxQty] = useState('1');
  const [newDesc, setNewDesc] = useState('');
  const [newEmoji, setNewEmoji] = useState('🍽️');
  const [newShared, setNewShared] = useState(false);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newPreviewFailed, setNewPreviewFailed] = useState(false);
  const [uploadingNew, setUploadingNew] = useState(false);

  const newUrlValid = isValidImageUrl(newImageUrl);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const cleanedUrl = newImageUrl.trim();
    if (!isValidImageUrl(cleanedUrl)) {
      onFeedback('err', 'Image URL must be a valid https:// link or an uploaded photo.');
      return;
    }
    try {
      await api.createFoodItem({
        name: newName.trim(),
        category: newCat,
        price: Number(newPrice),
        description: newDesc.trim(),
        image_url: cleanedUrl,
        max_qty: Number(newMaxQty || 1),
        is_shared: newShared,
        emoji: newEmoji.trim() || '🍽️',
      });
      setNewName('');
      setNewPrice('');
      setNewDesc('');
      setNewImageUrl('');
      setNewPreviewFailed(false);
      setNewShared(false);
      await onChanged();
      onFeedback('ok', 'Added new food item live on the main site!');
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Could not add food item.');
    }
  }

  async function handleMove(item: FoodItem, direction: -1 | 1) {
    const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
    const idx = sorted.findIndex((i) => i.item_id === item.item_id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    const other = sorted[swapIdx];
    try {
      await Promise.all([
        api.updateFoodItem(item.item_id, { sort_order: other.sort_order }),
        api.updateFoodItem(other.item_id, { sort_order: item.sort_order }),
      ]);
      await onChanged();
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Reorder failed.');
    }
  }

  const visible = [...items]
    .filter((i) => filterCat === 'all' || i.category === filterCat)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      {/* Add Food Item Form */}
      <form onSubmit={handleAdd} className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-4">
        <div>
          <h3 className="font-display text-xl font-semibold text-[#1F3024]">Add Food Item</h3>
          <p className="text-xs text-[#586B5D]">
            Upload a photo directly from your device (no Firebase Storage needed) or paste an external <span className="font-mono">https://</span> URL. Note: the large combined lunch plate photo is controlled under <strong>Combo Images</strong>.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            required
            placeholder="Food name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm"
          />
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as FoodCategory)}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <input
            required
            type="number"
            min={0}
            placeholder="Price (৳)"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 font-mono text-sm tabular-nums"
          />
          <input
            type="number"
            min={1}
            max={20}
            placeholder="Max Qty"
            value={newMaxQty}
            onChange={(e) => setNewMaxQty(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 font-mono text-sm tabular-nums"
          />
          <input
            placeholder="Short description"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm sm:col-span-2"
          />
          <input
            placeholder="Emoji icon"
            value={newEmoji}
            onChange={(e) => setNewEmoji(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm"
          />
          <label className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#246A42] bg-[#EAF4EC]/70 px-3 text-xs font-semibold text-[#246A42] hover:bg-[#EAF4EC]">
            {uploadingNew ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {uploadingNew ? 'Uploading…' : newImageUrl ? 'Replace Photo' : 'Upload Photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploadingNew}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploadingNew(true);
                try {
                  const url = await api.uploadFoodImage(file);
                  setNewImageUrl(url);
                  setNewPreviewFailed(false);
                  onFeedback('ok', 'Photo uploaded! Click Add Item to publish.');
                } catch (err) {
                  onFeedback('err', err instanceof Error ? err.message : 'Upload failed.');
                } finally {
                  setUploadingNew(false);
                }
              }}
            />
          </label>
        </div>

        <div className="relative">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#586B5D]" />
          <input
            type="text"
            inputMode="url"
            placeholder="Or paste direct image URL (https://...)"
            value={newImageUrl}
            onChange={(e) => {
              setNewImageUrl(e.target.value);
              setNewPreviewFailed(false);
            }}
            className={`min-h-[40px] w-full rounded-xl border bg-[#FFF9EF] pl-9 pr-8 text-xs ${
              newUrlValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
            }`}
          />
          {newImageUrl && (
            <button
              type="button"
              aria-label="Clear image URL"
              onClick={() => {
                setNewImageUrl('');
                setNewPreviewFailed(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#586B5D] hover:text-[#1F3024]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {(newImageUrl.trim() || !newUrlValid) && (
          <div className="flex items-center gap-3 rounded-xl border border-[#EAE1CE] bg-[#FFF9EF]/70 p-2.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#FFF3CC]/70 text-xl">
              {newUrlValid && newImageUrl.trim() && !newPreviewFailed ? (
                <img
                  src={newImageUrl.trim()}
                  alt="New item preview"
                  referrerPolicy="no-referrer"
                  onError={() => setNewPreviewFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{newEmoji || '🍽️'}</span>
              )}
            </div>
            <p className={`text-xs ${!newUrlValid || newPreviewFailed ? 'text-red-700' : 'text-[#586B5D]'}`}>
              {!newUrlValid
                ? 'Invalid URL. Use a direct https:// link or upload a photo.'
                : newPreviewFailed
                  ? 'Preview failed to load — guests will see the emoji fallback.'
                  : 'Photo ready!'}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1F3024]">
            <input
              type="checkbox"
              checked={newShared}
              onChange={(e) => setNewShared(e.target.checked)}
              className="h-4 w-4 accent-[#246A42]"
            />
            Shared group item (split cost across group)
          </label>
          <button
            type="submit"
            disabled={!newUrlValid || uploadingNew}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#246A42] px-4 text-xs font-semibold text-white hover:bg-[#1B5333] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="hide-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-xl bg-[#EAF4EC] p-1">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold ${
            filterCat === 'all' ? 'bg-white text-[#1F3024] shadow-xs' : 'text-[#586B5D]'
          }`}
        >
          All ({items.length})
        </button>
        {ALL_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilterCat(c)}
            className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold ${
              filterCat === c ? 'bg-white text-[#1F3024] shadow-xs' : 'text-[#586B5D]'
            }`}
          >
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      {/* Item List */}
      <div className="space-y-3">
        {visible.map((item) => (
          <EditableFoodRow
            key={item.item_id}
            item={item}
            onMove={(dir) => void handleMove(item, dir)}
            onSave={async (patch, successMsg) => {
              try {
                await api.updateFoodItem(item.item_id, patch);
                await onChanged();
                onFeedback('ok', successMsg || `Updated ${item.name} live on the main site.`);
              } catch (err) {
                onFeedback('err', err instanceof Error ? err.message : 'Update failed.');
              }
            }}
            onDelete={async () => {
              try {
                await api.deleteFoodItem(item.item_id);
                await onChanged();
                onFeedback('ok', `Removed ${item.name}.`);
              } catch (err) {
                onFeedback('err', err instanceof Error ? err.message : 'Delete failed.');
              }
            }}
            onFeedback={onFeedback}
          />
        ))}
      </div>
    </div>
  );
}

function EditableFoodRow({
  item,
  onMove,
  onSave,
  onDelete,
  onFeedback,
}: {
  item: FoodItem;
  onMove: (dir: -1 | 1) => void;
  onSave: (patch: Partial<FoodItem>, successMsg?: string) => Promise<void>;
  onDelete: () => Promise<void>;
  onFeedback: (kind: 'ok' | 'err', text: string) => void;
}) {
  const [name, setName] = useState(item.name);
  const [price, setPrice] = useState(String(item.price));
  const [maxQty, setMaxQty] = useState(String(item.max_qty));
  const [category, setCategory] = useState<FoodCategory>(item.category);
  const [description, setDescription] = useState(item.description);
  const [active, setActive] = useState(item.active);
  const [imageUrl, setImageUrl] = useState(item.image_url);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setImageUrl(item.image_url);
    setPreviewFailed(false);
  }, [item.image_url]);

  useEffect(() => {
    setName(item.name);
    setPrice(String(item.price));
    setMaxQty(String(item.max_qty));
    setCategory(item.category);
    setDescription(item.description);
    setActive(item.active);
  }, [item.name, item.price, item.max_qty, item.category, item.description, item.active]);

  const urlValid = isValidImageUrl(imageUrl);

  async function handleDirectUpload(file: File) {
    setUploading(true);
    try {
      const uploadedUrl = await api.uploadFoodImage(file);
      setImageUrl(uploadedUrl);
      setPreviewFailed(false);
      await onSave({ image_url: uploadedUrl }, `Photo updated live for ${item.name}!`);
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className={`rounded-2xl border bg-white p-4 space-y-3 ${active ? 'border-[#EAE1CE]' : 'border-dashed border-gray-300 opacity-70'}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#FFF3CC]/50">
          {urlValid && imageUrl.trim() && !previewFailed ? (
            <img
              key={imageUrl.trim()}
              src={imageUrl.trim()}
              alt={name}
              referrerPolicy="no-referrer"
              onError={() => setPreviewFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl">{item.emoji || '🍴'}</div>
          )}
        </div>

        <div className="grid flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[38px] rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2.5 text-sm font-semibold"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as FoodCategory)}
            className="min-h-[38px] rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2 text-xs"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-label="Price"
            className="min-h-[38px] rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2.5 font-mono text-xs tabular-nums"
          />
          <input
            type="number"
            min={1}
            max={20}
            value={maxQty}
            onChange={(e) => setMaxQty(e.target.value)}
            aria-label="Max qty"
            className="min-h-[38px] rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2.5 font-mono text-xs tabular-nums"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description"
            className="min-h-[36px] rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2.5 text-xs sm:col-span-2 lg:col-span-2"
          />
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#586B5D]" />
            <input
              type="text"
              inputMode="url"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setPreviewFailed(false);
              }}
              placeholder="Image URL or upload below"
              aria-label={`Image URL for ${item.name}`}
              className={`min-h-[36px] w-full rounded-lg border bg-[#FFF9EF] pl-8 pr-7 text-xs ${
                urlValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
              }`}
            />
            {imageUrl && (
              <button
                type="button"
                aria-label="Clear image URL"
                onClick={() => {
                  setImageUrl('');
                  setPreviewFailed(false);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#586B5D] hover:text-[#1F3024]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {(!urlValid || previewFailed) && (
        <p className="text-[11px] font-medium text-red-700">
          {!urlValid
            ? 'Invalid image URL. Use an https:// link or upload a photo.'
            : 'Could not load this image — fallback icon will be shown to guests.'}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE1CE]/70 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F3024]">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-[#246A42]" />
            Enabled
          </label>
          <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[#246A42] bg-[#EAF4EC]/70 px-2.5 text-xs font-semibold text-[#246A42] hover:bg-[#EAF4EC]">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            {uploading ? 'Saving…' : 'Upload Photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleDirectUpload(file);
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => onMove(-1)}
            aria-label="Move up"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE1CE] bg-white text-[#586B5D]"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            aria-label="Move down"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#EAE1CE] bg-white text-[#586B5D]"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] text-[#586B5D] tabular-nums">{formatBDT(Number(price || 0))}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!urlValid || uploading}
            onClick={() =>
              void onSave({
                name: name.trim(),
                price: Number(price),
                max_qty: Number(maxQty),
                category,
                description: description.trim(),
                active,
                image_url: imageUrl.trim(),
              })
            }
            className="min-h-[36px] rounded-lg bg-[#246A42] px-3.5 text-xs font-semibold text-white hover:bg-[#1B5333] disabled:opacity-50"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => void onDelete()}
            aria-label={`Delete ${item.name}`}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#EAE1CE] text-[#586B5D] hover:border-red-300 hover:text-red-700"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
