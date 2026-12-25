/**
 * Multilingual command understanding for Twiggy Genie.
 *
 * Voice or typed commands can arrive in English, Hinglish (romanised or
 * Devanagari) or Telugu (romanised or Telugu script). This module turns them
 * into the same English-like command text that the deterministic intent parser
 * and MCP agent already understand, so spoken commands trigger the exact same
 * cart / search / checkout / tracking actions as typed English ones.
 *
 * It is intentionally deterministic (no LLM): a small Indic transliterator, a
 * phrase lexicon and dish-word spelling maps keep ordering actions reliable.
 */

export type VoiceLanguage = "en" | "hinglish" | "te";

export interface MessageUnderstanding {
  /** English-like command text understood by the rest of the agent. */
  canonical: string;
  /** Detected (or supplied) language of the original message. */
  language: VoiceLanguage;
  /** True when the canonical text differs from the raw message. */
  translated: boolean;
}

/* -------------------------------------------------------------------------- */
/* Script detection + transliteration (Devanagari / Telugu → Latin)           */
/* -------------------------------------------------------------------------- */

const DEVANAGARI = /[\u0900-\u097F]/;
const TELUGU = /[\u0C00-\u0C7F]/;

interface ScriptTable {
  vowels: Record<string, string>;
  consonants: Record<string, string>;
  matras: Record<string, string>;
  virama: string;
  anusvara: string[];
}

const DEV_TABLE: ScriptTable = {
  vowels: {
    "\u0905": "a", "\u0906": "aa", "\u0907": "i", "\u0908": "ee", "\u0909": "u",
    "\u090A": "oo", "\u090B": "ri", "\u090F": "e", "\u0910": "ai", "\u0911": "o",
    "\u0912": "o", "\u0913": "o", "\u0914": "au",
  },
  consonants: {
    "\u0915": "k", "\u0916": "kh", "\u0917": "g", "\u0918": "gh", "\u0919": "ng",
    "\u091A": "ch", "\u091B": "chh", "\u091C": "j", "\u091D": "jh", "\u091E": "ny",
    "\u091F": "t", "\u0920": "th", "\u0921": "d", "\u0922": "dh", "\u0923": "n",
    "\u0924": "t", "\u0925": "th", "\u0926": "d", "\u0927": "dh", "\u0928": "n",
    "\u092A": "p", "\u092B": "ph", "\u092C": "b", "\u092D": "bh", "\u092E": "m",
    "\u092F": "y", "\u0930": "r", "\u0932": "l", "\u0933": "l", "\u0935": "v",
    "\u0936": "sh", "\u0937": "sh", "\u0938": "s", "\u0939": "h",
    "\u0958": "q", "\u0959": "kh", "\u095A": "g", "\u095B": "z", "\u095C": "r",
    "\u095D": "rh", "\u095E": "f", "\u095F": "y",
  },
  matras: {
    "\u093E": "aa", "\u093F": "i", "\u0940": "ee", "\u0941": "u", "\u0942": "oo",
    "\u0943": "ri", "\u0947": "e", "\u0948": "ai", "\u094B": "o", "\u094C": "au",
    "\u0945": "e", "\u0946": "e", "\u0949": "o", "\u094A": "o",
  },
  virama: "\u094D",
  anusvara: ["\u0902", "\u0901"],
};

const TEL_TABLE: ScriptTable = {
  vowels: {
    "\u0C05": "a", "\u0C06": "aa", "\u0C07": "i", "\u0C08": "ee", "\u0C09": "u",
    "\u0C0A": "oo", "\u0C0B": "ru", "\u0C0E": "e", "\u0C0F": "ee", "\u0C10": "ai",
    "\u0C12": "o", "\u0C13": "o", "\u0C14": "au",
  },
  consonants: {
    "\u0C15": "k", "\u0C16": "kh", "\u0C17": "g", "\u0C18": "gh", "\u0C19": "ng",
    "\u0C1A": "ch", "\u0C1B": "chh", "\u0C1C": "j", "\u0C1D": "jh", "\u0C1E": "ny",
    "\u0C1F": "t", "\u0C20": "th", "\u0C21": "d", "\u0C22": "dh", "\u0C23": "n",
    "\u0C24": "t", "\u0C25": "th", "\u0C26": "d", "\u0C27": "dh", "\u0C28": "n",
    "\u0C2A": "p", "\u0C2B": "ph", "\u0C2C": "b", "\u0C2D": "bh", "\u0C2E": "m",
    "\u0C2F": "y", "\u0C30": "r", "\u0C31": "r", "\u0C32": "l", "\u0C33": "l",
    "\u0C35": "v", "\u0C36": "sh", "\u0C37": "sh", "\u0C38": "s", "\u0C39": "h",
  },
  matras: {
    "\u0C3E": "aa", "\u0C3F": "i", "\u0C40": "ee", "\u0C41": "u", "\u0C42": "oo",
    "\u0C43": "ru", "\u0C46": "e", "\u0C47": "e", "\u0C48": "ai", "\u0C4A": "o",
    "\u0C4B": "o", "\u0C4C": "au",
  },
  virama: "\u0C4D",
  anusvara: ["\u0C02", "\u0C03"],
};

function transliterateWord(word: string, table: ScriptTable): string {
  const chars = [...word];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cons = table.consonants[ch];
    if (cons !== undefined) {
      out += cons;
      const next = chars[i + 1];
      if (next === table.virama) {
        i++;
        continue;
      }
      if (next !== undefined && table.matras[next] !== undefined) {
        out += table.matras[next];
        i++;
        continue;
      }
      if (next !== undefined && table.anusvara.includes(next)) {
        // Keep the inherent vowel before anusvara ("cheyandi", not "cheyndi").
        out += "an";
        i++;
        continue;
      }
      // Inherent vowel, but not at the end of the word ("kar" not "kara").
      // Telugu keeps a final inherent "a" (దోస → dosa, ఎక్కడ → ekkada).
      if (next !== undefined && /[A-Za-z0-9\u0900-\u0C7F]/.test(next)) out += "a";
      else if (table === TEL_TABLE) out += "a";
      continue;
    }
    const vowel = table.vowels[ch];
    if (vowel !== undefined) {
      out += vowel;
      const next = chars[i + 1];
      if (next !== undefined && table.anusvara.includes(next)) {
        out += "n";
        i++;
      }
      continue;
    }
    if (table.anusvara.includes(ch)) {
      out += "n";
      continue;
    }
    if (ch === "\u0903" || ch === "\u0C03") {
      out += "h";
      continue;
    }
    if (ch === "\u093D" || ch === "\u200C" || ch === "\u200D") continue;
    if (ch === "\u0964" || ch === "\u0965") {
      out += " ";
      continue;
    }
    out += ch;
  }
  return out;
}

/** Fold long vowels produced by transliteration so native spellings converge. */
function foldTranslit(word: string): string {
  return word
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/ii/g, "i")
    .replace(/oo/g, "u")
    .replace(/uu/g, "u");
}

/**
 * Transliterate every Devanagari / Telugu run in the message to Latin and fold
 * its vowels. Latin words (English or romanised Hinglish/Telugu) are untouched.
 */
