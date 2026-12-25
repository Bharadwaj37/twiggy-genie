import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  Bike,
  CheckCircle2,
  Clock,
  History,
  Info,
  Leaf,
  MapPin,
  MessageSquare,
  Plus,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { ActivityDetails } from "./components/ActivityDetails";
import { AuthScreen } from "./components/AuthScreen";
import { CartPanel } from "./components/CartPanel";
import { CatalogueModal } from "./components/CatalogueModal";
import { ConnectModal } from "./components/ConnectModal";
import { ConfirmationCard } from "./components/ConfirmationCard";
import { CurtainIntro } from "./components/CurtainIntro";
import { DishCard } from "./components/DishCard";
import { Header } from "./components/Header";
import { MarkdownLite } from "./components/MarkdownLite";
import { PortalHero } from "./components/PortalHero";
import { useBackToClose } from "./lib/useBackToClose";
import { useVoiceCommands, type VoiceLanguage } from "./lib/useVoiceCommands";
import { VoiceButton, VoicePanel } from "./components/VoiceButton";
import { ProfileModal } from "./components/ProfileModal";
import {
  api,
  ApiError,
  streamChat,
  type AuthConfig,
  type AuthMeResponse,
} from "./lib/api";
import type {
  Allergen,
  CartView,
  ChatMessage,
  City,
  ConfirmationQuote,
  Diet,
  Dish,
  InterstateChargeInfo,
  Order,
  Restaurant,
  ToolTrace,
  UserProfile,
} from "./types";

const STARTER_PROMPTS = [
  {
    label: "Spicy under ₹300",
    badge: "Budget + time",
    tone: "bg-orange-100 text-orange-800",
    text: "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian",
  },
  {
    label: "Light Jain lunch",
    badge: "Diet",
    tone: "bg-emerald-100 text-emerald-800",
    text: "get me a light jain lunch",
  },
  {
    label: "Chef's pick at R007",
    badge: "Popular",
    tone: "bg-violet-100 text-violet-800",
    text: "order from R007, whatever they recommend",
  },
  {
    label: "Office lunch (10× Paneer)",
    badge: "Group order",
    tone: "bg-amber-100 text-amber-800",
    text: "order 10 paneer biryanis for the office",
  },
  {
    label: "No soy, please",
    badge: "Allergen",
    tone: "bg-rose-100 text-rose-800",
    text: "chinese food, I am allergic to soy",
  },
  {
    label: "Browse restaurants",
    badge: "Explore",
    tone: "bg-sky-100 text-sky-800",
    text: "list open restaurants",
  },
];

interface Toast {
  id: number;
  kind: "success" | "error" | "info";
  text: string;
}

