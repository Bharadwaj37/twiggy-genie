import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseUserIntent } from "../src/agent/genie.js";
import {
  canonicalizeCommand,
  detectLanguage,
  understandMessage,
  type VoiceLanguage,
} from "../src/agent/multilingual.js";

function intent(raw: string, hasCartItems = false) {
  return parseUserIntent(canonicalizeCommand(raw), hasCartItems);
}

describe("Multilingual voice & typed commands", () => {
  it("leaves English commands working exactly as before", () => {
    assert.equal(intent("show my cart").action, "show_cart");
    assert.equal(intent("checkout").action, "checkout");
    assert.equal(intent("track my order").action, "track_order");
    assert.equal(intent("list my orders").action, "list_orders");
    assert.equal(intent("list restaurants").action, "browse_restaurants");
    const add = intent("add paneer biryani to cart");
    assert.equal(add.query, "paneer biryani");
    assert.equal(add.wants_order, true);
    const constraints = intent("spicy veg under 300 in 30 min, no peanuts");
    assert.equal(constraints.max_price, 300);
    assert.equal(constraints.max_eta_minutes, 30);
    assert.equal(constraints.min_spice, 3);
    assert.equal(constraints.veg_only, true);
    assert.ok(constraints.exclude_allergens.includes("peanut"));
  });

  it("detects Hinglish, Telugu and English", () => {
    const detected: Array<[string, VoiceLanguage]> = [
      ["paneer biryani cart me dalo", "hinglish"],
      ["पनीर बिरयानी कार्ट में डालो", "hinglish"],
      ["పనీర్ బిర్యానీ కార్ట్‌లో వేయండి", "te"],
      ["paneer biryani cart lo veyandi", "te"],
      ["add paneer biryani to cart", "en"],
    ];
    for (const [text, expected] of detected) {
      assert.equal(detectLanguage(text), expected, text);
    }
  });

  it("understands romanised Hinglish cart, order and tracking commands", () => {
    const add = intent("paneer biryani cart me dalo");
    assert.equal(add.query, "paneer biryani");
    assert.equal(add.wants_order, true);

    const quantity = intent("mujhe do paneer biryani chahiye");
    assert.equal(quantity.query, "paneer biryani");
    assert.equal(quantity.quantity, 2);
    assert.equal(quantity.wants_order, true);

    assert.equal(intent("mera cart dikhao").action, "show_cart");
    assert.equal(intent("mera cart khali karo").action, "clear_cart");
    assert.equal(intent("checkout karo").action, "checkout");
    assert.equal(intent("order confirm kar do").action, "checkout");
    assert.equal(intent("mera order kahan hai").action, "track_order");
    assert.equal(intent("mere orders dikhao").action, "list_orders");
    assert.equal(intent("restaurants dikhao").action, "browse_restaurants");

    const remove = intent("paneer biryani cart se hatao", true);
    assert.equal(remove.action, "remove_from_cart");
    assert.match(remove.query ?? "", /paneer biryani/i);

    const removedByVerb = intent("masala dosa nikal do", true);
    assert.equal(removedByVerb.action, "remove_from_cart");
    assert.match(removedByVerb.query ?? "", /masala dosa/i);
  });

  it("understands romanised Hinglish search filters and small talk", () => {
    const constrained = intent("teen sau rupaye me teekha veg khana");
    assert.equal(constrained.max_price, 300);
    assert.equal(constrained.min_spice, 3);
    assert.equal(constrained.veg_only, true);

    const eta = intent("tees minute me masala dosa");
    assert.equal(eta.max_eta_minutes, 30);
    assert.equal(eta.query, "masala dosa");

    const allergy = intent("bina moongphali veg khana");
    assert.ok(allergy.exclude_allergens.includes("peanut"));
    assert.equal(allergy.veg_only, true);

    assert.equal(canonicalizeCommand("namaste"), "hello");
    assert.equal(canonicalizeCommand("kuch achha order karo"), "anything");
    assert.equal(canonicalizeCommand("bhai bhookh lagi hai"), "i'm hungry");
    assert.equal(canonicalizeCommand("mera naam aarav hai"), "my name is aarav");
    assert.equal(canonicalizeCommand("mera naam kya hai"), "what is my name");
    assert.equal(canonicalizeCommand("non veg diet karo"), "switch to non-veg");
    assert.equal(canonicalizeCommand("haan proceed karo"), "i proceed");
    assert.equal(canonicalizeCommand("paneer biryani kya hai"), "what is paneer biryani");
    assert.equal(
      canonicalizeCommand("paneer biryani gurinchi batao"),
      "tell me about paneer biryani"
    );
    assert.equal(intent("kuch bhi order karo").action, "clarify");
  });

  it("understands Devanagari Hinglish voice commands", () => {
    const add = intent("पनीर बिरयानी कार्ट में डालो");
    assert.equal(add.query, "paneer biryani");
    assert.equal(add.wants_order, true);

    const quantity = intent("मुझे दो पनीर बिरयानी चाहिए");
    assert.equal(quantity.query, "paneer biryani");
    assert.equal(quantity.quantity, 2);

    assert.equal(intent("मेरा कार्ट दिखाओ").action, "show_cart");
    assert.equal(intent("मेरा कार्ट खाली करो").action, "clear_cart");
    assert.equal(intent("चेकआउट करो").action, "checkout");
    assert.equal(intent("ऑर्डर कन्फर्म करो").action, "checkout");
    assert.equal(intent("मेरा ऑर्डर कहाँ है").action, "track_order");
    assert.equal(intent("मेरे ऑर्डर दिखाओ").action, "list_orders");
    assert.equal(intent("रेस्टोरेंट दिखाओ").action, "browse_restaurants");
    assert.equal(intent("नमस्ते").action, "clarify");
    assert.equal(canonicalizeCommand("प्रोसीड करो"), "i proceed");
    assert.equal(canonicalizeCommand("स्विच टू नॉन वेज"), "switch to non-veg");
    assert.equal(canonicalizeCommand("मेरा नाम आरव है"), "my name is arav");
    assert.equal(canonicalizeCommand("मेरा नाम क्या है"), "what is my name");
    assert.equal(canonicalizeCommand("सब हटाओ"), "clear my cart");

    const remove = intent("पनीर बिरयानी कार्ट से हटाओ", true);
    assert.equal(remove.action, "remove_from_cart");
    assert.match(remove.query ?? "", /paneer biryani/i);

    const constrained = intent("तीन सौ रुपये में तीखा वेज खाना");
    assert.equal(constrained.max_price, 300);
    assert.equal(constrained.min_spice, 3);
    assert.equal(constrained.veg_only, true);

    const eta = intent("तीस मिनट में मसाला डोसा");
    assert.equal(eta.max_eta_minutes, 30);
    assert.equal(eta.query, "masala dosa");

    const allergy = intent("बिना मूंगफली वेज खाना");
    assert.ok(allergy.exclude_allergens.includes("peanut"));
  });

  it("understands Telugu script voice commands", () => {
    const add = intent("పనీర్ బిర్యానీ కార్ట్‌లో వేయండి");
    assert.equal(add.query, "paneer biryani");
    assert.equal(add.wants_order, true);

    const quantity = intent("నాకు రెండు పనీర్ బిర్యానీ కావాలి");
    assert.equal(quantity.query, "paneer biryani");
    assert.equal(quantity.quantity, 2);
    assert.equal(quantity.wants_order, true);

    assert.equal(intent("నా కార్ట్ చూపించండి").action, "show_cart");
    assert.equal(intent("నా కార్ట్ ఖాళీ చేయండి").action, "clear_cart");
    assert.equal(intent("కార్ట్‌లో ఏమి ఉన్నాయి").action, "show_cart");
    assert.equal(intent("చెక్అవుట్ చేయండి").action, "checkout");
    assert.equal(intent("ఆర్డర్ కన్ఫర్మ్ చేయండి").action, "checkout");
    assert.equal(intent("నా ఆర్డర్ ఎక్కడ ఉంది").action, "track_order");
    assert.equal(intent("నా ఆర్డర్లు చూపించండి").action, "list_orders");
    assert.equal(intent("గత ఆర్డర్లు చూపించండి").action, "list_orders");
    assert.equal(intent("రెస్టారెంట్లు చూపించండి").action, "browse_restaurants");
    assert.equal(intent("నమస్కారం").action, "clarify");
    assert.equal(intent("నాకు ఆకలిగా ఉంది").action, "clarify");
    assert.equal(canonicalizeCommand("అవును ప్రొసీడ్ చేయండి"), "i proceed");
    assert.equal(canonicalizeCommand("నా పేరు ఆరవ్"), "my name is arav");
    assert.equal(canonicalizeCommand("నా పేరు ఏంటి"), "what is my name");
    assert.equal(canonicalizeCommand("డెలివరీ ఛార్జ్ ఎంత"), "delivery charge enta");
    assert.equal(canonicalizeCommand("బిర్యానీ అంటే ఏంటి"), "what is biryani");

    const order = intent("రెండు మసాలా దోస ఆర్డర్ చేయండి");
    assert.equal(order.query, "masala dosa");
    assert.equal(order.quantity, 2);
    assert.equal(order.wants_order, true);

    const remove = intent("పనీర్ బిర్యానీ కార్ట్ నుండి తీసేయండి", true);
    assert.equal(remove.action, "remove_from_cart");
    assert.match(remove.query ?? "", /biryani/i);

    const allergy = intent("వేరుశనగ లేకుండా వెజ్");
    assert.ok(allergy.exclude_allergens.includes("peanut"));
    assert.equal(allergy.veg_only, true);

    const eta = intent("ముప్పై నిమిషాల్లో మసాలా దోస");
    assert.equal(eta.max_eta_minutes, 30);
    assert.equal(eta.query, "masala dosa");
  });

  it("canonicalises follow-up, delivery, food-info and browse commands", () => {
    // Contextual cart edits (same phrases accepted after a dish card).
    assert.equal(canonicalizeCommand("make it do"), "make it two");
    assert.equal(canonicalizeCommand("do kar do"), "make it two");
    assert.equal(canonicalizeCommand("iski quantity teen karo"), "make it three");
    assert.equal(canonicalizeCommand("rendu cheyandi"), "make it two");
    assert.equal(canonicalizeCommand("రెండు చేయండి"), "make it two");
    assert.equal(canonicalizeCommand("ek aur add karo"), "add one more");
    assert.equal(canonicalizeCommand("repeat karo"), "repeat");
    assert.equal(canonicalizeCommand("wahi phir se"), "repeat");
    assert.equal(canonicalizeCommand("kuch khane ko do"), "anything");

    // Delivery-policy questions keep a delivery + policy keyword pair.
    for (const phrase of [
      "delivery kitne ka hai",
      "delivery charge kitna lagta hai",
      "delivery entha",
      "delivery ela untundi",
    ]) {
      const canonical = canonicalizeCommand(phrase);
      assert.match(canonical, /delivery/);
      assert.match(canonical, /cost|charge|how does/);
    }
    assert.match(canonicalizeCommand("doosre state me delivery"), /different state.*delivery|delivery.*different state/);

    // Food information phrasings.
    assert.equal(canonicalizeCommand("biryani me kya kya hota hai"), "ingredients of biryani");
    assert.equal(canonicalizeCommand("dosa healthy hai kya"), "is dosa healthy");

    // Tracking, history, restaurants and diet switching.
    assert.equal(intent("mera order kidhar hai").action, "track_order");
    assert.equal(intent("naa order status enti").action, "track_order");
    assert.equal(intent("pichhle order dikhao").action, "list_orders");
    assert.equal(intent("saare restaurant dikhao").action, "browse_restaurants");
    assert.equal(intent("restaurants list karo").action, "browse_restaurants");
    assert.equal(canonicalizeCommand("veg diet pe switch karo"), "switch to veg");

    // Dessert synonyms and tolerant spelling.
    assert.equal(intent("kuch meetha").cuisine, "Desserts");
    assert.equal(intent("paneer biryani gadd to cart").wants_order, true);
  });

  it("maps vague recommendations and help requests in all three languages", () => {
    assert.equal(canonicalizeCommand("kuch accha dikhao"), "anything");
    assert.equal(canonicalizeCommand("aaj kya accha hai"), "anything");
    assert.equal(canonicalizeCommand("kya recommend karoge"), "anything");
    assert.equal(canonicalizeCommand("kya batao kuch accha hai"), "anything");
    assert.equal(canonicalizeCommand("kya batao"), "anything");
    assert.equal(canonicalizeCommand("నాకు సహాయం కావాలి"), "help");
    assert.equal(canonicalizeCommand("sahayam kavali"), "help");
    assert.equal(canonicalizeCommand("kya help chahiye"), "help");
  });

  it("understands romanised Telugu voice commands", () => {
    const add = intent("paneer biryani cart lo veyandi");
    assert.equal(add.query, "paneer biryani");
    assert.equal(add.wants_order, true);

    assert.equal(intent("naa cart chupandi").action, "show_cart");
    assert.equal(intent("naa cart khali cheyandi").action, "clear_cart");
    assert.equal(intent("checkout cheyandi").action, "checkout");
    assert.equal(intent("naa order ekkada undi").action, "track_order");
    assert.equal(intent("naa orders chupandi").action, "list_orders");
    assert.equal(intent("restaurants chupandi").action, "browse_restaurants");

    const remove = intent("paneer biryani cart nunchi teeseyandi", true);
    assert.equal(remove.action, "remove_from_cart");
    assert.match(remove.query ?? "", /paneer biryani/i);

    assert.equal(
      understandMessage("paneer biryani cart lo veyandi").language,
      "te"
    );
    assert.equal(
      understandMessage("add paneer biryani", "hinglish").language,
      "hinglish"
    );
  });
});
