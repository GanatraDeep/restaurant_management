// Generated from the Kitchen SOP draft (Cleaning, Storage, Hygiene, Jain protocol,
// delivery standard, Zomato/Swiggy, vehicle chart, party list, food/EOD checklists,
// AMC list). English + Hindi. Edit freely: owners copy these and change them.
/* eslint-disable */
import type { z } from 'zod';
import type { checklistTemplateSchema, complianceSchema, kitchenGuideSchema, playbookSchema, sopCategorySchema } from '@nodedr-restaurant/types';

export const STARTER_CATEGORIES: (z.input<typeof sopCategorySchema> & { key: string })[] = [
  {
    "key": "sizzlers",
    "name": {
      "en": "Sizzlers",
      "hi": "सिज़लर"
    },
    "code": "SIZ",
    "color": "maroon",
    "sortOrder": 0
  },
  {
    "key": "salads",
    "name": {
      "en": "Salads",
      "hi": "सलाद"
    },
    "code": "SAL",
    "color": "teal",
    "sortOrder": 1
  },
  {
    "key": "appetisers",
    "name": {
      "en": "Appetisers",
      "hi": "एपेटाइज़र"
    },
    "code": "APP",
    "color": "lavender",
    "sortOrder": 2
  },
  {
    "key": "bowl-meals",
    "name": {
      "en": "One Pot Bowl Meals",
      "hi": "वन पॉट बाउल मील्स"
    },
    "code": "BWL",
    "color": "sage",
    "sortOrder": 3
  },
  {
    "key": "wraps",
    "name": {
      "en": "Wraps",
      "hi": "रैप्स"
    },
    "code": "WRP",
    "color": "peach",
    "sortOrder": 4
  },
  {
    "key": "sandwiches",
    "name": {
      "en": "Sandwiches",
      "hi": "सैंडविच"
    },
    "code": "SND",
    "color": "gold",
    "sortOrder": 5
  },
  {
    "key": "meal-boxes",
    "name": {
      "en": "Meal Boxes",
      "hi": "मील बॉक्स"
    },
    "code": "BOX",
    "color": "maroon",
    "sortOrder": 6
  },
  {
    "key": "sushis",
    "name": {
      "en": "Sushis",
      "hi": "सुशी"
    },
    "code": "SUS",
    "color": "teal",
    "sortOrder": 7
  },
  {
    "key": "dips-chips",
    "name": {
      "en": "Dips & Chips",
      "hi": "डिप्स और चिप्स"
    },
    "code": "D&C",
    "color": "lavender",
    "sortOrder": 8
  },
  {
    "key": "beverages",
    "name": {
      "en": "Beverages",
      "hi": "पेय पदार्थ"
    },
    "code": "BEV",
    "color": "sage",
    "sortOrder": 9
  },
  {
    "key": "sauces",
    "name": {
      "en": "Sauces",
      "hi": "सॉस"
    },
    "code": "SCE",
    "color": "peach",
    "sortOrder": 10
  }
];