/** Stable fingerprint of a cart, used to detect real changes (not just re-reads). */
function cartSignature(cart: CartView | null): string {
  if (!cart) return "none";
  return `${cart.item_count}|${cart.pricing.total}|${cart.items
    .map((i) => `${i.dish_id}:${i.quantity}`)
    .join(",")}`;
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

function loadSavedSessions(uid: string): {
  sessions: ChatSession[];
  activeId: string;
  activeMessages: ChatMessage[];
} {
  try {
    const raw = localStorage.getItem(`twiggy_sessions_v1_${uid}`);
    const sessions: ChatSession[] = raw ? JSON.parse(raw) : [];
    // Always open on a fresh new chat after exiting/refreshing, while keeping past chats in History.
    return {
      sessions,
      activeId: `chat-${Date.now()}`,
      activeMessages: [],
    };
  } catch {
    return { sessions: [], activeId: `chat-${Date.now()}`, activeMessages: [] };
  }
}

/** randomUUID needs a secure context; keep a fallback for plain-HTTP demos. */
const newId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function App() {
  const [me, setMe] = useState<AuthMeResponse | null | undefined>(undefined);
  const [guestProfile, setGuestProfile] = useState<UserProfile | null>(null);
  const [authOpen, setAuthOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return ["reset", "verify", "auth_error"].some((k) => params.has(k));
  });
  const [authConfig, setAuthConfig] = useState<AuthConfig>({
    google_enabled: false,
  });
  const [devVerifyLink, setDevVerifyLink] = useState<string | null>(null);
  const signedIn = Boolean(me);
  const profile = me?.profile ?? guestProfile;
  const userId = me?.profile.id ?? guestProfile?.id ?? "guest";
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [featuredDishes, setFeaturedDishes] = useState<Dish[]>([]);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>(
    () => `chat-${Date.now()}`
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [confirmingMsgId, setConfirmingMsgId] = useState<string | null>(null);
  const [pendingInterstate, setPendingInterstate] = useState<{
    dish: Dish;
    info: InterstateChargeInfo | null;
    message: string;
  } | null>(null);

  const [rightTab, setRightTab] = useState<"cart" | "orders">("cart");
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [modal, setModal] = useState<
    null | "profile" | "connect" | "catalogue"
  >(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const endRef = useRef<HTMLDivElement>(null);
  const lastAssistantRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cartToggleRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const cartRef = useRef<CartView | null>(null);

  const pushToast = useCallback(
    (kind: Toast["kind"], text: string) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, kind, text }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  // Any cart change makes older confirmation cards stale (their token no longer
  // matches the cart), so cancel them instead of letting the user click a dead
  // "Place Order" button.
  const cancelPendingQuotes = useCallback(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.quote_status === "pending" ? { ...m, quote_status: "cancelled" } : m
      )
    );
  }, []);

  const closeMobilePanel = useCallback(() => {
    setMobilePanelOpen(false);
    requestAnimationFrame(() => cartToggleRef.current?.focus());
  }, []);

  const refreshState = useCallback(async (isSignedIn: boolean) => {
    const [profRes, cartRes, ordRes, featRes] = await Promise.all([
      api.getProfile(),
      api.getCart(),
      api.listOrders(),
      api.getFeaturedDishes(),
    ]);
    if (isSignedIn) {
      setMe((prev) => (prev ? { ...prev, profile: profRes.profile } : prev));
    } else {
      setGuestProfile(profRes.profile);
    }
    setCart(cartRes);
    setOrders(ordRes.orders);
    setFeaturedDishes(featRes.dishes ?? []);
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem("twiggy_sessions_v1_guest");
      localStorage.removeItem("twiggy_active_session_v1_guest");
    } catch {
      // Ignore storage errors
    }

    void api.getAuthConfig().then(setAuthConfig).catch(() => {});
    void api
      .getMe()
      .then((res) => {
        setMe(res);
      })
      .catch(() => {
        setMe(null);
      });

    const params = new URLSearchParams(window.location.search);
    if (params.get("verified") === "1") {
      pushToast("success", "Email verified — welcome to Twiggy Genie!");
    } else if (params.get("signed_in") === "1") {
      pushToast("success", "Signed in with Google");
    } else if (params.get("auth_error")) {
      pushToast("error", "Google sign-in could not be completed. Please try again.");
    }
    // Clean OAuth/verification query params from the address bar (keep reset/verify for AuthScreen).
    if (["verified", "signed_in", "auth_error"].some((k) => params.has(k))) {
      for (const k of ["verified", "signed_in", "auth_error"]) params.delete(k);
      const qs = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
    }
  }, [pushToast]);

  useEffect(() => {
    if (me === undefined) return;
    if (me) {
      const loaded = loadSavedSessions(me.profile.id);
      setSessions(loaded.sessions);
      setActiveSessionId(loaded.activeId);
      setMessages(loaded.activeMessages);
    } else {
      // Guest session: strictly ephemeral in memory, never load from localStorage.
      setSessions([]);
      setActiveSessionId(`chat-${Date.now()}`);
      setMessages([]);
      setHistoryOpen(false);
    }
    void refreshState(Boolean(me)).catch((err: unknown) =>
      pushToast(
        "error",
        err instanceof Error ? err.message : "Could not load state"
      )
    );
  }, [me?.profile.id, me === undefined, refreshState, pushToast]);

  // Persist chat sessions ONLY for signed-in accounts. Guests never save data.
  useEffect(() => {
    if (!me) return;
    if (messages.some((m) => m.streaming)) return;
    const accountId = me.profile.id;
    try {
      localStorage.setItem(`twiggy_active_session_v1_${accountId}`, activeSessionId);
      if (messages.length === 0) return;
      const firstUser = messages.find((m) => m.role === "user")?.content ?? "Saved chat";
      const title = firstUser.length > 48 ? `${firstUser.slice(0, 48)}…` : firstUser;
      setSessions((prev) => {
        const rest = prev.filter((s) => s.id !== activeSessionId);
        const updated: ChatSession = {
          id: activeSessionId,
          title,
          updatedAt: new Date().toISOString(),
          messages,
        };
        const next = [updated, ...rest].slice(0, 25);
        localStorage.setItem(`twiggy_sessions_v1_${accountId}`, JSON.stringify(next));
        return next;
      });
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, activeSessionId, me]);

  // Escape closes the topmost overlay and returns focus to the trigger.
  useEffect(() => {
    if (!mobilePanelOpen && !modal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (modal) setModal(null);
      else closeMobilePanel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobilePanelOpen, modal, closeMobilePanel]);

  // Keep the composer usable for multi-line prompts without manual resizing.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [input]);

  // Poll active orders so live simulator updates smoothly
  useEffect(() => {
    const hasActive = orders.some(
      (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
    );
    if (!hasActive) return;
    const timer = setInterval(() => {
      void api.listOrders().then((r) => setOrders(r.orders));
    }, 3500);
    return () => clearInterval(timer);
  }, [orders, userId]);

  // Phone/browser Back closes the topmost overlay instead of leaving the app.
  useBackToClose(
    authOpen || mobilePanelOpen || modal !== null || pendingInterstate !== null,
    () => {
      if (pendingInterstate) setPendingInterstate(null);
      else if (modal) setModal(null);
      else if (authOpen) setAuthOpen(false);
      else if (mobilePanelOpen) closeMobilePanel();
    }
  );

  useEffect(() => {
    const last = messages[messages.length - 1];
    // While streaming, follow the tail. Once a reply with dish cards is done,
    // align to the top of that message so the written answer stays visible
    // instead of being pushed off-screen by the card grid.
    if (
      last?.role === "assistant" &&
      !last.streaming &&
      ((last.dishes?.length ?? 0) > 0 || last.confirmation_quote)
    ) {
      lastAssistantRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
      return;
    }
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  /**
   * Sends a message through the Genie chat pipeline. Voice commands call this
   * with the spoken language so replies can mirror it; typed messages omit it.
   */
  const sendMessage = async (raw: string, voiceLanguage?: VoiceLanguage) => {
    const text = raw.trim();
    if (!text || busyRef.current) return;
    busyRef.current = true;

    setInput("");
    setBusy(true);

    const userMsgId = newId();
    const assistantMsgId = newId();

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: "user",
        content: text,
        traces: [],
        timestamp: new Date().toISOString(),
      },
      {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        streaming: true,
        traces: [],
        dishes: [],
        restaurants: [],
        security_alerts: [],
        timestamp: new Date().toISOString(),
      },
    ]);

    const patchAssistant = (fn: (m: ChatMessage) => ChatMessage) => {
      setMessages((prev) => prev.map((m) => (m.id === assistantMsgId ? fn(m) : m)));
    };

    const lastAssistantWithDishes = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && (m.dishes?.length ?? 0) > 0);
    const last_dish_ids = lastAssistantWithDishes?.dishes?.map((d) => d.id) ?? [];
    const history = messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      await streamChat(
        text,
        {
          onToken: (chunk) => {
            patchAssistant((m) => ({ ...m, content: m.content + chunk }));
          },
        onToolStart: ({ call_id, tool, args }) => {
          const pending: ToolTrace = {
            id: call_id,
            call_id,
            tool,
            args,
            result_summary: "Working on it…",
            status: "running",
            latency_ms: 0,
            timestamp: new Date().toISOString(),
          };
          patchAssistant((m) => ({ ...m, traces: [...m.traces, pending] }));
        },
        onToolEnd: ({ call_id, trace }) => {
          patchAssistant((m) => {
            const idx = [...m.traces].reverse().findIndex((t) => t.call_id === call_id);
            if (idx === -1) {
              return { ...m, traces: [...m.traces, { ...trace, call_id }] };
            }
            const realIdx = m.traces.length - 1 - idx;
            const next = [...m.traces];
            // Preserve the pending trace's React key so it transitions in place.
            next[realIdx] = { ...trace, id: next[realIdx].id, call_id };
            return { ...m, traces: next };
          });
        },
        onDishes: (dishes: Dish[]) => {
          patchAssistant((m) => ({ ...m, dishes }));
        },
        onRestaurants: (restaurants: Restaurant[]) => {
          patchAssistant((m) => ({ ...m, restaurants }));
        },
        onConfirmationQuote: (quote: ConfirmationQuote) => {
          patchAssistant((m) => ({
            ...m,
            confirmation_quote: quote,
            quote_status: "pending",
          }));
        },
        onDietConflict: (conflict) => {
          patchAssistant((m) => ({ ...m, diet_conflict: conflict }));
        },
        onProfile: (nextProfile) => {
          if (signedIn) {
            setMe((prev) => (prev ? { ...prev, profile: nextProfile } : prev));
          } else {
            setGuestProfile(nextProfile);
          }
        },
        onOrder: (order: Order) => {
          patchAssistant((m) => ({ ...m, order }));
          void api.listOrders().then((r) => setOrders(r.orders));
        },
        onCart: (nextCart: CartView) => {
          if (cartSignature(cartRef.current) !== cartSignature(nextCart)) {
            cancelPendingQuotes();
          }
          cartRef.current = nextCart;
          setCart(nextCart);
        },
        onSecurityAlert: (alert) => {
          patchAssistant((m) => ({
            ...m,
            security_alerts: [...(m.security_alerts ?? []), alert],
          }));
        },
        onDone: () => {
          patchAssistant((m) => ({ ...m, streaming: false }));
        },
        onError: (msg) => {
          patchAssistant((m) => ({
            ...m,
            streaming: false,
            content: m.content || `Something went wrong: ${msg}`,
          }));
          pushToast("error", msg);
        },
      },
      { history, last_dish_ids, language: voiceLanguage }
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not reach Genie";
      patchAssistant((m) => ({
        ...m,
        streaming: false,
        content: m.content || `Something went wrong: ${message}`,
      }));
      pushToast("error", message);
    } finally {
      patchAssistant((m) => ({ ...m, streaming: false }));
      setBusy(false);
      busyRef.current = false;
      inputRef.current?.focus();
    }
  };

  // Voice commands: the final speech transcript is submitted through sendMessage
  // exactly like typed text, so it hits the same /api/chat tools and safety rules.
  const voiceInterruptKey = [
    authOpen ? "auth" : "",
    mobilePanelOpen ? "mobile" : "",
    modal ?? "",
    pendingInterstate ? "interstate" : "",
    activeSessionId,
  ].join("|");
  const voice = useVoiceCommands({
    onTranscript: (text, language) => {
      void sendMessage(text, language);
    },
    busy,
    interruptKey: voiceInterruptKey,
    // Only signed-in accounts remember the voice language; guest mode stays in memory.
    accountId: signedIn && me ? me.profile.id : null,
  });

  const handleAddDish = async (dish: Dish, quantity = 1) => {
    setAddingDishId(dish.id);
    try {
      // Unlimited multi-restaurant cart: every selection is added (same dish stacks qty).
      const res = await api.addToCart(dish.id, quantity);
      setCart(res.cart);
      setRightTab("cart");
      pushToast(
        "success",
        res.cart.is_multi_restaurant
          ? `Added ${dish.name} (₹${dish.price}) · ${res.cart.restaurants.length} restaurants in cart`
          : `Added ${dish.name} (₹${dish.price}) · ${res.cart.item_count} item${res.cart.item_count === 1 ? "" : "s"} in cart`
      );
    } catch (err) {
      if (err instanceof ApiError && err.data.error_code === "INTERSTATE_CONFIRM_REQUIRED") {
        setPendingInterstate({
          dish,
          info: (err.data.interstate as InterstateChargeInfo | undefined) ?? null,
          message: err.message,
        });
      } else {
        pushToast(
          "error",
          err instanceof Error ? err.message : "Could not add dish"
        );
      }
    } finally {
      setAddingDishId(null);
    }
  };

  const handleConfirmInterstateAdd = async () => {
    if (!pendingInterstate) return;
    const { dish } = pendingInterstate;
    setAddingDishId(dish.id);
    try {
      const res = await api.addToCart(dish.id, 1, { interstate_confirmed: true });
      setCart(res.cart);
      setPendingInterstate(null);
      setRightTab("cart");
      pushToast(
        "success",
        `Added ${dish.name} — interstate delivery charge applies; taste & hotness may be reduced`
      );
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Could not add dish"
      );
    } finally {
      setAddingDishId(null);
    }
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    try {
      const res = await api.updateCartItem(dishId, qty);
      cancelPendingQuotes();
      cartRef.current = res.cart;
      setCart(res.cart);
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to update quantity"
      );
    }
  };

  const handleClearCart = async () => {
    try {
      const res = await api.clearCart();
      cancelPendingQuotes();
      cartRef.current = res.cart;
      setCart(res.cart);
      pushToast("info", "Cart cleared");
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Could not clear cart");
    }
  };

  const handleCheckoutFromCart = async () => {
    closeMobilePanel();
    await sendMessage("checkout");
  };

  const handleConfirmOrder = async (
    msgId: string,
    quote: ConfirmationQuote,
    highValueConfirmed: boolean,
    interstateConfirmed: boolean
  ) => {
    setConfirmingMsgId(msgId);
    try {
      const res = await api.placeOrder({
        confirmation_token: quote.confirmation_token,
        user_confirmed: true,
        high_value_confirmed: highValueConfirmed,
        interstate_confirmed: interstateConfirmed,
        idempotency_key: `ui-${quote.cart_hash}`,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, quote_status: "confirmed", order: res.order }
            : m
        )
      );
      setOrders((prev) => [
        res.order,
        ...prev.filter((o) => o.id !== res.order.id),
      ]);
      const emptyCart = await api.getCart();
      setCart(emptyCart);
      setRightTab("orders");
      pushToast("success", `Order ${res.order.id} placed! Tracking live.`);
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Order placement blocked"
      );
    } finally {
      setConfirmingMsgId(null);
    }
  };

  const handleCancelQuote = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, quote_status: "cancelled" } : m
      )
    );
    pushToast("info", "Order cancelled — nothing charged");
  };

  const handleAdvanceOrder = async (orderId: string) => {
    try {
      const res = await api.advanceOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Could not advance order");
    }
  };

  const handleToggleSim = async (orderId: string) => {
    try {
      const res = await api.toggleOrderSim(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Could not toggle simulator");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await api.cancelOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      pushToast("info", `Order ${orderId} cancelled`);
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Cannot cancel order"
      );
    }
  };

  const handleCityChange = async (city: City) => {
    try {
      const res = await api.updateProfile({ city });
      if (signedIn) {
        setMe((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      } else {
        setGuestProfile(res.profile);
      }
      setCart(res.cart);
      void api.getFeaturedDishes(city).then((f) => setFeaturedDishes(f.dishes ?? []));
      pushToast("info", `Switched delivery city to ${city}`);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Could not change city");
    }
  };

  const handleDietChange = async (diet: Diet) => {
    try {
      const res = await api.updateProfile({ diet });
      if (signedIn) {
        setMe((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      } else {
        setGuestProfile(res.profile);
      }
      setCart(res.cart);
      pushToast(
        "success",
        `Eating preference set to ${diet === "nonveg" ? "Non-Veg" : diet === "egg" ? "Eggetarian" : diet === "jain" ? "Jain" : "Vegetarian"}`
      );
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Could not change preference");
    }
  };

  const handleSaveProfile = async (patch: {
    diet: Diet;
    allergens: Allergen[];
    city: City;
    budget: number | null;
    active_address_id: string;
  }) => {
    try {
      const res = await api.updateProfile(patch);
      if (signedIn) {
        setMe((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      } else {
        setGuestProfile(res.profile);
      }
      setCart(res.cart);
      pushToast("success", "Safety guards updated");
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Could not save profile");
    }
  };

  const handleStartNewChat = useCallback(() => {
    if (busyRef.current) return;
    const nextId = `chat-${Date.now()}`;
    setActiveSessionId(nextId);
    setMessages([]);
    setHistoryOpen(false);
    if (signedIn) {
      try {
        localStorage.setItem(`twiggy_active_session_v1_${userId}`, nextId);
      } catch {
        // Ignore
      }
    }
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [signedIn, userId]);

  const handleLoadSession = (session: ChatSession) => {
    if (busyRef.current) return;
    setActiveSessionId(session.id);
    setMessages(session.messages.map((m) => ({ ...m, streaming: false })));
    setHistoryOpen(false);
    if (signedIn) {
      try {
        localStorage.setItem(`twiggy_active_session_v1_${userId}`, session.id);
      } catch {
        // Ignore
      }
    }
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessionId);
      if (signedIn) {
        try {
          localStorage.setItem(`twiggy_sessions_v1_${userId}`, JSON.stringify(next));
        } catch {
          // Ignore
        }
      }
      return next;
    });
    if (sessionId === activeSessionId) {
      handleStartNewChat();
    }
  };

  const handleSignedIn = (nextMe: AuthMeResponse) => {
    setMe(nextMe);
    setAuthOpen(false);
    setDevVerifyLink(nextMe.dev_verification_link ?? null);
    const loaded = loadSavedSessions(nextMe.profile.id);
    setSessions(loaded.sessions);
    setActiveSessionId(loaded.activeId);
    setMessages(loaded.activeMessages);
    setHistoryOpen(false);
    setRightTab("cart");
    if (nextMe.dev_verification_link) {
      pushToast("info", `Welcome, ${nextMe.profile.name}! Please verify your email using the banner above.`);
    } else {
      pushToast("success", `Welcome, ${nextMe.profile.name}!`);
    }
  };

  const handleSignOut = async () => {
    try {
      await api.logout();
    } catch {
      // Clear locally even if the network dropped.
    }
    api.resetGuestId();
    setModal(null);
    setMe(null);
    setGuestProfile(null);
    setDevVerifyLink(null);
    setMessages([]);
    setSessions([]);
    setCart(null);
    setOrders([]);
    setRightTab("cart");
    pushToast("info", "Signed out — browsing as guest (nothing saved)");
  };

  const itemCount = cart?.item_count ?? 0;
  const cartQtyByDish: Record<string, number> = {};
  for (const item of cart?.items ?? []) {
    cartQtyByDish[item.dish_id] = item.quantity;
  }

  if (me === undefined) {
    return (
      <div className="auth-hero flex min-h-screen items-center justify-center text-white">
        <div className="flex items-center gap-2.5 text-[15px] font-bold">
          <Sparkles className="h-5 w-5 animate-pulse" /> Loading Twiggy Genie…
        </div>
      </div>
    );
  }

  if (authOpen) {
    return (
      <AuthScreen
        authConfig={authConfig}
        onSignedIn={handleSignedIn}
        onCancel={() => {
          setAuthOpen(false);
          const params = new URLSearchParams(window.location.search);
          if (["reset", "verify", "auth_error"].some((k) => params.has(k))) {
            for (const k of ["reset", "verify", "auth_error"]) params.delete(k);
            const qs = params.toString();
            window.history.replaceState({}, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
          }
        }}
      />
    );
  }

  return (
    <div className="app-shell flex h-screen flex-col overflow-hidden bg-canvas text-ink">
      <CurtainIntro />
      <Header
        profile={profile}
        signedIn={signedIn}
        onCityChange={handleCityChange}
        onDietChange={handleDietChange}
        onOpenProfile={() => setModal("profile")}
        onOpenAuth={() => setAuthOpen(true)}
        onOpenConnect={() => setModal("connect")}
        onOpenCatalogue={() => setModal("catalogue")}
      />

      {!signedIn && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-line bg-surface-2/80 px-4 py-1.5 text-[12px] text-ink-soft">
          <Info className="h-3.5 w-3.5 shrink-0 text-saffron" />
          <span>
            Browsing as <strong className="text-ink">guest</strong> — chats, cart and orders are{" "}
            <strong className="text-ink">not saved</strong>.
          </span>
          <span className="flex items-center gap-1.5">
            <label className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5">
              <MapPin className="h-3 w-3 text-saffron" />
              <select
                aria-label="Delivery city"
                value={profile?.city ?? "Bengaluru"}
                onChange={(e) => void handleCityChange(e.target.value as City)}
                className="cursor-pointer bg-transparent text-[11px] font-bold text-ink outline-none"
              >
                {(["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as City[]).map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5">
              <Leaf className="h-3 w-3 text-basil" />
              <select
                aria-label="Eating preference"
                value={profile?.diet ?? "veg"}
                onChange={(e) => void handleDietChange(e.target.value as Diet)}
                className="cursor-pointer bg-transparent text-[11px] font-bold text-ink outline-none"
              >
                <option value="veg">Veg</option>
                <option value="nonveg">Non-veg</option>
                <option value="egg">Egg</option>
                <option value="jain">Jain</option>
              </select>
            </label>
          </span>
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="font-bold text-saffron underline decoration-saffron/40 underline-offset-2 hover:text-saffron-deep cursor-pointer"
          >
            Sign in to save
          </button>
        </div>
      )}

      {me && me.provider === "password" && !me.email_verified && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-b border-emerald-200/80 bg-emerald-50/95 px-4 py-1.5 text-[12px] text-emerald-900">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>
            Please verify <strong>{me.profile.email}</strong> to secure your account.
          </span>
          {devVerifyLink ? (
            <a
              href={devVerifyLink}
              className="font-bold text-[#FF5200] underline hover:text-[#D93800]"
            >
              Verify now (local dev)
            </a>
          ) : (
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.resendVerification();
                  if (res.dev_verification_link) {
                    setDevVerifyLink(res.dev_verification_link);
                    pushToast("info", "Local dev verification link ready in banner");
                  } else {
                    pushToast("success", "Verification email sent — check your inbox");
                  }
                } catch (err) {
                  pushToast("error", err instanceof Error ? err.message : "Could not send email");
                }
              }}
              className="font-bold text-[#FF5200] underline hover:text-[#D93800] cursor-pointer"
            >
              Resend verification email
            </button>
          )}
        </div>
      )}

      {/* Main 2-column workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Chat Column */}
        <main className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            <div className="mx-auto max-w-3xl">
              {messages.length === 0 ? (
                <div>
                  {sessions.length > 0 && (
                    <div className="mb-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setHistoryOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] font-semibold text-ink-soft hover:border-[#FF5200]/50 hover:text-ink cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5 text-[#FF5200]" />
                        Saved Chats ({sessions.length})
                      </button>
                    </div>
                  )}
                  {historyOpen && sessions.length > 0 && (
                    <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-lg animate-pop">
                      <div className="mb-2 flex items-center justify-between px-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                          Saved Chat History
                        </span>
                        <button
                          type="button"
                          onClick={() => setHistoryOpen(false)}
                          className="text-ink-soft hover:text-ink cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="max-h-52 space-y-1.5 overflow-y-auto">
                        {sessions.map((s) => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 hover:border-[#FF5200]/45"
                          >
                            <button
                              type="button"
                              onClick={() => handleLoadSession(s)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                            >
                              <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#FF5200]" />
                              <span className="truncate text-[12.5px] font-semibold text-ink">
                                {s.title}
                              </span>
                              <span className="shrink-0 text-[10.5px] text-[#8B7F72]">
                                ({s.messages.length} msgs)
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(s.id)}
                              title="Delete saved chat"
                              className="rounded-lg p-1 text-ink-faint hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <PortalHero
                    profile={profile}
                    signedIn={signedIn}
                    featuredDishes={featuredDishes}
                    cartQtyByDish={cartQtyByDish}
                    onSelectPrompt={(txt) => void sendMessage(txt)}
                    onAddDish={(d, qty) => void handleAddDish(d, qty)}
                    addingDishId={addingDishId}
                    starterPrompts={STARTER_PROMPTS}
                    onUpdateQty={handleUpdateQty}
                    onCityChange={handleCityChange}
                    onDietChange={handleDietChange}
                  />
                </div>
              ) : (
                <div className="space-y-5 pb-4">
                  {/* Chat history & New chat bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#8B7F72]">
                      {signedIn ? "Chat saved automatically" : "Guest chat · not saved"} · {messages.length} message{messages.length > 1 ? "s" : ""}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {sessions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setHistoryOpen((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-soft hover:text-ink cursor-pointer"
                        >
                          <History className="h-3 w-3 text-[#FF5200]" /> History ({sessions.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleStartNewChat}
                        className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:border-[#FF5200] hover:text-[#FF5200] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" /> New chat
                      </button>
                    </div>
                  </div>

                  {historyOpen && sessions.length > 0 && (
                    <div className="rounded-2xl border border-line bg-surface p-3 shadow-lg animate-pop">
                      <div className="mb-2 flex items-center justify-between px-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                          Saved Chat History
                        </span>
                        <button
                          type="button"
                          onClick={() => setHistoryOpen(false)}
                          className="text-ink-soft hover:text-ink cursor-pointer"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="max-h-52 space-y-1.5 overflow-y-auto">
                        {sessions.map((s) => (
                          <div
                            key={s.id}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                              s.id === activeSessionId
                                ? "border-[#FF5200] bg-saffron/10"
                                : "border-line bg-surface-2 hover:border-[#FF5200]/45"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleLoadSession(s)}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                            >
                              <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#FF5200]" />
                              <span className="truncate text-[12.5px] font-semibold text-ink">
                                {s.title}
                              </span>
                              <span className="shrink-0 text-[10.5px] text-[#8B7F72]">
                                ({s.messages.length} msgs)
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(s.id)}
                              title="Delete saved chat"
                              className="rounded-lg p-1 text-ink-faint hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((msg, msgIdx) =>
                    msg.role === "user" ? (
                      <div key={msg.id} className="flex justify-end animate-pop">
                        <div className="user-bubble max-w-[82%] rounded-[20px] rounded-br-md px-4 py-2.5 text-[14.5px] leading-relaxed text-white">
                          {msg.content}
                        </div>
                      </div>
                    ) : (
                      <div
                        key={msg.id}
                        ref={
                          msgIdx === messages.length - 1 ? lastAssistantRef : undefined
                        }
                        className="flex gap-3 animate-pop"
                      >
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF8A3D] via-[#FF5200] to-[#D93800] text-white shadow-sm">
                          <Sparkles className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          {/* Plain-language detail about Genie's steps */}
                          <ActivityDetails traces={msg.traces} />

                          {/* Security / Guard Alerts */}
                          {msg.security_alerts && msg.security_alerts.length > 0 && (
                            <div className="mb-2.5 space-y-1.5">
                              {msg.security_alerts.map((al, i) => (
                                <div
                                  key={i}
                                  className="flex items-start gap-2 rounded-xl border border-sky-200 bg-gradient-to-r from-sky-50 to-violet-50 px-3 py-2 text-[12px] text-slate-700"
                                >
                                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
                                  <div>
                                    <span className="font-bold">{al.title}:</span>{" "}
                                    <span>{al.detail}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Streaming message text */}
                          <div className="assistant-bubble rounded-[20px] rounded-tl-md border border-line bg-surface px-4 py-3 shadow-card">
                            <MarkdownLite
                              content={msg.content}
                              streaming={msg.streaming}
                            />
                          </div>

                          {/* 1-Click Diet Switch Offer when user asked for non-veg/egg while restricted */}
                          {msg.diet_conflict && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  const nextDiet = msg.diet_conflict!.suggested_diet;
                                  const orig = msg.diet_conflict!.original_query;
                                  const res = await api.updateProfile({ diet: nextDiet });
                                  if (signedIn) {
                                    setMe((prev) => (prev ? { ...prev, profile: res.profile } : prev));
                                  } else {
                                    setGuestProfile(res.profile);
                                  }
                                  setCart(res.cart);
                                  pushToast("success", `Switched diet to ${nextDiet.toUpperCase()}`);
                                  await sendMessage(orig);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5200] px-3.5 py-2 text-[12.5px] font-bold text-white shadow-sm hover:bg-[#E04300] disabled:opacity-50 cursor-pointer"
                              >
                                Switch to {msg.diet_conflict.suggested_diet === "nonveg" ? "Non-Veg" : "Eggetarian"} &amp; search “{msg.diet_conflict.original_query}”
                              </button>
                            </div>
                          )}

                          {/* Inline Dish Cards */}
                          {msg.dishes && msg.dishes.length > 0 && (
                            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                              {msg.dishes.slice(0, 6).map((d, idx) => (
                                <DishCard
                                  key={d.id}
                                  dish={d}
                                  index={idx}
                                  inCartQty={cartQtyByDish[d.id] ?? 0}
                                  onAdd={(dish) => void handleAddDish(dish)}
                                  adding={addingDishId === d.id}
                                  onUpdateQty={handleUpdateQty}
                                />
                              ))}
                            </div>
                          )}

                          {/* Inline Restaurant Cards */}
                          {msg.restaurants && msg.restaurants.length > 0 && (
                            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                              {msg.restaurants.slice(0, 6).map((r) => (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() =>
                                    void sendMessage(`show menu from ${r.id}`)
                                  }
                                  className="flex items-start justify-between gap-2 rounded-2xl border border-line bg-surface p-3.5 text-left hover:border-[#FF5200]/50 hover:shadow-sm cursor-pointer"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-[10.5px] text-ink-soft">
                                        {r.id}
                                      </span>
                                      <span
                                        className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold ${
                                          r.is_open
                                            ? "bg-emerald-100 text-emerald-700"
                                            : "bg-red-100 text-red-700"
                                        }`}
                                      >
                                        {r.is_open ? "OPEN" : "CLOSED"}
                                      </span>
                                    </div>
                                    <h4 className="mt-1 truncate text-[13.5px] font-bold text-ink">
                                      {r.name}
                                    </h4>
                                    <p className="text-[11.5px] text-ink-soft">
                                      {r.cuisine} · ~{r.travel_minutes ?? 12}m ride
                                    </p>
                                  </div>
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-saffron/10 px-1.5 py-0.5 text-[11px] font-bold text-[#C23B00]">
                                    <Star className="h-3 w-3 fill-[#FF5200] text-[#FF5200]" />
                                    {r.rating.toFixed(1)}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Interactive Confirmation Card */}
                          {msg.confirmation_quote && (
                            <ConfirmationCard
                              quote={msg.confirmation_quote}
                              status={msg.quote_status ?? "pending"}
                              submitting={confirmingMsgId === msg.id}
                              onConfirm={(q, hv, interstate) =>
                                void handleConfirmOrder(msg.id, q, hv, interstate)
                              }
                              onCancel={() => handleCancelQuote(msg.id)}
                            />
                          )}

                          {/* Inline Order Status summary pill */}
                          {msg.order && (
                            <button
                              type="button"
                              onClick={() => {
                                setRightTab("orders");
                                setMobilePanelOpen(true);
                              }}
                              className="mt-2.5 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Bike className="h-4 w-4 text-emerald-600" />
                              <span className="font-mono">{msg.order.id}</span>
                              <span>· {msg.order.status.replace(/_/g, " ")}</span>
                              {msg.order.status !== "DELIVERED" && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-700">
                                  <Clock className="h-3 w-3" />
                                  {msg.order.remaining_minutes}m
                                </span>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  )}
                  <div ref={endRef} />
                </div>
              )}
            </div>
          </div>

          {/* Composer */}
          <div className="border-t border-line bg-canvas/85 px-4 py-3 backdrop-blur-xl">
            <div className="mx-auto max-w-3xl">
              <VoicePanel
                listening={voice.listening}
                transcript={voice.transcript}
                notice={voice.notice}
                language={voice.language}
                onSelectLanguage={voice.setLanguage}
                onCancel={voice.cancel}
                onDismissNotice={voice.dismissNotice}
              />
              <div className="flex items-end gap-2 rounded-[22px] border border-line bg-surface p-2 shadow-card transition-all focus-within:border-saffron/60 focus-within:ring-2 focus-within:ring-saffron/15">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartNewChat}
                  title="New chat (saves current chat to history)"
                  aria-label="New chat"
                  className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-ink transition-colors hover:border-saffron/50 hover:text-saffron disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4.5 w-4.5" />
                </button>
                <VoiceButton
                  listening={voice.listening}
                  language={voice.language}
                  disabled={busy}
                  onToggle={voice.toggle}
                />
                <textarea
                  ref={inputRef}
                  rows={1}
                  aria-label="Message Genie"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder={`Ask Genie in ${profile?.city ?? "Bengaluru"}… e.g. "spicy veg under ₹300 in 30 min, no peanuts"`}
                  className="max-h-28 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14px] text-ink placeholder:text-ink-faint outline-none"
                />
                <button
                  type="button"
                  disabled={busy || !input.trim()}
                  onClick={() => void sendMessage(input)}
                  className="press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-saffron text-white shadow-[0_8px_18px_-8px_rgba(255,90,31,0.9)] transition-colors hover:bg-saffron-deep disabled:opacity-35 cursor-pointer"
                  aria-label="Send message"
                >
                  <ArrowUp className="h-4.5 w-4.5" />
                </button>
              </div>
              <p className="mt-1.5 text-center text-[11px] text-ink-faint">
                Your safety settings apply to every suggestion · Orders are only
                placed after you confirm
              </p>
            </div>
          </div>
        </main>

        {/* Desktop Right Panel */}
        <div className="hidden w-[360px] shrink-0 lg:block xl:w-[390px]">
          <CartPanel
            cart={cart}
            orders={orders}
            activeTab={rightTab}
            onTabChange={setRightTab}
            onUpdateQty={handleUpdateQty}
            onClearCart={handleClearCart}
            onCheckout={handleCheckoutFromCart}
            onAdvanceOrder={handleAdvanceOrder}
            onToggleSim={handleToggleSim}
            onCancelOrder={handleCancelOrder}
          />
        </div>

        {/* Mobile Floating Cart Toggle */}
        <button
          ref={cartToggleRef}
          type="button"
          aria-label="Open cart and orders"
          aria-expanded={mobilePanelOpen}
          onClick={() => setMobilePanelOpen(true)}
          className="glass-dark press fixed bottom-20 right-4 z-30 flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-[12.5px] font-bold text-white shadow-float lg:hidden"
        >
          <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-saffron">
            <ShoppingBag className="h-3.5 w-3.5 text-white" />
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-turmeric px-1 text-[9px] font-extrabold text-[#3a2400] tnum">
                {itemCount}
              </span>
            )}
          </span>
          {itemCount > 0 ? (
            <>
              <span className="tnum">₹{cart?.pricing.total ?? 0}</span>
              <span className="h-3.5 w-px bg-surface/20" />
              <span className="flex items-center gap-1 text-[#FFD9A8]">
                View Cart <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </>
          ) : (
            <span>Cart</span>
          )}
        </button>

        {/* Mobile Slide-Over Cart/Orders Panel */}
        {mobilePanelOpen && (
          <div
            className="fixed inset-0 z-40 flex justify-end bg-black/40 lg:hidden"
            onClick={closeMobilePanel}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Cart and orders"
              className="relative h-full w-full max-w-[360px] bg-surface shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Close cart and orders"
                onClick={closeMobilePanel}
                className="absolute left-3 top-2.5 z-10 rounded-lg bg-surface/90 p-1 text-ink-soft shadow"
              >
                <X className="h-4 w-4" />
              </button>
              <CartPanel
                cart={cart}
                orders={orders}
                activeTab={rightTab}
                onTabChange={setRightTab}
                onUpdateQty={handleUpdateQty}
                onClearCart={handleClearCart}
                onCheckout={handleCheckoutFromCart}
                onAdvanceOrder={handleAdvanceOrder}
                onToggleSim={handleToggleSim}
                onCancelOrder={handleCancelOrder}
              />
            </div>
          </div>
        )}
      </div>

      {/* Interstate add-to-cart confirmation */}
      {pendingInterstate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setPendingInterstate(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Interstate delivery confirmation"
            className="w-full max-w-md overflow-hidden rounded-3xl border border-amber-300 bg-surface shadow-2xl animate-pop"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-2 bg-amber-100 px-5 py-3.5 text-amber-950">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <h2 className="text-[15px] font-extrabold">
                Interstate delivery warning
              </h2>
            </div>
            <div className="space-y-3 p-5">
              <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface-2 p-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-extrabold text-ink">
                    {pendingInterstate.dish.name}
                  </p>
                  <p className="text-[11.5px] text-ink-soft">
                    {pendingInterstate.dish.restaurant_name} ·{" "}
                    {pendingInterstate.dish.restaurant_city} · ₹
                    {pendingInterstate.dish.price}
                  </p>
                </div>
              </div>
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-[12.5px] leading-relaxed text-amber-900">
                {pendingInterstate.info ? (
                  <>
                    <p>
                      <strong>
                        {pendingInterstate.info.from_city},{" "}
                        {pendingInterstate.info.from_state}
                      </strong>{" "}
                      → <strong>
                        {pendingInterstate.info.to_city},{" "}
                        {pendingInterstate.info.to_state}
                      </strong>
                      : about{" "}
                      <strong>
                        {Math.round(pendingInterstate.info.distance_km)} km
                      </strong>
                      .
                    </p>
                    <p className="mt-1.5">
                      Distance-based delivery charge:{" "}
                      <strong>
                        ₹{pendingInterstate.info.delivery_fee}
                      </strong>{" "}
                      (₹{pendingInterstate.info.rate_per_km}/km, minimum ₹
                      {pendingInterstate.info.min_fee}).
                    </p>
                    <p className="mt-1.5 font-semibold">
                      Food taste and hotness will be reduced during interstate
                      transit.
                    </p>
                  </>
                ) : (
                  <p>{pendingInterstate.message}</p>
                )}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={addingDishId === pendingInterstate.dish.id}
                  onClick={() => void handleConfirmInterstateAdd()}
                  className="flex-1 rounded-xl bg-[#FF5200] px-4 py-2.5 text-[13.5px] font-bold text-white shadow-sm hover:bg-[#E04300] disabled:opacity-50 cursor-pointer"
                >
                  {addingDishId === pendingInterstate.dish.id
                    ? "Adding..."
                    : "I proceed"}
                </button>
                <button
                  type="button"
                  disabled={addingDishId === pendingInterstate.dish.id}
                  onClick={() => setPendingInterstate(null)}
                  className="rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink-soft hover:bg-surface-2 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {modal === "connect" && <ConnectModal onClose={() => setModal(null)} />}
      {modal === "profile" && me && profile && (
        <ProfileModal
          activeProfile={profile}
          emailVerified={me.email_verified}
          provider={me.provider}
          onSaveProfile={handleSaveProfile}
          onSignOut={handleSignOut}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "catalogue" && profile && (
        <CatalogueModal
          city={profile.city}
          cartQtyByDish={cartQtyByDish}
          onAddDish={(d) => void handleAddDish(d)}
          onUpdateQty={handleUpdateQty}
          onClose={() => setModal(null)}
        />
      )}

      {/* Toasts */}
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 left-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col gap-2 lg:bottom-4"
      >
        {toasts.slice(-3).map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] font-semibold shadow-lg animate-pop ${
              t.kind === "success"
                ? "bg-emerald-900 text-white"
                : t.kind === "error"
                ? "bg-red-700 text-white"
                : "bg-[#141413] text-white"
            }`}
          >
            {t.kind === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            ) : t.kind === "error" ? (
              <AlertTriangle className="h-4 w-4 text-red-200" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#FF5200]" />
            )}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
