export type ChatKeyboardLangCode =
  | "en-IN"
  | "hi-IN"
  | "bn-IN"
  | "ta-IN"
  | "te-IN"
  | "mr-IN"
  | "ur-PK"
  | "ar-SA";

export interface ChatKeyboardLanguage {
  code: ChatKeyboardLangCode;
  shortLabel: string;
  label: string;
  nativeLabel: string;
  bcp47: string;
  dir: "ltr" | "rtl";
  placeholder: string;
  quickReplies: readonly string[];
}

export const DEFAULT_CHAT_KEYBOARD_LANG: ChatKeyboardLangCode = "en-IN";

export const CHAT_KEYBOARD_LANGUAGES: readonly ChatKeyboardLanguage[] = [
  {
    code: "en-IN",
    shortLabel: "EN",
    label: "English",
    nativeLabel: "English",
    bcp47: "en-IN",
    dir: "ltr",
    placeholder: "Message...",
    quickReplies: [
      "Good morning!",
      "Thank you",
      "Okay, noted",
      "Homework submitted",
      "Present today",
      "Please call me",
    ],
  },
  {
    code: "hi-IN",
    shortLabel: "हिं",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    bcp47: "hi-IN",
    dir: "ltr",
    placeholder: "Hinglish ya हिन्दी mein likhein...",
    quickReplies: [
      "सुप्रभात!",
      "नमस्ते",
      "धन्यवाद",
      "ठीक है",
      "होमवर्क हो गया है",
      "कृपया कॉल करें",
    ],
  },
  {
    code: "bn-IN",
    shortLabel: "বাং",
    label: "Bengali",
    nativeLabel: "বাংলা",
    bcp47: "bn-IN",
    dir: "ltr",
    placeholder: "বাংলা বা Banglish লিখুন...",
    quickReplies: [
      "সুপ্রভাত!",
      "নমস্কার",
      "ধন্যবাদ",
      "ঠিক আছে",
      "হোমওয়ার্ক জমা হয়েছে",
      "দয়া করে কল করুন",
    ],
  },
  {
    code: "ta-IN",
    shortLabel: "தமி",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    bcp47: "ta-IN",
    dir: "ltr",
    placeholder: "தமிழ் அல்லது Tanglish...",
    quickReplies: [
      "காலை வணக்கம்!",
      "வணக்கம்",
      "நன்றி",
      "சரி",
      "வீட்டுப்பாடம் முடிந்தது",
      "அழைக்கவும்",
    ],
  },
  {
    code: "te-IN",
    shortLabel: "తెలు",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    bcp47: "te-IN",
    dir: "ltr",
    placeholder: "తెలుగు లేదా Tenglish...",
    quickReplies: [
      "శుభోదయం!",
      "నమస్కారం",
      "ధన్యవాదాలు",
      "సరే",
      "హోమ్‌వర్క్ పూర్తయింది",
      "దయచేసి కాల్ చేయండి",
    ],
  },
  {
    code: "mr-IN",
    shortLabel: "मरा",
    label: "Marathi",
    nativeLabel: "मराठी",
    bcp47: "mr-IN",
    dir: "ltr",
    placeholder: "मराठी किंवा Roman madhe liha...",
    quickReplies: [
      "सुप्रभात!",
      "नमस्कार",
      "धन्यवाद",
      "ठीक आहे",
      "गृहपाठ पूर्ण झाला",
      "कृपया कॉल करा",
    ],
  },
  {
    code: "ur-PK",
    shortLabel: "اردو",
    label: "Urdu",
    nativeLabel: "اردو",
    bcp47: "ur-PK",
    dir: "rtl",
    placeholder: "اردو یا Roman Urdu لکھیں...",
    quickReplies: [
      "السلام علیکم",
      "صبح بخیر!",
      "شکریہ",
      "ٹھیک ہے",
      "ہوم ورک مکمل ہے",
      "براہ کرم کال کریں",
    ],
  },
  {
    code: "ar-SA",
    shortLabel: "عر",
    label: "Arabic",
    nativeLabel: "العربية",
    bcp47: "ar-SA",
    dir: "rtl",
    placeholder: "اكتب بالعربية...",
    quickReplies: [
      "السلام عليكم",
      "صباح الخير!",
      "شكراً لك",
      "حسناً",
      "تم تسليم الواجب",
      "يرجى الاتصال",
    ],
  },
];

