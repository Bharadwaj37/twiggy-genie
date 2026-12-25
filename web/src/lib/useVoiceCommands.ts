import { useEffect, useRef, useState } from "react";

/**
 * Google-style voice commands for the Genie composer.
 *
 * Uses the browser Web Speech API (SpeechRecognition / webkitSpeechRecognition)
 * — no extra dependency and no audio ever touches Twiggy servers. The final
 * transcript is handed to App.sendMessage, so a spoken command runs through the
 * exact same /api/chat pipeline as a typed one (and the server canonicalises
 * English, Hinglish and Telugu into the same actions).
 */

export type VoiceLanguage = "en" | "hinglish" | "te";

export interface VoiceLanguageOption {
  id: VoiceLanguage;
  label: string;
  native: string;
  bcp47: string;
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { id: "en", label: "English", native: "EN", bcp47: "en-IN" },
  { id: "hinglish", label: "Hinglish", native: "HI", bcp47: "hi-IN" },
  { id: "te", label: "Telugu", native: "తెలుగు", bcp47: "te-IN" },
];

export interface VoiceNotice {
  kind: "info" | "error";
  text: string;
}

/* Minimal Web Speech API typings (not present in every TypeScript DOM lib). */
interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    readonly [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function bcp47For(language: VoiceLanguage): string {
  return VOICE_LANGUAGES.find((l) => l.id === language)?.bcp47 ?? "en-IN";
}

function errorNotice(code: string, nativeSupported: boolean): VoiceNotice {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return {
        kind: "error",
        text: "Microphone access is blocked. Allow mic permission for this site in your browser settings, then tap the mic again.",
      };
    case "audio-capture":
      return {
        kind: "error",
        text: "No microphone was found. Connect a mic (or check your system input) and try again — you can also type your command.",
      };
    case "no-speech":
      return {
        kind: "info",
        text: "I didn't hear anything. Tap the mic and speak your command.",
      };
    case "network":
      return {
        kind: "error",
        text: "Voice recognition needs an internet connection in this browser. Check your network, or type your command instead.",
      };
    case "language-not-supported":
      return {
        kind: "error",
        text: nativeSupported
          ? "This browser can't recognise that voice language. Try English or type your command."
          : "This browser doesn't offer Indian-language speech recognition. Try English or type your command.",
      };
    case "bad-grammar":
      return { kind: "error", text: "Voice recognition hiccuped. Tap the mic and try again." };
    default:
      return {
        kind: "error",
        text: "Voice recognition stopped unexpectedly. Tap the mic to try again, or type your command.",
      };
  }
}

const STORAGE_PREFIX = "twiggy_voice_lang_v1_";
const MAX_LISTENING_MS = 15_000;

function isVoiceLanguage(value: unknown): value is VoiceLanguage {
  return value === "en" || value === "hinglish" || value === "te";
}

interface UseVoiceCommandsOptions {
  /** Called with the final transcript; should send it through the normal chat pipeline. */
  onTranscript: (text: string, language: VoiceLanguage) => void;
  /** True while Genie is replying — mic is disabled and any session is cancelled. */
  busy: boolean;
  /** Changes whenever an overlay opens or the chat session changes (cancels listening). */
  interruptKey: string;
  /** Signed-in account id. Guests pass null so nothing is written to localStorage. */
  accountId: string | null;
}

export interface UseVoiceCommandsResult {
  supported: boolean;
  listening: boolean;
  /** Live transcript (interim + final words heard so far). */
  transcript: string;
  notice: VoiceNotice | null;
  language: VoiceLanguage;
  setLanguage: (language: VoiceLanguage) => void;
  toggle: () => void;
  cancel: () => void;
  dismissNotice: () => void;
}