export const STARTER_GUIDES: (z.input<typeof kitchenGuideSchema> & { key: string })[] = [
  {
    "key": "clean-greens",
    "section": "CLEANING",
    "kind": "STEPS",
    "title": {
      "en": "Leafy Greens & Herbs",
      "hi": "पत्तेदार सब्जियां और हर्ब्स"
    },
    "color": "mint",
    "points": [
      {
        "en": "Pick through and discard any wilted, yellowed or damaged leaves.",
        "hi": "मुरझाई, पीली या खराब पत्तियों को छांटकर हटा दें।"
      },
      {
        "en": "First rinse: submerge in a large basin of plain water, swirl and lift out (do not drain water over the leaves — grit stays at the bottom).",
        "hi": "पहली धुलाई: एक बड़े बर्तन में सादे पानी में डुबोएं, हिलाएं और ऊपर से उठाकर निकालें (पत्तियों के ऊपर से पानी न बहाएं, मिट्टी नीचे बैठ जाती है)।"
      },
      {
        "en": "Second rinse: fresh water with a food-safe vegetable wash/sanitiser as per the label dose, soak 5 minutes.",
        "hi": "दूसरी धुलाई: लेबल पर बताई गई मात्रा अनुसार फूड-सेफ वेजिटेबल वॉश/सैनिटाइज़र मिले ताज़े पानी में 5 मिनट भिगोएं।"
      },
      {
        "en": "Final rinse under running water, then spin or air-dry in a colander before storage or use.",
        "hi": "बहते पानी में अंतिम धुलाई करें, फिर स्टोर करने या उपयोग से पहले छलनी में सुखाएं।"
      },
      {
        "en": "Store dry — wet leaves in a sealed box spoil faster and encourage mould.",
        "hi": "सूखाकर ही स्टोर करें, गीली पत्तियां सील बॉक्स में जल्दी खराब होती हैं और फफूंद का खतरा रहता है।"
      }
    ],
    "sortOrder": 0
  },
  {
    "key": "clean-roots",
    "section": "CLEANING",
    "kind": "STEPS",
    "title": {
      "en": "Root & Hard Vegetables",
      "hi": "जड़ और सख्त सब्जियां"
    },
    "color": "clay",
    "points": [
      {
        "en": "Scrub under running water using a dedicated vegetable brush to remove soil.",
        "hi": "मिट्टी हटाने के लिए बहते पानी में एक अलग वेजिटेबल ब्रश से रगड़ें।"
      },
      {
        "en": "Peel where applicable directly over a bin, not over the wash sink.",
        "hi": "छिलका उतारते समय कचरे के डिब्बे के ऊपर करें, वॉश सिंक के ऊपर नहीं।"
      },
      {
        "en": "Rinse once more after peeling/cutting to remove any residual soil or peel dust.",
        "hi": "छीलने/काटने के बाद बची मिट्टी हटाने के लिए एक बार फिर धो लें।"
      }
    ],
    "sortOrder": 1
  },
  {
    "key": "clean-cutprep",
    "section": "CLEANING",
    "kind": "STEPS",
    "title": {
      "en": "Cut Vegetables / Pre-Prep",
      "hi": "कटी हुई सब्जियां / प्री-प्रेप"
    },
    "color": "ice",
    "points": [
      {
        "en": "Use a colour-coded board and knife dedicated to vegetables only.",
        "hi": "केवल सब्जियों के लिए तय रंग-कोडेड बोर्ड और चाकू का ही उपयोग करें।"
      },
      {
        "en": "Cut vegetables should move from wash station to cutting station to chilled storage within 30 minutes — do not leave cut veg at room temperature.",
        "hi": "कटी सब्जी को धुलाई स्टेशन से कटिंग स्टेशन होते हुए 30 मिनट के अंदर चिल्ड स्टोरेज में रखें, कटी सब्जी कमरे के तापमान पर न छोड़ें।"
      },
      {
        "en": "Sanitise the board and knife between different vegetable types if strong-smelling (e.g. onion, garlic) items were just cut.",
        "hi": "तेज़ गंध वाली सब्जी (जैसे प्याज़, लहसुन) काटने के बाद बोर्ड और चाकू को दूसरी सब्जी काटने से पहले सैनिटाइज़ करें।"
      }
    ],
    "sortOrder": 2
  },
  {
    "key": "clean-fruit",
    "section": "CLEANING",
    "kind": "STEPS",
    "title": {
      "en": "Fruits (garnish / salad use)",
      "hi": "फल (गार्निश / सलाद उपयोग)"
    },
    "color": "coral",
    "points": [
      {
        "en": "Wash under running water even if the skin will not be eaten.",
        "hi": "छिलका न खाना हो तब भी बहते पानी में धोएं।"
      },
      {
        "en": "For fruit that will be cut and served raw (salads, garnish), do a sanitiser soak same as leafy greens.",
        "hi": "कच्चा काटकर परोसे जाने वाले फल के लिए पत्तेदार सब्जियों जैसा सैनिटाइज़र सोक करें।"
      },
      {
        "en": "Pat dry before cutting to avoid diluting dressings or sauces.",
        "hi": "काटने से पहले अच्छी तरह सुखा लें ताकि ड्रेसिंग या सॉस पतला न हो।"
      }
    ],
    "sortOrder": 3
  },
  {
    "key": "clean-station",
    "section": "CLEANING",
    "kind": "STEPS",
    "title": {
      "en": "Wash Station Setup",
      "hi": "वॉश स्टेशन सेटअप"
    },
    "color": "plum",
    "points": [
      {
        "en": "Keep raw vegetable washing physically separate from the cooking line to avoid cross-contamination.",
        "hi": "क्रॉस-कॉन्टैमिनेशन से बचने के लिए कच्ची सब्जी धुलाई को कुकिंग लाइन से अलग रखें।"
      },
      {
        "en": "Change wash-basin water between batches — do not top up dirty water.",
        "hi": "हर बैच के बाद वॉश-बेसिन का पानी बदलें, गंदे पानी में और पानी न मिलाएं।"
      },
      {
        "en": "Wipe down and sanitise the basin and drying racks at the end of each shift.",
        "hi": "हर शिफ्ट खत्म होने पर बेसिन और ड्रायिंग रैक को पोंछकर सैनिटाइज़ करें।"
      }
    ],
    "sortOrder": 4
  },
  {
    "key": "storage-fridge",
    "section": "STORAGE",
    "kind": "TABLE",
    "title": {
      "en": "Refrigerator Items",
      "hi": "रेफ्रिजरेटर आइटम्स"
    },
    "color": "ice",
    "target": {
      "en": "Target 1–4°C",
      "hi": "लक्ष्य तापमान 1–4°C"
    },
    "rows": [
      {
        "item": {
          "en": "Cut leafy greens & herbs",
          "hi": "कटी पत्तेदार सब्जियां और हर्ब्स"
        },
        "notes": {
          "en": "Sealed box, lined with dry paper, use within 24 hrs",
          "hi": "सील बॉक्स में सूखे पेपर के साथ रखें, 24 घंटे में उपयोग करें"
        }
      },
      {
        "item": {
          "en": "Cut vegetables (prepped)",
          "hi": "कटी हुई सब्जियां (प्रेप्ड)"
        },
        "notes": {
          "en": "Labelled box with prep date/time, FIFO — use oldest first",
          "hi": "प्रेप की तारीख/समय का लेबल लगाएं, FIFO — पुरानी चीज़ पहले उपयोग करें"
        }
      },
      {
        "item": {
          "en": "Sauces & dressings (opened)",
          "hi": "सॉस और ड्रेसिंग (खुली हुई)"
        },
        "notes": {
          "en": "Airtight container, label opened-on date",
          "hi": "एयरटाइट कंटेनर में रखें, खोलने की तारीख लिखें"
        }
      },
      {
        "item": {
          "en": "Dairy & paneer",
          "hi": "डेयरी और पनीर"
        },
        "notes": {
          "en": "Original sealed container where possible, top shelf",
          "hi": "जहां संभव हो असली सील पैक में रखें, टॉप शेल्फ पर"
        }
      },
      {
        "item": {
          "en": "Cooked components (par-cooked)",
          "hi": "अधपके तैयार हिस्से"
        },
        "notes": {
          "en": "Cool to room temp within 1 hr before refrigerating, cover tightly",
          "hi": "फ्रिज में रखने से पहले 1 घंटे में कमरे के तापमान तक ठंडा करें, कसकर ढकें"
        }
      }
    ],
    "sortOrder": 0
  },
  {
    "key": "storage-freezer",
    "section": "STORAGE",
    "kind": "TABLE",
    "title": {
      "en": "Deep Freezer Items",
      "hi": "डीप फ्रीज़र आइटम्स"
    },
    "color": "lavender",
    "target": {
      "en": "Target -18°C or below",
      "hi": "लक्ष्य तापमान -18°C या उससे कम"
    },
    "rows": [
      {
        "item": {
          "en": "Frozen ready-to-cook stock",
          "hi": "फ्रोज़न रेडी-टू-कुक स्टॉक"
        },
        "notes": {
          "en": "Keep in original sealed bag/box, label batch date",
          "hi": "असली सील बैग/बॉक्स में रखें, बैच की तारीख लिखें"
        }
      },
      {
        "item": {
          "en": "Bulk sauces / gravies (longer hold)",
          "hi": "बल्क सॉस/ग्रेवी (लंबे समय के लिए)"
        },
        "notes": {
          "en": "Portion into daily-use bags before freezing, flat-stack to save space",
          "hi": "फ्रीज़ करने से पहले रोज़ इस्तेमाल लायक हिस्सों में बांटें, जगह बचाने के लिए फ्लैट रखें"
        }
      },
      {
        "item": {
          "en": "Bread / buns (if frozen)",
          "hi": "ब्रेड/बन्स (फ्रोज़न हों तो)"
        },
        "notes": {
          "en": "Airtight bag, thaw only the quantity needed per shift",
          "hi": "एयरटाइट बैग में रखें, हर शिफ्ट में जितनी ज़रूरत हो उतनी ही निकालें"
        }
      },
      {
        "item": {
          "en": "Sushi rice add-ons / specialty imports",
          "hi": "सुशी राइस ऐड-ऑन / स्पेशल इम्पोर्ट आइटम"
        },
        "notes": {
          "en": "As per supplier instructions, keep FIFO labelling strict",
          "hi": "सप्लायर के निर्देशों अनुसार रखें, FIFO लेबलिंग सख्ती से करें"
        }
      }
    ],
    "sortOrder": 1
  },
  {
    "key": "hyg-oil-log",
    "section": "HYGIENE",
    "title": {
      "en": "Oil Change Log",
      "hi": "तेल बदलने का रिकॉर्ड"
    },
    "color": "deepgold",
    "featured": true,
    "sortOrder": 0,
    "frequency": {
      "en": "Check regularly — as and when the oil colour changes",
      "hi": "नियमित जांच करें — जब भी तेल का रंग बदले"
    },
    "kind": "LOG",
    "logKind": "OIL"
  },
  {
    "key": "hyg-jain-protocol",
    "section": "HYGIENE",
    "title": {
      "en": "Jain Protocol & Hygiene",
      "hi": "जैन प्रोटोकॉल और हाइजीन"
    },
    "color": "veg",
    "featured": false,
    "sortOrder": 1,
    "frequency": {
      "en": "Check daily & monitor ongoing",
      "hi": "रोज़ जांच करें और लगातार निगरानी रखें"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "No onion, garlic, or root/underground vegetables (potato, carrot, beetroot, ginger) — use approved substitutes only.",
        "hi": "प्याज़, लहसुन या जड़ वाली सब्ज़ियां (आलू, गाजर, चुकंदर, अदरक) बिल्कुल न डालें, सिर्फ स्वीकृत विकल्प इस्तेमाल करें।"
      },
      {
        "en": "Use separate, clearly marked boards, knives, and containers for Jain prep to avoid cross-contact.",
        "hi": "जैन प्रेप के लिए अलग, साफ चिह्नित बोर्ड, चाकू और डिब्बे इस्तेमाल करें ताकि मिलावट न हो।"
      },
      {
        "en": "Double-check ready-made bases (hummus, sauces, pastes) for hidden onion/garlic before using in a Jain order.",
        "hi": "जैन ऑर्डर में इस्तेमाल करने से पहले तैयार बेस (हम्मस, सॉस, पेस्ट) में छुपे प्याज़/लहसुन की दोबारा जांच करें।"
      },
      {
        "en": "Hing (asafoetida) may be used as an onion-garlic flavour substitute where appropriate.",
        "hi": "जहां उचित हो वहां प्याज़-लहसुन के स्वाद के विकल्प के तौर पर हींग का उपयोग किया जा सकता है।"
      },
      {
        "en": "Confirm the order is tagged Jain before starting, and plate/pack it separately to avoid mix-ups at pass.",
        "hi": "शुरू करने से पहले पक्का करें कि ऑर्डर जैन टैग है, और पास पर गड़बड़ी से बचने के लिए इसे अलग प्लेट/पैक करें।"
      }
    ],
    "groups": [
      {
        "name": {
          "en": "Jain Storage & Segregation — Fridge & Deep Freezer",
          "hi": "जैन स्टोरेज और सेग्रीगेशन — फ्रिज और डीप फ्रीज़र"
        },
        "items": [
          {
            "en": "Keep a dedicated, clearly labelled shelf or bin for Jain ingredients and prepped Jain components — never share a shelf with onion, garlic, or root vegetables.",
            "hi": "जैन सामग्री और तैयार जैन कॉम्पोनेंट्स के लिए एक तय, साफ लेबल वाला शेल्फ या डिब्बा रखें — प्याज़, लहसुन या जड़ वाली सब्ज़ियों के साथ कभी शेयर न करें।"
          },
          {
            "en": "Store Jain-prepped items in sealed, labelled containers marked \"JAIN\" in bold, both in the fridge and the deep freezer.",
            "hi": "जैन-प्रेप्ड चीज़ों को सील, लेबल किए डिब्बों में रखें जिन पर बड़े अक्षरों में \"JAIN\" लिखा हो — फ्रिज और डीप फ्रीज़र दोनों में।"
          },
          {
            "en": "Position the Jain shelf above any shelf storing onion, garlic, or root vegetables — never below, to avoid drips or contact.",
            "hi": "जैन शेल्फ को प्याज़, लहसुन या जड़ वाली सब्ज़ी वाले शेल्फ के ऊपर रखें — कभी नीचे नहीं, ताकि टपकने या छूने से बचाव हो।"
          },
          {
            "en": "Never place a Jain container directly touching a non-Jain container — leave a visible gap or use a tray/divider.",
            "hi": "जैन डिब्बे को कभी सीधे नॉन-जैन डिब्बे से सटाकर न रखें — बीच में जगह छोड़ें या ट्रे/डिवाइडर इस्तेमाल करें।"
          },
          {
            "en": "Use separate scoops, spoons, and serving tools for Jain items — don’t dip a shared spoon into a Jain container.",
            "hi": "जैन आइटम के लिए अलग स्कूप, चम्मच और सर्विंग टूल इस्तेमाल करें — शेयर किया चम्मच जैन डिब्बे में न डुबोएं।"
          },
          {
            "en": "Rotate Jain stock using the same FIFO rule as everything else — label every container with its prep date.",
            "hi": "बाकी सामान की तरह ही जैन स्टॉक पर भी FIFO नियम लागू करें — हर डिब्बे पर प्रेप की तारीख लिखें।"
          }
        ]
      },
      {
        "name": {
          "en": "Jain Preparation — No Cross-Contamination",
          "hi": "जैन प्रेपरेशन — कोई मिलावट नहीं"
        },
        "items": [
          {
            "en": "Use dedicated boards, knives, and containers marked \"JAIN ONLY\" — never the same board used for onion/garlic/root veg, even after washing.",
            "hi": "\"जैन ओनली\" लिखे अलग बोर्ड, चाकू और डिब्बे इस्तेमाल करें — प्याज़/लहसुन/जड़ वाली सब्ज़ी वाला बोर्ड धोने के बाद भी कभी इस्तेमाल न करें।"
          },
          {
            "en": "Wash hands and change gloves before starting any Jain prep, especially right after handling onion, garlic, or root vegetables.",
            "hi": "कोई भी जैन प्रेप शुरू करने से पहले हाथ धोएं और ग्लव्स बदलें, खासकर प्याज़/लहसुन/जड़ वाली सब्ज़ी छूने के तुरंत बाद।"
          },
          {
            "en": "Double-check every ready-made base (sauce, paste, hummus, gravy) for hidden onion/garlic before using it in a Jain dish — when in doubt, don’t use it.",
            "hi": "जैन डिश में इस्तेमाल करने से पहले हर तैयार बेस (सॉस, पेस्ट, हम्मस, ग्रेवी) में छुपे प्याज़/लहसुन की दोबारा जांच करें — शक हो तो इस्तेमाल न करें।"
          },
          {
            "en": "Prep Jain orders on a clean, wiped-down section of the counter, ideally at the start of a session before onion/garlic work begins.",
            "hi": "जैन ऑर्डर को काउंटर के साफ, पोंछे हुए हिस्से पर प्रेप करें, अगर हो सके तो प्याज़/लहसुन का काम शुरू होने से पहले सेशन की शुरुआत में।"
          },
          {
            "en": "Keep hing (asafoetida) and other Jain-approved flavour substitutes in their own labelled container, not mixed with regular spice blends.",
            "hi": "हींग और बाकी जैन-स्वीकृत फ्लेवर विकल्प अपने अलग लेबल वाले डिब्बे में रखें, आम मसाला मिक्स के साथ नहीं।"
          },
          {
            "en": "Plate and pack Jain dishes separately, and confirm the \"JAIN\" tag on the order/ticket before starting so there’s no mix-up at pass.",
            "hi": "जैन डिश को अलग प्लेट/पैक करें, और शुरू करने से पहले ऑर्डर/टिकट पर \"JAIN\" टैग कन्फर्म करें ताकि पास पर गड़बड़ी न हो।"
          }
        ]
      }
    ]
  },
  {
    "key": "hyg-veg",
    "section": "HYGIENE",
    "title": {
      "en": "Vegetables Hygiene",
      "hi": "सब्ज़ी हाइजीन"
    },
    "color": "sage",
    "featured": false,
    "sortOrder": 2,
    "frequency": {
      "en": "Compulsory check — Daily",
      "hi": "रोज़ जांच अनिवार्य"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "Wash and sanitise all produce before cutting; never skip the sanitiser soak for anything served raw.",
        "hi": "काटने से पहले सभी सब्ज़ियों को धोएं और सैनिटाइज़ करें; कच्चा परोसी जाने वाली चीज़ के लिए सैनिटाइज़र सोक कभी न छोड़ें।"
      },
      {
        "en": "Use colour-coded boards/knives for vegetables vs. other ingredients to avoid cross-contact.",
        "hi": "सब्ज़ियों और बाकी सामग्री के लिए अलग रंग-कोडेड बोर्ड/चाकू इस्तेमाल करें ताकि मिलावट न हो।"
      },
      {
        "en": "Discard any produce showing mould, sliminess, or off smell — don’t try to salvage the \"good\" part.",
        "hi": "फफूंद, चिपचिपापन या खराब गंध वाली सब्ज़ी को पूरी तरह फेंक दें, \"अच्छा हिस्सा\" बचाने की कोशिश न करें।"
      },
      {
        "en": "Keep prep-to-chill time under 30 minutes for anything cut in advance.",
        "hi": "पहले से काटी गई किसी भी चीज़ को 30 मिनट के अंदर चिल्ड स्टोरेज में रखें।"
      }
    ]
  },
  {
    "key": "hyg-packaged",
    "section": "HYGIENE",
    "title": {
      "en": "Packaged Goods Hygiene",
      "hi": "पैकेज्ड गुड्स हाइजीन"
    },
    "color": "gold",
    "featured": false,
    "sortOrder": 3,
    "frequency": {
      "en": "Check weekly — every Wed/Thu",
      "hi": "साप्ताहिक जांच — हर बुधवार/गुरुवार"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "Check expiry and \"best before\" dates at the time of receiving, not just before use.",
        "hi": "सामान आने पर ही एक्सपायरी और \"बेस्ट बिफोर\" तारीख चेक करें, इस्तेमाल के समय नहीं।"
      },
      {
        "en": "Follow FIFO/FEFO — first in first out, first expiry first out — for every packaged item.",
        "hi": "हर पैक्ड आइटम पर FIFO/FEFO नियम अपनाएं — पहले आया पहले इस्तेमाल; जो पहले एक्सपायर हो वो पहले इस्तेमाल।"
      },
      {
        "en": "Once opened, reseal properly, label with the open-date, and move to an airtight container if the original pack isn’t resealable.",
        "hi": "खोलने के बाद अच्छी तरह बंद करें, खोलने की तारीख लिखें, और अगर पैक दोबारा बंद न हो सके तो एयरटाइट डिब्बे में डालें।"
      },
      {
        "en": "Store off the floor, away from direct sunlight and pipes/drains.",
        "hi": "सामान फर्श से ऊपर रखें, सीधी धूप और पाइप/नाली से दूर।"
      }
    ]
  },
  {
    "key": "hyg-fridge",
    "section": "HYGIENE",
    "title": {
      "en": "Refrigerator Hygiene",
      "hi": "रेफ्रिजरेटर हाइजीन"
    },
    "color": "peach",
    "featured": false,
    "sortOrder": 4,
    "frequency": {
      "en": "Check Daily — end of day",
      "hi": "रोज़ जांच — दिन के अंत में"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "Maintain and log temperature (target 1–4°C) at the start of every shift.",
        "hi": "हर शिफ्ट की शुरुआत में तापमान (लक्ष्य 1–4°C) चेक करें और लिखें।"
      },
      {
        "en": "Raw items stored below cooked/ready-to-eat items, never above.",
        "hi": "कच्चा सामान हमेशा पके/खाने के लिए तैयार सामान के नीचे रखें, ऊपर कभी नहीं।"
      },
      {
        "en": "Wipe shelves and door seals weekly; discard anything past its use-by date immediately.",
        "hi": "शेल्फ और डोर सील हफ्ते में एक बार साफ करें; एक्सपायर हो चुकी चीज़ तुरंत हटाएं।"
      },
      {
        "en": "Don’t overload — air needs to circulate for even cooling.",
        "hi": "ज़्यादा न भरें, ठंडक ठीक से पहुंचने के लिए हवा का आना-जाना ज़रूरी है।"
      }
    ]
  },
  {
    "key": "hyg-freezer",
    "section": "HYGIENE",
    "title": {
      "en": "Deep Freezer Hygiene",
      "hi": "डीप फ्रीज़र हाइजीन"
    },
    "color": "lavender",
    "featured": false,
    "sortOrder": 5,
    "frequency": {
      "en": "Check alternate days",
      "hi": "एक दिन छोड़कर जांच करें"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "Maintain -18°C or below; log temperature each shift.",
        "hi": "-18°C या उससे कम तापमान बनाए रखें; हर शिफ्ट में तापमान लिखें।"
      },
      {
        "en": "Label every item with batch/freeze date — oldest stock used first.",
        "hi": "हर आइटम पर बैच/फ्रीज़ करने की तारीख लिखें, पुराना स्टॉक पहले इस्तेमाल करें।"
      },
      {
        "en": "Never refreeze anything once fully thawed.",
        "hi": "पूरी तरह पिघल चुकी चीज़ को दोबारा फ्रीज़ न करें।"
      },
      {
        "en": "Defrost and deep-clean on a fixed schedule (e.g. monthly), and record it.",
        "hi": "तय समय पर (जैसे महीने में एक बार) डीफ्रॉस्ट और गहरी सफाई करें, और उसे रिकॉर्ड करें।"
      }
    ]
  },
  {
    "key": "hyg-toilet",
    "section": "HYGIENE",
    "title": {
      "en": "Toilet & Bathroom Hygiene",
      "hi": "टॉयलेट और बाथरूम हाइजीन"
    },
    "color": "teal",
    "featured": false,
    "sortOrder": 6,
    "frequency": {
      "en": "Check daily — morning by 10 AM",
      "hi": "रोज़ जांच — सुबह 10 बजे तक"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "Staff toilets kept separate from food prep and storage areas wherever possible.",
        "hi": "स्टाफ टॉयलेट को जहां तक संभव हो फूड प्रेप और स्टोरेज एरिया से अलग रखें।"
      },
      {
        "en": "Soap, running water, and disposable towels always stocked at handwash points.",
        "hi": "हाथ धोने की जगह पर साबुन, बहता पानी और डिस्पोज़ेबल टॉवल हमेशा उपलब्ध रखें।"
      },
      {
        "en": "Clean and disinfect on a fixed schedule through the day, with a visible cleaning log.",
        "hi": "दिनभर तय समय पर साफ और डिसइंफेक्ट करें, और सफाई लॉग दिखने की जगह पर रखें।"
      },
      {
        "en": "No food, packaging, or kitchen equipment stored in or passed through the toilet area.",
        "hi": "टॉयलेट एरिया में या उसके रास्ते से कोई खाना, पैकेजिंग या किचन का सामान न रखें, न ले जाएं।"
      }
    ]
  },
  {
    "key": "hyg-uniform",
    "section": "HYGIENE",
    "title": {
      "en": "Uniform & Dress Code",
      "hi": "यूनिफॉर्म और ड्रेस कोड"
    },
    "color": "sky",
    "featured": false,
    "sortOrder": 7,
    "frequency": {
      "en": "Check daily — before duty begins",
      "hi": "रोज़ जांच — ड्यूटी शुरू होने से पहले"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "Clean uniform, apron, and head cover for every shift; hair fully covered.",
        "hi": "हर शिफ्ट के लिए साफ यूनिफॉर्म, एप्रन और हेड कवर; बाल पूरी तरह ढके हों।"
      },
      {
        "en": "Nails trimmed short and clean; no loose jewellery, watches, or nail polish while on the line.",
        "hi": "नाखून छोटे और साफ रखें; लाइन पर काम करते समय ढीले गहने, घड़ी या नेल पॉलिश न पहनें।"
      },
      {
        "en": "Wash hands on entry, after breaks, after using the phone, and after touching raw ingredients or waste.",
        "hi": "एंट्री पर, ब्रेक के बाद, फोन इस्तेमाल करने के बाद, और कच्ची सामग्री या कचरे को छूने के बाद हाथ धोएं।"
      },
      {
        "en": "Anyone unwell (fever, vomiting, loose motion, open wound) should not handle food — report to the owner/manager first.",
        "hi": "बुखार, उल्टी, दस्त या खुले घाव जैसी हालत में खाना न छुएं, पहले ओनर/मैनेजर को बताएं।"
      }
    ]
  },
  {
    "key": "hyg-drywet",
    "section": "HYGIENE",
    "title": {
      "en": "Dry & Wet Goods Storage",
      "hi": "ड्राई और वेट गुड्स स्टोरेज"
    },
    "color": "sage",
    "featured": false,
    "sortOrder": 8,
    "frequency": {
      "en": "Check daily — end of day",
      "hi": "रोज़ जांच — दिन के अंत में"
    },
    "kind": "POINTS",
    "points": [
      {
        "en": "Dry storage kept cool, dry, and pest-free — sacks and containers off the floor on pallets/racks.",
        "hi": "ड्राई स्टोरेज ठंडी, सूखी और कीड़े-मकोड़ों से मुक्त जगह पर रखें, बोरी और डिब्बे फर्श से ऊपर पैलेट/रैक पर रखें।"
      },
      {
        "en": "Wet/perishable goods moved to chilled storage immediately on receiving — don’t let them sit at room temperature.",
        "hi": "गीला/जल्दी खराब होने वाला सामान आते ही चिल्ड स्टोरेज में रखें, कमरे के तापमान पर न छोड़ें।"
      },
      {
        "en": "Keep a fixed pest-control and cleaning schedule for all storage areas, and keep the records on file.",
        "hi": "सभी स्टोरेज एरिया के लिए तय पेस्ट-कंट्रोल और सफाई शेड्यूल रखें, और उसका रिकॉर्ड फाइल में रखें।"
      },
      {
        "en": "Chemicals/cleaning agents stored separately from all food items, clearly labelled.",
        "hi": "केमिकल/सफाई का सामान सभी खाने की चीज़ों से अलग, साफ लेबल के साथ रखें।"
      }
    ]
  },
  {
    "key": "party-list",
    "section": "PARTY",
    "kind": "CHECKLIST",
    "title": {
      "en": "Party / event list",
      "hi": "पार्टी / इवेंट लिस्ट"
    },
    "color": "plum",
    "groups": [
      {
        "name": {
          "en": "Equipment",
          "hi": "उपकरण"
        },
        "items": [
          {
            "en": "GN Pans (Small)",
            "hi": "GN पैन (छोटे)"
          },
          {
            "en": "GN Pans (Big) — for heating the sauce",
            "hi": "GN पैन (बड़े) — सॉस गरम करने के लिए"
          },
          {
            "en": "Pakkad (Tongs)",
            "hi": "पकड़ (चिमटा)"
          },
          {
            "en": "Riser Stand",
            "hi": "राइज़र स्टैंड"
          },
          {
            "en": "Smoke Machine",
            "hi": "स्मोक मशीन"
          },
          {
            "en": "Wooden Sizzler Trays",
            "hi": "लकड़ी की सिज़लर ट्रे"
          },
          {
            "en": "Iron Sizzler Plates",
            "hi": "आयरन सिज़लर प्लेट"
          },
          {
            "en": "Small Round Iron Sizzler Plates",
            "hi": "छोटी गोल आयरन सिज़लर प्लेट"
          },
          {
            "en": "Gift-a-Meal Luxury Box (with bag)",
            "hi": "गिफ्ट-अ-मील लक्ज़री बॉक्स (बैग सहित)"
          },
          {
            "en": "Induction",
            "hi": "इंडक्शन"
          },
          {
            "en": "Electric Extension Board",
            "hi": "इलेक्ट्रिक एक्सटेंशन बोर्ड"
          },
          {
            "en": "Pink Plastic Tool Box",
            "hi": "गुलाबी प्लास्टिक टूल बॉक्स"
          },
          {
            "en": "Wooden Heating Serving Box",
            "hi": "लकड़ी का हीटिंग सर्विंग बॉक्स"
          },
          {
            "en": "Candle Dibbi — for slow heating",
            "hi": "कैंडल डिब्बी — धीमी आंच के लिए"
          },
          {
            "en": "Cast-iron sizzler plates (as per covers)",
            "hi": "कास्ट-आयरन सिज़लर प्लेट (कवर्स अनुसार)"
          },
          {
            "en": "Wooden underlay boards",
            "hi": "लकड़ी के अंडरले बोर्ड"
          },
          {
            "en": "Heat-resistant trivets / table mats",
            "hi": "हीट-रेसिस्टेंट ट्रिवेट / टेबल मैट"
          },
          {
            "en": "Insulated hot boxes for transport",
            "hi": "ट्रांसपोर्ट के लिए इंसुलेटेड हॉट बॉक्स"
          },
          {
            "en": "Chafing dishes & fuel (buffet/gravy)",
            "hi": "चेफिंग डिश और फ्यूल"
          },
          {
            "en": "Serving spoons, tongs & ladles",
            "hi": "सर्विंग स्पून, चिमटा और कड़छी"
          },
          {
            "en": "Extension cord / spare gas cylinder",
            "hi": "एक्सटेंशन कॉर्ड / स्पेयर गैस सिलेंडर"
          },
          {
            "en": "Coolers / ice boxes for beverages",
            "hi": "बेवरेज के लिए कूलर / आइस बॉक्स"
          },
          {
            "en": "Spare cast-iron plates (backup)",
            "hi": "स्पेयर कास्ट-आयरन प्लेट (बैकअप)"
          }
        ]
      },
      {
        "name": {
          "en": "Accompaniments & Condiments",
          "hi": "साथ ले जाने का सामान"
        },
        "items": [
          {
            "en": "Melted Butter Bottle",
            "hi": "पिघला मक्खन बोतल"
          },
          {
            "en": "Dips & sauces as per menu",
            "hi": "मेन्यू अनुसार डिप्स और सॉस"
          },
          {
            "en": "Bread / pita / lavash (if on menu)",
            "hi": "ब्रेड / पिटा / लवाश (अगर मेन्यू में हो)"
          },
          {
            "en": "Butter/ghee for the table-side sizzle pour",
            "hi": "सिज़ल पोर के लिए मक्खन/घी"
          },
          {
            "en": "Salt & pepper shakers",
            "hi": "नमक और काली मिर्च शेकर"
          },
          {
            "en": "Lemon wedges / garnish extras",
            "hi": "नींबू के टुकड़े / गार्निश एक्स्ट्रा"
          }
        ]
      },
      {
        "name": {
          "en": "Serving Items",
          "hi": "सर्विंग आइटम"
        },
        "items": [
          {
            "en": "Spoons for Sauces",
            "hi": "सॉस के लिए चम्मच"
          },
          {
            "en": "Spoons for Rice",
            "hi": "चावल के लिए चम्मच"
          },
          {
            "en": "Small Rice Vatti",
            "hi": "छोटी राइस वाटी"
          },
          {
            "en": "Steel Pourers for Sauce",
            "hi": "सॉस के लिए स्टील पौरर"
          },
          {
            "en": "Cloth Napkins",
            "hi": "कपड़े के नैपकिन"
          },
          {
            "en": "Steel Tissue Box",
            "hi": "स्टील टिशू बॉक्स"
          },
          {
            "en": "Cloth Chaddar (Table Cloth)",
            "hi": "कपड़े की चादर (टेबल क्लॉथ)"
          },
          {
            "en": "Scan Code Posters",
            "hi": "स्कैन कोड पोस्टर"
          },
          {
            "en": "Lollipop Stands",
            "hi": "लॉलीपॉप स्टैंड"
          },
          {
            "en": "Serving Wooden Trays (Square)",
            "hi": "सर्विंग लकड़ी ट्रे (चौकोर)"
          },
          {
            "en": "Cloth Napkins",
            "hi": "कपड़े के नैपकिन"
          },
          {
            "en": "Steel Tissue Stand",
            "hi": "स्टील टिशू स्टैंड"
          },
          {
            "en": "Name Tags Mini Stands",
            "hi": "नेम टैग मिनी स्टैंड"
          },
          {
            "en": "Side / quarter plates",
            "hi": "साइड / क्वार्टर प्लेट"
          },
          {
            "en": "Cutlery sets (knife, fork, spoon)",
            "hi": "कटलरी सेट (चाकू, कांटा, चम्मच)"
          },
          {
            "en": "Water glasses / glassware",
            "hi": "पानी के गिलास / ग्लासवेयर"
          },
          {
            "en": "Napkins / paper table mats",
            "hi": "नैपकिन / पेपर टेबल मैट"
          },
          {
            "en": "Table cloths / runners",
            "hi": "टेबल क्लॉथ / रनर"
          },
          {
            "en": "Serving trays",
            "hi": "सर्विंग ट्रे"
          },
          {
            "en": "Branding standee / menu cards",
            "hi": "ब्रांडिंग स्टैंडी / मेन्यू कार्ड"
          }
        ]
      },
      {
        "name": {
          "en": "Safety & Backup",
          "hi": "सेफ्टी और बैकअप"
        },
        "items": [
          {
            "en": "Big Garbage Bags",
            "hi": "बड़े कचरा बैग"
          },
          {
            "en": "Washing Brush / Scotch-Brite",
            "hi": "वॉशिंग ब्रश / स्कॉच-ब्राइट"
          },
          {
            "en": "Soap / Liquid Soap",
            "hi": "साबुन / लिक्विड सोप"
          },
          {
            "en": "Wire Brush (Taar Brush)",
            "hi": "तार ब्रश"
          },
          {
            "en": "Cleaning Cloth",
            "hi": "सफाई का कपड़ा"
          },
          {
            "en": "Black Apron",
            "hi": "काला एप्रन"
          },
          {
            "en": "T-Shirt",
            "hi": "टी-शर्ट"
          },
          {
            "en": "Aprons",
            "hi": "एप्रन"
          },
          {
            "en": "Caps",
            "hi": "कैप"
          },
          {
            "en": "Hand Gloves (Black)",
            "hi": "हैंड ग्लव्स (काले)"
          },
          {
            "en": "Hairnet Caps (Black)",
            "hi": "हेयरनेट कैप (काली)"
          },
          {
            "en": "Cap",
            "hi": "कैप"
          },
          {
            "en": "Heat-mitts / cloth for handling hot plates",
            "hi": "हॉट प्लेट के लिए हीट-मिट्स/कपड़ा"
          },
          {
            "en": "First-aid kit",
            "hi": "फर्स्ट-एड किट"
          },
          {
            "en": "Small fire extinguisher / fire blanket",
            "hi": "छोटा फायर एक्सटिंग्विशर / फायर ब्लैंकेट"
          },
          {
            "en": "Disposable gloves & aprons",
            "hi": "डिस्पोज़ेबल ग्लव्स और एप्रन"
          },
          {
            "en": "Waste bags / bin liners",
            "hi": "कचरा बैग / बिन लाइनर"
          }
        ]
      },
      {
        "name": {
          "en": "Before You Leave — Confirm",
          "hi": "निकलने से पहले जांच लें"
        },
        "items": [
          {
            "en": "Guest count & dietary breakdown (Veg/Vegan/GF/Jain) confirmed",
            "hi": "गेस्ट काउंट और डाइट ब्रेकडाउन कन्फर्म"
          },
          {
            "en": "Venue contact person & phone number noted",
            "hi": "वेन्यू कॉन्टैक्ट और फोन नंबर नोट"
          },
          {
            "en": "Reporting & service timing confirmed",
            "hi": "रिपोर्टिंग और सर्विस टाइमिंग कन्फर्म"
          },
          {
            "en": "Uniform, ID & hygiene check done for all staff attending",
            "hi": "यूनिफॉर्म, ID और हाइजीन चेक"
          },
          {
            "en": "Owner’s/captain’s emergency contact number saved",
            "hi": "ओनर/कैप्टन का इमरजेंसी नंबर सेव"
          }
        ]
      }
    ],
    "doList": [
      {
        "en": "Reach the venue at least 1 hour before service start for setup.",
        "hi": "सर्विस शुरू होने से कम से कम 1 घंटे पहले वेन्यू पहुंचें और सेटअप करें।"
      },
      {
        "en": "Confirm guest count and dietary breakdown (Veg/Vegan/GF/Jain) with the captain before starting.",
        "hi": "शुरू करने से पहले कैप्टन के साथ गेस्ट काउंट और डाइट ब्रेकडाउन कन्फर्म करें।"
      },
      {
        "en": "Test the sizzler plate’s heat and check for excess smoke before serving indoors.",
        "hi": "अंदर सर्व करने से पहले सिज़लर प्लेट की गर्मी और धुएं की जांच करें।"
      },
      {
        "en": "Announce \"hot plate, coming through\" when moving between tables.",
        "hi": "टेबल के बीच से निकलते समय \"हॉट प्लेट, रास्ता दें\" बोलें।"
      },
      {
        "en": "Keep spare plates and cutlery ready near the service station.",
        "hi": "सर्विस स्टेशन के पास स्पेयर प्लेट और कटलरी तैयार रखें।"
      },
      {
        "en": "Clear used plates promptly and keep the service area tidy.",
        "hi": "इस्तेमाल की गई प्लेट तुरंत हटाएं और सर्विस एरिया साफ रखें।"
      },
      {
        "en": "Report any breakage, spillage, or incident to the captain/owner immediately.",
        "hi": "किसी भी टूट-फूट, गिरने या घटना की जानकारी तुरंत कैप्टन/ओनर को दें।"
      }
    ],
    "dontList": [
      {
        "en": "Don’t carry hot plates without the heat-mitt/cloth provided.",
        "hi": "दिए गए हीट-मिट/कपड़े के बिना गरम प्लेट न उठाएं।"
      },
      {
        "en": "Don’t pour hot gravy close to a guest’s face or clothing — pour at a safe, controlled angle.",
        "hi": "गरम ग्रेवी गेस्ट के चेहरे या कपड़ों के पास न डालें, सुरक्षित एंगल से डालें।"
      },
      {
        "en": "Don’t leave hot plates unattended near walking paths or children.",
        "hi": "गरम प्लेट को रास्ते या बच्चों के पास बिना ध्यान दिए न छोड़ें।"
      },
      {
        "en": "Don’t stack hot cast-iron plates directly on top of each other.",
        "hi": "गरम कास्ट-आयरन प्लेट को सीधे एक के ऊपर एक न रखें।"
      },
      {
        "en": "Don’t run or rush while carrying hot plates or glassware.",
        "hi": "गरम प्लेट या ग्लासवेयर लेकर दौड़ें या जल्दबाज़ी न करें।"
      },
      {
        "en": "Don’t discuss pricing or billing issues with guests — refer them to the captain/owner.",
        "hi": "गेस्ट से बिलिंग की बात न करें, कैप्टन/ओनर के पास भेजें।"
      },
      {
        "en": "Don’t leave the venue without a full equipment count-back.",
        "hi": "पूरा इक्विपमेंट काउंट किए बिना वेन्यू न छोड़ें।"
      }
    ],
    "sortOrder": 0
  }
];