export function transliterateIndic(raw: string): string {
  // Zero-width joiners appear inside Telugu/Hindi words (కార్ట్‌లో) and would
  // otherwise split a single word into two transliterated runs.
  const cleaned = raw.replace(/[\u200C\u200D]/g, "");
  const runs = cleaned.split(/([\u0900-\u097F]+|[\u0C00-\u0C7F]+)/g);
  let out = "";
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    if (!run) continue;
    if (i % 2 === 1) {
      const table = TELUGU.test(run) ? TEL_TABLE : DEV_TABLE;
      out += foldTranslit(transliterateWord(run, table).toLowerCase());
    } else {
      out += run;
    }
  }
  return out;
}

export function detectLanguage(raw: string, hint?: VoiceLanguage): VoiceLanguage {
  if (TELUGU.test(raw)) return "te";
  if (DEVANAGARI.test(raw)) return "hinglish";
  if (hint === "hinglish" || hint === "te") return hint;
  const lower = raw.toLowerCase();
  const hinglishHits = [
    /\b(?:karo|kar\s+do|kardo|dalo|daalo|dikhao|dikha\s+do|hatao|hata\s+do|nikalo|nikal\s+do|chahiye|chahie|kavali|kaavali|kitna|kitne|kahan|kaha|kaise|mujhe|mera|meri|mere|bina|batao|chupandi|khali|teekha|mild|thoda|kuch|accha|achha|bhai|yaar|khana|chalo|hai|nahi)\b/i,
    /\b(?:namaste|dhanyavad|shukriya|bhookh|bhuk|paisa|rupaye|rupay|sasta|saste)\b/i,
  ];
  const teluguHits = [
    /\b(?:cheyandi|cheyi|cheyyandi|veyandi|veyyi|pettandi|chupandi|chupinchu|teeseyandi|teeseyi|tiseyandi|marchandi|unnayi|undi|undi|ekkada|emiti|enti|emi|entha|ela|nenu|naaku|naku|naa|kavali|kaavali|karanga|kaaram|aakali|ledhu|lekunda|avunu|sare|chala|bagundi|bagunnava|vanda|nimisham|nimishalu|nimishallo|gurinchi|cheppandi)\b/i,
    /\b(?:namaskaram|namaskaaram|dhanyavadalu|orderlu|restaurantlu|palli|verushanaga|palu|mamsaharam|shakaharam)\b/i,
  ];
  const hinglishScore = hinglishHits.filter((r) => r.test(lower)).length;
  const teluguScore = teluguHits.filter((r) => r.test(lower)).length;
  if (teluguScore > hinglishScore && teluguScore > 0) return "te";
  if (hinglishScore > 0) return "hinglish";
  return hint ?? "en";
}

/* -------------------------------------------------------------------------- */
/* Phrase helpers                                                             */
/* -------------------------------------------------------------------------- */