export function useVoiceCommands({
  onTranscript,
  busy,
  interruptKey,
  accountId,
}: UseVoiceCommandsOptions): UseVoiceCommandsResult {
  const supported = Boolean(getSpeechRecognitionCtor());

  const [language, setLanguageState] = useState<VoiceLanguage>("en");
  const [listening, setListening] = useState(false);
  const [transcript, setTranscriptState] = useState("");
  const [notice, setNotice] = useState<VoiceNotice | null>(null);

  const languageRef = useRef<VoiceLanguage>(language);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningRef = useRef(false);
  const sessionRef = useRef(0);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const erroredRef = useRef(false);
  const cancelledRef = useRef(false);
  const maxTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const accountIdRef = useRef(accountId);
  const busyRef = useRef(busy);

  onTranscriptRef.current = onTranscript;
  accountIdRef.current = accountId;
  busyRef.current = busy;

  const clearTimers = () => {
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  };

  const showNotice = (next: VoiceNotice, autoDismissMs = 6000) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(next);
    if (next.kind === "info" || autoDismissMs > 0) {
      noticeTimerRef.current = window.setTimeout(() => {
        setNotice(null);
        noticeTimerRef.current = null;
      }, autoDismissMs);
    }
  };

  const dismissNotice = () => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(null);
  };

  /** Detach and abort the active recognizer without submitting anything. */
  const detachActive = () => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    cancelCurrentTimers();
    listeningRef.current = false;
    setListening(false);
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore already-stopped recognizers
      }
    }
  };

  const cancelCurrentTimers = () => {
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  };

  const startListening = (lang: VoiceLanguage) => {
    if (busyRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showNotice(
        {
          kind: "info",
          text: "Voice commands need Chrome, Edge or Safari (with an internet connection). You can still type in English, Hinglish or Telugu.",
        },
        9000
      );
      return;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      showNotice(
        {
          kind: "error",
          text: "Voice commands need a secure HTTPS connection (or localhost). Open the HTTPS link or type your command.",
        },
        8000
      );
      return;
    }

    detachActive();
    dismissNotice();
    const session = ++sessionRef.current;
    finalRef.current = "";
    interimRef.current = "";
    erroredRef.current = false;
    cancelledRef.current = false;
    setTranscriptState("");

    let rec: SpeechRecognitionLike;
    try {
      rec = new Ctor();
    } catch {
      showNotice({
        kind: "error",
        text: "Voice recognition couldn't start in this browser. Please type your command instead.",
      });
      return;
    }

    rec.lang = bcp47For(lang);
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    recognitionRef.current = rec;
    listeningRef.current = true;
    setListening(true);

    const isCurrent = () => sessionRef.current === session;

    rec.onresult = (event) => {
      if (!isCurrent()) return;
      let finalText = "";
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result?.[0]?.transcript ?? "";
        if (!text) continue;
        if (result.isFinal) finalText += ` ${text}`;
        else interimText += ` ${text}`;
      }
      if (finalText.trim()) {
        finalRef.current = `${finalRef.current} ${finalText}`.trim();
      }
      interimRef.current = interimText.trim();
      setTranscriptState(`${finalRef.current} ${interimRef.current}`.trim());
    };

    rec.onerror = (event) => {
      if (!isCurrent()) return;
      if (event.error === "aborted") return;
      erroredRef.current = true;
      showNotice(errorNotice(event.error, true));
    };

    rec.onend = () => {
      if (!isCurrent()) return;
      clearTimers();
      recognitionRef.current = null;
      listeningRef.current = false;
      setListening(false);

      const text = `${finalRef.current} ${interimRef.current}`.trim();
      const failed = erroredRef.current;
      const cancelled = cancelledRef.current;
      finalRef.current = "";
      interimRef.current = "";
      setTranscriptState("");

      if (cancelled || failed) return;
      if (text) {
        onTranscriptRef.current(text, languageRef.current);
      } else {
        showNotice(
          { kind: "info", text: "I didn't catch that. Tap the mic and speak your command." },
          4500
        );
      }
    };

    try {
      rec.start();
    } catch {
      if (isCurrent()) {
        recognitionRef.current = null;
        listeningRef.current = false;
        setListening(false);
        showNotice(
          {
            kind: "info",
            text: "Voice recognition is already busy in this tab. Wait a moment and tap the mic again.",
          },
          4500
        );
      }
      return;
    }

    maxTimerRef.current = window.setTimeout(() => {
      if (!isCurrent()) return;
      const active = recognitionRef.current;
      if (!active) return;
      try {
        active.stop();
      } catch {
        // Ignore
      }
    }, MAX_LISTENING_MS);
  };

  /** Toggle: start listening, or stop and submit what was heard. */
  const toggle = () => {
    if (busyRef.current) return;
    if (listeningRef.current) {
      const rec = recognitionRef.current;
      if (!rec) {
        detachActive();
        return;
      }
      try {
        // onend fires next and submits the transcript captured so far.
        rec.stop();
      } catch {
        detachActive();
        finalRef.current = "";
        interimRef.current = "";
        setTranscriptState("");
      }
      return;
    }
    startListening(languageRef.current);
  };

  /** Cancel listening and discard any transcript. */
  const cancel = () => {
    cancelledRef.current = true;
    finalRef.current = "";
    interimRef.current = "";
    setTranscriptState("");
    detachActive();
  };

  const setLanguage = (next: VoiceLanguage) => {
    if (!isVoiceLanguage(next)) return;
    languageRef.current = next;
    setLanguageState(next);
    // Persist the choice for signed-in accounts only; guest sessions stay in memory.
    const acct = accountIdRef.current;
    if (acct) {
      try {
        localStorage.setItem(`${STORAGE_PREFIX}${acct}`, next);
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    }
    // If the user switches language while the mic is live, restart in that language.
    if (listeningRef.current) {
      startListening(next);
    }
  };

  // Signed-in accounts restore their saved voice language; guests start from English
  // (React state only, never localStorage).
  useEffect(() => {
    let next: VoiceLanguage = "en";
    if (accountId) {
      try {
        const saved = localStorage.getItem(`${STORAGE_PREFIX}${accountId}`);
        if (isVoiceLanguage(saved)) next = saved;
      } catch {
        // Ignore storage access errors
      }
    }
    languageRef.current = next;
    setLanguageState(next);
  }, [accountId]);

  // Overlays, chat switches, or a new reply cancel any live listening session.
  useEffect(() => {
    cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interruptKey]);

  useEffect(() => {
    if (busy) cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      clearTimers();
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      detachActive();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    supported,
    listening,
    transcript,
    notice,
    language,
    setLanguage,
    toggle,
    cancel,
    dismissNotice,
  };
}