export function resolveChatKeyboardLanguage(raw?: string | null): ChatKeyboardLanguage {
  const match = CHAT_KEYBOARD_LANGUAGES.find((l) => l.code === raw);
  return match ?? CHAT_KEYBOARD_LANGUAGES[0]!;
}

const PHONETIC_LEXICON: Record<Exclude<ChatKeyboardLangCode, "en-IN">, ReadonlyArray<readonly [string, string]>> = {
  "hi-IN": [
    ["namaste", "नमस्ते"],
    ["namaskar", "नमस्कार"],
    ["suprabhat", "सुप्रभात"],
    ["dhanyawad", "धन्यवाद"],
    ["shukriya", "शुक्रिया"],
    ["kaise", "कैसे"],
    ["kaisi", "कैसी"],
    ["aap", "आप"],
    ["tum", "तुम"],
    ["main", "मैं"],
    ["mera", "मेरा"],
    ["meri", "मेरी"],
    ["hai", "है"],
    ["hain", "हैं"],
    ["nahi", "नहीं"],
    ["haan", "हाँ"],
    ["ji", "जी"],
    ["theek", "ठीक"],
    ["thik", "ठीक"],
    ["acha", "अच्छा"],
    ["accha", "अच्छा"],
    ["bahut", "बहुत"],
    ["kya", "क्या"],
    ["kab", "कब"],
    ["kahan", "कहाँ"],
    ["kyun", "क्यों"],
    ["kal", "कल"],
    ["aaj", "आज"],
    ["abhi", "अभी"],
    ["subah", "सुबह"],
    ["shaam", "शाम"],
    ["raat", "रात"],
    ["school", "स्कूल"],
    ["teacher", "शिक्षक"],
    ["sir", "सर"],
    ["maam", "मैम"],
    ["student", "छात्र"],
    ["bachcha", "बच्चा"],
    ["bachche", "बच्चे"],
    ["class", "कक्षा"],
    ["homework", "होमवर्क"],
    ["exam", "परीक्षा"],
    ["fees", "फ़ीस"],
    ["bus", "बस"],
    ["chutti", "छुट्टी"],
    ["absent", "अनुपस्थित"],
    ["present", "उपस्थित"],
    ["call", "कॉल"],
    ["madad", "मदद"],
    ["maaf", "माफ़"],
    ["kripya", "कृपया"],
    ["samay", "समय"],
    ["kaam", "काम"],
    ["ho", "हो"],
    ["gaya", "गया"],
    ["gayi", "गयी"],
    ["milenge", "मिलेंगे"],
    ["bhej", "भेज"],
    ["bhejo", "भेजो"],
    ["karo", "करो"],
    ["karen", "करें"],
  ],
  "bn-IN": [
    ["nomoskar", "নমস্কার"],
    ["assalamualaikum", "আসসালামু আলাইকুম"],
    ["salam", "সালাম"],
    ["suprabhat", "সুপ্রভাত"],
    ["dhonyobad", "ধন্যবাদ"],
    ["dhanyawad", "ধন্যবাদ"],
    ["kemon", "কেমন"],
    ["acho", "আছো"],
    ["achen", "আছেন"],
    ["ami", "আমি"],
    ["tumi", "তুমি"],
    ["apni", "আপনি"],
    ["bhalo", "ভালো"],
    ["valo", "ভালো"],
    ["thik", "ঠিক"],
    ["ache", "আছে"],
    ["nai", "নাই"],
    ["na", "না"],
    ["ha", "হ্যাঁ"],
    ["haan", "হ্যাঁ"],
    ["ki", "কি"],
    ["kobe", "কবে"],
    ["kothay", "কোথায়"],
    ["keno", "কেন"],
    ["aj", "আজ"],
    ["aaj", "আজ"],
    ["kal", "কাল"],
    ["ekhon", "এখন"],
    ["school", "স্কুল"],
    ["teacher", "শিক্ষক"],
    ["sir", "স্যার"],
    ["mam", "ম্যাম"],
    ["class", "ক্লাস"],
    ["homework", "হোমওয়ার্ক"],
    ["exam", "পরীক্ষা"],
    ["porikkha", "পরীক্ষা"],
    ["fees", "ফি"],
    ["bus", "বাস"],
    ["chuti", "ছুটি"],
    ["call", "কল"],
    ["sahajjo", "সাহায্য"],
    ["doya", "দয়া"],
    ["kore", "করে"],
    ["hoye", "হয়ে"],
    ["geche", "গেছে"],
    ["pathao", "পাঠাও"],
    ["pathan", "পাঠান"],
    ["koro", "করো"],
    ["korun", "করুন"],
  ],
  "ta-IN": [
    ["vanakkam", "வணக்கம்"],
    ["nandri", "நன்றி"],
    ["eppadi", "எப்படி"],
    ["irukkeenga", "இருக்கீங்க"],
    ["nalla", "நல்ல"],
    ["sari", "சரி"],
    ["illa", "இல்லை"],
    ["illai", "இல்லை"],
    ["aam", "ஆம்"],
    ["naan", "நான்"],
    ["neenga", "நீங்க"],
    ["inniki", "இன்னைக்கு"],
    ["naalai", "நாளை"],
    ["ippo", "இப்போ"],
    ["school", "பள்ளி"],
    ["palli", "பள்ளி"],
    ["teacher", "ஆசிரியர்"],
    ["class", "வகுப்பு"],
    ["homework", "வீட்டுப்பாடம்"],
    ["exam", "தேர்வு"],
    ["fees", "கட்டணம்"],
    ["bus", "பேருந்து"],
    ["vidumurai", "விடுமுறை"],
    ["call", "அழைப்பு"],
    ["udhavi", "உதவி"],
    ["mannikkavum", "மன்னிக்கவும்"],
    ["mudinjathu", "முடிந்தது"],
    ["anuppu", "அனுப்பு"],
  ],
  "te-IN": [
    ["namaskaram", "నమస్కారం"],
    ["shubhodayam", "శుభోదయం"],
    ["dhanyavadalu", "ధన్యవాదాలు"],
    ["ela", "ఎలా"],
    ["unnaru", "ఉన్నారు"],
    ["bagunnanu", "బాగున్నాను"],
    ["sare", "సరే"],
    ["kadu", "కాదు"],
    ["ledu", "లేదు"],
    ["avunu", "అవును"],
    ["nenu", "నేను"],
    ["meeru", "మీరు"],
    ["eroju", "ఈరోజు"],
    ["repu", "రేపు"],
    ["ippudu", "ఇప్పుడు"],
    ["school", "పాఠశాల"],
    ["teacher", "ఉపాధ్యాయుడు"],
    ["class", "తరగతి"],
    ["homework", "హోమ్‌వర్క్"],
    ["exam", "పరీక్ష"],
    ["fees", "ఫీజు"],
    ["bus", "బస్సు"],
    ["selavu", "సెలవు"],
    ["call", "కాల్"],
    ["sahayam", "సహాయం"],
    ["kshaminchandi", "క్షమించండి"],
    ["ayindi", "అయింది"],
    ["pampandi", "పంపండి"],
  ],
  "mr-IN": [
    ["namaskar", "नमस्कार"],
    ["suprabhat", "सुप्रभात"],
    ["dhanyawad", "धन्यवाद"],
    ["kase", "कसे"],
    ["ahat", "आहात"],
    ["mi", "मी"],
    ["tumhi", "तुम्ही"],
    ["changla", "चांगला"],
    ["thik", "ठीक"],
    ["aahe", "आहे"],
    ["nahi", "नाही"],
    ["ho", "हो"],
    ["aaj", "आज"],
    ["udya", "उद्या"],
    ["aata", "आता"],
    ["shala", "शाळा"],
    ["school", "शाळा"],
    ["teacher", "शिक्षक"],
    ["class", "वर्ग"],
    ["homework", "गृहपाठ"],
    ["exam", "परीक्षा"],
    ["fees", "फी"],
    ["bus", "बस"],
    ["sutti", "सुट्टी"],
    ["call", "कॉल"],
    ["madat", "मदत"],
    ["krupaya", "कृपया"],
    ["zhala", "झाला"],
    ["pathva", "पाठवा"],
  ],
  "ur-PK": [
    ["assalamualaikum", "السلام علیکم"],
    ["salam", "سلام"],
    ["subah", "صبح بخیر"],
    ["shukriya", "شکریہ"],
    ["kaise", "کیسے"],
    ["hain", "ہیں"],
    ["main", "میں"],
    ["aap", "آپ"],
    ["theek", "ٹھیک"],
    ["accha", "اچھا"],
    ["nahi", "نہیں"],
    ["haan", "ہاں"],
    ["ji", "جی"],
    ["aaj", "آج"],
    ["kal", "کل"],
    ["abhi", "ابھی"],
    ["school", "اسکول"],
    ["teacher", "استاد"],
    ["class", "کلاس"],
    ["homework", "ہوم ورک"],
    ["exam", "امتحان"],
    ["fees", "فیس"],
    ["bus", "بس"],
    ["chutti", "چھٹی"],
    ["call", "کال"],
    ["madad", "مدد"],
    ["maaf", "معاف"],
    ["meharbani", "مہربانی"],
    ["mukammal", "مکمل"],
    ["bhejen", "بھیجیں"],
  ],
  "ar-SA": [
    ["salam", "السلام عليكم"],
    ["assalamualaikum", "السلام عليكم"],
    ["marhaba", "مرحباً"],
    ["sabah", "صباح الخير"],
    ["masa", "مساء الخير"],
    ["shukran", "شكراً"],
    ["afwan", "عفواً"],
    ["naaam", "نعم"],
    ["la", "لا"],
    ["ana", "أنا"],
    ["anta", "أنت"],
    ["kaifa", "كيف"],
    ["tamam", "تمام"],
    ["alyawm", "اليوم"],
    ["ghadan", "غداً"],
    ["madrasa", "مدرسة"],
    ["school", "مدرسة"],
    ["ustaz", "أستاذ"],
    ["teacher", "معلم"],
    ["class", "صف"],
    ["homework", "واجب"],
    ["exam", "امتحان"],
    ["bus", "حافلة"],
    ["call", "اتصال"],
    ["musaaada", "مساعدة"],
    ["minfadlak", "من فضلك"],
    ["tayyib", "طيب"],
    ["hasanan", "حسناً"],
  ],
};

