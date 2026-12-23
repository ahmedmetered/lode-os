// Formulas outside the browser: Word gets real equations, PowerPoint gets readable text. KaTeX, which
// draws them on the page, reads the LaTeX here too, so whatever shows on screen can be exported.
import katex from "katex";
import {
  Math as WordMath, MathFraction, MathRadical, MathRun, MathSubScript, MathSubSuperScript, MathSuperScript, type MathComponent,
} from "docx";

interface El { tag: string; attrs: string; kids: (El | string)[] }

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
  e[0] !== "#" ? ENTITY[e] ?? m : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))));

/** KaTeX's MathML as a tree, or null when it isn't a formula KaTeX knows. */
function parse(tex: string): El | null {
  let html: string;
  try { html = katex.renderToString(tex, { output: "mathml", throwOnError: true, strict: "ignore", displayMode: true }); } catch { return null; }
  const root: El = { tag: "", attrs: "", kids: [] }, open = [root];
  for (const [, close, tag, attrs, self, text] of html.matchAll(/<(\/?)([a-z]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    const top = open[open.length - 1];
    if (text !== undefined) top.kids.push(decode(text));
    else if (close) open.pop();
    else {
      const el: El = { tag, attrs, kids: [] };
      top.kids.push(el);
      if (!self) open.push(el);
    }
  }
  const find = (e: El): El | null => (e.tag === "semantics" ? e : e.kids.reduce<El | null>((f, k) => f ?? (typeof k === "string" ? null : find(k)), null));
  const sem = find(root);
  return sem && { ...sem, kids: sem.kids.slice(0, 1) }; // the second one is the LaTeX itself
}

export const isFormula = (tex: string) => parse(tex) !== null;

const els = (e: El) => e.kids.filter((k): k is El => typeof k !== "string");
const raw = (e: El): string => e.kids.map((k) => (typeof k === "string" ? k : raw(k))).join("");
// Marks that only steer how a formula is set: applied functions, invisible times, zero-width spaces.
const tidy = (s: string) => s.replace(/[\u2061-\u2064\u200b]/g, "").replace(/[\u00a0\u2000-\u200a\u202f\u205f]/g, " ");

const UP: Record<string, string> = Object.fromEntries([..."0123456789+-−=()ni"].map((c, i) => [c, [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁼⁽⁾ⁿⁱ"][i]]));
const DOWN: Record<string, string> = Object.fromEntries([..."0123456789+-−=()"].map((c, i) => [c, [..."₀₁₂₃₄₅₆₇₈₉₊₋₋₌₍₎"][i]]));
/** x², x₁, or x^(a+b), V_bat when there are no such small letters. */
const small = (s: string, map: Record<string, string>, sign: string) => {
  const t = s.replace(/\s+/g, "");
  if (!t) return "";
  if (t === "∘" && sign === "^") return "°";
  if ([...t].every((c) => map[c])) return [...t].map((c) => map[c]).join("");
  return sign + (/^[\p{L}\p{N}]+$/u.test(t) || t.length === 1 ? t : `(${s.trim()})`);
};
const ACCENT: Record<string, string> = { "→": "\u20d7", "⃗": "\u20d7", "^": "\u0302", "ˆ": "\u0302", "ˉ": "\u0304", "¯": "\u0304", "‾": "\u0304", "~": "\u0303", "˜": "\u0303", "˙": "\u0307", "¨": "\u0308" };
/** The letter with its mark (x̄, v⃗), or null when the mark isn't one, or stands over a whole expression. */
const accented = (e: El): string | null => {
  const [base, over] = els(e), mark = ACCENT[raw(over).trim()], b = tidy(raw(base)).trim();
  return mark && ([...b].length === 1 || (mark === "\u0304" && /^[\p{L}\p{N}]+$/u.test(b))) ? [...b].map((c) => c + mark).join("") : null;
};
const group = (s: string) => (/^[\p{L}\p{N}\p{M}.,_]+$/u.test(s.trim()) ? s.trim() : `(${s.trim()})`);

function toText(e: El | string): string {
  if (typeof e === "string") return tidy(e);
  const k = els(e);
  switch (e.tag) {
    case "mo": {
      const s = tidy(raw(e));
      return /^[=≈≃≡≠<>≤≥≪≫∝+−±×·∼→⇒⇔⟹⟺↔⟶∈≷]$/u.test(s) && !/stretchy|form="prefix"/.test(e.attrs) ? ` ${s} ` : s === "," ? ", " : s;
    }
    case "mspace": return /linebreak/.test(e.attrs) ? " " : /width="(0\.1|0\.2|-)/.test(e.attrs) ? "" : " ";
    case "mphantom": return "";
    case "mfrac": return `${group(toText(k[0]))}/${group(toText(k[1]))}`;
    case "msqrt": { const s = e.kids.map(toText).join("").trim(); return `√${group(s)}`; }
    case "mroot": return `${small(toText(k[1]), UP, "")}√${group(toText(k[0]))}`;
    case "msup": return toText(k[0]) + small(toText(k[1]), UP, "^");
    case "msub": return toText(k[0]) + small(toText(k[1]), DOWN, "_");
    case "msubsup": case "munderover": return toText(k[0]) + small(toText(k[1]), DOWN, "_") + small(toText(k[2]), UP, "^") + (/^[∑∏∫]$/u.test(toText(k[0]).trim()) ? " " : "");
    case "mover": {
      const one = accented(e);
      if (one) return one;
      const over = toText(k[1]).trim();
      return /^[⏞‾¯ˉ^ˆ~˜→]?$/u.test(over) ? toText(k[0]) : `${toText(k[0])} (${over}) `;
    }
    case "munder": {
      const under = toText(k[1]).trim();
      return /^[⏟_‾]?$/u.test(under) ? toText(k[0]) : /^(∑|∏|∫|lim|max|min|sup|inf)$/u.test(toText(k[0]).trim()) ? toText(k[0]).trim() + small(under, DOWN, "_") + " " : `${toText(k[0])} (${under}) `;
    }
    case "mtable": return k.map((r) => els(r).map((c) => toText(c).trim()).filter(Boolean).join("  ")).join("; ");
    default: return e.kids.map(toText).join("");
  }
}

/** A formula on one line: "P = V² / R" for P = \frac{V^2}{R}. What KaTeX can't read stays as written. */
export function formulaText(tex: string): string {
  const e = parse(tex);
  return e ? toText(e).replace(/\s+/g, " ").replace(/\s+([,;.)\]])/g, "$1").replace(/(^|[(=,] ?)([−+]) /g, "$1$2").trim() : tex.trim();
}

function toWord(e: El | string): MathComponent[] {
  if (typeof e === "string") return tidy(e) ? [new MathRun(tidy(e))] : [];
  const k = els(e), at = (i: number) => toWord(k[i]);
  switch (e.tag) {
    case "mi": case "mn": case "mo": case "mtext": case "mspace": { const s = toText(e); return s ? [new MathRun(s)] : []; }
    case "mphantom": return [];
    case "mfrac": return [new MathFraction({ numerator: at(0), denominator: at(1) })];
    case "msqrt": return [new MathRadical({ children: e.kids.flatMap(toWord) })];
    case "mroot": return [new MathRadical({ children: at(0), degree: at(1) })];
    case "msup": return [new MathSuperScript({ children: at(0), superScript: at(1) })];
    case "msub": return [new MathSubScript({ children: at(0), subScript: at(1) })];
    case "msubsup": case "munderover": return [new MathSubSuperScript({ children: at(0), subScript: at(1), superScript: at(2) })];
    case "mover": case "munder": case "mtable": {
      // Word's own accents and matrices aren't in the library: the same words as on one line.
      const s = toText(e);
      return s ? [new MathRun(s)] : [];
    }
    default: return e.kids.flatMap(toWord);
  }
}

/** A Word equation, or null when KaTeX can't read the formula. */
export function wordFormula(tex: string): WordMath | null {
  const e = parse(tex);
  return e && new WordMath({ children: toWord(e) });
}