function rxEscape(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replace whole-word phrases (longest first) case-insensitively. */
function replacePhrases(text: string, pairs: Array<[string, string]>): string {
  const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length);
  let out = text;
  for (const [from, to] of sorted) {
    const body = rxEscape(from).replace(/\s+/g, "\\s+");
    const re = new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9])`, "gi");
    out = out.replace(re, to);
  }
  return out;
}

const DIET_WORD = "(non[\\s-]?veg|nonveg|veg(?:etarian)?|jain|egg(?:etarian)?)";

function normalizeDietWord(raw: string): string {
  const d = raw.toLowerCase().replace(/\s+/g, "-");
  if (d.startsWith("non")) return "non-veg";
  if (d.startsWith("veg")) return "veg";
  if (d.startsWith("egg")) return "egg";
  return "jain";
}

const CART_WORD = "(?:cart|kaart|kart)";
const CART_FROM = "(?:se|me\\s+se|mein\\s+se|nunchi|nundi|lo\\s+nundi|lo\\s+nunchi|lonundi)";
const CART_SHOW_VERB =
  "(?:dikhao|dikha\\s+do|dikhaao|dikha\\s+de|batao|bata\\s+do|bata\\s+de|chupandi|chupinchu|chupinchandi|chupiyandi|chupandi|cheppandi|kanipinchu|kaanu\\s+cheyandi)";
const CART_ADD_VERB =
  "(?:add\\s+karo|add\\s+kar\\s+do|add\\s+cheyandi|add\\s+cheyi|add\\s+cheyyandi|dalo|daalo|dal\\s+do|daal\\s+do|veyandi|veyyi|vayandi|veseyandi|veseyi|pettandi|pettu|order\\s+karo|order\\s+kar\\s+do|order\\s+cheyandi|order\\s+cheyi)";
const INDIC_REMOVE_VERB =
  "(?:hatao|hataa\\s+do|hata\\s+do|hata|nikaal\\s+do|nikal\\s+do|nikalo|nikaalo|remove\\s+karo|remove\\s+kar\\s+do|remove\\s+cheyandi|remove\\s+cheyi|remove\\s+cheyyandi|teeseyandi|tiseyandi|teeseyi|tiseyi|teeyandi|tiseyandi|teeyi|delete\\s+karo|delete\\s+cheyandi)";

/* -------------------------------------------------------------------------- */
/* Whole-message rules: greetings, vague asks, name, diet switch, proceed     */
/* -------------------------------------------------------------------------- */

function applyEarlyRules(input: string): string | null {
  const t = input.replace(/[ \t]+/g, " ").trim();

  // Greetings / help → parseUserIntent's vague/clarify path.
  if (
    /^(?:hi|hello|hey|namaste|namaskaram|namaskaaram|namaskaran|namasthe|vanakkam|yo)(?:\s+(?:genie|twiggy|bhai|yaar|ji))?[!.?\s]*$/i.test(
      t
    )
  ) {
    return "hello";
  }
  // Help requests in English / Hinglish / Telugu (Telugu script is transliterated
  // before this point, so "సహాయం" arrives as "sahayan" / "sahaya").
  if (
    /^(?:(?:naaku|naku|mujhe|me)\s+)?(?:help|madad|madad\s+karo|madad\s+kijiye|sahayam|sahaayam|sahayam\s+cheyandi|help\s+cheyandi|help\s+karo|help\s+chahiye|kya\s+help|kya\s+chahiye|sahayam\s+kavali)[!.?\s]*$/i.test(
      t
    ) ||
    /^(?:naaku|naku|mujhe|me)\s+(?:sahayan|sahaya)\b/i.test(t) ||
    /^(?:sahayan|sahaya)\b/i.test(t) ||
    /^kya\s+help\b/i.test(t)
  ) {
    return "help";
  }

  // Vague recommendations: "kuch accha dikhao", "aaj kya accha hai",
  // "kya recommend karoge", "kya batao kuch accha hai", "kya batao".
  if (
    /^(?:aaj\s+)?(?:kuch\s+(?:accha|acha|achha|achchha|achhaa|badhiya|badiya)|kya\s+(?:recommend|batao|accha|kya\s+accha))\b/i.test(
      t
    )
  ) {
    return "anything";
  }

  // Vague / hungry / no-dish ordering.
  const hasDishOrOrderVerb =
    /\b(?:order|add|dalo|daalo|dikhao|chupandi|chahiye|chahie|kavali|kaavali|paneer|biryani|dosa|idli|vada|chicken|noodles|manchurian|rice|pizza|burger|thali|soup|salad|chaat|jamun|brownie|custard|momos|roll)\b/i.test(
      t
    );
  if (
    !hasDishOrOrderVerb &&
    /^(?:(?:mujhe|mujhko|naaku|naku|bhai|yaar|please|kripya)\s+)*(?:bhookh|bhuk|bookh|bhukh|aakali|akaali|akali|aakaliga|akaliga)\b[^.!?]*$/i.test(
      t
    ) &&
    /\b(?:lagi|lagee|lag\s+gayi|lag\s+gai|undi|unnadi|ga|gaa|hai|h)\b/i.test(t)
  ) {
    return "i'm hungry";
  }
  if (
    /^(?:(?:mujhe|mujhko|naaku|naku|please)\s+)?(?:kuchh?\s+(?:khane|khaane)\s+(?:ko|ke\s+liye)|emi\s*aina\s+(?:tinali|tinadaniki)|edaina\s+(?:tinali|tinadaniki))\s*(?:do|de|dijiye|chahiye|chahie|kavali|kaavali|kya\s+hai|batao|cheppandi)?[!.?\s]*$/i.test(
      t
    )
  ) {
    return "anything";
  }
  if (
    /^(?:(?:mujhe|mujhko|naaku|naku|bhai|yaar|please)\s+)*(?:kuchh?\s+(?:bhi|acha|achha|achchha|achchhaa|achhaa|accha|badhiya|badiya)(?:\s+(?:sa|sa\s+order))?|kuchh?\s+order|emi\s*aina|emaina|edaina|edainaa|idaina|idainaa|surprise\s+me|anything)(?:\s+(?:order\s+)?(?:karo|kar\s+do|kardo|cheyandi|cheyi|cheyyandi|veyandi|pettandi|do|de|dijiye))?[!.?\s]*$/i.test(
      t
    )
  ) {
    return "anything";
  }
  if (
    /^(?:kuch\s+(?:order\s+)?(?:karo|kar\s+do|kardo|cheyandi|cheyi|cheyyandi)|order\s+(?:karo|kar\s+do|kardo|cheyandi|cheyi|cheyyandi|veyandi)|khana\s+order\s+(?:karo|kar\s+do|cheyandi|cheyi))[!.?\s]*$/i.test(
      t
    )
  ) {
    return "order food";
  }
  if (
    /^(?:(?:mujhe|mujhko|naaku|naku|please)\s+)*(?:khana|khaana|food|tiffin)\s+(?:do|de|dijiye|chahiye|chahie|kavali|kaavali|order\s+karo|order\s+cheyandi|karo|cheyandi)[!.?\s]*$/i.test(
      t
    )
  ) {
    return "food please";
  }

  // Name intro / asking own name.
  if (
    /^(?:(?:hi|hello|hey|namaste|namaskaram)[,!.\s]+)?(?:(?:mera|meri)\s+(?:naam|nam|naam\s+hai|nam\s+hai)|(?:na|naa)\s+(?:peru|peiru)|(?:naa|na)\s+peru)\s+(?:kya\s+(?:hai|h)|kya|enti|emiti|emi|entha|inti)\b[!.?\s]*$/i.test(
      t
    ) ||
    /^(?:mera\s+|meri\s+)?(?:naam|nam)\s+(?:kya\s+(?:hai|h)|kya)\s*(?:mera|meri)?[!.?\s]*$/i.test(t)
  ) {
    return "what is my name";
  }
  const NAME_BLOCKLIST = new Set([
    "kya", "kyaa", "enti", "emiti", "emi", "entha", "inti", "khana", "khaana", "food", "order",
    "cart", "kaart", "biryani", "dosa", "paneer", "chicken", "veg", "nonveg", "non",
    "bhookh", "bhuk", "aakali", "ready", "fine", "good", "great", "here", "back",
    "sorry", "confused", "batao", "bataye", "cheppandi", "cheppu", "chupandi",
    "allergic", "hungry", "craving", "looking", "ordering", "trying",
  ]);
  const intro = t.match(
    /^(?:(?:hi|hello|hey|namaste|namaskaram)[,!.\s]+)?(?:(?:mera|meri)\s+(?:naam|nam)|(?:na|naa)\s+(?:peru|peiru)|(?:nenu|main|mein))\s+([a-z]{2,20})(?:\s+(?!hai\b|h\b|undi\b|ni\b)([a-z]{2,20}))?\s*(?:hai|h|undi|ni)?[!.?\s]*$/i
  );
  if (intro) {
    const first = intro[1].toLowerCase();
    const second = intro[2]?.toLowerCase();
    if (!NAME_BLOCKLIST.has(first) && (!second || !NAME_BLOCKLIST.has(second))) {
      const name = `${intro[1]}${intro[2] ? ` ${intro[2]}` : ""}`;
      return `my name is ${name}`;
    }
  }

  // Diet switch: "non veg diet karo", "switch to non veg", "diet change karo to veg".
  const dietVerb =
    "(?:ko\\s+)?(?:karo|kar\\s+do|kar|kardo|cheyandi|cheyi|cheyyandi|marchandi|maarchandi|pettandi|pettu|set\\s+karo|switch\\s+karo|change\\s+karo|lo\\s+ki\\s+marchandi|ki\\s+marchandi|ki\\s+cheyandi|mode)";
  const dietOne = t.match(
    new RegExp(`^(?:(?:please|kripya)\\s+)?(?:diet\\s+|food\\s+|profile\\s+)?${DIET_WORD}\\s*(?:diet\\s+|food\\s+|profile\\s+)?${dietVerb}[!.?\\s]*$`, "i")
  );
  if (dietOne) return `switch to ${normalizeDietWord(dietOne[1])}`;
  const dietTwo = t.match(
    new RegExp(`^(?:diet\\s+|food\\s+|profile\\s+)?(?:switch|change|set|update|make|marchandi|marchu)\\b[^.!?]*?\\b(?:to|as|ki)\\s+${DIET_WORD}\\b[!.?\\s]*$`, "i")
  );
  if (dietTwo) return `switch to ${normalizeDietWord(dietTwo[1])}`;
  // "veg diet pe switch karo", "non veg me change karo", "veg diet marchandi".
  const dietThree = t.match(
    new RegExp(
      `^(?:(?:please|kripya)\\s+)?${DIET_WORD}\\s+(?:(?:diet|food|profile)\\s+)?(?:(?:pe|par|me|mein|men|ko|ki|ku|lo|to|as)\\s+)?(?:switch|change|update|set|badal|badlo|marchandi|marchu|marcha)(?:\\s+(?:karo|kar\\s+do|kardo|cheyandi|cheyi|cheyyandi))?[!.?\\s]*$`,
      "i"
    )
  );
  if (dietThree) return `switch to ${normalizeDietWord(dietThree[1])}`;

  // Contextual cart quantity edits: "make it do", "do kar do", "rendu cheyandi"
  // → "make it two" (the same explicit phrase typed users say).
  const QTY_UPDATE_WORDS: Record<string, string> = {
    do: "two", rendu: "two", teen: "three", moodu: "three", char: "four", chaar: "four",
    nalugu: "four", paanch: "five", panch: "five", aidu: "five", ek: "one", okati: "one",
    two: "two", three: "three", four: "four", five: "five", one: "one",
    "2": "two", "3": "three", "4": "four", "5": "five", "1": "one",
  };
  const qtyUpdateA = t.match(
    /^(?:make\s+it|set(?:\s+it)?\s+to|change(?:\s+quantity)?\s+to|(?:iski|iska|iski\s+quantity|quantity|qty))\s+(ek|do|teen|char|chaar|paanch|panch|rendu|moodu|nalugu|aidu|okati|one|two|three|four|five|[1-5])\s*(?:kar\s+do|kardo|karo|cheyandi|cheyyandi|cheyi|please)?[!.?\s]*$/i
  );
  const qtyUpdateB = t.match(
    /^(ek|do|teen|char|chaar|paanch|panch|rendu|moodu|nalugu|aidu|okati|[1-5])\s+(?:kar\s+do|kardo|cheyandi|cheyyandi|cheyi)[!.?\s]*$/i
  );
  const qtyUpdate = qtyUpdateA ?? qtyUpdateB;
  if (qtyUpdate) {
    return `make it ${QTY_UPDATE_WORDS[qtyUpdate[1].toLowerCase()] ?? "two"}`;
  }

  // "add one more" in Hinglish / Telugu.
  if (
    /^(?:(?:please|mujhe|naaku)\s+)?(?:ek\s+aur|ek\s+or|one\s+more|inkoka|inkokati|innokati|innoka|marokati|malli\s+okati)\s*(?:add\s+karo|add\s+kar\s+do|add\s+kardo|add\s+cheyandi|add\s+cheyi|add\s+cheyyandi|add\s+chey|lagao|lagaa\s+do|lag\s+do|dal\s+do|veyandi|veyyi|pettandi|add|karo|cheyandi|cheyi)?[!.?\s]*$/i.test(
      t
    )
  ) {
    return "add one more";
  }

  // "repeat" / "same again" in Hinglish / Telugu.
  if (
    /^(?:(?:please|kripya)\s+)?(?:repeat|same\s+again|reorder|phir\s+se(?:\s+order)?|dubara(?:\s+order)?|dobara(?:\s+order)?|wahi\s+phir\s+se|wahi\s+dobara|malli\s+order|marala\s+order|tirigi\s+order\s+cheyandi)(?:\s+(?:karo|kar\s+do|kardo|cheyandi|cheyi|cheyyandi))?[!.?\s]*$/i.test(
      t
    )
  ) {
    return "repeat";
  }

  // Explicit interstate confirmation in Hinglish / Telugu.
  if (
    /^(?:haan|ha|han|yes|ji|theek\s+hai|thik\s+hai|sare|sari|avunu|ok(?:ay)?|ok\s+hai)\b[^.!?]*\b(?:proceed|aage|age|munduku|continue)\b/i.test(t) ||
    /^(?:proceed|aage\s+badho|aage\s+badh\s+jao|age\s+badho|munduku\s+cheyandi|munduku\s+vellandi|continue\s+cheyandi)(?:\s+(?:karo|kar\s+do|cheyandi|cheyi|cheyyandi|please))?[!.?\s]*$/i.test(t)
  ) {
    return "i proceed";
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Structural rules: cart, remove, track, orders, restaurants, delivery, info */
/* -------------------------------------------------------------------------- */

function applyStructuralRules(input: string): string {
  let t = input;

  // Clear cart.
  if (
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}\\s*(?:ko\\s+)?(?:khali|khaali|khali\\s+kar\\s+do|khali\\s+karo|khali\\s+kar|khali\\s+cheyandi|khali\\s+cheyi|khali\\s+cheyyandi|khali\\s+chey|empty\\s+cheyandi|tagginchu)[!.?\\s]*$`,
      "i"
    ).test(t) ||
    new RegExp(
      `^(?:please\\s+)?(?:khali|khaali|khali\\s+kar\\s+do|khali\\s+karo|khali\\s+cheyandi|khali\\s+cheyi)\\s+(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}[!.?\\s]*$`,
      "i"
    ).test(t) ||
    /^(?:sab(?:\s+kuch)?|anni|annitini)\s+(?:hatao|hata\s+do|nikal\s+do|nikaal\s+do|teeseyandi|tiseyandi|remove\s+karo|remove\s+cheyandi)[!.?\s]*$/i.test(t)
  ) {
    return "clear my cart";
  }

  // Show cart.
  if (
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}\\s*(?:ko\\s+)?${CART_SHOW_VERB}[!.?\\s]*$`,
      "i"
    ).test(t) ||
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}\\s+(?:me|mein|men|lo)\\s+(?:kya|kyaa|emi|imi|em|emiti|enti)\\b[^.!?]*$`,
      "i"
    ).test(t) ||
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}\\s+(?:entha|kitna|total\\s+entha|total\\s+kitna)\\b[^.!?]*$`,
      "i"
    ).test(t)
  ) {
    return "show my cart";
  }

  // Remove an item from the cart (Hinglish/Telugu word order) → "remove X from my cart".
  t = t.replace(
    new RegExp(
      `^(?:please\\s+)?(.+?)\\s+(?:ko\\s+|ni\\s+|nu\\s+)?(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}\\s*${CART_FROM}\\s+(?:ko\\s+|ni\\s+)?${INDIC_REMOVE_VERB}[!.?\\s]*$`,
      "i"
    ),
    (_m, target) => `remove ${String(target).trim()} from my cart`
  );
  t = t.replace(
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}\\s*${CART_FROM}\\s+(.+?)\\s+(?:ko\\s+|ni\\s+|nu\\s+)?${INDIC_REMOVE_VERB}[!.?\\s]*$`,
      "i"
    ),
    (_m, target) => `remove ${String(target).trim()} from my cart`
  );
  t = t.replace(
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|na|naa)\\s+)?${CART_WORD}\\s+(?:me|mein|men|lo)\\s+(.+?)\\s+(?:ko\\s+|ni\\s+|nu\\s+)?(?:add\\s+karo|add\\s+kar\\s+do|add\\s+cheyandi|add\\s+cheyi|add\\s+cheyyandi|dalo|daalo|dal\\s+do|veyandi|veyyi|veseyandi|pettandi|pettu|order\\s+karo|order\\s+cheyandi)[!.?\\s]*$`,
      "i"
    ),
    (_m, target) => `add ${String(target).trim()}`
  );
  t = t.replace(
    new RegExp(`^(?:please\\s+)?(.+?)\\s+(?:ko\\s+|ni\\s+|nu\\s+)?${INDIC_REMOVE_VERB}[!.?\\s]*$`, "i"),
    (_m, target) => `remove ${String(target).trim()} from my cart`
  );
  t = t.replace(
    new RegExp(`^(?:please\\s+)?${INDIC_REMOVE_VERB}\\s+(?:the\\s+|ko\\s+)?(.+?)[!.?\\s]*$`, "i"),
    (_m, target) => `remove ${String(target).trim()} from my cart`
  );

  // Track order.
  if (
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|mere|na|naa)\\s+)?(?:order|ordar|ardar|delivery)\\s+(?:kahan|kaha|kidhar|kithar|ekkada|ekada|yekkada|ekkadi)\\b[^.!?]*$`,
      "i"
    ).test(t) ||
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|mere|na|naa)\\s+)?(?:order|ordar|ardar)\\s+(?:status|tracking|track)\\s*(?:cheppandi|cheppu|chupandi|karo|kar\\s+do|cheyandi|cheyi|cheyyandi|enti|emiti|emi|em|entha|ela|elaa|untundi|undi|kaisa|kaisi|kya\\s+hai)?[!.?\\s]*$`,
      "i"
    ).test(t) ||
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|mere|na|naa)\\s+)?(?:order|ordar|ardar)\\s+(?:kaisa|kaisi|ela|elaa)\\b[^.!?]*$`,
      "i"
    ).test(t) ||
    new RegExp(
      `^(?:please\\s+)?(?:(?:mera|meri|mere|na|naa)\\s+)?(?:order|ordar|ardar)\\s*(?:ni\\s+|nu\\s+)?(?:track|status)\\s*(?:karo|kar\\s+do|cheyandi|cheyi|cheyyandi|chupandi|cheppandi)?[!.?\\s]*$`,
      "i"
    ).test(t) ||
    /^(?:please\s+)?(?:order|ordar|ardar)\s+(?:ni\s+|nu\s+)?track\s+(?:karo|kar\s+do|cheyandi|cheyi)[!.?\s]*$/i.test(t) ||
    /^(?:please\s+)?(?:track|status)(?:\s+(?:karo|kar\s+do|cheyandi|cheyi|cheyyandi))?[!.?\s]*$/i.test(t)
  ) {
    return "track my order";
  }

  // List orders.
  t = t.replace(
    /^(?:please\s+)?(?:(?:mere|mera|meri|na|naa|my|past|previous|recent|gata|gatha|old|last)\s+)*(?:orders?|orderlu|ordarlu|ardarlu|order\s+history|orders\s+history)\s*(?:ni\s+|nu\s+|ko\s+)?(?:dikhao|dikha\s+do|batao|chupandi|chupinchu|chupinchandi|chupiyandi|cheppandi|list|show|karo|kar\s+do|cheyandi|cheyi|cheyyandi)?[!.?\s]*$/i,
    "list my orders"
  );

  // Browse restaurants.
  t = t.replace(
    /^(?:please\s+)?(?:(?:naaku|naku|mujhe|saare|sare|sab|sabhi|anni|annii|all|list|show|open|total)\s+)*(?:restaurants?|restarentlu|restaurantlu|restarantlu|hotels?|hotel\s+list)\s*(?:ni\s+|nu\s+|ko\s+)?(?:dikhao|dikha\s+do|batao|chupandi|chupinchu|chupinchandi|chupiyandi|cheppandi|list|show|karo|kar\s+do|cheyandi|cheyi|cheyyandi)?[!.?\s]*$/i,
    "list restaurants"
  );
  t = t.replace(
    /^(?:please\s+)?(?:list|show|browse|find|chupandi|chupinchu|chupinchandi|dikhao)\s+(?:all\s+|anni\s+|saare\s+|sare\s+)?(?:restaurants?|restarentlu|restaurantlu|restarantlu|hotels?)[!.?\s]*$/i,
    "list restaurants"
  );
  t = t.replace(
    /^(?:please\s+)?(?:restaurants?|restarentlu|restaurantlu|restarantlu|hotels?)\s+(?:list|show|dikhao|dikha\s+do|batao|chupandi|chupinchu|chupinchandi|chupiyandi)\s*(?:karo|kar\s+do|kardo|cheyandi|cheyi|cheyyandi)?[!.?\s]*$/i,
    "list restaurants"
  );

  // Ordinal pick: "pehla wala order karo", "modati di order cheyandi" → "order the first".
  t = t.replace(
    /^(?:please\s+)?(first|second|third|fourth|fifth)\s+(?:one|wala|wali|vala|vali|di|vi|item|dish)?\s*(?:ko\s+|ni\s+)?(?:order|add|pick|select|choose|karo|kar\s+do|cheyandi|cheyi|cheyyandi|teesuko)\b.*$/i,
    (_m, ord: string) => `order the ${ord.toLowerCase()}`
  );

  // Delivery policy questions (kept worded so the English policy regex matches).
  t = t.replace(/\bdelivari\b|\bdileveri\b|\bdilevery\b|\bdilivery\b/g, "delivery");
  t = t.replace(/\bcharj(?:es)?\b/g, "charge");
  t = t.replace(/\b(?:doosre|doosri|dusre|dusri|anya|vere|veru|maro)\s+(?:state|rajya)\b/g, "different state");
  t = t.replace(/\b(?:ela|elaa|kaise|kese|ekkada|ekada)\s+(?:untundi|unnadi|work\s+chestundi|work\s+chesthundi|chestundi|chestaru|jarigutundi)\b/gi, "how does work");
  if (/\bdelivery\b/i.test(t)) {
    // "delivery kitna hai", "delivery charge entha untundi", "delivery ki charge entha"
    t = t.replace(/\b(?:kitna|kitne|kitana|kitani|entha|enthaa|yentha)\b/gi, "cost");
    t = t.replace(/\bdelivery\s+(?:ki\s+|me\s+|mein\s+|lo\s+)?cost\b/gi, "delivery charge cost");
  }

  // Food info questions → English phrasing understood by answerFoodInformation.
  // "ingredients of X" must run before the generic "what is X" rule.
  t = t.replace(
    /^(.+?)\s+(?:me|mein|men|lo)\s+(?:kya\s+kya|kya|emi|imi|em|enti)\s+(?:hota\s+hai|hoti\s+hai|hote\s+hain|hote\s+hai|untundi|unnayi|undi|untayi|untai)\s*[!.?]*$/i,
    (_m, x) => `ingredients of ${String(x).trim()}`
  );
  t = t.replace(
    /^(.+?)\s+(?:me|mein|men|lo)\s+(?:kya\s+(?:hai|h)|emi\s+(?:undi|unnayi|unai|untundi)|imi\s+(?:undi|unnayi|unai|untundi)|em\s+(?:undi|unnayi|untundi))\s*[!.?]*$/i,
    (_m, x) => `ingredients of ${String(x).trim()}`
  );
  t = t.replace(
    /^(.+?)\s+(?:kya\s+(?:hai|h|hoti\s+hai|hota\s+hai)|ante\s+(?:enti|emiti|emi|entha|enduku|inti)|antey\s+(?:enti|emiti|emi|inti))\s*[!.?]*$/i,
    (_m, x) => `what is ${String(x).trim()}`
  );
  t = t.replace(
    /^(.+?)\s+(?:gurinchi|ke\s+bare\s+me|ke\s+baare\s+me|ke\s+bare\s+mein|ke\s+baare\s+mein|ke\s+baare|ke\s+bare)\s*(?:cheppandi|cheppu|chepandi|batao|bataiye|chupandi|chupinchu|tell\s+me|cheyandi)?[!.?]*$/i,
    (_m, x) => `tell me about ${String(x).trim()}`
  );
  t = t.replace(
    /^(.+?)\s+(?:healthy\s+(?:aa|a|na|hai|h|unda|undha)|healthy\s+ga\s+untunda)(?:\s+(?:kya|ki|ve|enti))?\s*[!.?]*$/i,
    (_m, x) => `is ${String(x).trim()} healthy`
  );

  return t;
}