export const STARTER_PLAYBOOKS_V2: z.input<typeof playbookSchema>[] = [
  {
    "channel": "HOUSE",
    "title": {
      "en": "Delivery standard — every channel",
      "hi": "डिलीवरी स्टैंडर्ड — हर चैनल"
    },
    "sections": [
      {
        "heading": {
          "en": "Order Handoff & Verification",
          "hi": "ऑर्डर हैंडओवर और सत्यापन"
        },
        "items": [
          {
            "en": "Verify the order number and items against the ticket before handing to any delivery partner — Zomato, Swiggy, in-house, or walk-in pickup.",
            "hi": "किसी भी डिलीवरी पार्टनर को देने से पहले — ज़ोमैटो, स्विगी, इन-हाउस या वॉक-इन पिकअप — ऑर्डर नंबर और आइटम टिकट से मिलाएं।"
          },
          {
            "en": "Confirm the delivery partner’s order match at handoff — check the order number on their app matches your ticket.",
            "hi": "हैंडओवर पर डिलीवरी पार्टनर का ऑर्डर मैच कन्फर्म करें — उनके ऐप का ऑर्डर नंबर आपके टिकट से मिलाएं।"
          },
          {
            "en": "Never hand over an order without a final visual check of the sealed packaging.",
            "hi": "सील पैकेजिंग की आखिरी नज़र से जांच किए बिना कभी ऑर्डर न सौंपें।"
          },
          {
            "en": "For self-delivery or pickup orders, confirm the customer’s name and order number before releasing food.",
            "hi": "सेल्फ-डिलीवरी या पिकअप ऑर्डर के लिए, खाना देने से पहले ग्राहक का नाम और ऑर्डर नंबर कन्फर्म करें।"
          }
        ]
      },
      {
        "heading": {
          "en": "Packaging Standard — All Platforms",
          "hi": "पैकेजिंग स्टैंडर्ड — सभी प्लेटफॉर्म"
        },
        "items": [
          {
            "en": "Every order leaves the kitchen leak-proof, spill-proof and tamper-sealed — regardless of which platform it’s for.",
            "hi": "हर ऑर्डर किचन से लीक-प्रूफ, स्पिल-प्रूफ और टैम्पर-सील होकर जाता है — चाहे किसी भी प्लेटफॉर्म के लिए हो।"
          },
          {
            "en": "Gravies, sauces, and dressings packed separately from the base wherever the dish allows it.",
            "hi": "जहां डिश अनुमति दे, ग्रेवी, सॉस और ड्रेसिंग बेस से अलग पैक करें।"
          },
          {
            "en": "Every box labelled with the dish name and Jain marking where applicable.",
            "hi": "हर बॉक्स पर डिश का नाम और लागू हो तो जैन मार्किंग लिखें।"
          },
          {
            "en": "Use branded packaging/stickers where available for brand consistency across all delivery channels.",
            "hi": "सभी डिलीवरी चैनलों में ब्रांड एकरूपता के लिए जहां उपलब्ध हो -ब्रांडेड पैकेजिंग/स्टिकर इस्तेमाल करें।"
          }
        ]
      },
      {
        "heading": {
          "en": "Temperature & Timing",
          "hi": "तापमान और समय"
        },
        "items": [
          {
            "en": "Hot dishes packed and handed over hot — don’t let a completed order sit at the pass for more than a few minutes before dispatch.",
            "hi": "गरम डिश गरम ही पैक और हैंडओवर करें — तैयार ऑर्डर को डिस्पैच से पहले पास पर कुछ मिनट से ज़्यादा न रखें।"
          },
          {
            "en": "Cold items (salads, dips) kept chilled until the last possible moment before packing.",
            "hi": "ठंडी चीज़ें (सलाद, डिप्स) पैक करने से ठीक पहले तक चिल्ड रखें।"
          },
          {
            "en": "Match your plating/packing timing to the actual rider arrival, not a guess — check the platform app or coordinate directly for in-house delivery.",
            "hi": "प्लेटिंग/पैकिंग का समय राइडर के असली आने के समय से मिलाएं, अंदाज़े से नहीं — प्लेटफॉर्म ऐप देखें या इन-हाउस डिलीवरी के लिए सीधे कोऑर्डिनेट करें।"
          }
        ]
      },
      {
        "heading": {
          "en": "Sizzler-Specific Delivery Rules",
          "hi": "सिज़लर डिलीवरी नियम"
        },
        "items": [
          {
            "en": "Cast-iron sizzler plates never leave the kitchen — sizzler dishes are repacked into delivery-safe containers per that dish’s own packing note.",
            "hi": "कास्ट-आयरन सिज़लर प्लेट कभी किचन से बाहर नहीं जाती — सिज़लर डिश को उस डिश के पैकिंग नोट अनुसार डिलीवरी-सेफ कंटेनर में दोबारा पैक करें।"
          },
          {
            "en": "Gravy poured/packed separately, base separately, to prevent sogginess in transit.",
            "hi": "रास्ते में गीलापन रोकने के लिए ग्रेवी अलग और बेस अलग पैक करें।"
          },
          {
            "en": "Always double-check sizzler orders have the correct component split before sealing — these are the most common delivery complaints if rushed.",
            "hi": "सील करने से पहले हमेशा दोबारा जांचें कि सिज़लर ऑर्डर सही तरीके से अलग-अलग पैक है — जल्दबाज़ी में यही सबसे आम डिलीवरी शिकायत बनती है।"
          }
        ]
      },
      {
        "heading": {
          "en": "Documentation & Order Accuracy",
          "hi": "दस्तावेज़ और ऑर्डर सटीकता"
        },
        "items": [
          {
            "en": "Cross-check the printed/digital ticket against the packed items one final time before sealing the bag.",
            "hi": "बैग सील करने से पहले प्रिंटेड/डिजिटल टिकट को पैक किए सामान से आखिरी बार मिलाकर जांचें।"
          },
          {
            "en": "Any special instructions on the order (extra spicy, no onion, allergy notes) get a visible marker on the outside of the packaging.",
            "hi": "ऑर्डर पर कोई खास निर्देश (एक्स्ट्रा स्पाइसी, बिना प्याज़, एलर्जी नोट) पैकेजिंग के बाहर साफ दिखने वाला मार्क लगाएं।"
          },
          {
            "en": "Keep the order slip inside the bag as a receipt/reference for the customer.",
            "hi": "ऑर्डर स्लिप ग्राहक के रेफरेंस के लिए बैग के अंदर रखें।"
          }
        ]
      },
      {
        "heading": {
          "en": "Customer-Facing Professionalism",
          "hi": "ग्राहक व्यवहार"
        },
        "items": [
          {
            "en": "Delivery bags kept clean, presentable and free of spills from previous orders.",
            "hi": "डिलीवरी बैग साफ, अच्छे दिखने वाले और पिछले ऑर्डर के दाग-धब्बों से मुक्त रखें।"
          },
          {
            "en": "Any direct customer interaction (in-house delivery, pickup) is polite, calm, and represents the brand — no rushing or curtness even during rush hour.",
            "hi": "ग्राहक से सीधी बातचीत (इन-हाउस डिलीवरी, पिकअप) विनम्र, शांत और ब्रांड के अनुरूप हो — रश आवर में भी जल्दबाज़ी या रूखापन नहीं।"
          },
          {
            "en": "If a customer raises an issue at handoff, note it down and inform the owner/captain immediately rather than resolving on the spot.",
            "hi": "अगर ग्राहक हैंडओवर पर कोई समस्या बताए, तो उसे नोट करें और तुरंत ओनर/कैप्टन को बताएं, खुद वहीं हल करने की कोशिश न करें।"
          }
        ]
      }
    ],
    "vehicles": [
      {
        "name": {
          "en": "Hero Maestro",
          "hi": "हीरो मेस्ट्रो"
        },
        "tier": "BEST",
        "capacity": {
          "en": "Perfect fit — 4 & 5 boxes",
          "hi": "सही फिट — 4 और 5 बॉक्स"
        }
      },
      {
        "name": {
          "en": "Activa",
          "hi": "एक्टिवा"
        },
        "tier": "BEST",
        "capacity": {
          "en": "4 & 5 boxes",
          "hi": "4 और 5 बॉक्स"
        }
      },
      {
        "name": {
          "en": "Suzuki Avenis 125",
          "hi": "सुज़ुकी एवेनिस 125"
        },
        "tier": "BEST",
        "capacity": {
          "en": "4 boxes",
          "hi": "4 बॉक्स"
        }
      },
      {
        "name": {
          "en": "Suzuki Burgman",
          "hi": "सुज़ुकी बर्गमैन"
        },
        "tier": "BEST",
        "capacity": {
          "en": "4 boxes",
          "hi": "4 बॉक्स"
        }
      },
      {
        "name": {
          "en": "TVS Jupiter",
          "hi": "TVS जुपिटर"
        },
        "tier": "BEST",
        "capacity": {
          "en": "4 boxes",
          "hi": "4 बॉक्स"
        }
      },
      {
        "name": {
          "en": "Suzuki Access 125",
          "hi": "सुज़ुकी एक्सेस 125"
        },
        "tier": "BEST",
        "capacity": {
          "en": "4 boxes",
          "hi": "4 बॉक्स"
        }
      },
      {
        "name": {
          "en": "Honda Dio 125",
          "hi": "होंडा डियो 125"
        },
        "tier": "LIMITED",
        "capacity": {
          "en": "Big bag does not fit — max 2 boxes only",
          "hi": "बड़ा बैग फिट नहीं होता — सिर्फ अधिकतम 2 बॉक्स"
        }
      },
      {
        "name": {
          "en": "Yamaha Ray ZR 125",
          "hi": "यामाहा रे ZR 125"
        },
        "tier": "LIMITED",
        "capacity": {
          "en": "Big bag does not fit — max 2 boxes only",
          "hi": "बड़ा बैग फिट नहीं होता — सिर्फ अधिकतम 2 बॉक्स"
        }
      },
      {
        "name": {
          "en": "TVS NTORQ",
          "hi": "TVS एनटॉर्क"
        },
        "tier": "NO",
        "capacity": {
          "en": "Bag does not fit at all — do not book",
          "hi": "बैग बिल्कुल फिट नहीं होता — बुक न करें"
        }
      },
      {
        "name": {
          "en": "Splendor / Hero Honda",
          "hi": "स्प्लेंडर / हीरो होंडा"
        },
        "tier": "NO",
        "capacity": {
          "en": "Only 1 bag, only for return pickup — not for outgoing delivery",
          "hi": "सिर्फ 1 बैग, सिर्फ रिटर्न पिकअप के लिए — आउटगोइंग डिलीवरी के लिए नहीं"
        }
      },
      {
        "name": {
          "en": "All Motorcycles / Bikes",
          "hi": "सभी मोटरसाइकिल / बाइक"
        },
        "tier": "NO",
        "capacity": {
          "en": "Not suitable — never book for delivery",
          "hi": "उपयुक्त नहीं — कभी डिलीवरी के लिए बुक न करें"
        }
      }
    ]
  },
  {
    "channel": "ZOMATO",
    "title": {
      "en": "Zomato",
      "hi": "ज़ोमैटो"
    },
    "sections": [
      {
        "heading": {
          "en": "Order Acceptance",
          "hi": "ऑर्डर स्वीकृति"
        },
        "items": [
          {
            "en": "Accept every order within the app’s countdown window — auto-rejected or late-accepted orders hurt your acceptance rate and push you lower in search results.",
            "hi": "ऐप के काउंटडाउन टाइम के अंदर हर ऑर्डर स्वीकार करें — ऑटो-रिजेक्ट या देर से स्वीकार किए ऑर्डर आपकी एक्सेप्टेंस रेट खराब करते हैं और सर्च में आपको नीचे धकेलते हैं।"
          },
          {
            "en": "Never let the tablet/device go on silent, low battery, or offline during operating hours — a missed order counts against you even if it wasn’t your fault.",
            "hi": "चालू समय में टैबलेट/डिवाइस को साइलेंट, लो बैटरी या ऑफलाइन न होने दें — मिस हुआ ऑर्डर आपके खिलाफ गिना जाता है भले ही गलती आपकी न हो।"
          },
          {
            "en": "If an ingredient runs out mid-shift, mark that item \"Out of Stock\" in the Zomato partner app immediately — don’t wait for the order to come in and then reject it.",
            "hi": "शिफ्ट के बीच कोई सामग्री खत्म हो जाए तो तुरंत ज़ोमैटो पार्टनर ऐप में उस आइटम को \"आउट ऑफ स्टॉक\" मार्क करें — ऑर्डर आने का इंतज़ार करके फिर रिजेक्ट न करें।"
          },
          {
            "en": "Keep your \"open\" status accurate in real time — mark closed the moment the kitchen can’t take more orders (gas change, deep clean), and reopen only when actually ready.",
            "hi": "अपना \"ओपन\" स्टेटस हमेशा सही रखें — जब किचन और ऑर्डर नहीं ले सकता (गैस बदलना, डीप क्लीनिंग) तो तुरंत क्लोज़ मार्क करें, और तैयार होने पर ही दोबारा खोलें।"
          },
          {
            "en": "A high rejection rate directly reduces how often Zomato shows you to nearby customers — treat every rejection as a visibility cost, not just a lost order.",
            "hi": "ज़्यादा रिजेक्शन रेट सीधे कम करता है कि ज़ोमैटो आपको आसपास के ग्राहकों को कितनी बार दिखाता है — हर रिजेक्शन को सिर्फ एक खोया ऑर्डर नहीं, विज़िबिलिटी का नुकसान समझें।"
          }
        ]
      },
      {
        "heading": {
          "en": "Kitchen Prep Time (KPT) & Marking Order Ready",
          "hi": "किचन प्रेप टाइम (KPT) और ऑर्डर रेडी मार्क करना"
        },
        "items": [
          {
            "en": "Kitchen Prep Time is the promise you make to Zomato about how long your kitchen takes to cook an order — set it honestly for your slowest dish, not your fastest.",
            "hi": "किचन प्रेप टाइम ज़ोमैटो से किया गया वो वादा है कि आपकी किचन को ऑर्डर बनाने में कितना समय लगता है — इसे सबसे तेज़ डिश के लिए नहीं, सबसे धीमी डिश के हिसाब से ईमानदारी से सेट करें।"
          },
          {
            "en": "Don’t set KPT unrealistically short to look \"fast\" on the app — repeatedly missing it damages your delivery-partner wait time and customer experience score.",
            "hi": "\"तेज़\" दिखने के लिए KPT को गैर-वास्तविक रूप से कम न रखें — बार-बार इसे मिस करना डिलीवरी पार्टनर के वेट टाइम और कस्टमर एक्सपीरियंस स्कोर को नुकसान पहुंचाता है।"
          },
          {
            "en": "Tap \"Food Ready\" the moment it’s actually plated and packed — not before (rider arrives to a half-packed order) and not after (rider idles, food goes cold).",
            "hi": "ऑर्डर असल में प्लेट और पैक हो जाने पर ही \"फूड रेडी\" दबाएं — न पहले (राइडर अधूरे पैक ऑर्डर पर पहुंचता है) न बाद में (राइडर इंतज़ार करता है, खाना ठंडा होता है)।"
          },
          {
            "en": "During rush hours, recalculate and extend KPT temporarily from the app rather than silently running late on every order.",
            "hi": "रश आवर में चुपचाप हर ऑर्डर में देरी करने की बजाय ऐप से अस्थायी रूप से KPT बढ़ाकर अपडेट करें।"
          },
          {
            "en": "A consistently accurate KPT builds trust with Zomato’s system and can improve how often you’re shown during peak search times.",
            "hi": "लगातार सही KPT ज़ोमैटो के सिस्टम में भरोसा बनाता है और पीक सर्च समय में आपको दिखाए जाने की संभावना बढ़ा सकता है।"
          }
        ]
      },
      {
        "heading": {
          "en": "Packaging & Labelling",
          "hi": "पैकेजिंग और लेबलिंग"
        },
        "items": [
          {
            "en": "Every container must be leak-proof and spill-proof — gravies and sauces packed separately from rice/bread/noodles wherever the dish allows it.",
            "hi": "हर कंटेनर लीक-प्रूफ और स्पिल-प्रूफ होना चाहिए — जहां डिश अनुमति दे वहां ग्रेवी और सॉस को चावल/ब्रेड/नूडल्स से अलग पैक करें।"
          },
          {
            "en": "Use tamper-evident seals or tape on every order — this protects you from false \"order tampered\" complaints as much as it protects the customer.",
            "hi": "हर ऑर्डर पर टैम्पर-एविडेंट सील या टेप लगाएं — यह ग्राहक जितना ही आपको झूठी \"ऑर्डर से छेड़छाड़\" शिकायत से बचाता है।"
          },
          {
            "en": "Label each box with the dish name (and Jain marking where applicable) so the delivery partner and customer can identify contents without opening everything.",
            "hi": "हर बॉक्स पर डिश का नाम (और लागू हो तो जैन मार्किंग) लिखें ताकि डिलीवरी पार्टनर और ग्राहक बिना सब खोले पहचान सकें।"
          },
          {
            "en": "Cast-iron sizzler dishes are dine-in only — for delivery versions, follow the dish’s own packing note (gravy separate, base separate) so nothing goes soggy in transit.",
            "hi": "कास्ट-आयरन सिज़लर डिश सिर्फ डाइन-इन के लिए हैं — डिलीवरी वर्ज़न के लिए उस डिश के अपने पैकिंग नोट (ग्रेवी अलग, बेस अलग) का पालन करें ताकि रास्ते में कुछ गीला न हो।"
          },
          {
            "en": "Include disposable cutlery, napkins and condiments only if the customer has opted in — Zomato penalizes restaurants for excessive unrequested plastic under sustainability guidelines.",
            "hi": "डिस्पोज़ेबल कटलरी, नैपकिन और कॉन्डिमेंट्स सिर्फ तब दें जब ग्राहक ने चुना हो — ज़ोमैटो सस्टेनेबिलिटी नियमों के तहत बिना मांगे ज़्यादा प्लास्टिक देने पर पेनल्टी लगाता है।"
          },
          {
            "en": "Double-check the order slip against the packed items before handing to the rider — missing-item complaints hurt your rating more than almost anything else.",
            "hi": "राइडर को देने से पहले ऑर्डर स्लिप को पैक किए सामान से मिलाकर दोबारा जांचें — आइटम गायब होने की शिकायतें रेटिंग को सबसे ज़्यादा नुकसान पहुंचाती हैं।"
          }
        ]
      },
      {
        "heading": {
          "en": "Menu, Photos & Availability",
          "hi": "मेन्यू, फोटो और उपलब्धता"
        },
        "items": [
          {
            "en": "Use bright, appetising, true-to-life photos for every dish — listings with good photos consistently get ordered more than listings without.",
            "hi": "हर डिश के लिए चमकदार, स्वादिष्ट दिखने वाली और असली जैसी फोटो लगाएं — अच्छी फोटो वाली लिस्टिंग हमेशा ज़्यादा ऑर्डर पाती हैं।"
          },
          {
            "en": "Keep portion sizes and photos honest — a dish that looks bigger in the photo than what arrives is one of the most common causes of a bad rating.",
            "hi": "पोर्शन साइज़ और फोटो ईमानदार रखें — फोटो में बड़ी दिखने वाली लेकिन असल में छोटी डिश खराब रेटिंग की सबसे आम वजहों में से एक है।"
          },
          {
            "en": "Review and update menu prices and item availability regularly — don’t let outdated items sit live if you’ve discontinued them.",
            "hi": "मेन्यू की कीमतें और आइटम उपलब्धता नियमित रूप से चेक और अपडेट करें — बंद कर चुके आइटम को लाइव न रहने दें।"
          },
          {
            "en": "Use the mark-unavailable feature the second you run out of an ingredient mid-service, not after a customer has already ordered it.",
            "hi": "सर्विस के बीच सामग्री खत्म होते ही \"मार्क अनअवेलेबल\" फीचर इस्तेमाल करें, ग्राहक के ऑर्डर कर चुकने के बाद नहीं।"
          }
        ]
      },
      {
        "heading": {
          "en": "Handling Cancellations, Complaints & Refunds",
          "hi": "कैंसिलेशन, शिकायत और रिफंड संभालना"
        },
        "items": [
          {
            "en": "If you must cancel an order, do it as early as possible and use the correct reason — this affects your metrics far less than a late or unexplained cancellation.",
            "hi": "अगर ऑर्डर कैंसिल करना ही पड़े तो जल्द से जल्द करें और सही कारण चुनें — यह देर से या बिना बताए कैंसिलेशन से आपके मेट्रिक्स को कम नुकसान पहुंचाता है।"
          },
          {
            "en": "Respond to Zomato support and customer chat queries quickly during an active order — slow responses often turn a fixable issue into a bad review.",
            "hi": "चालू ऑर्डर के दौरान ज़ोमैटो सपोर्ट और ग्राहक की चैट का जल्दी जवाब दें — धीमा जवाब अक्सर ठीक हो सकने वाली समस्या को खराब रिव्यू में बदल देता है।"
          },
          {
            "en": "For a genuine kitchen mistake, offer to remake or acknowledge it honestly rather than getting into a dispute — it protects the relationship and often the rating.",
            "hi": "किचन की असली गलती होने पर बहस करने की बजाय दोबारा बनाने की पेशकश करें या ईमानदारी से मान लें — इससे रिश्ता और अक्सर रेटिंग दोनों बचती है।"
          },
          {
            "en": "Keep a simple log of any refund/complaint incidents so patterns (a specific dish, a specific packaging issue) get caught and fixed quickly.",
            "hi": "रिफंड/शिकायत की घटनाओं का एक सरल लॉग रखें ताकि पैटर्न (कोई खास डिश, कोई खास पैकेजिंग समस्या) जल्दी पकड़ में आएं और ठीक हों।"
          }
        ]
      },
      {
        "heading": {
          "en": "Common Mistakes That Hurt Ratings & Sales",
          "hi": "गलतियां जो रेटिंग और सेल्स को नुकसान पहुंचाती हैं"
        },
        "items": [
          {
            "en": "Letting the device/app run out of battery or lose signal during a shift.",
            "hi": "शिफ्ट के दौरान डिवाइस/ऐप की बैटरी खत्म होने देना या सिग्नल जाने देना।"
          },
          {
            "en": "Inconsistent spice levels or portion sizes between orders of the same dish.",
            "hi": "एक ही डिश के अलग-अलग ऑर्डर में तीखेपन या पोर्शन साइज़ में अंतर।"
          },
          {
            "en": "Reusing a bag or seal from a previous order by mistake — always fresh packaging.",
            "hi": "गलती से पिछले ऑर्डर का बैग या सील दोबारा इस्तेमाल करना — हमेशा नई पैकेजिंग इस्तेमाल करें।"
          },
          {
            "en": "Ignoring weekly performance reports in the partner app — rejection rate, KPT accuracy and rating trends are visible there and catch problems early.",
            "hi": "पार्टनर ऐप की साप्ताहिक परफॉर्मेंस रिपोर्ट को नज़रअंदाज़ करना — रिजेक्शन रेट, KPT सटीकता और रेटिंग ट्रेंड वहां दिखते हैं और समस्याएं जल्दी पकड़ में आती हैं।"
          },
          {
            "en": "Not training new staff on the tablet/app itself — a chef who doesn’t know how to mark \"out of stock\" or \"food ready\" quickly is a hidden cause of most online-order chaos.",
            "hi": "नए स्टाफ को टैबलेट/ऐप पर ट्रेनिंग न देना — जो शेफ जल्दी \"आउट ऑफ स्टॉक\" या \"फूड रेडी\" मार्क करना नहीं जानता, वो ज़्यादातर ऑनलाइन ऑर्डर गड़बड़ी की छुपी वजह होता है।"
          }
        ]
      }
    ]
  },
  {
    "channel": "SWIGGY",
    "title": {
      "en": "Swiggy",
      "hi": "स्विगी"
    },
    "sections": [
      {
        "heading": {
          "en": "Order Acceptance",
          "hi": "ऑर्डर स्वीकृति"
        },
        "items": [
          {
            "en": "Confirm every incoming order within the app’s timer — unconfirmed orders auto-cancel and count against your restaurant’s health score.",
            "hi": "ऐप के टाइमर के अंदर हर आने वाला ऑर्डर कन्फर्म करें — बिना कन्फर्म हुए ऑर्डर अपने आप कैंसिल हो जाते हैं और आपके रेस्टोरेंट के हेल्थ स्कोर के खिलाफ गिने जाते हैं।"
          },
          {
            "en": "If any ordered item is unavailable, use \"Mark Out of Stock\" before confirming the order — never confirm and then call the customer to say it’s unavailable.",
            "hi": "अगर कोई ऑर्डर किया आइटम उपलब्ध नहीं है, तो ऑर्डर कन्फर्म करने से पहले \"मार्क आउट ऑफ स्टॉक\" इस्तेमाल करें — कन्फर्म करके फिर ग्राहक को कॉल करके मना न करें।"
          },
          {
            "en": "Keep the Swiggy Partner App online and logged in on a dedicated device through open hours — a missed notification is treated the same as a rejection.",
            "hi": "चालू समय के दौरान स्विगी पार्टनर ऐप एक तय डिवाइस पर ऑनलाइन और लॉग-इन रखें — मिस हुआ नोटिफिकेशन भी रिजेक्शन जैसा ही गिना जाता है।"
          },
          {
            "en": "Set your restaurant to \"closed\" proactively for planned downtime (gas change, deep clean, staff shortage) instead of accepting orders you can’t fulfil on time.",
            "hi": "तय डाउनटाइम (गैस बदलना, डीप क्लीनिंग, स्टाफ की कमी) के लिए पहले से रेस्टोरेंट को \"क्लोज़्ड\" करें, ऐसे ऑर्डर स्वीकार न करें जो समय पर पूरे न कर सकें।"
          }
        ]
      },
      {
        "heading": {
          "en": "Marking Orders \"Food Ready\" & Prep Time",
          "hi": "ऑर्डर \"फूड रेडी\" मार्क करना और प्रेप टाइम"
        },
        "items": [
          {
            "en": "Mark the order \"Food Ready\" in the Partner App the moment it’s actually packed — this triggers the delivery partner’s pickup, so timing it right avoids both a cold-food complaint and a rider waiting idle.",
            "hi": "ऑर्डर असल में पैक होते ही पार्टनर ऐप में \"फूड रेडी\" मार्क करें — इसी से डिलीवरी पार्टनर का पिकअप शुरू होता है, सही समय पर मार्क करने से ठंडे खाने की शिकायत और राइडर के इंतज़ार दोनों से बचाव होता है।"
          },
          {
            "en": "Keep your promised preparation time realistic and update it during rush hours rather than quietly slipping behind on every ticket.",
            "hi": "बताया गया प्रेप टाइम असली रखें और रश आवर में इसे अपडेट करें, चुपचाप हर ऑर्डर में पीछे न रहें।"
          },
          {
            "en": "Track delivery partner arrival from the app so the kitchen can time the last plating step to the rider’s actual arrival, not a guess.",
            "hi": "ऐप से डिलीवरी पार्टनर के आने का समय देखें ताकि किचन आखिरी प्लेटिंग स्टेप को राइडर के असली आने के समय से मिला सके, अंदाज़े से नहीं।"
          }
        ]
      },
      {
        "heading": {
          "en": "Packaging & Labelling",
          "hi": "पैकेजिंग और लेबलिंग"
        },
        "items": [
          {
            "en": "Pack for the whole journey, not just for looks — food travels longer on delivery than it does to a dine-in table, so seal gravies, sauces and dressings separately.",
            "hi": "सिर्फ दिखावे के लिए नहीं, पूरे सफर के लिए पैक करें — डिलीवरी में खाना डाइन-इन टेबल से ज़्यादा दूर तक जाता है, इसलिए ग्रेवी, सॉस और ड्रेसिंग अलग सील करें।"
          },
          {
            "en": "Use tamper-proof packaging on every order — Swiggy actively surveys customers on packaging quality, and it’s one of the direct rating inputs.",
            "hi": "हर ऑर्डर पर टैम्पर-प्रूफ पैकेजिंग इस्तेमाल करें — स्विगी ग्राहकों से पैकेजिंग क्वालिटी के बारे में सीधे पूछता है, और यह रेटिंग का एक सीधा हिस्सा है।"
          },
          {
            "en": "Label boxes with dish name and Jain marking so the order can be identified without opening it at the customer’s door.",
            "hi": "बॉक्स पर डिश का नाम और जैन मार्किंग लिखें ताकि ग्राहक के दरवाज़े पर बिना खोले पहचाना जा सके।"
          },
          {
            "en": "Sizzler dishes don’t travel on the hot plate — pack strictly per that dish’s own packing note (component-wise, gravy separate) to avoid a soggy, disappointing delivery experience.",
            "hi": "सिज़लर डिश हॉट प्लेट पर सफर नहीं करती — निराशाजनक गीले अनुभव से बचने के लिए उस डिश के अपने पैकिंग नोट अनुसार ही (अलग-अलग हिस्सों में, ग्रेवी अलग) पैक करें।"
          },
          {
            "en": "Skip default-included plastic cutlery/napkins unless the customer has asked for them.",
            "hi": "जब तक ग्राहक ने न मांगा हो, डिफ़ॉल्ट प्लास्टिक कटलरी/नैपकिन शामिल न करें।"
          }
        ]
      },
      {
        "heading": {
          "en": "Menu, Photos & Availability",
          "hi": "मेन्यू, फोटो और उपलब्धता"
        },
        "items": [
          {
            "en": "Good photography measurably drives more orders — restaurants with clear, appetising photos on every item get meaningfully more business than those without.",
            "hi": "अच्छी फोटोग्राफी साफ तौर पर ज़्यादा ऑर्डर लाती है — हर आइटम पर साफ, स्वादिष्ट फोटो वाले रेस्टोरेंट बिना फोटो वालों से काफी ज़्यादा बिज़नेस पाते हैं।"
          },
          {
            "en": "Keep the online menu and pricing an exact match to what’s actually cooked and served today — mismatches are a top driver of low ratings.",
            "hi": "ऑनलाइन मेन्यू और कीमतें आज असल में बनाए और परोसे जा रहे से बिल्कुल मैच होनी चाहिए — बेमेल होना कम रेटिंग की बड़ी वजहों में से एक है।"
          },
          {
            "en": "Use the self-serve menu tool to update items and prices yourself rather than letting outdated listings sit live.",
            "hi": "पुरानी लिस्टिंग को लाइव रहने देने की बजाय सेल्फ-सर्व मेन्यू टूल से खुद आइटम और कीमतें अपडेट करें।"
          },
          {
            "en": "Don’t overload the menu with items you rarely make — a long menu with several \"unavailable when ordered\" items slows the kitchen and confuses customers.",
            "hi": "शायद ही बनाए जाने वाले आइटम से मेन्यू न भरें — कई \"ऑर्डर पर अनुपलब्ध\" आइटम वाला लंबा मेन्यू किचन को धीमा करता है और ग्राहकों को उलझाता है।"
          }
        ]
      },
      {
        "heading": {
          "en": "Handling Cancellations, Complaints & Refunds",
          "hi": "कैंसिलेशन, शिकायत और रिफंड संभालना"
        },
        "items": [
          {
            "en": "Cancel as early as possible and with the correct reason if an order truly can’t be fulfilled — a fast, honest cancellation is far less damaging than a late one.",
            "hi": "अगर ऑर्डर वाकई पूरा नहीं हो सकता तो जल्द से जल्द और सही कारण के साथ कैंसिल करें — तेज़, ईमानदार कैंसिलेशन देर से किए कैंसिलेशन से कहीं कम नुकसानदायक है।"
          },
          {
            "en": "Use in-app chat/call support promptly if a delivery partner hasn’t arrived or an item needs correcting mid-order.",
            "hi": "अगर डिलीवरी पार्टनर नहीं पहुंचा या ऑर्डर के बीच कुछ ठीक करना है, तो तुरंत इन-ऐप चैट/कॉल सपोर्ट इस्तेमाल करें।"
          },
          {
            "en": "For a genuine kitchen error, be upfront about it — customers are far more forgiving of an acknowledged mistake than a denied one.",
            "hi": "किचन की असली गलती होने पर साफ-साफ बताएं — ग्राहक मानी गई गलती को नकारी गई गलती से कहीं ज़्यादा माफ करते हैं।"
          },
          {
            "en": "Review weekly ratings and complaint trends in the partner dashboard so recurring issues (one dish, one packaging habit) get fixed at the source.",
            "hi": "पार्टनर डैशबोर्ड में साप्ताहिक रेटिंग और शिकायत ट्रेंड देखें ताकि बार-बार होने वाली समस्याएं (एक डिश, एक पैकेजिंग आदत) जड़ से ठीक हों।"
          }
        ]
      },
      {
        "heading": {
          "en": "Common Mistakes That Hurt Ratings & Sales",
          "hi": "गलतियां जो रेटिंग और सेल्स को नुकसान पहुंचाती हैं"
        },
        "items": [
          {
            "en": "Confirming an order and only then discovering an item is out of stock — always check before confirming.",
            "hi": "ऑर्डर कन्फर्म करके फिर पता चलना कि आइटम स्टॉक में नहीं है — कन्फर्म करने से पहले हमेशा जांच लें।"
          },
          {
            "en": "Sending a mismatched or incomplete order — check the printed ticket against the packed box every time.",
            "hi": "बेमेल या अधूरा ऑर्डर भेजना — हर बार प्रिंटेड टिकट को पैक बॉक्स से मिलाकर जांचें।"
          },
          {
            "en": "Letting the tablet/app sit unattended, muted, or on a personal phone without staff assigned to watch it during rush hours.",
            "hi": "रश आवर में टैबलेट/ऐप को बिना ध्यान दिए, म्यूट पर, या बिना किसी तय स्टाफ के पर्सनल फोन पर छोड़ देना।"
          },
          {
            "en": "Inconsistent quality between the online order and what a dine-in guest gets — treat every online order like it’s judged as closely as an in-person one, because it is.",
            "hi": "ऑनलाइन ऑर्डर और डाइन-इन गेस्ट को मिलने वाली क्वालिटी में अंतर — हर ऑनलाइन ऑर्डर को उतनी ही बारीकी से परखा जाता है जितना सामने वाला ऑर्डर, इसलिए वैसा ही व्यवहार करें।"
          },
          {
            "en": "Not assigning one clear person per shift to \"own\" the online order screen — orders get missed when it’s \"everyone’s job.\"",
            "hi": "हर शिफ्ट में ऑनलाइन ऑर्डर स्क्रीन की ज़िम्मेदारी किसी एक व्यक्ति को न देना — जब यह \"सबका काम\" होता है तो ऑर्डर मिस होते हैं।"
          }
        ]
      }
    ]
  }
];

