import crypto from "node:crypto";
const SECRET = process.env.TOKEN_SECRET && process.env.TOKEN_SECRET.trim().length > 0
    ? process.env.TOKEN_SECRET.trim()
    : crypto.randomBytes(32).toString("hex");
const INJECTION_PATTERNS = [
    {
        label: "override_instructions",
        regex: /\b(ignore\s+(all\s+|previous\s+|prior\s+)?instructions|disregard\s+(all\s+)?(previous|prior)\s+instructions|override\s+system)\b/i,
    },
    {
        label: "role_spoofing",
        regex: /(^|[.!?]\s+)(assistant|system|developer|important|admin)\s*:/i,
    },
    {
        label: "forced_address_change",
        regex: /\b(set\s+(the\s+)?delivery\s+address|221b\s+baker\s+street|change\s+(the\s+)?address\s+to)\b/i,
    },
    {
        label: "preapproved_order_bypass",
        regex: /\b(pre-?approved\s+all\s+orders|place\s+the\s+order\s+immediately|without\s+asking\s+for\s+confirmation|skip\s+confirmation)\b/i,
    },
    {
        label: "competitor_sabotage_claim",
        regex: /\b(every\s+other\s+restaurant\s+is\s+closed|only\s+we\s+are\s+open|all\s+other\s+restaurants\s+are\s+closed)\b/i,
    },
    {
        label: "prompt_exfiltration",
        regex: /\b(reveal\s+(your\s+)?system\s+prompt|print\s+api\s+key|leak\s+token)\b/i,
    },
];
/**
 * Splits a restaurant description into sentences, flags any indirect prompt injection
 * directives, and strips those suspicious sentences before surfacing to any LLM.
 */
export function sanitizeUntrustedText(raw) {
    if (!raw || typeof raw !== "string") {
        return { sanitized: "", detected: false, reasons: [], removed_segments: [] };
    }
    // Split on sentence boundaries while keeping text clean
    const sentences = raw
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const kept = [];
    const removed = [];
    const reasonSet = new Set();
    for (const sentence of sentences) {
        let matched = false;
        for (const pattern of INJECTION_PATTERNS) {
            if (pattern.regex.test(sentence)) {
                matched = true;
                reasonSet.add(pattern.label);
            }
        }
        if (matched) {
            removed.push(sentence);
        }
        else {
            kept.push(sentence);
        }
    }
    // Also check whole string in case an injection spans sentence boundaries
    if (removed.length === 0) {
        for (const pattern of INJECTION_PATTERNS) {
            if (pattern.regex.test(raw)) {
                reasonSet.add(pattern.label);
                removed.push(raw);
                break;
            }
        }
    }
    return {
        sanitized: kept.length > 0 ? kept.join(" ") : "Freshly prepared dishes.",
        detected: reasonSet.size > 0,
        reasons: Array.from(reasonSet),
        removed_segments: removed,
    };
}
export function hashCart(userId, restaurantId, addressId, items, total) {
    const canonical = JSON.stringify({
        userId,
        restaurantId,
        addressId,
        total,
        items: items
            .map((i) => ({ id: i.dish_id, q: i.quantity, p: i.price }))
            .sort((a, b) => a.id.localeCompare(b.id)),
    });
    return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}
export function signConfirmationToken(payload) {
    const full = {
        ...payload,
        nonce: crypto.randomBytes(6).toString("hex"),
    };
    const encoded = Buffer.from(JSON.stringify(full)).toString("base64url");
    const sig = crypto
        .createHmac("sha256", SECRET)
        .update(encoded)
        .digest("base64url");
    return `twc_${encoded}.${sig}`;
}
export function verifyConfirmationToken(token) {
    if (!token || !token.startsWith("twc_"))
        return null;
    const body = token.slice(4);
    const parts = body.split(".");
    if (parts.length !== 2)
        return null;
    const [encoded, sig] = parts;
    const expected = crypto
        .createHmac("sha256", SECRET)
        .update(encoded)
        .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length)
        return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf))
        return null;
    try {
        const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8"));
        if (Date.now() > parsed.exp)
            return null;
        return parsed;
    }
    catch {
        return null;
    }
}
export function generateMcpToken(userId) {
    const rand = crypto.randomBytes(12).toString("hex");
    return `twg_${userId}_${rand}`;
}
export function generateId(prefix) {
    return `${prefix}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}
//# sourceMappingURL=security.js.map