/* -------------------------------------------------------------------------- */
/* Word-level normalisation: dish spellings, allergens, price, ETA, spice     */
/* -------------------------------------------------------------------------- */

/** Transliterated / romanised spelling variants → dataset dish vocabulary. */
const WORD_SPELLING: Array<[string, string]> = [
  // dishes
  ["birayani", "biryani"], ["biriyani", "biryani"], ["biryaani", "biryani"], ["biraani", "biryani"], ["birani", "biryani"],
  ["panir", "paneer"], ["panner", "paneer"], ["panear", "paneer"],
  ["chikan", "chicken"], ["chickan", "chicken"], ["chikkan", "chicken"], ["chiken", "chicken"],
  ["idly", "idli"], ["idlee", "idli"], ["idly", "idli"],
  ["wada", "vada"], ["medu vara", "medu vada"],
  ["sambhar", "sambar"], ["sanbhar", "sambar"], ["sanbar", "sambar"], ["saambhar", "sambar"], ["sambhar", "sambar"],
  ["nudls", "noodles"], ["nudles", "noodles"], ["noodls", "noodles"], ["noodels", "noodles"], ["nuduls", "noodles"],
  ["manchooriyan", "manchurian"], ["manchuriyan", "manchurian"], ["manchuriya", "manchurian"], ["manchoorian", "manchurian"], ["manchurian", "manchurian"],
  ["shezwan", "schezwan"], ["sezwan", "schezwan"], ["shezvan", "schezwan"], ["schezvan", "schezwan"], ["schezwaan", "schezwan"],
  ["browni", "brownie"], ["brownee", "brownie"], ["brauni", "brownie"],
  ["kastard", "custard"], ["custar", "custard"],
  ["khichadi", "khichdi"], ["khichri", "khichdi"], ["khichari", "khichdi"],
  ["upama", "upma"], ["thaali", "thali"],
  ["chhole", "chole"], ["chhola", "chole"], ["bhatoore", "bhature"], ["bhatura", "bhature"],
  ["paav", "pav"], ["bhajji", "bhaji"], ["bhajiya", "bhaji"],
  ["haidarabadi", "hyderabadi"], ["haiderabadi", "hyderabadi"], ["hydrabadi", "hyderabadi"],
  ["maisore", "mysore"], ["maisur", "mysore"],
  ["grild", "grilled"], ["griled", "grilled"], ["sprauts", "sprouts"],
  ["choklet", "chocolate"], ["chaklet", "chocolate"], ["chocolat", "chocolate"],
  ["jira", "jeera"], ["phish", "fish"], ["phrai", "fry"], ["phraid", "fried"], ["phrut", "fruit"],
  ["chili", "chilli"], ["chillie", "chilli"], ["kadhai", "kadai"], ["karhai", "kadai"],
  ["makhanee", "makhani"], ["makhni", "makhani"], ["roghan", "rogan"],
  ["bhelpuri", "bhel puri"], ["panipuri", "pani puri"], ["pani poori", "pani puri"], ["pavbhaji", "pav bhaji"],
  ["gulabjamun", "gulab jamun"], ["gulab jamoon", "gulab jamun"], ["ras malai", "rasmalai"], ["rasamalai", "rasmalai"], ["rasmaalai", "rasmalai"],
  ["kathirool", "kathi roll"], ["kathi rol", "kathi roll"], ["fryed", "fried"],
  ["prawan", "prawn"], ["prown", "prawn"], ["pron", "prawn"], ["kraib", "crab"], ["krab", "crab"],
  ["matan", "mutton"], ["baul", "bowl"], ["kinoa", "quinoa"], ["burgar", "burger"], ["kari", "curry"],
  ["rais", "rice"], ["raais", "rice"], ["eg", "egg"], ["sup", "soup"], ["peenat", "peanut"],
  ["dam biryani", "dum biryani"], ["sprouts chat", "sprouts chaat"], ["sprauts chat", "sprouts chaat"],
  ["aloo chat", "aloo chaat"], ["papdi chat", "papdi chaat"],
  // command words
  ["kaart", "cart"], ["kart", "cart"], ["ordar", "order"], ["ardar", "order"],
  ["ardarlu", "orders"], ["orderlu", "orders"], ["ordarlu", "orders"],
  ["restarentlu", "restaurants"], ["restaurantlu", "restaurants"], ["restarantlu", "restaurants"],
  ["charj", "charge"], ["charjes", "charges"],
  ["delivari", "delivery"], ["dileveri", "delivery"], ["dilevery", "delivery"], ["dilivery", "delivery"],
  ["dait", "diet"], ["daait", "diet"], ["vej", "veg"],
  // transliterated command words
  ["chekaaut", "checkout"], ["chekaut", "checkout"], ["chekavut", "checkout"], ["chekaout", "checkout"],
  ["kanpharm", "confirm"], ["kanfarm", "confirm"], ["konpharm", "confirm"], ["kanfirm", "confirm"],
  ["prosid", "proceed"], ["proseed", "proceed"], ["prosiid", "proceed"],
  ["traik", "track"], ["trak", "track"], ["rimuv", "remove"], ["rimoov", "remove"],
  ["svich", "switch"], ["switch tu", "switch to"], ["svich tu", "switch to"],
  ["pahala", "first"], ["pahla", "first"], ["pehla", "first"], ["pehli", "first"],
  ["doosra", "second"], ["dusra", "second"], ["doosri", "second"],
  ["teesra", "third"], ["tisra", "third"], ["chautha", "fourth"],
  ["modati", "first"], ["modhati", "first"], ["rendava", "second"], ["mudava", "third"],
  ["pichhale", "past"], ["pichle", "past"], ["pichhle", "past"], ["picchle", "past"],
  ["pichhli", "past"], ["pichli", "past"], ["purane", "past"], ["purana", "past"], ["purani", "past"],
  ["gata", "past"], ["gatha", "past"],
  ["restorent", "restaurant"], ["restorents", "restaurants"], ["restarent", "restaurant"], ["restarant", "restaurant"],
  ["lnch", "lunch"], ["lanch", "lunch"], ["batar", "butter"], ["idali", "idli"],
  ["nudals", "noodles"], ["nudals", "noodles"], ["dilivari", "delivery"], ["dilvari", "delivery"],
  ["chharj", "charge"], ["chharjes", "charges"], ["ekkad", "ekkada"], ["ekada", "ekkada"],
  ["kartlo", "cart lo"], ["cartlo", "cart lo"], ["kaartlo", "cart lo"],
  ["mansaharam", "non veg"], ["mansaharan", "non veg"], ["shakaharam", "veg"], ["shakaharan", "veg"],
  ["saakaharam", "veg"], ["saakaharan", "veg"],
  ["helti", "healthy"], ["helthi", "healthy"], ["spaisi", "spicy"], ["spaisee", "spicy"],
  ["tin sau", "300"], ["chhah sau", "600"],
];

