import { formatRupees } from "./money.ts";
import type { MenuItem } from "./api/guestApi";

/** Words of the guest page, in English and Hindi. Nothing here talks to the server. */
export type Lang = "en" | "hi";

const EN = {
  welcome: "Welcome", tableLabel: "Table", pickup: "Pickup order", search: "Search the menu", all: "All", popular: "Popular right now", add: "Add", added: "Added",
  customise: "Customise", chooseSize: "Choose a size", chooseExtras: "Add-ons", pickOne: "Pick one", pickUpTo: "Pick up to", required: "Required", note: "Note for the kitchen", notePh: "Less spicy, no onion...",
  addToBasket: "Add to basket", soldOut: "Not available now", askStaff: "Ask the staff for this one", viewBasket: "View basket", basket: "Your basket", emptyBasket: "Your basket is empty. Add something tasty.",
  sendOrder: "Send order to the kitchen", sendOrderWait: "Send order for approval", sending: "Sending...", orderSent: "Order sent", orderSentWait: "Sent. The staff will confirm it in a moment.",
  yourOrder: "Your order", status: "Status", bill: "Bill", total: "Total", subtotal: "Subtotal", tax: "Taxes", discount: "Discount", charges: "Service and rounding", youPay: "To pay", payAtCounter: "Pay at the counter or to the waiter.",
  callWaiter: "Call waiter", askBill: "Ask for the bill", water: "Water", other: "Something else", called: "Done. Someone will come to you.", withdraw: "Cancel call",
  coupon: "Have a coupon?", couponPh: "Enter code", apply: "Apply", applied: "Applied", remove: "Remove", couponOff: "This code does not work here.", couponSoon: "Add a little more to use it", couponGood: "saved",
  phone: "Phone number", phoneHelp: "So we can reach you about your order", name: "Your name", rememberMe: "Remember me for next time", offersOk: "Send me offers on WhatsApp", rememberHelp: "We save your name and number only if you tick this.",
  save: "Save", saved: "Saved", rate: "How was it?", rateThanks: "Thank you for telling us.", rateComment: "Anything to add? (optional)", rateSend: "Send rating", rateGoogle: "Share on Google",
  tagFood: "Food", tagService: "Service", tagAmbience: "Ambience", tagPrice: "Price", tagSpeed: "Speed", tagCleanliness: "Cleanliness",
  youSaved: "You saved", allOffers: "All offers", grpAll: "All", grpFestival: "Festival", grpBirthday: "Birthday", grpAnniversary: "Anniversary", grpMeals: "Meal deals", grpGeneral: "Other", dietAll: "All", dietVeg: "Veg", dietNonVeg: "Non-veg", dietEgg: "Egg", dietVegan: "Vegan", tabMenu: "Menu", tabOrders: "My orders", tabBill: "Bill", tabHelp: "Help",
  codeTitle: "Enter the table code", codeHelp: "Ask the staff for the 4 digit code", codeGo: "Continue", closedTitle: "Ordering is closed", scanAgain: "This visit has ended. Scan the QR code on your table again.",
  paused: "Ordering is paused for this table. You can still call a waiter.", off: "QR ordering is not available at this table.", retry: "Try again", loading: "Opening the menu...", noItems: "Nothing found.",
  waiting: "Waiting for the staff", cooking: "Being cooked", ready: "Ready", served: "Served", queued: "In the queue", minutes: "min", kitchenBusy: "Kitchen is busy, ready in about", kitchenNormal: "If you order now, ready in about",
  veg: "Veg", nonVeg: "Non-veg", egg: "Egg", people: "people at this table", you: "You", language: "Language", tableCovers: "How many are you?", cancel: "Cancel", close: "Close", back: "Back",
  needLocation: "Share your location so we know you are at the restaurant", shareLocation: "Share location", orderRejected: "The staff could not take this order", orderCancelled: "Cancelled", pickupReady: "Your order is ready. Please collect it.",
  by: "by", split: "Split the bill", splitWays: "People", eachPays: "Each pays", spice: "Spice", prep: "Prep time", allergens: "Allergens", clearBasket: "Clear my items", fromOthers: "From others at the table",
  item: "item", items: "items", orderAgain: "Order again", bestseller: "Bestseller", rest: "Other", emptyBill: "Nothing to bill yet. Your bill appears after your order is accepted.", noOrders: "You have not ordered yet.", pickupName: "Your name", pickupPhone: "Phone number (10 digits)", poweredBy: "Powered by", visitSite: "Website", follow: "Instagram",
  offersTitle: "Offers for you", tapSkip: "Tap to skip", upTo: "up to", minBill: "Min bill", offerOff: "off",
  qrReplacedTitle: "This QR code was replaced", qrReplacedText: "Please scan the new QR code on your table, or ask the staff.",
  qrGoneTitle: "This QR code is not in use", qrGoneText: "Please ask the staff for help.", seeMenu: "See the menu",
} as const;
export type TextKey = keyof typeof EN;

