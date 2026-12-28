// What to suggest, and finding a place by name. Only plain values in and out (no screen code), so it can be tested alone.

// ------------------------------------------------------------------ the one strong suggestion after a visit
export const partOfDay = (hour) => (hour < 12 ? "morning" : hour < 16 ? "day" : "evening");
export const isSight = (l) => l.category === "sight" || l.category === "nature";

// The nearest standout, where suiting this time of day is worth WORTH_KM of extra travel: Amber Fort next door beats a
// palace across the city at any hour. It is shown large, so one with a photo comes first.
// `seen`: ids already opened or put aside; when all have been, start again.
const WORTH_KM = 3;
export function strongest(list, hour, seen = []) {
  const all = list.filter((l) => isSight(l) && l.must_visit && l.km != null);
  const left = all.filter((l) => !seen.includes(l.id));
  const part = partOfDay(hour), cost = (l) => l.km + (l.best === part ? 0 : WORTH_KM) + (l.image ? 0 : 1000);
  return (left.length ? left : all).sort((a, b) => cost(a) - cost(b))[0] || null;
}

// ------------------------------------------------------------------ advice while inside
// One suggestion, always with its reason, or null when there is nothing worth saying.
//   zones: [{id, name, level}]   recommend: what staff switched on   mine: the zone the visitor is in, or null
export function advice(zones, recommend, mine) {
  const LEVELS = ["green", "amber", "red"], level = (id) => LEVELS.indexOf(zones.find((z) => z.id === id)?.level);
  if (recommend?.zone && recommend.zone !== mine) {
    const busy = (recommend.busy || []).filter((id) => id !== recommend.zone && level(id) > level(recommend.zone));      // only when it's true
    return { by: "staff", zone: recommend.zone, busy };
  }
  const here = level(mine) > 0 ? [mine] : zones.filter((z) => z.level === "red").map((z) => z.id);
  return here.length && zones.some((z) => z.level === "green" && z.id !== mine) ? { by: "app", zone: null, busy: here } : null;
}

// ------------------------------------------------------------------ search
// Words people use for the same thing, in English and Hindi. A place that has one of them is found by all of them.
const SAME = [
  ["toilet", "toilets", "washroom", "restroom", "bathroom", "loo", "wc", "शौचालय", "टॉयलेट"],
  ["water", "drinking", "पानी"],
  ["first", "aid", "medical", "doctor", "medicine", "प्राथमिक", "डॉक्टर"],
  ["food", "eat", "cafe", "canteen", "restaurant", "snacks", "chai", "tea", "thali", "sweets", "खाना", "चाय"],
  ["gate", "exit", "entrance", "way", "out", "door", "गेट", "निकास", "प्रवेश"],
  ["shop", "shopping", "souvenir", "bazaar", "market", "emporium", "दुकान", "बाज़ार"],
  ["temple", "mandir", "मंदिर"], ["museum", "संग्रहालय"], ["fort", "qila", "kila", "किला"], ["palace", "mahal", "महल"],
  ["cloakroom", "luggage", "bags", "locker", "सामान"], ["parking", "car", "पार्किंग"],
];
const SKIP = new Set(["the", "a", "to", "of", "is", "where", "go", "find", "near", "me"]);

export const words = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const SAME_WORDS = SAME.map((g) => g.flatMap(words));

// letters to change to get from a to b (two swapped letters count as one), or more than `most`
function typos(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let two = [], one = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) {
      now[j] = Math.min(one[j] + 1, now[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) now[j] = Math.min(now[j], two[j - 2] + 1);
    }
    two = one; one = now;
  }
  return one[b.length];
}

function wordScore(want, have) {
  if (have === want) return 5;
  if (have.startsWith(want)) return 4;
  if (want.length > 2 && have.includes(want)) return 3;
  const most = want.length >= 7 ? 2 : want.length >= 4 ? 1 : 0;
  return most && (typos(want, have, most) <= most || typos(want, have.slice(0, want.length), most) <= most) ? 2 : 0;
}

// items: [{names: [text in any language], about: [longer text]}]. Returns those that match every word, best first.
export function search(items, query) {
  let asked = words(query);
  const real = asked.filter((w) => !SKIP.has(w));
  if (real.length) asked = real;
  if (!asked.length) return [];
  const hits = [];
  items.forEach((item, i) => {
    const names = item.names.flatMap(words), about = (item.about || []).flatMap(words);
    const alike = SAME_WORDS.filter((g) => g.some((w) => names.includes(w))).flat();
    let total = 0;
    for (const w of asked) {
      const best = Math.max(0, ...names.map((h) => wordScore(w, h) * 2), ...alike.map((h) => wordScore(w, h) * 1.5), ...about.map((h) => (w.length > 2 && h.startsWith(w) ? 1 : 0)));
      if (!best) return;
      total += best;
    }
    hits.push({ item, total, i });
  });
  return hits.sort((a, b) => b.total - a.total || a.i - b.i).map((h) => h.item);
}