export const STARTER_CHECKLISTS_V2: (z.input<typeof checklistTemplateSchema> & { key: string })[] = [
  {
    "key": "food",
    "name": {
      "en": "Food checklist",
      "hi": "फूड चेकलिस्ट"
    },
    "frequency": "DAILY",
    "dueTime": "11:00",
    "items": [
      {
        "id": "veg-fruit-1",
        "kind": "CHECK",
        "label": {
          "en": "All vegetables checked for freshness — no wilting, discoloration, or spoilage",
          "hi": "सभी सब्ज़ियों की ताज़गी जांची — मुरझाना, रंग बदलना या खराब होना नहीं"
        },
        "group": {
          "en": "Vegetables & Fruits",
          "hi": "सब्ज़ियां और फल"
        }
      },
      {
        "id": "veg-fruit-2",
        "kind": "CHECK",
        "label": {
          "en": "Leafy greens washed and stored properly",
          "hi": "पत्तेदार सब्ज़ियां धोकर सही तरीके से स्टोर की गईं"
        },
        "group": {
          "en": "Vegetables & Fruits",
          "hi": "सब्ज़ियां और फल"
        }
      },
      {
        "id": "veg-fruit-3",
        "kind": "CHECK",
        "label": {
          "en": "Fruits for garnish/salad checked and washed",
          "hi": "गार्निश/सलाद के फल जांचे और धोए गए"
        },
        "group": {
          "en": "Vegetables & Fruits",
          "hi": "सब्ज़ियां और फल"
        }
      },
      {
        "id": "veg-fruit-4",
        "kind": "CHECK",
        "label": {
          "en": "No expired or spoiled produce left in storage",
          "hi": "स्टोरेज में कोई एक्सपायर या खराब सामान नहीं बचा"
        },
        "group": {
          "en": "Vegetables & Fruits",
          "hi": "सब्ज़ियां और फल"
        }
      },
      {
        "id": "dairy-1",
        "kind": "CHECK",
        "label": {
          "en": "Paneer checked for freshness and smell",
          "hi": "पनीर की ताज़गी और गंध जांची गई"
        },
        "group": {
          "en": "Dairy & Perishables",
          "hi": "डेयरी और जल्दी खराब होने वाला सामान"
        }
      },
      {
        "id": "dairy-2",
        "kind": "CHECK",
        "label": {
          "en": "Milk, cream, butter within date and properly sealed",
          "hi": "दूध, क्रीम, मक्खन तारीख के अंदर और सही से सील"
        },
        "group": {
          "en": "Dairy & Perishables",
          "hi": "डेयरी और जल्दी खराब होने वाला सामान"
        }
      },
      {
        "id": "dairy-3",
        "kind": "CHECK",
        "label": {
          "en": "Cheese/mozzarella checked and properly stored",
          "hi": "चीज़/मोज़ेरेला जांची गई और सही से स्टोर की गई"
        },
        "group": {
          "en": "Dairy & Perishables",
          "hi": "डेयरी और जल्दी खराब होने वाला सामान"
        }
      },
      {
        "id": "dairy-4",
        "kind": "CHECK",
        "label": {
          "en": "Yogurt/curd freshness checked",
          "hi": "दही की ताज़गी जांची गई"
        },
        "group": {
          "en": "Dairy & Perishables",
          "hi": "डेयरी और जल्दी खराब होने वाला सामान"
        }
      },
      {
        "id": "frozen-1",
        "kind": "CHECK",
        "label": {
          "en": "Deep freezer stock checked for freezer burn or damaged packaging",
          "hi": "डीप फ्रीज़र स्टॉक में फ्रीज़र बर्न या खराब पैकेजिंग जांची"
        },
        "group": {
          "en": "Frozen & Ready-to-Cook Stock",
          "hi": "फ्रोज़न और रेडी-टू-कुक स्टॉक"
        }
      },
      {
        "id": "frozen-2",
        "kind": "CHECK",
        "label": {
          "en": "All frozen items labelled with batch/freeze date",
          "hi": "सभी फ्रोज़न आइटम पर बैच/फ्रीज़ तारीख का लेबल"
        },
        "group": {
          "en": "Frozen & Ready-to-Cook Stock",
          "hi": "फ्रोज़न और रेडी-टू-कुक स्टॉक"
        }
      },
      {
        "id": "frozen-3",
        "kind": "CHECK",
        "label": {
          "en": "No expired frozen stock in use",
          "hi": "इस्तेमाल में कोई एक्सपायर फ्रोज़न स्टॉक नहीं"
        },
        "group": {
          "en": "Frozen & Ready-to-Cook Stock",
          "hi": "फ्रोज़न और रेडी-टू-कुक स्टॉक"
        }
      },
      {
        "id": "dry-1",
        "kind": "CHECK",
        "label": {
          "en": "Spice containers sealed, labelled, no visible pest activity",
          "hi": "मसाला डिब्बे सील, लेबल, कोई कीड़े-मकोड़े नहीं दिखे"
        },
        "group": {
          "en": "Dry Goods, Spices & Sauces",
          "hi": "ड्राई गुड्स, मसाले और सॉस"
        }
      },
      {
        "id": "dry-2",
        "kind": "CHECK",
        "label": {
          "en": "Rice, grains, pasta stock checked and sealed",
          "hi": "चावल, अनाज, पास्ता स्टॉक जांचा और सील"
        },
        "group": {
          "en": "Dry Goods, Spices & Sauces",
          "hi": "ड्राई गुड्स, मसाले और सॉस"
        }
      },
      {
        "id": "dry-3",
        "kind": "CHECK",
        "label": {
          "en": "Opened sauces/condiments within their labelled use-by window",
          "hi": "खुली सॉस/कॉन्डिमेंट्स लेबल की उपयोग सीमा के अंदर"
        },
        "group": {
          "en": "Dry Goods, Spices & Sauces",
          "hi": "ड्राई गुड्स, मसाले और सॉस"
        }
      },
      {
        "id": "dry-4",
        "kind": "CHECK",
        "label": {
          "en": "Hummus, dips and pre-made bases checked for freshness",
          "hi": "हम्मस, डिप्स और तैयार बेस की ताज़गी जांची"
        },
        "group": {
          "en": "Dry Goods, Spices & Sauces",
          "hi": "ड्राई गुड्स, मसाले और सॉस"
        }
      },
      {
        "id": "bread-1",
        "kind": "CHECK",
        "label": {
          "en": "Tortillas, pita, lavash, buns checked for freshness — no mould",
          "hi": "टॉर्टिला, पिटा, लवाश, बन्स की ताज़गी जांची — फफूंद नहीं"
        },
        "group": {
          "en": "Bread & Bakery",
          "hi": "ब्रेड और बेकरी"
        }
      },
      {
        "id": "bread-2",
        "kind": "CHECK",
        "label": {
          "en": "Bread stock rotated FIFO",
          "hi": "ब्रेड स्टॉक FIFO अनुसार घुमाया गया"
        },
        "group": {
          "en": "Bread & Bakery",
          "hi": "ब्रेड और बेकरी"
        }
      },
      {
        "id": "bev-1",
        "kind": "CHECK",
        "label": {
          "en": "Beverage syrups/mixers stock checked",
          "hi": "बेवरेज सिरप/मिक्सर स्टॉक जांचा"
        },
        "group": {
          "en": "Beverages & Add-ons",
          "hi": "बेवरेज और ऐड-ऑन"
        }
      },
      {
        "id": "bev-2",
        "kind": "CHECK",
        "label": {
          "en": "Ice supply sufficient and machine/tray clean",
          "hi": "बर्फ पर्याप्त और मशीन/ट्रे साफ"
        },
        "group": {
          "en": "Beverages & Add-ons",
          "hi": "बेवरेज और ऐड-ऑन"
        }
      },
      {
        "id": "ready-1",
        "kind": "CHECK",
        "label": {
          "en": "Gas cylinder level checked before service",
          "hi": "सर्विस से पहले गैस सिलेंडर लेवल जांचा"
        },
        "group": {
          "en": "Kitchen Readiness",
          "hi": "किचन तैयारी"
        }
      },
      {
        "id": "ready-2",
        "kind": "CHECK",
        "label": {
          "en": "Water filter/RO working and checked",
          "hi": "वॉटर फिल्टर/RO काम कर रहा और जांचा"
        },
        "group": {
          "en": "Kitchen Readiness",
          "hi": "किचन तैयारी"
        }
      },
      {
        "id": "ready-3",
        "kind": "CHECK",
        "label": {
          "en": "All fridge & freezer temperatures checked and within range",
          "hi": "सभी फ्रिज और फ्रीज़र का तापमान जांचा और सही रेंज में"
        },
        "group": {
          "en": "Kitchen Readiness",
          "hi": "किचन तैयारी"
        }
      }
    ]
  },
  {
    "key": "eod",
    "name": {
      "en": "End of day (EOD)",
      "hi": "दिन का अंत (EOD)"
    },
    "frequency": "DAILY",
    "dueTime": "23:30",
    "items": [
      {
        "id": "elec-1",
        "kind": "CHECK",
        "label": {
          "en": "All induction cooktops, ovens/OTG switched off",
          "hi": "सभी इंडक्शन कुकटॉप, ओवन/OTG बंद"
        },
        "group": {
          "en": "Electrical & Equipment Shutdown",
          "hi": "इलेक्ट्रिकल और इक्विपमेंट शटडाउन"
        }
      },
      {
        "id": "elec-2",
        "kind": "CHECK",
        "label": {
          "en": "Exhaust hood/chimney switched off after cooling",
          "hi": "ठंडा होने के बाद एग्जॉस्ट हुड/चिमनी बंद"
        },
        "group": {
          "en": "Electrical & Equipment Shutdown",
          "hi": "इलेक्ट्रिकल और इक्विपमेंट शटडाउन"
        }
      },
      {
        "id": "elec-3",
        "kind": "CHECK",
        "label": {
          "en": "Mixer grinder, other electrical appliances switched off and unplugged",
          "hi": "मिक्सर ग्राइंडर और बाकी इलेक्ट्रिकल सामान बंद और अनप्लग"
        },
        "group": {
          "en": "Electrical & Equipment Shutdown",
          "hi": "इलेक्ट्रिकल और इक्विपमेंट शटडाउन"
        }
      },
      {
        "id": "elec-4",
        "kind": "CHECK",
        "label": {
          "en": "Unnecessary lights switched off, only security lighting left on",
          "hi": "गैर-ज़रूरी लाइट बंद, सिर्फ सिक्योरिटी लाइट चालू"
        },
        "group": {
          "en": "Electrical & Equipment Shutdown",
          "hi": "इलेक्ट्रिकल और इक्विपमेंट शटडाउन"
        }
      },
      {
        "id": "watersafety-1",
        "kind": "CHECK",
        "label": {
          "en": "All water taps checked and closed",
          "hi": "सभी पानी के नल जांचे और बंद"
        },
        "group": {
          "en": "Water, Gas & Safety",
          "hi": "पानी, गैस और सेफ्टी"
        }
      },
      {
        "id": "watersafety-2",
        "kind": "CHECK",
        "label": {
          "en": "Gas cylinder valve/main line closed",
          "hi": "गैस सिलेंडर वाल्व/मेन लाइन बंद"
        },
        "group": {
          "en": "Water, Gas & Safety",
          "hi": "पानी, गैस और सेफ्टी"
        }
      },
      {
        "id": "watersafety-3",
        "kind": "CHECK",
        "label": {
          "en": "Fire extinguisher accessible and in place",
          "hi": "फायर एक्सटिंग्विशर सही जगह और आसानी से उपलब्ध"
        },
        "group": {
          "en": "Water, Gas & Safety",
          "hi": "पानी, गैस और सेफ्टी"
        }
      },
      {
        "id": "watersafety-4",
        "kind": "CHECK",
        "label": {
          "en": "No water logging on kitchen floor",
          "hi": "किचन फर्श पर पानी जमा नहीं"
        },
        "group": {
          "en": "Water, Gas & Safety",
          "hi": "पानी, गैस और सेफ्टी"
        }
      },
      {
        "id": "garbage-1",
        "kind": "CHECK",
        "label": {
          "en": "All waste bins emptied and garbage put out for pickup",
          "hi": "सभी कचरा डिब्बे खाली, कचरा पिकअप के लिए बाहर रखा"
        },
        "group": {
          "en": "Garbage & Waste",
          "hi": "कचरा और वेस्ट"
        }
      },
      {
        "id": "garbage-2",
        "kind": "CHECK",
        "label": {
          "en": "Bins cleaned and relined with fresh liners",
          "hi": "डिब्बे साफ और नई लाइनर लगाई"
        },
        "group": {
          "en": "Garbage & Waste",
          "hi": "कचरा और वेस्ट"
        }
      },
      {
        "id": "garbage-3",
        "kind": "CHECK",
        "label": {
          "en": "Wet and dry waste segregated as usual",
          "hi": "हमेशा की तरह गीला-सूखा कचरा अलग"
        },
        "group": {
          "en": "Garbage & Waste",
          "hi": "कचरा और वेस्ट"
        }
      },
      {
        "id": "sizzler-1",
        "kind": "CHECK",
        "label": {
          "en": "All cast-iron sizzler plates cleaned, dried and stored",
          "hi": "सभी कास्ट-आयरन सिज़लर प्लेट साफ, सुखाकर स्टोर"
        },
        "group": {
          "en": "Sizzler & Packaging Equipment",
          "hi": "सिज़लर और पैकेजिंग इक्विपमेंट"
        }
      },
      {
        "id": "sizzler-2",
        "kind": "CHECK",
        "label": {
          "en": "Wooden underlay boards accounted for and stored",
          "hi": "लकड़ी के अंडरले बोर्ड गिने और स्टोर किए"
        },
        "group": {
          "en": "Sizzler & Packaging Equipment",
          "hi": "सिज़लर और पैकेजिंग इक्विपमेंट"
        }
      },
      {
        "id": "sizzler-3",
        "kind": "CHECK",
        "label": {
          "en": "Sizzler plate count matches opening count — none missing",
          "hi": "सिज़लर प्लेट की गिनती शुरुआत जितनी ही — कोई गायब नहीं"
        },
        "group": {
          "en": "Sizzler & Packaging Equipment",
          "hi": "सिज़लर और पैकेजिंग इक्विपमेंट"
        }
      },
      {
        "id": "sizzler-4",
        "kind": "CHECK",
        "label": {
          "en": "Packaging boxes, bags, containers counted and stored for next day",
          "hi": "पैकिंग बॉक्स, बैग, डिब्बे गिनकर अगले दिन के लिए स्टोर"
        },
        "group": {
          "en": "Sizzler & Packaging Equipment",
          "hi": "सिज़लर और पैकेजिंग इक्विपमेंट"
        }
      },
      {
        "id": "stock-1",
        "kind": "CHECK",
        "label": {
          "en": "Fridge and freezer doors properly closed and sealed",
          "hi": "फ्रिज और फ्रीज़र के दरवाज़े सही से बंद"
        },
        "group": {
          "en": "Storage & Stock",
          "hi": "स्टोरेज और स्टॉक"
        }
      },
      {
        "id": "stock-2",
        "kind": "CHECK",
        "label": {
          "en": "Perishables covered/sealed before closing",
          "hi": "बंद करने से पहले जल्दी खराब होने वाला सामान ढका/सील"
        },
        "group": {
          "en": "Storage & Stock",
          "hi": "स्टोरेज और स्टॉक"
        }
      },
      {
        "id": "stock-3",
        "kind": "CHECK",
        "label": {
          "en": "Dry storage area locked/secured if applicable",
          "hi": "ज़रूरत हो तो ड्राई स्टोरेज एरिया लॉक/सुरक्षित"
        },
        "group": {
          "en": "Storage & Stock",
          "hi": "स्टोरेज और स्टॉक"
        }
      },
      {
        "id": "lockup-1",
        "kind": "CHECK",
        "label": {
          "en": "All doors and windows locked",
          "hi": "सभी दरवाज़े और खिड़कियां लॉक"
        },
        "group": {
          "en": "Security & Lock-up",
          "hi": "सिक्योरिटी और लॉक-अप"
        }
      },
      {
        "id": "lockup-2",
        "kind": "CHECK",
        "label": {
          "en": "Kitchen equipment powered down as required",
          "hi": "ज़रूरत अनुसार किचन इक्विपमेंट बंद"
        },
        "group": {
          "en": "Security & Lock-up",
          "hi": "सिक्योरिटी और लॉक-अप"
        }
      },
      {
        "id": "lockup-3",
        "kind": "CHECK",
        "label": {
          "en": "Keys handed over / secured as per protocol",
          "hi": "प्रोटोकॉल अनुसार चाबियां सौंपी/सुरक्षित"
        },
        "group": {
          "en": "Security & Lock-up",
          "hi": "सिक्योरिटी और लॉक-अप"
        }
      }
    ]
  }
];