// Minimal rule-based phonetic mapper fallback for unlisted Hindi/Marathi words
const DEVANAGARI_DIGRAPHS: ReadonlyArray<readonly [string, string]> = [
  ["kh", "ख"],
  ["gh", "घ"],
  ["ch", "च"],
  ["jh", "झ"],
  ["th", "थ"],
  ["dh", "ध"],
  ["ph", "फ"],
  ["bh", "भ"],
  ["sh", "श"],
  ["ng", "ंग"],
];

const DEVANAGARI_CHARS: Record<string, string> = {
  a: "ा",
  i: "ि",
  u: "ु",
  e: "े",
  o: "ो",
  k: "क",
  g: "ग",
  c: "क",
  j: "ज",
  t: "त",
  d: "द",
  n: "न",
  p: "प",
  f: "फ",
  b: "ब",
  m: "म",
  y: "य",
  r: "र",
  l: "ल",
  v: "व",
  w: "व",
  s: "स",
  h: "ह",
  z: "ज़",
};

const BENGALI_DIGRAPHS: ReadonlyArray<readonly [string, string]> = [
  ["kh", "খ"],
  ["gh", "ঘ"],
  ["ch", "চ"],
  ["jh", "ঝ"],
  ["th", "থ"],
  ["dh", "ধ"],
  ["ph", "ফ"],
  ["bh", "ভ"],
  ["sh", "শ"],
];

