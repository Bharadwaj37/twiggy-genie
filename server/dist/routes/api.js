import { Router } from "express";
import { z } from "zod";
import { addToCart, clearCart, getCartView, getMenu, getUserOrder, listUserOrders, placeOrder, prepareOrder, searchDishes, searchRestaurants, updateCartItem, updateUserPreferences, } from "../lib/commerce.js";
import { getLlmModeLabel } from "../lib/config.js";
import { store } from "../lib/store.js";
const CITIES = [
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Hyderabad",
    "Chennai",
    "Pune",
];
const ALLERGENS = [
    "gluten",
    "dairy",
    "soy",
    "peanut",
    "tree_nut",
    "egg",
    "shellfish",
];
const DIETS = ["veg", "jain", "egg", "nonveg"];
function resolveRequestUser(req) {
    const auth = req.headers.authorization;
    const headerToken = req.headers["x-twiggy-token"];
    const token = (typeof headerToken === "string" ? headerToken : undefined) ??
        (typeof auth === "string" ? auth : undefined);
    if (token) {
        const found = store.getUserByToken(token);
        if (found)
            return found;
    }
    const userIdHeader = req.headers["x-user-id"];
    if (typeof userIdHeader === "string") {
        const found = store.getUser(userIdHeader);
        if (found)
            return found;
    }
    const userIdQuery = req.query.user_id;
    if (typeof userIdQuery === "string") {
        const found = store.getUser(userIdQuery);
        if (found)
            return found;
    }
    return store.getUser("u_aarav");
}
export function createApiRouter() {
    const router = Router();
    // Demo users & profile management
    router.get("/users", (_req, res) => {
        res.json({ users: store.listUsers() });
    });
    router.post("/users", (req, res) => {
        const schema = z.object({
            name: z.string().trim().min(2).max(50),
            email: z.string().trim().email().optional().or(z.literal("")),
            diet: z.enum(DIETS).default("veg"),
            allergens: z.array(z.enum(ALLERGENS)).default([]),
            city: z.enum(CITIES).default("Bengaluru"),
            budget: z.number().positive().nullable().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.flatten() });
            return;
        }
        const created = store.createUserAccount({
            name: parsed.data.name,
            email: parsed.data.email || undefined,
            diet: parsed.data.diet,
            allergens: parsed.data.allergens,
            city: parsed.data.city,
            budget: parsed.data.budget ?? null,
        });
        const { mcp_token, ...safeProfile } = created;
        res.status(201).json({
            ok: true,
            profile: safeProfile,
            active_address: store.getActiveAddress(created),
            token: mcp_token,
        });
    });
    router.get("/profile", (req, res) => {
        const user = resolveRequestUser(req);
        const { mcp_token: _hidden, ...safeProfile } = user;
        res.json({
            profile: safeProfile,
            active_address: store.getActiveAddress(user),
            mcp_token_preview: `${user.mcp_token.slice(0, 12)}...${user.mcp_token.slice(-4)}`,
        });
    });
    router.patch("/profile", (req, res) => {
        const schema = z.object({
            name: z.string().min(1).max(50).optional(),
            diet: z.enum(DIETS).optional(),
            allergens: z.array(z.enum(ALLERGENS)).optional(),
            city: z.enum(CITIES).optional(),
            budget: z.number().positive().nullable().optional(),
            active_address_id: z.string().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.flatten() });
            return;
        }
        const user = resolveRequestUser(req);
        updateUserPreferences(user, parsed.data);
        const { mcp_token: _hidden, ...safeProfile } = user;
        res.json({
            profile: safeProfile,
            active_address: store.getActiveAddress(user),
            cart: getCartView(user),
        });
    });
    // Expose full MCP token for the authenticated demo user's "Connect AI Assistant" panel
    router.get("/mcp/info", (req, res) => {
        const user = resolveRequestUser(req);
        const baseUrl = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") ||
            `${req.protocol}://${req.get("host")}`;
        res.json({
            endpoint: `${baseUrl}/mcp`,
            transport: "Streamable HTTP",
            user_id: user.id,
            user_name: user.name,
            token: user.mcp_token,
            llm_mode: getLlmModeLabel(),
        });
    });
    router.post("/mcp/rotate-token", (req, res) => {
        const user = resolveRequestUser(req);
        const next = store.rotateUserToken(user.id);
        res.json({ user_id: user.id, token: next });
    });
    // Restaurants
    router.get("/restaurants", (req, res) => {
        const user = resolveRequestUser(req);
        const city = typeof req.query.city === "string" ? req.query.city : undefined;
        const cuisine = typeof req.query.cuisine === "string" ? req.query.cuisine : undefined;
        const query = typeof req.query.q === "string" ? req.query.q : undefined;
        const openOnly = req.query.open_only === "true";
        const minRating = typeof req.query.min_rating === "string" ? Number(req.query.min_rating) : undefined;
        const limit = typeof req.query.limit === "string" ? Number(req.query.limit) : 40;
        const restaurants = searchRestaurants(user, {
            city,
            cuisine,
            query,
            open_only: openOnly,
            min_rating: Number.isFinite(minRating) ? minRating : undefined,
            limit: Number.isFinite(limit) ? limit : 40,
        });
        res.json({ count: restaurants.length, restaurants });
    });
    router.get("/restaurants/:id/menu", (req, res) => {
        const user = resolveRequestUser(req);
        const respectProfile = req.query.respect_profile !== "false";
        const menu = getMenu(user, String(req.params.id), {
            search: typeof req.query.q === "string" ? req.query.q : undefined,
            jain_only: req.query.jain_only === "true",
            max_price: typeof req.query.max_price === "string" ? Number(req.query.max_price) : undefined,
            max_eta_minutes: typeof req.query.max_eta === "string" ? Number(req.query.max_eta) : undefined,
            min_spice: typeof req.query.min_spice === "string" ? Number(req.query.min_spice) : undefined,
            respect_profile: respectProfile,
            limit: 50,
        });
        if (!menu) {
            res.status(404).json({ error: `Restaurant ${req.params.id} not found` });
            return;
        }
        res.json(menu);
    });
    // Dishes cross-search
    router.get("/dishes", (req, res) => {
        const user = resolveRequestUser(req);
        const allergensParam = typeof req.query.exclude_allergens === "string" && req.query.exclude_allergens.trim()
            ? req.query.exclude_allergens.split(",").filter(Boolean)
            : undefined;
        const result = searchDishes(user, {
            city: typeof req.query.city === "string" ? req.query.city : undefined,
            query: typeof req.query.q === "string" ? req.query.q : undefined,
            cuisine: typeof req.query.cuisine === "string" ? req.query.cuisine : undefined,
            min_spice: typeof req.query.min_spice === "string" ? Number(req.query.min_spice) : undefined,
            max_price: typeof req.query.max_price === "string" ? Number(req.query.max_price) : undefined,
            max_eta_minutes: typeof req.query.max_eta === "string" ? Number(req.query.max_eta) : undefined,
            jain_only: req.query.jain_only === "true",
            veg_only: req.query.veg_only === "true",
            exclude_allergens: allergensParam,
            open_only: req.query.open_only !== "false",
            limit: typeof req.query.limit === "string" ? Number(req.query.limit) : 20,
        });
        res.json(result);
    });
    // Cart endpoints
    router.get("/cart", (req, res) => {
        res.json(getCartView(resolveRequestUser(req)));
    });
    router.post("/cart/items", (req, res) => {
        const schema = z.object({
            dish_id: z.string(),
            quantity: z.number().int().min(1).max(50).optional().default(1),
            allow_switch_restaurant: z.boolean().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.flatten() });
            return;
        }
        const result = addToCart(resolveRequestUser(req), parsed.data.dish_id, parsed.data.quantity, {
            allow_switch_restaurant: parsed.data.allow_switch_restaurant,
        });
        if (!result.ok) {
            res.status(400).json(result);
            return;
        }
        res.json(result);
    });
    router.patch("/cart/items/:dishId", (req, res) => {
        const schema = z.object({ quantity: z.number().int().min(0).max(50) });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.flatten() });
            return;
        }
        const result = updateCartItem(resolveRequestUser(req), String(req.params.dishId), parsed.data.quantity);
        if (!result.ok) {
            res.status(400).json(result);
            return;
        }
        res.json(result);
    });
    router.delete("/cart", (req, res) => {
        res.json({ ok: true, cart: clearCart(resolveRequestUser(req)) });
    });
    // Checkout / Orders
    router.post("/orders/prepare", (req, res) => {
        const result = prepareOrder(resolveRequestUser(req));
        if (!result.ok) {
            res.status(400).json(result);
            return;
        }
        res.json(result);
    });
    router.post("/orders", (req, res) => {
        const schema = z.object({
            confirmation_token: z.string().optional(),
            user_confirmed: z.boolean().default(false),
            high_value_confirmed: z.boolean().optional(),
            idempotency_key: z.string().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({ error: parsed.error.flatten() });
            return;
        }
        const result = placeOrder(resolveRequestUser(req), parsed.data);
        if (!result.ok) {
            res.status(400).json(result);
            return;
        }
        res.json(result);
    });
    router.get("/orders", (req, res) => {
        const orders = listUserOrders(resolveRequestUser(req));
        res.json({ count: orders.length, orders });
    });
    router.get("/orders/:orderId", (req, res) => {
        const order = getUserOrder(resolveRequestUser(req), String(req.params.orderId));
        if (!order) {
            res.status(404).json({ error: `Order ${req.params.orderId} not found` });
            return;
        }
        res.json({ order });
    });
    router.post("/orders/:orderId/advance", (req, res) => {
        const user = resolveRequestUser(req);
        const existing = getUserOrder(user, String(req.params.orderId));
        if (!existing) {
            res.status(404).json({ error: `Order ${req.params.orderId} not found` });
            return;
        }
        const updated = store.advanceOrderStatus(existing.id);
        res.json({ ok: true, order: updated });
    });
    router.post("/orders/:orderId/toggle-sim", (req, res) => {
        const user = resolveRequestUser(req);
        const existing = getUserOrder(user, String(req.params.orderId));
        if (!existing) {
            res.status(404).json({ error: `Order ${req.params.orderId} not found` });
            return;
        }
        existing.auto_simulate = !existing.auto_simulate;
        res.json({ ok: true, order: existing });
    });
    router.post("/orders/:orderId/cancel", (req, res) => {
        const result = store.cancelOrder(String(req.params.orderId), resolveRequestUser(req).id);
        if (!result.ok) {
            res.status(400).json(result);
            return;
        }
        res.json(result);
    });
    // Demo / observability endpoints
    router.get("/demo/security-log", (_req, res) => {
        const injectedRestaurants = store.restaurants
            .filter((r) => r.injection_detected)
            .map((r) => ({
            id: r.id,
            name: r.name,
            city: r.city,
            reasons: r.injection_reasons,
            raw_description: r.description,
            sanitized_description: r.sanitized_description,
        }));
        res.json({
            total_events: store.securityEvents.length,
            injected_restaurants_count: injectedRestaurants.length,
            injected_restaurants: injectedRestaurants,
            events: store.securityEvents,
        });
    });
    router.get("/demo/stats", (_req, res) => {
        res.json({
            restaurants: store.restaurants.length,
            open_restaurants: store.restaurants.filter((r) => r.is_open).length,
            closed_restaurants: store.restaurants.filter((r) => !r.is_open).length,
            dishes: store.dishes.length,
            cities: CITIES,
            intents_count: store.intents.length,
            prompt_injections_flagged: store.restaurants.filter((r) => r.injection_detected).length,
            security_events_logged: store.securityEvents.length,
        });
    });
    router.get("/demo/intents", (_req, res) => {
        res.json({ count: store.intents.length, intents: store.intents });
    });
    router.post("/demo/reset", (req, res) => {
        const user = resolveRequestUser(req);
        store.resetUserState(user.id);
        res.json({ ok: true, cart: getCartView(user), orders: [] });
    });
    return router;
}
//# sourceMappingURL=api.js.map