function normalizeWords(input: string): string {
  return replacePhrases(input, WORD_SPELLING);
}

const ALLERGEN_WORDS: Array<[string, string]> = [
  ["moongphali", "peanut"], ["moongphalee", "peanut"], ["mungphali", "peanut"], ["mungfali", "peanut"],
  ["mungphalee", "peanut"], ["moongfali", "peanut"], ["moongphalli", "peanut"], ["groundnut", "peanut"],
  ["groundnuts", "peanut"], ["palli", "peanut"], ["verushanaga", "peanut"], ["verushenaga", "peanut"],
  ["verushanagalu", "peanut"], ["verushanag", "peanut"], ["shenagalu", "peanut"], ["shingdana", "peanut"],
  ["singdana", "peanut"], ["mungaphali", "peanut"], ["moongaphali", "peanut"], ["mungphalee", "peanut"],
  ["peenat", "peanut"],
  ["doodh", "milk"], ["dudh", "milk"], ["paalu", "milk"], ["palu", "milk"], ["doodhu", "milk"],
  ["gehun", "wheat"], ["godhumalu", "wheat"], ["godhuma", "wheat"],
  ["soya", "soy"], ["soyabean", "soy"],
  ["anda", "egg"], ["andaa", "egg"], ["ande", "egg"], ["guddu", "egg"], ["eggs", "egg"],
];

