import { useEffect, useState, type FormEvent } from 'react';
import { ImagePlus, Link2, Loader2, Plus, Trash2, Utensils, X } from 'lucide-react';
import type { CombinationImage, FoodItem } from '../shared/types';
import { api } from '../lib/api';
import { isValidImageUrl } from '../lib/firebase';

interface CombinationImageManagerProps {
  combinations: CombinationImage[];
  foodItems: FoodItem[];
  onChanged: () => Promise<void>;
  onFeedback: (kind: 'ok' | 'err', text: string) => void;
}

export function CombinationImageManager({
  combinations,
  foodItems,
  onChanged,
  onFeedback,
}: CombinationImageManagerProps) {
  const [name, setName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [category, setCategory] = useState<CombinationImage['category']>('lunch');
  const [imageUrl, setImageUrl] = useState('');
  const [fallbackUrl, setFallbackUrl] = useState('');
  const [priority, setPriority] = useState('10');
  const [previewFailed, setPreviewFailed] = useState(false);
  const [uploadingMain, setUploadingMain] = useState(false);
  const [uploadingFallback, setUploadingFallback] = useState(false);

  const lunchSelectable = foodItems.filter(
    (i) => i.category === 'lunch_base' || i.category === 'lunch_protein' || i.category === 'lunch_extra',
  );
  const nameMap = new Map(foodItems.map((i) => [i.item_id, i.name]));

  const mainUrlValid = Boolean(imageUrl.trim()) && isValidImageUrl(imageUrl);
  const fallbackUrlValid = isValidImageUrl(fallbackUrl);

  function toggleIngredient(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const cleanMain = imageUrl.trim();
    const cleanFallback = fallbackUrl.trim();
    if (selectedIds.length === 0 || !cleanMain || !isValidImageUrl(cleanMain) || !isValidImageUrl(cleanFallback)) {
      onFeedback('err', 'Select at least one ingredient and upload or paste a valid image.');
      return;
    }
    try {
      await api.createCombination({
        name: name.trim(),
        category,
        ingredient_ids: selectedIds,
        image_url: cleanMain,
        fallback_image_url: cleanFallback || cleanMain,
        priority: Number(priority || 10),
      });
      setName('');
      setSelectedIds([]);
      setImageUrl('');
      setFallbackUrl('');
      setPreviewFailed(false);
      await onChanged();
      onFeedback('ok', 'Saved new food combination image live!');
    } catch (err) {
      onFeedback('err', err instanceof Error ? err.message : 'Could not save combination.');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="rounded-2xl border border-[#EAE1CE] bg-white p-5 space-y-4">
        <div>
          <h3 className="font-display text-xl font-semibold text-[#1F3024]">Add Food Combination Image</h3>
          <p className="text-xs text-[#586B5D]">
            Whenever participants pick these ingredients on their lunch plate, this photo automatically appears. Upload directly from your phone or paste an <span className="font-mono">https://</span> URL.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input
            required
            placeholder="Label (e.g., Pulao + Chicken Roast + Egg)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm sm:col-span-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CombinationImage['category'])}
            className="min-h-[42px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm"
          >
            <option value="lunch">Lunch Plate</option>
            <option value="platter">Platter</option>
            <option value="breakfast">Breakfast</option>
            <option value="evening">Evening</option>
          </select>
        </div>

        <div>
          <p className="text-xs font-semibold text-[#1F3024] mb-2">
            Pick matching ingredients ({selectedIds.length} selected)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {lunchSelectable.map((item) => {
              const active = selectedIds.includes(item.item_id);
              return (
                <button
                  key={item.item_id}
                  type="button"
                  onClick={() => toggleIngredient(item.item_id)}
                  className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#246A42] bg-[#246A42] text-white'
                      : 'border-[#EAE1CE] bg-[#FFF9EF] text-[#1F3024]'
                  }`}
                >
                  {item.emoji ? `${item.emoji} ` : ''}
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#246A42] bg-[#EAF4EC]/70 px-3 text-xs font-semibold text-[#246A42] hover:bg-[#EAF4EC]">
            {uploadingMain ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {uploadingMain ? 'Uploading…' : imageUrl ? 'Replace Main Photo' : 'Upload Combo Photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploadingMain}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploadingMain(true);
                try {
                  const url = await api.uploadFoodImage(file);
                  setImageUrl(url);
                  setPreviewFailed(false);
                  onFeedback('ok', 'Combination photo uploaded!');
                } catch (err) {
                  onFeedback('err', err instanceof Error ? err.message : 'Upload failed.');
                } finally {
                  setUploadingMain(false);
                }
              }}
            />
          </label>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#EAE1CE] bg-[#FFF9EF] px-3 text-xs font-medium text-[#586B5D] hover:border-[#246A42]">
            {uploadingFallback ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
            {uploadingFallback ? 'Uploading…' : fallbackUrl ? 'Fallback Ready' : 'Upload Fallback (Optional)'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploadingFallback}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploadingFallback(true);
                try {
                  const url = await api.uploadFoodImage(file);
                  setFallbackUrl(url);
                  onFeedback('ok', 'Fallback photo uploaded!');
                } catch (err) {
                  onFeedback('err', err instanceof Error ? err.message : 'Upload failed.');
                } finally {
                  setUploadingFallback(false);
                }
              }}
            />
          </label>

          <input
            type="number"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            placeholder="Priority (10)"
            className="min-h-[44px] rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 font-mono text-xs tabular-nums"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#586B5D]" />
            <input
              required
              type="text"
              inputMode="url"
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setPreviewFailed(false);
              }}
              placeholder="Or paste main image URL (https://...)"
              className={`min-h-[42px] w-full rounded-xl border bg-[#FFF9EF] pl-9 pr-8 text-xs ${
                !imageUrl || mainUrlValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
              }`}
            />
            {imageUrl && (
              <button
                type="button"
                aria-label="Clear main URL"
                onClick={() => {
                  setImageUrl('');
                  setPreviewFailed(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#586B5D]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#586B5D]" />
            <input
              type="text"
              inputMode="url"
              value={fallbackUrl}
              onChange={(e) => setFallbackUrl(e.target.value)}
              placeholder="Or paste fallback image URL (optional)"
              className={`min-h-[42px] w-full rounded-xl border bg-[#FFF9EF] pl-9 pr-8 text-xs ${
                fallbackUrlValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
              }`}
            />
            {fallbackUrl && (
              <button
                type="button"
                aria-label="Clear fallback URL"
                onClick={() => setFallbackUrl('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#586B5D]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {(imageUrl.trim() || !fallbackUrlValid) && (
          <div className="flex items-center gap-3 rounded-xl border border-[#EAE1CE] bg-[#FFF9EF]/70 p-2.5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FFF3CC]/70">
              {mainUrlValid && !previewFailed ? (
                <img
                  key={imageUrl.trim()}
                  src={imageUrl.trim()}
                  alt="Combo preview"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Utensils className="h-6 w-6 text-[#8B7E64]" />
              )}
            </div>
            <p className={`text-xs ${!mainUrlValid || !fallbackUrlValid || previewFailed ? 'text-red-700' : 'text-[#586B5D]'}`}>
              {!mainUrlValid
                ? 'Main image URL must be valid or uploaded.'
                : !fallbackUrlValid
                  ? 'Fallback URL must be valid or uploaded.'
                  : previewFailed
                    ? 'Main image failed to load — check that the link is a direct image file.'
                    : 'Combination image preview ready!'}
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={!mainUrlValid || !fallbackUrlValid || uploadingMain || uploadingFallback}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#246A42] px-4 text-xs font-semibold text-white hover:bg-[#1B5333] disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Save Combination
        </button>
      </form>

      {/* Existing Combination Images */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {combinations.map((combo) => (
          <EditableComboCard
            key={combo.combo_id}
            combo={combo}
            nameMap={nameMap}
            onChanged={onChanged}
            onFeedback={onFeedback}
          />
        ))}
      </div>
    </div>
  );
}

function EditableComboCard({
  combo,
  nameMap,
  onChanged,
  onFeedback,
}: {
  combo: CombinationImage;
  nameMap: Map<string, string>;
  onChanged: () => Promise<void>;
  onFeedback: (kind: 'ok' | 'err', text: string) => void;
}) {
  const [urlDraft, setUrlDraft] = useState(combo.image_url);
  const [fallbackDraft, setFallbackDraft] = useState(combo.fallback_image_url || '');
  const [imgFailed, setImgFailed] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setUrlDraft(combo.image_url);
    setFallbackDraft(combo.fallback_image_url || '');
    setImgFailed(false);
  }, [combo.image_url, combo.fallback_image_url]);

  const mainValid = Boolean(urlDraft.trim()) && isValidImageUrl(urlDraft);
  const fallbackValid = isValidImageUrl(fallbackDraft);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#EAE1CE] bg-white">
      <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-[#FFF3CC]/45">
        {mainValid && !imgFailed ? (
          <img
            key={urlDraft.trim()}
            src={urlDraft.trim()}
            alt={combo.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-1 text-[#8B7E64]">
            <Utensils className="h-7 w-7" />
            <span className="text-[11px]">Image unavailable</span>
          </div>
        )}
      </div>

      <div className="p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold text-[#1F3024]">{combo.name}</p>
          <button
            type="button"
            onClick={async () => {
              try {
                await api.deleteCombination(combo.combo_id);
                await onChanged();
                onFeedback('ok', 'Deleted combination image.');
              } catch (err) {
                onFeedback('err', err instanceof Error ? err.message : 'Delete failed.');
              }
            }}
            aria-label={`Delete ${combo.name}`}
            className="text-[#586B5D] hover:text-red-700"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <p className="text-[11px] text-[#586B5D]">
          {combo.ingredient_ids.map((id) => nameMap.get(id) || id).join(' + ')}
        </p>

        <div className="space-y-1.5 border-t border-[#EAE1CE]/70 pt-2">
          <label className="flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#246A42] bg-[#EAF4EC]/70 text-[11px] font-semibold text-[#246A42] hover:bg-[#EAF4EC]">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            {uploading ? 'Uploading & Saving…' : 'Upload New Photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={uploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploading(true);
                try {
                  const uploadedUrl = await api.uploadFoodImage(file);
                  await api.updateCombination(combo.combo_id, { image_url: uploadedUrl });
                  setUrlDraft(uploadedUrl);
                  setImgFailed(false);
                  await onChanged();
                  onFeedback('ok', `Updated photo for ${combo.name} live!`);
                } catch (err) {
                  onFeedback('err', err instanceof Error ? err.message : 'Upload failed.');
                } finally {
                  setUploading(false);
                }
              }}
            />
          </label>

          <input
            type="text"
            inputMode="url"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              setImgFailed(false);
            }}
            placeholder="Main image URL"
            aria-label={`Image URL for ${combo.name}`}
            className={`min-h-[34px] w-full rounded-lg border bg-[#FFF9EF] px-2.5 text-[11px] ${
              mainValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
            }`}
          />
          <input
            type="text"
            inputMode="url"
            value={fallbackDraft}
            onChange={(e) => setFallbackDraft(e.target.value)}
            placeholder="Fallback image URL (optional)"
            aria-label={`Fallback URL for ${combo.name}`}
            className={`min-h-[34px] w-full rounded-lg border bg-[#FFF9EF] px-2.5 text-[11px] ${
              fallbackValid ? 'border-[#EAE1CE]' : 'border-red-400 bg-red-50'
            }`}
          />
          <button
            type="button"
            disabled={!mainValid || !fallbackValid || uploading}
            onClick={async () => {
              try {
                await api.updateCombination(combo.combo_id, {
                  image_url: urlDraft.trim(),
                  fallback_image_url: fallbackDraft.trim(),
                });
                await onChanged();
                onFeedback('ok', `Updated image URLs for ${combo.name} live!`);
              } catch (err) {
                onFeedback('err', err instanceof Error ? err.message : 'Update failed.');
              }
            }}
            className="min-h-[34px] w-full rounded-lg bg-[#246A42] text-[11px] font-semibold text-white hover:bg-[#1B5333] disabled:opacity-50"
          >
            Update URLs
          </button>
        </div>
      </div>
    </div>
  );
}
