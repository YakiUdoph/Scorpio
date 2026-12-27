/** Text normalisation shared by captions and recognised speech. */
const STOP = new Set(
  ("a an the and or but nor so if then than that this these those there here it its he she his her hers him " +
    "they them their theirs we us our ours you your yours i me my mine who whom whose which what when where why how " +
    "is am are was were be been being do does did doing done have has had having will would shall should can could may " +
    "might must not no yes oh uh um er ah hmm mm of to in on at by for from with as into onto up down out off over about " +
    "just very too also all some any get got go going want like well okay right now know").split(" "),
);

const REPLACE: Record<string, string> = {
  "won't": "will not", "can't": "can not", cannot: "can not", "shan't": "shall not",
  gonna: "going to", wanna: "want to", gotta: "got to", kinda: "kind of", sorta: "sort of",
  cuz: "because", "'cause": "because", ok: "okay", alright: "all right",
  "mr.": "mister", mr: "mister", "mrs.": "missus", mrs: "missus", "dr.": "doctor", dr: "doctor",
  vs: "versus", "vs.": "versus",
};

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9,
};
const TEENS: Record<string, number> = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, tenth: 10, eleventh: 11, twelfth: 12,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  twentieth: 20, thirtieth: 30,
};
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000, million: 1e6, billion: 1e9 };

export const isNumberWord = (w: string | undefined) =>
  w !== undefined && (w in UNITS || w in TEENS || w in TENS || w in SCALES);

/** "twenty twenty-five" and "2025" become the same token, as do "twelve hundred" and "1,200". */
function joinNumbers(words: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    if (!isNumberWord(words[i])) {
      out.push(words[i++]);
      continue;
    }
    let total = 0;
    let part = 0;
    let last: "unit" | "teen" | "tens" | "scale" | null = null;
    const flush = () => {
      if (last) out.push(String(total + part));
      total = 0;
      part = 0;
      last = null;
    };
    for (; i < words.length; i++) {
      const w = words[i];
      if (w === "and" && last === "scale" && isNumberWord(words[i + 1])) continue;
      if (w in UNITS) {
        if (last === "unit" || last === "teen") flush();
        part += UNITS[w];
        last = "unit";
      } else if (w in TEENS || w in TENS) {
        const value = w in TEENS ? TEENS[w] : TENS[w];
        if (last === "teen" || last === "tens" || last === "unit") {
          // A spoken year: "nineteen eighty", "twenty twenty".
          if (total === 0 && part >= 10 && part <= 99) part *= 100;
          else flush();
        }
        part += value;
        last = w in TEENS ? "teen" : "tens";
      } else if (w in SCALES) {
        const scale = SCALES[w];
        if (scale === 100) part = (part || 1) * 100;
        else {
          total += (part || 1) * scale;
          part = 0;
        }
        last = "scale";
      } else break;
    }
    flush();
  }
  return out;
}

function stem(w: string): string {
  if (w.length < 5 || /\d/.test(w)) return w.length === 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
  if (w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.endsWith("ing") && w.length > 6) return w.slice(0, -3);
  if (w.endsWith("ed") && w.length > 5) return w.slice(0, -2);
  if (w.endsWith("es") && w.length > 5) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  if (w.endsWith("e")) return w.slice(0, -1);
  return w;
}

export type Token = { key: string; content: boolean };

const SUFFIX: Record<string, string> = { re: " are", ll: " will", ve: " have", m: " am", s: "", d: "" };

/** Lower-case, expand and split text into plain words. The slow part, so callers can keep the result. */
export function splitWords(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`]/g, "'")
    .replace(/(\d)[,\u00a0](?=\d{3}\b)/g, "$1")
    .replace(/([$£€])\s?(\d+(?:\.\d+)?)/g, (_, s: string, n: string) =>
      `${n} ${s === "$" ? "dollars" : s === "£" ? "pounds" : "euros"}`)
    .replace(/%/g, " percent ")
    .replace(/&/g, " and ")
    .replace(/(\d+)(?:st|nd|rd|th)\b/g, "$1")
    .split(/[^\p{L}\p{N}'.]+/u)
    .flatMap((w) => (REPLACE[w] ?? w.replace(/n't$/, " not").replace(/'(s|re|ll|ve|d|m)$/, (_, x: string) => SUFFIX[x])).split(" "))
    .map((w) => (/^\d+\.\d+$/.test(w) ? w : w.replace(/[.']/g, "")))
    .filter(Boolean);
}

export function toTokens(words: string[]): Token[] {
  return joinNumbers(words).map((w) => ({ key: stem(w), content: !STOP.has(w) && !(w.length === 1 && !/\d/.test(w)) }));
}

export const tokenize = (text: string): Token[] => toTokens(splitWords(text));

/** Remove parts of a caption that describe sound or name a speaker instead of quoting speech. */
export function spokenText(caption: string): string {
  return caption
    .replace(/<[^>]*>|\{\\[^}]*\}/g, "")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[♪♫#]+[^♪♫#]*[♪♫#]+/g, " ")
    .replace(/[♪♫]/g, " ")
    .replace(/^\s*(?:-\s*)?\p{Lu}[\p{Lu}\p{N} .'-]{1,24}:\s/gmu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  // Trim what is equal at both ends. Unrelated words are settled here without the full table.
  let from = 0;
  while (from < a.length && a[from] === b[from]) from++;
  let drop = 0;
  while (drop < Math.min(a.length, b.length) - from && a[a.length - 1 - drop] === b[b.length - 1 - drop]) drop++;
  a = a.slice(from, a.length - drop);
  b = b.slice(from, b.length - drop);
  if (!a || !b || max === 1) return Math.max(a.length, b.length) <= max;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (row[j] < best) best = row[j];
    }
    if (best > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}

/** Same word, allowing for one or two misheard letters in longer words. Numbers must be equal. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const shorter = Math.min(a.length, b.length);
  return shorter >= 5 && within(a, b, shorter >= 8 ? 2 : 1) && !/\d/.test(a + b);
}