const BENGALI_CHARS: Record<string, string> = {
  a: "া",
  i: "ি",
  u: "ু",
  e: "ে",
  o: "ো",
  k: "ক",
  g: "গ",
  c: "ক",
  j: "জ",
  t: "ত",
  d: "দ",
  n: "ন",
  p: "প",
  f: "ফ",
  b: "ব",
  m: "ম",
  y: "য",
  r: "র",
  l: "ল",
  v: "ভ",
  w: "ও",
  s: "স",
  h: "হ",
};

function ruleTransliterate(
  word: string,
  digraphs: ReadonlyArray<readonly [string, string]>,
  chars: Record<string, string>,
  leadingVowels: Record<string, string>,
): string {
  const lower = word.toLowerCase();
  if (!/^[a-z]{2,20}$/.test(lower)) return "";
  let out = "";
  let i = 0;
  while (i < lower.length) {
    if (i === 0 && leadingVowels[lower[i]!]) {
      out += leadingVowels[lower[i]!];
      i += 1;
      continue;
    }
    const pair = lower.slice(i, i + 2);
    const dig = digraphs.find(([k]) => k === pair);
    if (dig) {
      out += dig[1];
      i += 2;
      continue;
    }
    const ch = chars[lower[i]!];
    if (ch) out += ch;
    i += 1;
  }
  return out;
}

