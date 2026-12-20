// Community (owner only) — content from the Kitchen SOP draft: the hero note,
// ground rules, Industry Pulse cards and member types. English + Hindi.

import type { LText } from "@nodedr-restaurant/types";

export const COMMUNITY_HERO: { title: LText; body: LText } = {
  title: {
    en: "Your Bugle. Your Ground Reality. Your People.",
    hi: "आपकी आवाज़। आपकी ज़मीनी हकीकत। आपके लोग।",
  },
  body: {
    en: "Running an independent kitchen is one of the most solitary jobs in food. You're making real-time calls on pricing, packaging, staffing and platforms — mostly alone, mostly without anyone who's actually been where you are right now. This space is built on one belief: the people quietly solving these problems, kitchen by kitchen, city by city, deserve a room where that knowledge doesn't disappear. Not influencers. Not consultants selling a course. Founders, chefs and operators who live this every single day.",
    hi: "स्वतंत्र किचन चलाना खाने के बिज़नेस में सबसे अकेले करने वाले कामों में से एक है। आप कीमत, पैकेजिंग, स्टाफ और प्लेटफॉर्म पर रियल-टाइम फैसले ज़्यादातर अकेले लेते हैं। यह जगह एक विश्वास पर बनी है: जो लोग किचन-दर-किचन चुपचाप इन समस्याओं को हल कर रहे हैं, उन्हें एक ऐसा कमरा चाहिए जहां यह जानकारी खो न जाए। इन्फ्लुएंसर नहीं, कोर्स बेचने वाले कंसल्टेंट नहीं — फाउंडर, शेफ और ऑपरेटर जो यह हर दिन जीते हैं।",
  },
};

export const COMMUNITY_RULES: LText[] = [
  {
    en: "What's shared here — pricing, numbers, mistakes — stays here. No screenshots, no reposting, no repeating outside this room.",
    hi: "यहां जो शेयर होता है — कीमतें, नंबर, गलतियां — यहीं रहता है। कोई स्क्रीनशॉट, रीपोस्ट या बाहर दोहराना नहीं।",
  },
  {
    en: "No pitching, no selling, no recruiting. Just real operators helping real operators.",
    hi: "कोई पिचिंग, बिक्री या भर्ती नहीं। बस असली ऑपरेटर असली ऑपरेटरों की मदद करते हैं।",
  },
  {
    en: "Every member is personally added by someone who knows them — that's what keeps this close-knit and secure.",
    hi: "हर सदस्य को कोई ऐसा व्यक्ति जोड़ता है जो उन्हें जानता है — इसी से यह छोटा और सुरक्षित रहता है।",
  },
];

export interface PulseCard {
  id: string;
  title: LText;
  body: LText;
  angle: LText;
}