function applyAllergenRules(input: string): string {
  let t = input;
  // "X ke bina" / "X lekunda" → "without X"
  t = t.replace(
    /\b([a-z]+)\s+(?:ke\s+bina|ki\s+bina|ke\s+bagair|ke\s+bin|lekunda|leka)\b/gi,
    (_m, x) => `without ${x}`
  );
  t = t.replace(/\bbina\b|\bbinaa\b/gi, "without");
  // "mujhe X se allergy hai" / "naaku X allergy undi" → "allergic to X"
  t = t.replace(/\b([a-z]+)\s+se\s+allergy\s+(?:hai|h|undi)\b/gi, (_m, x) => `allergic to ${x}`);
  t = t.replace(/\b([a-z]+)\s+allergy\s+(?:hai|h|undi)\b/gi, (_m, x) => `allergic to ${x}`);
  return replacePhrases(t, ALLERGEN_WORDS);
}

const HUNDREDS: Array<[string, string]> = [
  ["ek sau", "100"], ["do sau", "200"], ["teen sau", "300"], ["char sau", "400"], ["chaar sau", "400"],
  ["paanch sau", "500"], ["panch sau", "500"], ["chhe sau", "600"], ["saat sau", "700"], ["aath sau", "800"],
  ["nau sau", "900"], ["hazaar", "1000"], ["hazar", "1000"],
  ["rendu vandala", "200"], ["moodu vandala", "300"], ["nalugu vandala", "400"], ["aidu vandala", "500"],
  ["aaru vandala", "600"], ["edu vandala", "700"], ["enimidi vandala", "800"], ["tommidi vandala", "900"],
  ["vandala", "100"], ["vanda", "100"],
];