export function extractCurrentTypingWord(draft: string): string {
  const trimmedEnd = draft;
  if (!trimmedEnd || /\s$/.test(trimmedEnd)) return "";
  const parts = trimmedEnd.split(/\s+/);
  return parts[parts.length - 1] ?? "";
}

/**
 * Returns zero-cost offline transliteration and prefix suggestions for the active language.
 */
export function getLanguageSuggestions(
  langCode: ChatKeyboardLangCode,
  draft: string,
  limit = 6,
): string[] {
  if (langCode === "en-IN") return [];
  const word = extractCurrentTypingWord(draft).toLowerCase();
  if (!word || !/^[a-z]+$/.test(word)) return [];

  const entries = PHONETIC_LEXICON[langCode] ?? [];
  const seen = new Set<string>();
  const results: string[] = [];

  for (const [roman, script] of entries) {
    if (roman === word && !seen.has(script)) {
      seen.add(script);
      results.push(script);
    }
  }
  for (const [roman, script] of entries) {
    if (roman.startsWith(word) && roman !== word && !seen.has(script)) {
      seen.add(script);
      results.push(script);
      if (results.length >= limit) return results;
    }
  }

  if (results.length < limit && word.length >= 2) {
    let generated = "";
    if (langCode === "hi-IN" || langCode === "mr-IN") {
      generated = ruleTransliterate(word, DEVANAGARI_DIGRAPHS, DEVANAGARI_CHARS, {
        a: "अ",
        e: "ए",
        i: "इ",
        o: "ओ",
        u: "उ",
      });
    } else if (langCode === "bn-IN") {
      generated = ruleTransliterate(word, BENGALI_DIGRAPHS, BENGALI_CHARS, {
        a: "আ",
        e: "এ",
        i: "ই",
        o: "ও",
        u: "উ",
      });
    }
    if (generated && !seen.has(generated)) {
      results.push(generated);
    }
  }

  return results.slice(0, limit);
}

export function replaceLastWord(draft: string, replacement: string): string {
  const match = draft.match(/^(.*?)(\S+)$/s);
  if (!match) return `${draft}${replacement} `;
  return `${match[1]}${replacement} `;
}