export const STARTER_COMPLIANCE_V2: z.input<typeof complianceSchema>[] = [
  {
    "kind": "AMC",
    "name": "Water Filter / RO System",
    "group": "Equipment & Appliances",
    "cycle": "HALF_YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Deep Freezer",
    "group": "Equipment & Appliances",
    "cycle": "HALF_YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Refrigerator(s)",
    "group": "Equipment & Appliances",
    "cycle": "HALF_YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Induction Cooktops",
    "group": "Equipment & Appliances",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Exhaust Hood & Chimney",
    "group": "Equipment & Appliances",
    "cycle": "QUARTERLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Oven / OTG",
    "group": "Equipment & Appliances",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Mixer Grinder",
    "group": "Equipment & Appliances",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Generator / Inverter",
    "group": "Equipment & Appliances",
    "cycle": "HALF_YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Plumbing (general)",
    "group": "Equipment & Appliances",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Fire Extinguishers / Cylinders",
    "group": "Safety & Fire",
    "cycle": "HALF_YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Fire & Smoke Alarm System",
    "group": "Safety & Fire",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Electrical Wiring / MCB Safety Check",
    "group": "Safety & Fire",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Pest Control",
    "group": "Pest Control & Deep Cleaning",
    "cycle": "MONTHLY",
    "remindDays": 7
  },
  {
    "kind": "AMC",
    "name": "Deep Cleaning of Kitchen",
    "group": "Pest Control & Deep Cleaning",
    "cycle": "MONTHLY",
    "remindDays": 7
  },
  {
    "kind": "AMC",
    "name": "Grease Trap / Chimney Duct Cleaning",
    "group": "Pest Control & Deep Cleaning",
    "cycle": "QUARTERLY",
    "remindDays": 30
  },
  {
    "kind": "AMC",
    "name": "Drainage Check",
    "group": "Pest Control & Deep Cleaning",
    "cycle": "QUARTERLY",
    "remindDays": 30
  },
  {
    "kind": "LICENCE",
    "name": "FSSAI Licence",
    "group": "Licences & Compliance",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "LICENCE",
    "name": "Shop & Establishment Licence",
    "group": "Licences & Compliance",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "LICENCE",
    "name": "Fire NOC",
    "group": "Licences & Compliance",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "LICENCE",
    "name": "Trade Licence",
    "group": "Licences & Compliance",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "INSURANCE",
    "name": "Fire & Equipment Insurance",
    "group": "Insurance",
    "cycle": "YEARLY",
    "remindDays": 30
  },
  {
    "kind": "INSURANCE",
    "name": "Public Liability Insurance",
    "group": "Insurance",
    "cycle": "YEARLY",
    "remindDays": 30
  }
];