const TIME_NUM: Record<string, string> = {
  ek: "1", do: "2", teen: "3", char: "4", chaar: "4", paanch: "5", panch: "5", chhe: "6", che: "6",
  saat: "7", aath: "8", nau: "9", das: "10", dus: "10", pandrah: "15", bees: "20", pachees: "25",
  tees: "30", tis: "30", paintees: "35", chalees: "40", pachas: "50", saath: "60",
  okati: "1", rendu: "2", moodu: "3", nalugu: "4", aidu: "5", aaru: "6", edu: "7", enimidi: "8",
  tommidi: "9", padi: "10", iravai: "20", muppai: "30", nalabhai: "40", yabhai: "50",
};

const TIME_UNITS = "min|mins|minute|minutes|minat|nimisha|nimisham|nimishalu|nimishallo|nimishala|nimishamlo|nimishalalo|nimishamulalo";

function applyPriceAndEtaRules(input: string): string {
  let t = replacePhrases(input, HUNDREDS);
  // ETA: "muppai nimishallo" / "30 min me" → "in 30 minutes"
  t = t.replace(
    new RegExp(`\\b(ek|do|teen|char|chaar|paanch|panch|chhe|che|saat|aath|nau|das|dus|pandrah|bees|pachees|tees|tis|paintees|chalees|pachas|saath|okati|rendu|moodu|nalugu|aidu|aaru|edu|enimidi|tommidi|padi|iravai|muppai|nalabhai|yabhai)\\s+(?:${TIME_UNITS})\\b`, "gi"),
    (_m, num: string) => `${TIME_NUM[num.toLowerCase()] ?? num} minutes`
  );
  t = t.replace(
    new RegExp(`\\b(\\d{1,3})\\s*(?:${TIME_UNITS})(?:\\s*(?:me|mein|men|ke\\s+andar|ke\\s+ander|lo|lopu|lope|lopala|allo|alloo))?\\b`, "gi"),
    (match, n: string, offset: number, full: string) => {
      const before = full.slice(Math.max(0, offset - 14), offset);
      if (/\b(?:in|within|under|less\s+than)\s*$/i.test(before)) return match;
      return `in ${n} minutes`;
    }
  );
  // Price cap: "300 se kam", "300 rupaye me", "300 lo", "300 lopu" → "under 300"
  t = t.replace(
    /\b(\d{2,4})\s*(?:rupees?|rupaye|rupay|rupaiye|rupaiya|rs\.?|inr)?\s*(?:se\s+kam|se\s+kaam|ke\s+andar|ke\s+andhar|se\s+niche|se\s+neeche|ke\s+ander|budget\s+me|budget\s+mein|me|mein|men|lo|lopu|lopala|lopali)\b/gi,
    (_m, n: string) => `under ${n}`
  );
  if (!/\bunder\s+\d+/i.test(t)) {
    t = t.replace(
      /\b(\d{2,4})\s*(?:rupees?|rupaye|rupay|rupaiye|rupaiya|rs\.?|inr)\b/gi,
      (_m, n: string) => `under ${n}`
    );
  }
  return t;
}

const VERY_SPICY_PHRASES = [
  "bahut teekha", "bohot teekha", "bahut tikha", "bohot tikha", "bahut spicy", "bohot spicy",
  "extra teekha", "tez teekha", "chala karamga", "chala karam", "chaala karamga", "chala karanga",
  "bhale karamga", "bhale karam", "full karam", "chala spicy", "chala kaaramga",
];
const MILD_PHRASES = [
  "kam teekha", "kam tikha", "halka masala", "halka", "no spice", "without spice", "kam masala",
  "karam lekunda", "karam ledhu", "kaaram lekunda", "spice ledhu", "less spicy", "mild",
];
const SPICY_WORDS = ["teekha", "tikha", "teekhaa", "karamga", "karanga", "kaaramga", "karam", "kaaram", "masaledar", "chatpata", "chatpataa"];

function applySpiceRules(input: string): string {
  let t = replacePhrases(input, VERY_SPICY_PHRASES.map((p): [string, string] => [p, "very spicy"]));
  t = replacePhrases(t, MILD_PHRASES.map((p): [string, string] => [p, "mild"]));
  t = replacePhrases(t, SPICY_WORDS.map((p): [string, string] => [p, "spicy"]));
  return t;
}

const QTY_WORDS: Record<string, string> = {
  ek: "one", do: "two", teen: "three", char: "four", chaar: "four", paanch: "five", panch: "five",
  chhe: "six", che: "six", saat: "seven", aath: "eight", nau: "nine", das: "ten", dus: "ten",
  okati: "one", rendu: "two", moodu: "three", nalugu: "four", aidu: "five", aaru: "six", edu: "seven",
  enimidi: "eight", tommidi: "nine", padi: "ten",
};
const DISH_NOUNS =
  "paneer|biryani|dosa|idli|vada|masala|chicken|egg|veg|noodles|rice|fried|manchurian|chole|bhature|puri|bhel|pav|bhaji|jamun|gulab|rasmalai|brownie|custard|chikki|khichdi|upma|thali|dabeli|kathi|roll|tikka|salad|soup|pizza|burger|curry|prawn|fish|crab|dal|makhani|butter|rogan|josh|kadai|chilli|hakka|schezwan|grilled|bowl|quinoa|sprouts|chaat|fruit|peanut|millet|jeera|lemon|medu|sambar|hyderabadi|mysore|chocolate|momos|sandwich|pasta|fries|shake|lassi|coffee|tea|dessert|sweet|snack|meal|food|khana|khaana|tiffin|lunch|dinner|breakfast|dish|dishes|item|items";

function applyQuantityRules(input: string): string {
  return input.replace(
    new RegExp(`\\b(ek|do|teen|char|chaar|paanch|panch|chhe|che|saat|aath|nau|das|dus|okati|rendu|moodu|nalugu|aidu|aaru|edu|enimidi|tommidi|padi)\\s+(?=(?:${DISH_NOUNS})\\b)`, "gi"),
    (_m, w: string) => `${QTY_WORDS[w.toLowerCase()]} `
  );
}

