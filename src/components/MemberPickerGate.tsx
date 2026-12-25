import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Palette } from 'lucide-react';
import {
  MEMBER_COLOR_OPTIONS,
  MEMBER_EMOJI_OPTIONS,
  formatBDT,
  type ParticipantProfile,
} from '../shared/types';

interface MemberPickerGateProps {
  participants: ParticipantProfile[];
  responseCount: number;
  totalParticipants: number;
  currentMemberId?: string | null;
  onSelectMember: (participantId: string) => Promise<void>;
  onChangeColor: (participantId: string, hex: string) => Promise<void>;
  onChangeEmoji: (participantId: string, emoji: string) => Promise<void>;
}

function contrastText(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 168 ? '#1F3024' : '#FFFFFF';
}

type OpenPopover = { id: string; kind: 'color' | 'emoji' } | null;

export function MemberPickerGate({
  participants,
  responseCount,
  totalParticipants,
  currentMemberId,
  onSelectMember,
  onChangeColor,
  onChangeEmoji,
}: MemberPickerGateProps) {
  const [popover, setPopover] = useState<OpenPopover>(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [customColor, setCustomColor] = useState('#246A42');
  const [customEmoji, setCustomEmoji] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  async function handleSelect(id: string) {
    if (selectingId || popover) return;
    setSelectingId(id);
    try {
      await onSelectMember(id);
    } finally {
      setSelectingId(null);
    }
  }

  async function handlePickColor(memberId: string, hex: string, close = true) {
    setSavingId(memberId);
    try {
      await onChangeColor(memberId, hex);
      if (close) setPopover(null);
    } finally {
      setSavingId(null);
    }
  }

  async function handlePickEmoji(memberId: string, emoji: string) {
    const clean = emoji.trim();
    if (!clean) return;
    setSavingId(memberId);
    try {
      await onChangeEmoji(memberId, clean);
      setCustomEmoji('');
      setPopover(null);
    } finally {
      setSavingId(null);
    }
  }

  function handleCustomEmojiSubmit(e: FormEvent, memberId: string) {
    e.preventDefault();
    if (!customEmoji.trim()) return;
    void handlePickEmoji(memberId, customEmoji.trim());
  }

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-clip bg-[#FFF9EF] text-[#1F3024]">
      {/* Subtle drifting ambient glows */}
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, 14, 0], y: [0, -12, 0], scale: [1, 1.06, 1] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-[#DCEFE0] opacity-75 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, -12, 0], y: [0, 16, 0], scale: [1, 1.08, 1] }}
        transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-16 top-16 h-64 w-64 rounded-full bg-[#FFEAB0] opacity-75 blur-3xl"
      />
      <motion.div
        aria-hidden="true"
        animate={{ y: [0, -14, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute bottom-0 left-1/3 h-52 w-52 rounded-full bg-[#FADBD0] opacity-55 blur-3xl"
      />

      {/* Soft picnic blanket grid texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04] [background-image:linear-gradient(to_right,#246A42_1px,transparent_1px),linear-gradient(to_bottom,#246A42_1px,transparent_1px)] [background-size:32px_32px]"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col justify-between px-4 py-4 sm:px-6 sm:py-7">
        {/* Clean Header (no corner logo icon) */}
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="flex items-center justify-between gap-4"
        >
          <span className="font-display text-lg font-semibold tracking-tight text-[#1F3024] sm:text-xl">
            Ramna Picnic
          </span>

          <motion.div
            key={responseCount}
            initial={{ scale: 1.12 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className="rounded-xl border border-[#EAE1CE] bg-white/85 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#246A42] shadow-2xs backdrop-blur-sm tabular-nums sm:px-3 sm:py-1.5 sm:text-xs"
          >
            {responseCount}/{totalParticipants} voted
          </motion.div>
        </motion.header>

        {/* Centered Compact 8-Box Grid */}
        <main className="my-auto py-4 sm:py-6" ref={containerRef}>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="mb-5 text-center sm:mb-7"
          >
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1F3024] sm:text-4xl">
              Who’s joining the picnic?
            </h1>
            <p className="mt-1 text-xs text-[#586B5D] sm:text-sm">
              Tap your box to vote · tap the corner emoji or palette to customize yours.
            </p>
          </motion.div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5">
            {participants.map((member, index) => {
              const isSelected = currentMemberId === member.id;
              const isSelecting = selectingId === member.id;
              const isColorOpen = popover?.id === member.id && popover.kind === 'color';
              const isEmojiOpen = popover?.id === member.id && popover.kind === 'emoji';
              const isOpen = isColorOpen || isEmojiOpen;
              const textColor = contrastText(member.color);
              const displayEmoji = member.emoji || '🙂';

              // Keep popovers inside viewport on both 2-col mobile and 4-col desktop
              const colorAlignClass =
                index % 4 === 3
                  ? 'right-0'
                  : index % 2 === 1
                    ? 'right-0 sm:right-0'
                    : 'left-0 sm:right-0 sm:left-auto';
              const emojiAlignClass =
                index % 4 === 3
                  ? 'right-0 sm:right-0 sm:left-auto'
                  : index % 2 === 1
                    ? 'right-0 sm:left-0 sm:right-auto'
                    : 'left-0';

              return (
                <motion.div
                  key={member.id}
                  initial={{
                    opacity: 0,
                    y: 20,
                    scale: 0.9,
                    rotate: index % 2 === 0 ? -2.2 : 2.2,
                  }}
                  animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 350,
                    damping: 24,
                    delay: 0.04 + index * 0.045,
                  }}
                  whileHover={isOpen ? undefined : { y: -4, scale: 1.025 }}
                  whileTap={isOpen ? undefined : { scale: 0.96 }}
                  style={{ zIndex: isOpen ? 40 : 1 }}
                  className="relative"
                >
                  {/* Compact Colored Name Box */}
                  <button
                    type="button"
                    onClick={() => void handleSelect(member.id)}
                    disabled={Boolean(selectingId)}
                    style={{
                      backgroundColor: member.color,
                      color: textColor,
                      transition: 'background-color 260ms ease, color 220ms ease, box-shadow 220ms ease',
                      boxShadow: isSelected
                        ? `0 0 0 2.5px #FFF9EF, 0 0 0 5px ${member.color}, 0 12px 24px -8px rgba(31,48,36,0.3)`
                        : '0 8px 20px -9px rgba(31,48,36,0.34)',
                    }}
                    className="group relative flex min-h-[104px] w-full flex-col justify-between overflow-hidden rounded-2xl p-3 text-left sm:min-h-[122px] sm:p-3.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#246A42]/35"
                  >
                    {/* Glossy corner bubble */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-7 -top-7 h-20 w-20 rounded-full bg-white/16 transition-transform duration-500 ease-out group-hover:scale-125"
                    />
                    {/* Animated sheen sweep on hover */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[340%]"
                    />

                    {/* Spacer row for top corner controls */}
                    <div className="h-8" aria-hidden="true" />

                    {/* Member name + compact vote state */}
                    <div className="relative z-10 space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display text-lg font-semibold leading-tight tracking-tight truncate sm:text-xl">
                          {member.name}
                        </span>
                        <ArrowRight
                          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                            isSelecting
                              ? 'translate-x-1 opacity-100'
                              : 'opacity-70 group-hover:translate-x-1 group-hover:opacity-100'
                          }`}
                        />
                      </div>

                      <p className="flex items-center gap-1 text-[10.5px] font-medium leading-tight opacity-92 sm:text-[11px]">
                        {isSelecting ? (
                          'Entering…'
                        ) : member.has_voted ? (
                          <>
                            <Check className="h-3 w-3 shrink-0" strokeWidth={2.8} />
                            <span className="truncate">
                              Voted{member.estimated_cost ? ` · ${formatBDT(member.estimated_cost)}` : ''}
                            </span>
                          </>
                        ) : (
                          'Tap to choose'
                        )}
                      </p>
                    </div>
                  </button>

                  {/* Top-Left Corner Editable Emoji Button */}
                  <button
                    type="button"
                    aria-label={`Change emoji for ${member.name}`}
                    title={`Change ${member.name}'s emoji`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCustomEmoji('');
                      setPopover((prev) =>
                        prev?.id === member.id && prev.kind === 'emoji'
                          ? null
                          : { id: member.id, kind: 'emoji' },
                      );
                    }}
                    className="absolute left-2.5 top-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-xl border border-white/35 bg-white/28 text-base shadow-2xs backdrop-blur-xs transition-transform hover:scale-112 hover:bg-white/42 active:scale-95"
                  >
                    <motion.span
                      key={displayEmoji}
                      initial={{ scale: 0.4, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                      className={savingId === member.id ? 'animate-pulse' : 'leading-none'}
                    >
                      {displayEmoji}
                    </motion.span>
                  </button>

                  {/* Top-Right Corner Color Picker Button */}
                  <button
                    type="button"
                    aria-label={`Change box color for ${member.name}`}
                    title={`Change ${member.name}'s box color`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCustomColor(member.color);
                      setPopover((prev) =>
                        prev?.id === member.id && prev.kind === 'color'
                          ? null
                          : { id: member.id, kind: 'color' },
                      );
                    }}
                    className="absolute right-2.5 top-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-lg border border-white/45 bg-white/88 text-[#1F3024] shadow-2xs backdrop-blur-xs transition-transform hover:scale-112 active:scale-95"
                  >
                    <Palette className={`h-3.5 w-3.5 ${savingId === member.id ? 'animate-pulse' : ''}`} />
                  </button>

                  {/* Emoji Picker Popover (Presets + Any Custom Emoji) */}
                  <AnimatePresence>
                    {isEmojiOpen && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.88, y: -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.88, y: -6 }}
                        transition={{ type: 'spring', stiffness: 440, damping: 28 }}
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute top-12 z-50 w-52 rounded-2xl border border-[#EAE1CE] bg-white p-2.5 shadow-2xl ${emojiAlignClass}`}
                      >
                        <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-[#586B5D]">
                          {member.name}’s emoji
                        </p>
                        <div className="grid grid-cols-6 gap-1">
                          {MEMBER_EMOJI_OPTIONS.map((em) => {
                            const active = displayEmoji === em;
                            return (
                              <button
                                key={em}
                                type="button"
                                onClick={() => void handlePickEmoji(member.id, em)}
                                className={`flex h-7 w-7 items-center justify-center rounded-lg text-base transition-transform hover:scale-118 active:scale-95 ${
                                  active ? 'bg-[#EAF4EC] ring-1 ring-[#246A42]' : 'hover:bg-[#FFF3CC]/70'
                                }`}
                              >
                                {em}
                              </button>
                            );
                          })}
                        </div>
                        <form
                          onSubmit={(e) => handleCustomEmojiSubmit(e, member.id)}
                          className="mt-2 flex items-center gap-1.5 border-t border-[#EAE1CE] pt-2"
                        >
                          <input
                            type="text"
                            value={customEmoji}
                            onChange={(e) => setCustomEmoji(e.target.value)}
                            placeholder="Any emoji…"
                            maxLength={12}
                            aria-label={`Custom emoji for ${member.name}`}
                            className="h-8 min-w-0 flex-1 rounded-lg border border-[#EAE1CE] bg-[#FFF9EF] px-2 text-center text-sm focus:border-[#246A42] focus:bg-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!customEmoji.trim() || savingId === member.id}
                            className="h-8 shrink-0 rounded-lg bg-[#246A42] px-2.5 text-[11px] font-semibold text-white disabled:opacity-40"
                          >
                            Set
                          </button>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Color Picker Popover (Swatches + Custom Color Selector) */}
                  <AnimatePresence>
                    {isColorOpen && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.88, y: -6 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.88, y: -6 }}
                        transition={{ type: 'spring', stiffness: 440, damping: 28 }}
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute top-11 z-50 w-48 rounded-2xl border border-[#EAE1CE] bg-white p-2.5 shadow-2xl ${colorAlignClass}`}
                      >
                        <p className="mb-1.5 px-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#586B5D]">
                          {member.name}’s color
                        </p>
                        <div className="grid grid-cols-5 gap-1.5">
                          {MEMBER_COLOR_OPTIONS.map((opt) => {
                            const active = member.color.toLowerCase() === opt.hex.toLowerCase();
                            return (
                              <button
                                key={opt.hex}
                                type="button"
                                aria-label={`${opt.name} color`}
                                title={opt.name}
                                onClick={() => {
                                  setCustomColor(opt.hex);
                                  void handlePickColor(member.id, opt.hex, true);
                                }}
                                style={{ backgroundColor: opt.hex }}
                                className={`flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-115 active:scale-95 ${
                                  active ? 'ring-2 ring-[#1F3024] ring-offset-1' : 'ring-1 ring-black/10'
                                }`}
                              >
                                {active && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
                              </button>
                            );
                          })}
                        </div>

                        {/* Custom Color Selector */}
                        <div className="mt-2.5 flex items-center gap-2 border-t border-[#EAE1CE] pt-2.5">
                          <label
                            title="Pick a custom color"
                            className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-[#EAE1CE] shadow-2xs"
                            style={{ backgroundColor: customColor }}
                          >
                            <input
                              type="color"
                              value={customColor}
                              onChange={(e) => setCustomColor(e.target.value)}
                              aria-label={`Custom color picker for ${member.name}`}
                              className="h-12 w-12 cursor-pointer border-0 bg-transparent p-0 opacity-0"
                            />
                          </label>
                          <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-medium uppercase text-[#586B5D]">
                            {customColor}
                          </span>
                          <button
                            type="button"
                            disabled={savingId === member.id}
                            onClick={() => void handlePickColor(member.id, customColor, true)}
                            className="h-8 shrink-0 rounded-lg bg-[#246A42] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1B5333] disabled:opacity-40"
                          >
                            Apply
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </main>

        {/* Minimal clean footer */}
        <motion.footer
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.35 }}
          className="text-center text-[11px] text-[#586B5D] sm:text-xs"
        >
          Pick your own box to sync your meal vote across phones and browsers.
        </motion.footer>
      </div>
    </div>
  );
}
