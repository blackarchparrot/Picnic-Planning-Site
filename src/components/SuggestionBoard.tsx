import { useState, type FormEvent } from 'react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import type { LiveStatePayload, SuggestionCategory, VoteDirection } from '../shared/types';
import { formatBDT } from '../shared/types';

interface SuggestionBoardProps {
  state: LiveStatePayload;
  authReady: boolean;
  onCreateSuggestion: (payload: {
    name: string;
    category: SuggestionCategory;
    estimated_price: number;
    description: string;
  }) => Promise<void>;
  onVoteSuggestion: (suggestionId: string, vote: VoteDirection | null) => Promise<void>;
}

export function SuggestionBoard({
  state,
  authReady,
  onCreateSuggestion,
  onVoteSuggestion,
}: SuggestionBoardProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SuggestionCategory>('evening');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyVoteId, setBusyVoteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await onCreateSuggestion({
        name: name.trim(),
        category,
        estimated_price: Number(price || 0),
        description: description.trim(),
      });
      setName('');
      setPrice('');
      setDescription('');
      setFeedback({ kind: 'ok', text: 'Posted! Everyone can now vote on your suggestion in real time.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Could not post suggestion.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr] lg:items-start">
      <section className="rounded-3xl border border-[#EAE1CE] bg-white p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#E97834]">Suggest a Treat</p>
        <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F3024]">Craving Something Extra?</h2>
        <p className="mt-1 text-xs text-[#586B5D]">
          No name needed — suggest anonymously and let the group vote it up!
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="s-name" className="block text-xs font-semibold text-[#1F3024]">
              Food Name
            </label>
            <input
              id="s-name"
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Fresh Jhalmuri or Mishti Doi"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm focus:border-[#246A42] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="s-cat" className="block text-xs font-semibold text-[#1F3024]">
                Category
              </label>
              <select
                id="s-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as SuggestionCategory)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 text-sm focus:border-[#246A42] focus:bg-white focus:outline-none"
              >
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="evening">Evening</option>
                <option value="drinks">Drinks</option>
                <option value="dessert">Dessert</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="s-price" className="block text-xs font-semibold text-[#1F3024]">
                Est. Price (৳)
              </label>
              <input
                id="s-price"
                type="number"
                required
                min={0}
                max={50000}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="30"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 font-mono text-sm tabular-nums focus:border-[#246A42] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="s-desc" className="block text-xs font-semibold text-[#1F3024]">
              Description <span className="font-normal text-[#586B5D]">(optional)</span>
            </label>
            <textarea
              id="s-desc"
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Why everyone will love it"
              className="mt-1 w-full rounded-xl border border-[#EAE1CE] bg-[#FFF9EF] px-3 py-2 text-sm focus:border-[#246A42] focus:bg-white focus:outline-none"
            />
          </div>

          {feedback && (
            <p
              className={`rounded-xl border px-3 py-2 text-xs ${
                feedback.kind === 'ok'
                  ? 'border-[#246A42]/30 bg-[#EAF4EC] text-[#1F3024]'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !authReady || !state.settings.voting_open}
            className="min-h-[46px] w-full rounded-xl bg-[#E97834] text-sm font-semibold text-white hover:bg-[#D56623] disabled:opacity-50"
          >
            {submitting ? 'Posting…' : !state.settings.voting_open ? 'Voting Closed' : 'Post Suggestion'}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h3 className="font-display text-2xl font-semibold text-[#1F3024]">
          Suggestions Board ({state.suggestions.length})
        </h3>
        {state.suggestions.length === 0 ? (
          <div className="rounded-3xl border border-[#EAE1CE] bg-white p-10 text-center">
            <p className="font-display text-xl font-semibold text-[#1F3024]">No suggestions yet</p>
            <p className="mt-1 text-sm text-[#586B5D]">Be the first to suggest a fun picnic snack or drink!</p>
          </div>
        ) : (
          state.suggestions.map((sug) => {
            const busy = busyVoteId === sug.suggestion_id;
            return (
              <article
                key={sug.suggestion_id}
                className="flex flex-col gap-3 rounded-2xl border border-[#EAE1CE] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h4 className="text-base font-semibold text-[#1F3024]">{sug.name}</h4>
                    <span className="font-mono text-sm font-semibold text-[#246A42] tabular-nums">
                      {formatBDT(sug.estimated_price)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#586B5D] capitalize">
                    {sug.category} ·{' '}
                    <span
                      className={
                        sug.status === 'approved'
                          ? 'font-semibold text-[#246A42]'
                          : sug.status === 'rejected'
                            ? 'font-semibold text-red-700'
                            : 'font-semibold text-[#B37800]'
                      }
                    >
                      {sug.status}
                    </span>
                  </p>
                  {sug.description && <p className="mt-1.5 text-sm text-[#1F3024]">{sug.description}</p>}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !authReady || !state.settings.voting_open}
                    onClick={async () => {
                      setBusyVoteId(sug.suggestion_id);
                      try {
                        await onVoteSuggestion(sug.suggestion_id, sug.my_vote === 'up' ? null : 'up');
                      } finally {
                        setBusyVoteId(null);
                      }
                    }}
                    className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      sug.my_vote === 'up'
                        ? 'border-[#246A42] bg-[#246A42] text-white'
                        : 'border-[#EAE1CE] bg-[#FFF9EF] text-[#1F3024]'
                    }`}
                  >
                    <ThumbsUp className="h-4 w-4" />
                    <span className="font-mono tabular-nums">{sug.upvotes}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || !authReady || !state.settings.voting_open}
                    onClick={async () => {
                      setBusyVoteId(sug.suggestion_id);
                      try {
                        await onVoteSuggestion(sug.suggestion_id, sug.my_vote === 'down' ? null : 'down');
                      } finally {
                        setBusyVoteId(null);
                      }
                    }}
                    className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      sug.my_vote === 'down'
                        ? 'border-red-700 bg-red-700 text-white'
                        : 'border-[#EAE1CE] bg-[#FFF9EF] text-[#1F3024]'
                    }`}
                  >
                    <ThumbsDown className="h-4 w-4" />
                    <span className="font-mono tabular-nums">{sug.downvotes}</span>
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