/** "two paneer biryani want" → "order two paneer biryani want" so quantity is parsed. */
function applyLeadingQuantity(input: string): string {
  return input.replace(
    /^(?:please\s+)?(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\s+(?=[a-z])/i,
    (_m, qty: string) => `order ${qty} `
  );
}

/* -------------------------------------------------------------------------- */
/* Verb / filler lexicon (applied last, longest phrase first)                 */
/* -------------------------------------------------------------------------- */

const VERB_PHRASES: Array<[string, string]> = [
  // add to cart
  ["cart me dalo", "add to cart"], ["cart mein dalo", "add to cart"], ["cart me add karo", "add to cart"],
  ["cart me add kar do", "add to cart"], ["cart me daalo", "add to cart"], ["cart lo veyandi", "add to cart"],
  ["cart lo add cheyandi", "add to cart"], ["cart lo pettandi", "add to cart"], ["cart lo veseyandi", "add to cart"],
  ["cart lo veyyi", "add to cart"], ["cart lo daalo", "add to cart"], ["cart lo add cheyi", "add to cart"],
  ["cart lo vesei", "add to cart"], ["cart lo veseyi", "add to cart"], ["cart lo pettu", "add to cart"],
  // add / order verbs
  ["add karo", "add"], ["add kar do", "add"], ["add kardo", "add"], ["add kar", "add"],
  ["add cheyandi", "add"], ["add cheyyandi", "add"], ["add cheyi", "add"], ["add chey", "add"], ["add pettu", "add"],
  ["order karo", "order"], ["order kar do", "order"], ["order kardo", "order"], ["order kar", "order"],
  ["order cheyandi", "order"], ["order cheyyandi", "order"], ["order cheyi", "order"], ["order chey", "order"],
  ["dalo", "add"], ["daalo", "add"], ["dal do", "add"], ["daal do", "add"], ["dal de", "add"], ["daal de", "add"],
  ["de do", "add"], ["de de", "add"], ["de dijiye", "add"],
  ["mangao", "order"], ["manga do", "order"], ["mangwa do", "order"], ["mangwao", "order"], ["mangalo", "order"],
  ["veyandi", "add"], ["veyyi", "add"], ["vayandi", "add"], ["veseyandi", "add"], ["veseyi", "add"],
  ["pettandi", "add"], ["pettu", "add"], ["vesuko", "add"], ["teesuko", "order"], ["konukkondi", "order"],
  ["konali", "want"], ["konu", "order"],
  ["kavali", "want"], ["kaavali", "want"], ["kavalee", "want"], ["chahiye", "want"], ["chahie", "want"],
  ["chaiye", "want"], ["chaahiye", "want"], ["chahiya", "want"],
  ["karna hai", "want"], ["karni hai", "want"], ["karna h", "want"], ["karna", "want"],
  ["lena hai", "want"], ["lana hai", "want"], ["le lo", "order"], ["lele", "order"],
  // remove verbs (leftovers)
  ["hatao", "remove"], ["hata do", "remove"], ["hataa do", "remove"], ["hata", "remove"],
  ["nikal do", "remove"], ["nikaal do", "remove"], ["nikalo", "remove"], ["nikaalo", "remove"],
  ["teeseyandi", "remove"], ["tiseyandi", "remove"], ["teeseyi", "remove"], ["tiseyi", "remove"],
  ["teeyandi", "remove"], ["teeyi", "remove"], ["remove karo", "remove"], ["remove kar do", "remove"],
  ["remove cheyandi", "remove"], ["remove cheyi", "remove"], ["remove cheyyandi", "remove"],
  ["delete karo", "remove"], ["delete cheyandi", "remove"],
  // show / list / track leftovers
  ["dikhao", "show"], ["dikha do", "show"], ["dikhaao", "show"], ["dikha de", "show"], ["batao", "show"],
  ["bata do", "show"], ["bata de", "show"], ["chupandi", "show"], ["chupinchu", "show"],
  ["chupinchandi", "show"], ["chupiyandi", "show"], ["cheppandi", "show"], ["cheppu", "show"],
  ["track karo", "track"], ["track cheyandi", "track"], ["track cheyi", "track"], ["status cheppandi", "status"],
  // checkout
  ["checkout cheyandi", "checkout"], ["checkout cheyi", "checkout"], ["checkout cheyyandi", "checkout"],
  ["checkout karo", "checkout"], ["checkout kar do", "checkout"], ["checkout kardo", "checkout"],
  ["order confirm karo", "confirm order"], ["order confirm kar do", "confirm order"], ["order confirm cheyandi", "confirm order"], ["order confirm cheyi", "confirm order"],
  ["order place karo", "place order"], ["order place kar do", "place order"], ["order place cheyandi", "place order"], ["order place cheyi", "place order"],
  ["order pettandi", "place order"], ["order chesi pettandi", "place order"],
  ["confirm karo", "confirm order"], ["confirm kar do", "confirm order"], ["confirm cheyandi", "confirm order"], ["confirm cheyi", "confirm order"],
  ["place karo", "place order"], ["place kar do", "place order"], ["place cheyandi", "place order"],
  ["cart men dalo", "add to cart"], ["cart men add karo", "add to cart"], ["cart men daalo", "add to cart"],
  ["pay cheyandi", "pay now"], ["pay karo", "pay now"], ["payment cheyandi", "pay now"], ["bill cheyandi", "checkout"],
  // proceed
  ["proceed karo", "i proceed"], ["proceed cheyandi", "i proceed"], ["proceed cheyi", "i proceed"],
  ["aage badho", "i proceed"], ["aage badh jao", "i proceed"], ["munduku cheyandi", "i proceed"],
  // generic verbs / fillers
  ["karo", "order"], ["kar do", "order"], ["kardo", "order"], ["cheyandi", "order"], ["cheyi", "order"],
  ["cheyyandi", "order"], ["chey", "order"],
  ["mujhe", "please"], ["mujhko", "please"], ["naaku", "please"], ["naku", "please"], ["kripya", "please"],
  ["krupa", "please"], ["bhai", "please"], ["yaar", "please"], ["bro", "please"],
  ["khana", "food"], ["khaana", "food"], ["tiffin", "food"], ["nashta", "breakfast"],
  // desserts / sweets
  ["kuch meetha", "dessert"], ["kuch mitha", "dessert"], ["meetha", "dessert"], ["mitha", "dessert"],
  ["gadd to cart", "add to cart"], ["ad to cart", "add to cart"],
];

/**
 * Convert any supported command (English / Hinglish / Telugu, native script or
 * romanised) into the English-like command text the agent already understands.
 */
export function understandMessage(raw: string, hint?: VoiceLanguage): MessageUnderstanding {
  const language = detectLanguage(raw, hint);
  const base = transliterateIndic(raw)
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  let canonical: string;
  const normalized = normalizeWords(base);
  const early = applyEarlyRules(normalized);
  if (early !== null) {
    canonical = early;
  } else {
    let t = applyStructuralRules(normalized);
    t = applySpiceRules(t);
    t = applyAllergenRules(t);
    t = applyPriceAndEtaRules(t);
    t = applyQuantityRules(t);
    t = replacePhrases(t, VERB_PHRASES);
    t = applyLeadingQuantity(t);
    t = t
      .replace(/\s+/g, " ")
      .replace(/^[\s,!.?]+|[\s,!.?]+$/g, "")
      .trim();
    canonical = t || base;
  }

  return { canonical, language, translated: canonical !== base };
}

/** Convenience helper: just the canonical English-like command text. */
export function canonicalizeCommand(raw: string, hint?: VoiceLanguage): string {
  return understandMessage(raw, hint).canonical;
}