const HI: Record<TextKey, string> = {
  welcome: "स्वागत है", tableLabel: "टेबल", pickup: "पिकअप ऑर्डर", search: "मेन्यू में खोजें", all: "सब", popular: "अभी लोकप्रिय", add: "जोड़ें", added: "जुड़ गया",
  customise: "अपने हिसाब से", chooseSize: "साइज़ चुनें", chooseExtras: "एक्स्ट्रा", pickOne: "एक चुनें", pickUpTo: "ज़्यादा से ज़्यादा", required: "ज़रूरी", note: "किचन के लिए नोट", notePh: "कम तीखा, बिना प्याज़...",
  addToBasket: "टोकरी में डालें", soldOut: "अभी उपलब्ध नहीं", askStaff: "इसके लिए स्टाफ से पूछें", viewBasket: "टोकरी देखें", basket: "आपकी टोकरी", emptyBasket: "टोकरी खाली है। कुछ स्वादिष्ट जोड़ें।",
  sendOrder: "ऑर्डर किचन को भेजें", sendOrderWait: "ऑर्डर मंज़ूरी के लिए भेजें", sending: "भेज रहे हैं...", orderSent: "ऑर्डर भेज दिया", orderSentWait: "भेज दिया। स्टाफ अभी पक्का करेगा।",
  yourOrder: "आपका ऑर्डर", status: "स्थिति", bill: "बिल", total: "कुल", subtotal: "उप-योग", tax: "टैक्स", discount: "छूट", charges: "सर्विस और राउंडिंग", youPay: "देना है", payAtCounter: "काउंटर पर या वेटर को पेमेंट करें।",
  callWaiter: "वेटर बुलाएँ", askBill: "बिल माँगें", water: "पानी", other: "कुछ और", called: "हो गया। कोई आपके पास आएगा।", withdraw: "कॉल वापस लें",
  coupon: "कूपन है?", couponPh: "कोड डालें", apply: "लगाएँ", applied: "लग गया", remove: "हटाएँ", couponOff: "यह कोड यहाँ नहीं चलेगा।", couponSoon: "इस्तेमाल के लिए थोड़ा और जोड़ें", couponGood: "की बचत",
  phone: "फ़ोन नंबर", phoneHelp: "ताकि ऑर्डर के बारे में आपसे बात हो सके", name: "आपका नाम", rememberMe: "अगली बार के लिए मुझे याद रखें", offersOk: "मुझे WhatsApp पर ऑफ़र भेजें", rememberHelp: "आप टिक करेंगे तभी नाम और नंबर सेव होगा।",
  save: "सेव करें", saved: "सेव हो गया", rate: "कैसा लगा?", rateThanks: "बताने के लिए धन्यवाद।", rateComment: "कुछ और कहना है? (वैकल्पिक)", rateSend: "रेटिंग भेजें", rateGoogle: "Google पर शेयर करें",
  tagFood: "खाना", tagService: "सर्विस", tagAmbience: "माहौल", tagPrice: "दाम", tagSpeed: "रफ़्तार", tagCleanliness: "सफ़ाई",
  youSaved: "आपकी बचत", allOffers: "सारे ऑफ़र", grpAll: "सब", grpFestival: "त्योहार", grpBirthday: "जन्मदिन", grpAnniversary: "सालगिरह", grpMeals: "मील डील", grpGeneral: "अन्य", dietAll: "सब", dietVeg: "वेज", dietNonVeg: "नॉन-वेज", dietEgg: "अंडा", dietVegan: "वीगन", tabMenu: "मेन्यू", tabOrders: "मेरे ऑर्डर", tabBill: "बिल", tabHelp: "मदद",
  codeTitle: "टेबल कोड डालें", codeHelp: "स्टाफ से 4 अंकों का कोड पूछें", codeGo: "आगे बढ़ें", closedTitle: "ऑर्डर बंद है", scanAgain: "यह विज़िट खत्म हो गई। टेबल का QR फिर से स्कैन करें।",
  paused: "इस टेबल पर ऑर्डर अभी रुके हैं। आप वेटर को बुला सकते हैं।", off: "इस टेबल पर QR ऑर्डर उपलब्ध नहीं है।", retry: "फिर कोशिश करें", loading: "मेन्यू खुल रहा है...", noItems: "कुछ नहीं मिला।",
  waiting: "स्टाफ का इंतज़ार", cooking: "बन रहा है", ready: "तैयार", served: "परोस दिया", queued: "कतार में", minutes: "मिनट", kitchenBusy: "किचन में भीड़ है। लगभग", kitchenNormal: "लगभग",
  veg: "शाकाहारी", nonVeg: "मांसाहारी", egg: "अंडा", people: "लोग इस टेबल पर", you: "आप", language: "भाषा", tableCovers: "आप कितने लोग हैं?", cancel: "रद्द करें", close: "बंद करें", back: "वापस",
  needLocation: "लोकेशन शेयर करें ताकि पता चले आप रेस्टोरेंट में हैं", shareLocation: "लोकेशन शेयर करें", orderRejected: "स्टाफ यह ऑर्डर नहीं ले सका", orderCancelled: "रद्द", pickupReady: "आपका ऑर्डर तैयार है। कृपया ले जाएँ।",
  by: "द्वारा", split: "बिल बाँटें", splitWays: "लोग", eachPays: "हर एक देगा", spice: "तीखापन", prep: "बनने में समय", allergens: "एलर्जी", clearBasket: "मेरी चीज़ें हटाएँ", fromOthers: "टेबल पर बाकी लोगों से",
  item: "आइटम", items: "आइटम", orderAgain: "फिर से ऑर्डर करें", bestseller: "बेस्टसेलर", rest: "अन्य", emptyBill: "अभी बिल में कुछ नहीं। ऑर्डर मंज़ूर होने पर बिल दिखेगा।", noOrders: "आपने अभी ऑर्डर नहीं किया।", pickupName: "आपका नाम", pickupPhone: "फ़ोन नंबर (10 अंक)", poweredBy: "द्वारा संचालित", visitSite: "वेबसाइट", follow: "इंस्टाग्राम",
  offersTitle: "आपके लिए ऑफ़र", tapSkip: "छोड़ने के लिए टैप करें", upTo: "अधिकतम", minBill: "न्यूनतम बिल", offerOff: "छूट",
  qrReplacedTitle: "यह QR कोड बदल दिया गया है", qrReplacedText: "कृपया अपनी टेबल का नया QR कोड स्कैन करें, या स्टाफ से पूछें।",
  qrGoneTitle: "यह QR कोड अब चालू नहीं है", qrGoneText: "कृपया स्टाफ से मदद लें।", seeMenu: "मेन्यू देखें",
};

