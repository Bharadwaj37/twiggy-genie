import { Info, Mic, Square, X } from "lucide-react";
import {
  VOICE_LANGUAGES,
  type VoiceLanguage,
  type VoiceNotice,
} from "../lib/useVoiceCommands";

const VOICE_HINTS: Record<VoiceLanguage, string> = {
  en: 'Try “add paneer biryani to cart” or “spicy veg under 300”',
  hinglish: 'Try “paneer biryani cart me dalo” or “mera cart dikhao”',
  te: "Try “పనీర్ బిర్యానీ కార్ట్‌లో వేయండి” or “నా కార్ట్ చూపించండి”",
};

function languageLabel(language: VoiceLanguage): string {
  return VOICE_LANGUAGES.find((option) => option.id === language)?.label ?? "English";
}

/** Mic button that lives beside the composer's + button. */
export function VoiceButton({
  listening,
  language,
  disabled,
  onToggle,
}: {
  listening: boolean;
  language: VoiceLanguage;
  disabled: boolean;
  onToggle: () => void;
}) {
  const label = languageLabel(language);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      aria-pressed={listening}
      aria-label={
        listening
          ? "Stop listening and send voice command"
          : `Voice command in ${label} — tap to speak`
      }
      title={
        listening
          ? "Stop and send what you said"
          : `Voice command · ${label} (tap, then speak)`
      }
      className={
        listening
          ? "press relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-saffron text-white shadow-[0_8px_18px_-8px_rgba(255,90,31,0.9)] cursor-pointer"
          : "press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink transition-colors hover:border-saffron/50 hover:text-saffron disabled:opacity-40 cursor-pointer"
      }
    >
      {listening ? (
        <Square className="h-3.5 w-3.5 fill-current" />
      ) : (
        <Mic className="h-4.5 w-4.5" />
      )}
      {listening && (
        <span className="voice-mic-ping pointer-events-none absolute inset-0 rounded-xl" aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Strip shown just above the composer: language chips (English / Hinglish /
 * Telugu), the live transcript while listening, and graceful error messages.
 */
export function VoicePanel({
  listening,
  transcript,
  notice,
  language,
  onSelectLanguage,
  onCancel,
  onDismissNotice,
}: {
  listening: boolean;
  transcript: string;
  notice: VoiceNotice | null;
  language: VoiceLanguage;
  onSelectLanguage: (language: VoiceLanguage) => void;
  onCancel: () => void;
  onDismissNotice: () => void;
}) {
  return (
    <div className="mb-2 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-soft">
          {listening ? (
            <>
              <span className="voice-pulse" aria-hidden="true" />
              <span className="text-saffron-deep">Listening…</span>
            </>
          ) : (
            <>
              <Mic className="h-3 w-3 text-saffron" />
              Voice
            </>
          )}
        </span>
        <div
          role="group"
          aria-label="Voice command language"
          className="flex items-center gap-1"
        >
          {VOICE_LANGUAGES.map((option) => {
            const selected = language === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelectLanguage(option.id)}
                aria-pressed={selected}
                title={`Speak in ${option.label}`}
                className={
                  selected
                    ? "press rounded-full border border-saffron/60 bg-saffron/10 px-2 py-0.5 text-[10.5px] font-bold leading-4 text-saffron-deep cursor-pointer"
                    : "press rounded-full border border-line bg-surface px-2 py-0.5 text-[10.5px] font-semibold leading-4 text-ink-soft hover:border-saffron/40 hover:text-ink cursor-pointer"
                }
              >
                {option.label}
                {option.id === "te" && (
                  <span className="ml-1 font-normal opacity-70" aria-hidden="true">
                    తెలుగు
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {listening ? (
          <button
            type="button"
            onClick={onCancel}
            className="press ml-auto inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[10.5px] font-semibold text-ink-soft hover:border-saffron/40 hover:text-saffron cursor-pointer"
          >
            <X className="h-3 w-3" /> Cancel
          </button>
        ) : (
          <span className="ml-auto hidden text-[10.5px] text-ink-faint lg:inline">
            Tap the mic and speak — or just type
          </span>
        )}
      </div>

      {listening && (
        <div
          role="status"
          aria-live="polite"
          className="voice-listening flex items-center gap-2.5 rounded-2xl border border-saffron/30 bg-saffron/[0.06] px-3 py-2"
        >
          <span className="voice-bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <div className="min-w-0 flex-1">
            {transcript ? (
              <p className="truncate text-[12.5px] font-semibold text-ink">{transcript}</p>
            ) : (
              <p className="truncate text-[11.5px] text-ink-soft">{VOICE_HINTS[language]}</p>
            )}
          </div>
          <span className="hidden shrink-0 text-[10.5px] font-semibold text-ink-faint sm:inline">
            Tap mic to send
          </span>
        </div>
      )}

      {notice && !listening && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={
            notice.kind === "error"
              ? "flex items-start gap-2 rounded-2xl border border-rose-300/70 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200"
              : "flex items-start gap-2 rounded-2xl border border-line bg-surface-2 px-3 py-2 text-[11.5px] text-ink-soft"
          }
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{notice.text}</span>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss voice message"
            className="press shrink-0 rounded-full p-0.5 hover:text-ink cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
