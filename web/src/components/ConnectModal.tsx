import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import type { McpInfo } from "../types";

type Assistant = "opencode" | "chatgpt" | "claude";

const ASSISTANTS: Array<{
  id: Assistant;
  name: string;
  tagline: string;
  monogram: string;
  badgeClass: string;
  Icon: typeof Terminal;
  steps: string[];
}> = [
  {
    id: "opencode",
    name: "OpenCode",
    tagline: "In your terminal",
    monogram: "OP",
    badgeClass: "bg-[#141413] text-white",
    Icon: Terminal,
    steps: [
      "Add the copied setup to your OpenCode config file.",
      "Restart OpenCode and run /mcps to connect Twiggy Genie.",
      "Ask it to find something safe to eat in your city.",
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    tagline: "On the web",
    monogram: "AI",
    badgeClass: "bg-[#0E7C66] text-white",
    Icon: Sparkles,
    steps: [
      "Open Plugins, then choose Add custom MCP server.",
      "Paste the server URL and your private key, then create the plugin.",
      "Install it and type @Twiggy Genie in a new chat.",
    ],
  },
  {
    id: "claude",
    name: "Claude",
    tagline: "Web or desktop",
    monogram: "CL",
    badgeClass: "bg-[#D97757] text-white",
    Icon: MessageSquare,
    steps: [
      "Open Settings → Connectors → Add custom connector.",
      "Paste the server URL and approve the connection.",
      "Using Claude Code? Paste the copied setup instead.",
    ],
  },
];

/** The copied setup includes the key, but the UI never prints a raw auth header. */
function buildSetup(assistant: Assistant, info: McpInfo): string {
  if (assistant === "chatgpt") {
    return `Server URL: ${info.endpoint}\nPrivate key: ${info.token}`;
  }
  const entry = {
    type: assistant === "opencode" ? "remote" : "http",
    url: info.endpoint,
    ...(assistant === "opencode" ? { oauth: false } : {}),
    headers: { Authorization: `Bearer ${info.token}` },
  };
  return JSON.stringify(
    assistant === "opencode"
      ? {
          $schema: "https://opencode.ai/config.json",
          mcp: { servers: { "twiggy-genie": entry } },
        }
      : { mcpServers: { "twiggy-genie": entry } },
    null,
    2
  );
}

export function ConnectModal({
  userId,
  onClose,
}: {
  userId: string;
  onClose: () => void;
}) {
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [assistant, setAssistant] = useState<Assistant>("opencode");
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void api
      .getMcpInfo(userId)
      .then(setInfo)
      .catch(() => setError("Could not load your connection details."));
  }, [userId]);

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setError("Clipboard unavailable — please copy the details manually.");
    }
  };

  const rotate = async () => {
    setRotating(true);
    try {
      const res = await api.rotateMcpToken(userId);
      setInfo((prev) => (prev ? { ...prev, token: res.token } : prev));
    } catch {
      setError("Could not refresh your key. Please try again.");
    } finally {
      setRotating(false);
    }
  };

  const selected = ASSISTANTS.find((a) => a.id === assistant)!;
  const needsPublicUrl =
    !!info && /localhost|127\.0\.0\.1/.test(info.endpoint) && assistant !== "opencode";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Use Genie in your AI assistant"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E7E2D9] bg-[#FAF8F5] shadow-2xl animate-pop"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7E2D9] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF6A1A] to-[#E04300] text-white shadow-sm">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-[16px] font-extrabold text-[#141413]">
                Take Genie with you
              </h2>
              <p className="text-[12px] text-[#78716C]">
                Choose your AI assistant — setup takes about a minute.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close assistant setup"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#78716C] hover:bg-[#F5F2EC] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700"
            >
              {error}
            </p>
          )}

          {!info && !error ? (
            <p className="py-8 text-center text-[12.5px] text-[#78716C]">
              Preparing your connection…
            </p>
          ) : (
            info && (
              <>
                {/* Assistant picker */}
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {ASSISTANTS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      aria-pressed={assistant === a.id}
                      onClick={() => {
                        setAssistant(a.id);
                        setShowKey(false);
                      }}
                      className={`flex items-start gap-2.5 rounded-2xl border bg-white p-3 text-left transition-all cursor-pointer ${
                        assistant === a.id
                          ? "border-[#FF5200] ring-2 ring-[#FF5200]/20"
                          : "border-[#E7E2D9] hover:border-[#FF5200]/50"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold ${a.badgeClass}`}
                      >
                        {a.monogram}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1 text-[13px] font-bold text-[#141413]">
                          <a.Icon className="h-3.5 w-3.5 text-[#78716C]" />
                          {a.name}
                        </span>
                        <span className="block text-[11px] text-[#78716C]">
                          {a.tagline}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>

                {/* Steps */}
                <div className="rounded-2xl border border-[#E7E2D9] bg-white p-4">
                  <h3 className="text-[13px] font-extrabold text-[#141413]">
                    Connect {selected.name}
                  </h3>
                  <ol className="mt-2.5 space-y-2">
                    {selected.steps.map((step, i) => (
                      <li
                        key={step}
                        className="flex gap-2.5 text-[12.5px] leading-relaxed text-[#57534E]"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF5EE] text-[10.5px] font-extrabold text-[#C23B00]">
                          {i + 1}
                        </span>
                        {step}
                      </li>
                    ))}
                  </ol>

                  {needsPublicUrl && (
                    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] font-medium text-amber-900">
                      This demo runs on your computer. {selected.name} connectors
                      need a public HTTPS address — use a tunnel, or keep chatting
                      here for now.
                    </p>
                  )}

                  {/* Credentials */}
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E2D9] bg-[#FAF8F5] px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#78716C]">
                          Server URL
                        </p>
                        <p className="truncate font-mono text-[11.5px] text-[#141413]">
                          {info.endpoint}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Copy server URL"
                        onClick={() => void copy("url", info.endpoint)}
                        className="shrink-0 rounded-lg p-1.5 text-[#FF5200] hover:bg-[#FFF5EE] cursor-pointer"
                      >
                        {copied === "url" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E7E2D9] bg-[#FAF8F5] px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#78716C]">
                          Your private key · {info.user_name}
                        </p>
                        <p className="truncate font-mono text-[11.5px] text-[#141413]">
                          {showKey ? info.token : "••••••••••••••••••••••••"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setShowKey((v) => !v)}
                          aria-label={showKey ? "Hide private key" : "Show private key"}
                          className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#EFEBE3] cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Copy private key"
                          onClick={() => void copy("key", info.token)}
                          className="rounded-lg p-1.5 text-[#FF5200] hover:bg-[#FFF5EE] cursor-pointer"
                        >
                          {copied === "key" ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copy("setup", buildSetup(assistant, info))
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-[#141413] px-3.5 py-2 text-[12px] font-bold text-white hover:bg-[#FF5200] transition-colors cursor-pointer"
                    >
                      {copied === "setup" ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied === "setup" ? "Copied!" : `Copy setup for ${selected.name}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => void rotate()}
                      disabled={rotating}
                      className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-[11.5px] font-semibold text-[#57534E] hover:text-[#141413] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${rotating ? "animate-spin" : ""}`}
                      />
                      Refresh my key
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-[#A8A29E]">
                    Your key is personal — anyone with it can use your account. Keep
                    the copied setup private.
                  </p>
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-emerald-900">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Your diet, allergen and budget settings travel with you. Orders
                  always need your approval before they're placed.
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
}