export const TEXT: Record<Lang, Record<TextKey, string>> = { en: EN, hi: HI };
export const tr = (lang: Lang) => (k: TextKey): string => TEXT[lang][k];

export const rs = (paise: number | null | undefined): string => formatRupees(paise);
export const itemName = (i: { name: string; name_local: string | null }, lang: Lang) => (lang === "hi" && i.name_local ? i.name_local : i.name);
export const itemDesc = (i: Pick<MenuItem, "description" | "description_local">, lang: Lang) => (lang === "hi" && i.description_local ? i.description_local : i.description);
export const fromPrice = (i: MenuItem): number | null => {
  if (i.variants.length) { const p = i.variants.map((v) => v.price_paise ?? i.price_paise ?? 0); return Math.min(...p); }
  return i.price_paise;
};

const STORE = "fv_guest_";
/** The guest's access token is kept per QR code, so a second table or visit never reuses the wrong one. */
export const guestStore = {
  get(qr: string): string | null { try { return localStorage.getItem(STORE + qr.slice(-24)); } catch { return null; } },
  set(qr: string, token: string) { try { localStorage.setItem(STORE + qr.slice(-24), token); } catch { /* private mode: the visit still works until the page is closed */ } },
  del(qr: string) { try { localStorage.removeItem(STORE + qr.slice(-24)); } catch { /* nothing to remove */ } },
  lang(): Lang | null { try { const v = localStorage.getItem("fv_guest_lang"); return v === "hi" || v === "en" ? v : null; } catch { return null; } },
  setLang(l: Lang) { try { localStorage.setItem("fv_guest_lang", l); } catch { /* ignore */ } },
};