export const INDUSTRY_PULSE: PulseCard[] = [
  {
    id: "pulse-commission",
    title: {
      en: "Platform Commission Pressure",
      hi: "प्लेटफॉर्म कमीशन का दबाव",
    },
    body: {
      en: "Aggregator commissions in the 25-30% range continue to squeeze margins across the industry — and most independent kitchens are negotiating this completely alone, with no real sense of what a fair rate even looks like.",
      hi: "एग्रीगेटर कमीशन लगभग 25-30% के आसपास मार्जिन पर दबाव बनाए हुए है — और ज़्यादातर इंडिपेंडेंट किचन इसे बिल्कुल अकेले नेगोशिएट कर रहे हैं, बिना यह जाने कि सही रेट असल में क्या होना चाहिए।",
    },
    angle: {
      en: "Real conversations about what others are actually paying — and how they push back — are worth more than any blog post on the subject.",
      hi: "दूसरे लोग असल में कितना कमीशन दे रहे हैं और कैसे बातचीत कर रहे हैं — यह जानकारी किसी भी ब्लॉग पोस्ट से ज़्यादा कीमती है।",
    },
  },
  {
    id: "pulse-ai",
    title: {
      en: "The AI & Automation Gap",
      hi: "AI और ऑटोमेशन का अंतर",
    },
    body: {
      en: "Large funded chains are moving fast on AI-based menu planning, automated prep and demand forecasting. Independent, founder-run kitchens risk falling behind — not because the tools don’t exist, but because no one is translating them into something a single-location kitchen can actually use.",
      hi: "बड़ी फंडेड चेन AI-बेस्ड मेन्यू प्लानिंग, ऑटोमेटेड प्रेप और डिमांड फोरकास्टिंग में तेज़ी से आगे बढ़ रही हैं। फाउंडर-रन इंडिपेंडेंट किचन पीछे छूटने का खतरा झेल रहे हैं — इसलिए नहीं कि टूल्स नहीं हैं, बल्कि इसलिए कि कोई उन्हें एक सिंगल-लोकेशन किचन के लिए इस्तेमाल करने लायक नहीं बना रहा।",
    },
    angle: {
      en: "Sharing what actually works at small scale — not enterprise case studies — is exactly the gap worth filling here.",
      hi: "एंटरप्राइज़ केस स्टडी नहीं, बल्कि छोटे स्तर पर असल में क्या काम करता है — यही जानकारी शेयर करना असली गैप भरता है।",
    },
  },
  {
    id: "pulse-trust",
    title: {
      en: "Trust Without a Storefront",
      hi: "बिना दुकान के भरोसा",
    },
    body: {
      en: "Without a dine-in space, every bit of customer trust has to be earned through photos, packaging, consistency and reviews alone — and one bad delivery experience can undo months of good ones.",
      hi: "बिना डाइन-इन जगह के, हर ग्राहक का भरोसा सिर्फ फोटो, पैकेजिंग, कंसिस्टेंसी और रिव्यू से कमाना पड़ता है — और एक खराब डिलीवरी एक्सपीरियंस महीनों की मेहनत मिटा सकता है।",
    },
    angle: {
      en: "The brands solving this well rarely write about it publicly — this is exactly the kind of insight worth trading in a closed room.",
      hi: "यह अच्छी तरह हल करने वाले ब्रांड शायद ही कभी इस बारे में पब्लिकली लिखते हैं — यही वह जानकारी है जो एक बंद कमरे में शेयर करने लायक है।",
    },
  },
  {
    id: "pulse-consistency",
    title: {
      en: "Consistency at Scale",
      hi: "बड़े स्तर पर एकरूपता",
    },
    body: {
      en: "The hardest problem in this business isn’t cooking well once — it’s cooking the exact same dish, the exact same way, every single time, across every shift and every staff member.",
      hi: "इस बिज़नेस की सबसे मुश्किल चीज़ एक बार अच्छा बनाना नहीं है — हर शिफ्ट और हर स्टाफ के साथ हर बार बिल्कुल वही डिश, वैसे ही बनाना है।",
    },
    angle: {
      en: "SOP systems, training shortcuts and portion-control tricks that actually hold up under pressure are worth more shared than kept private.",
      hi: "SOP सिस्टम, ट्रेनिंग के शॉर्टकट और पोर्शन-कंट्रोल की तरकीबें जो दबाव में भी टिकती हैं — इन्हें छुपाने से ज़्यादा शेयर करना फायदेमंद है।",
    },
  },
  {
    id: "pulse-staff",
    title: {
      en: "Staff Training & Retention",
      hi: "स्टाफ ट्रेनिंग और रिटेंशन",
    },
    body: {
      en: "Kitchen staff turnover quietly costs more than almost any other line item — in retraining time, inconsistent food, and the slow leak of institutional knowledge walking out the door.",
      hi: "किचन स्टाफ का बार-बार बदलना लगभग किसी भी और खर्च से ज़्यादा नुकसान करता है — दोबारा ट्रेनिंग का समय, असंगत खाना, और अनुभव का धीरे-धीरे चले जाना।",
    },
    angle: {
      en: "One of the least talked-about problems in the industry, and one of the most widely shared experiences — a rare combination worth a real conversation.",
      hi: "यह इंडस्ट्री की सबसे कम चर्चा होने वाली लेकिन सबसे ज़्यादा साझा समस्याओं में से एक है — इस पर असली बातचीत करने लायक है।",
    },
  },
  {
    id: "pulse-realestate",
    title: {
      en: "The Asset-Light Real Estate Shift",
      hi: "असेट-लाइट रियल एस्टेट बदलाव",
    },
    body: {
      en: "Micro-format kitchen pods — in apartment basements, mall food courts, office parks — are emerging as a faster, cheaper way to expand than a traditional second kitchen, and early movers are quietly figuring out the playbook.",
      hi: "अपार्टमेंट बेसमेंट, मॉल फूड कोर्ट, ऑफिस पार्क में माइक्रो-फॉर्मेट किचन पॉड्स — पारंपरिक दूसरी किचन से तेज़ और सस्ता विस्तार का तरीका बनते जा रहे हैं, और शुरुआती लोग चुपचाप इसका तरीका समझ रहे हैं।",
    },
    angle: {
      en: "Knowing which formats are actually working — not just which ones got funded — is intel that only comes from people who’ve tried it.",
      hi: "कौन सा फॉर्मेट असल में काम कर रहा है — सिर्फ किसे फंडिंग मिली नहीं — यह जानकारी सिर्फ उन्हीं से मिलती है जिन्होंने इसे आज़माया है।",
    },
  },
  {
    id: "pulse-regulatory",
    title: {
      en: "Regulatory & Licensing Friction",
      hi: "रेगुलेटरी और लाइसेंसिंग की अड़चनें",
    },
    body: {
      en: "FSSAI, shop licences, fire NOC and local municipal rules differ enough city to city that even experienced operators get caught out — and there’s rarely a reliable place to learn from someone who’s already been through it in your city.",
      hi: "FSSAI, शॉप लाइसेंस, फायर NOC और लोकल म्यूनिसिपल नियम शहर-दर-शहर इतने अलग हैं कि अनुभवी ऑपरेटर भी फंस जाते हैं — और आपके शहर में पहले से गुज़र चुके किसी व्यक्ति से सीखने की कोई एक भरोसेमंद जगह नहीं है।",
    },
    angle: {
      en: "This is exactly the kind of hyperlocal, hard-won knowledge that never makes it into an industry report.",
      hi: "यही वह हाइपरलोकल, मुश्किल से हासिल की गई जानकारी है जो कभी किसी इंडस्ट्री रिपोर्ट में नहीं आती।",
    },
  },
];

export const MEMBER_TYPE_LABEL: Record<string, LText> = {
  FOUNDER: {
    en: "Founder / Brand Owner",
    hi: "फाउंडर / ब्रांड ओनर",
  },
  CHEF: {
    en: "Chef / Culinary Expert",
    hi: "शेफ / कलिनरी एक्सपर्ट",
  },
  CONSULTANT: {
    en: "F&B Consultant",
    hi: "F&B कंसल्टेंट",
  },
  OPINION: {
    en: "Industry Opinion Leader",
    hi: "इंडस्ट्री ओपिनियन लीडर",
  },
  OTHER: {
    en: "Other",
    hi: "अन्य",
  },
};

/** This week's question: topics take turns, one per week of the year (as in the draft). */
export function featuredIndex(count: number, now = new Date()): number {
  if (count <= 0) return -1;
  const start = new Date(now.getFullYear(), 0, 1);
  const week = Math.floor(
    (now.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000),
  );
  return ((week % count) + count) % count;
}
