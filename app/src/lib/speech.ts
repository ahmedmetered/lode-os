// Notes turned into sentences a voice can read. Formulas are said in words when they are short
// enough to follow by ear; longer ones are only announced, because they have to be seen.
type Lang = "it" | "en";

const GREEK = "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi rho sigma tau phi varphi chi psi omega".split(" ");
const W: Record<Lang, Record<string, string>> = {
  en: {
    over: "over", squared: "squared", cubed: "cubed", power: "to the power of", root: "square root of", sum: "sum of", int: "integral of", partial: "partial", inf: "infinity",
    eq: "equals", approx: "is about", le: "is at most", ge: "is at least", lt: "is less than", gt: "is greater than", ne: "is not equal to", times: "times", plus: "plus", minus: "minus", pm: "plus or minus", to: "to", range: "to", about: "about", percent: "percent",
    formula: "There is a formula here: see the page.", table: "There is a table here: see the page.", code: "There is code here: see the page.", dot: "dot", bar: "bar", hat: "hat", slide: "Slide",
  },
  it: {
    over: "fratto", squared: "al quadrato", cubed: "al cubo", power: "elevato a", root: "radice quadrata di", sum: "somma di", int: "integrale di", partial: "derivata parziale", inf: "infinito",
    eq: "uguale a", approx: "circa", le: "minore o uguale a", ge: "maggiore o uguale a", lt: "minore di", gt: "maggiore di", ne: "diverso da", times: "per", plus: "più", minus: "meno", pm: "più o meno", to: "tende a", range: "a", about: "circa", percent: "per cento",
    formula: "Qui c'è una formula: guardala nella pagina.", table: "Qui c'è una tabella: guardala nella pagina.", code: "Qui c'è del codice: guardalo nella pagina.", dot: "punto", bar: "segnato", hat: "cappello", slide: "Slide",
  },
};

/** A formula in words, or null when it is too long or uses something with no short reading. */
export function sayTex(tex: string, lang: Lang): string | null {
  const w = W[lang];
  let s = tex.trim();
  if (/\\begin|\\\\|&|matrix|cases/.test(s)) return null;
  s = s.replace(/\\(left|right|big|Big|bigg|Bigg|displaystyle|quad|qquad|limits|nolimits)(?![a-zA-Z])/g, " ").replace(/\\[,;:! ]|~/g, " ").replace(/\{,\}/g, ",").replace(/\\%/g, ` ${w.percent} `).replace(/\\([€$#_&])/g, " $1 ");
  // "400–1000": a range, not a subtraction. And "≈ 60" on its own is "about 60".
  s = s.replace(/\\text\{\s*[-–—]+\s*\}|--+|[–—]/g, ` ${w.range} `).replace(/^\s*(\\(approx|simeq|sim)(?![a-zA-Z])|≈|~)/, ` ${w.about} `);
  const group = "\\{((?:[^{}])*)\\}";
  // Innermost groups first, so nested fractions and roots unfold outwards.
  for (let i = 0; i < 12; i++) {
    const before = s;
    s = s
      .replace(new RegExp(`\\\\(?:text|mathrm|mathbf|mathit|mathcal|operatorname|boldsymbol|vec|underline)\\s*${group}`, "g"), " $1 ")
      .replace(new RegExp(`\\\\d?t?frac\\s*${group}\\s*${group}`, "g"), ` $1 ${w.over} $2 `)
      .replace(new RegExp(`\\\\sqrt\\s*${group}`, "g"), ` ${w.root} $1 `)
      .replace(new RegExp(`\\\\dot\\s*${group}`, "g"), ` $1 ${w.dot} `)
      .replace(new RegExp(`\\\\(?:bar|overline)\\s*${group}`, "g"), ` $1 ${w.bar} `)
      .replace(new RegExp(`\\\\hat\\s*${group}`, "g"), ` $1 ${w.hat} `)
      .replace(new RegExp(`_\\s*${group}`, "g"), " $1 ")
      .replace(new RegExp(`\\^\\s*${group}`, "g"), (_, e: string) => power(e, w));
    if (s === before) break;
  }
  s = s.replace(/\^\s*(\\?[a-zA-Z]+|\d|\*|\+|-)/g, (_, e: string) => power(e, w)).replace(/_\s*(\\?[a-zA-Z0-9])/g, " $1 ");
  const words: [RegExp, string][] = [
    [/\\(cdot|times)(?![a-zA-Z])/g, w.times], [/\\(approx|simeq|sim)(?![a-zA-Z])/g, w.approx], [/\\(leq?|leqslant)(?![a-zA-Z])/g, w.le], [/\\(geq?|geqslant)(?![a-zA-Z])/g, w.ge], [/\\neq?(?![a-zA-Z])/g, w.ne],
    [/\\pm(?![a-zA-Z])/g, w.pm], [/\\(to|rightarrow|Rightarrow|longrightarrow)(?![a-zA-Z])/g, w.to], [/\\sum(?![a-zA-Z])/g, w.sum], [/\\int(?![a-zA-Z])/g, w.int], [/\\partial(?![a-zA-Z])/g, w.partial], [/\\infty(?![a-zA-Z])/g, w.inf],
    [/\\(sin|cos|tan|log|ln|exp|min|max|lim)(?![a-zA-Z])/g, "$1"], [new RegExp(`\\\\(${GREEK.join("|")})(?![a-zA-Z])`, "gi"), "$1"],
    [/=/g, w.eq], [/\+/g, w.plus], [/≈/g, w.approx], [/</g, w.lt], [/>/g, w.gt], [/\//g, w.over], [/%/g, w.percent],
    [/(^|[\s(])[-−](?=\s*[\w\\(])|[-−]/g, `$1 ${w.minus} `],
  ];
  for (const [re, to] of words) s = s.replace(re, ` ${to} `);
  if (/[\\{}^_|]/.test(s)) return null; // something this doesn't know how to say
  s = s.replace(/[()[\]]/g, " ").replace(/\bvar(epsilon|theta|phi)\b/g, "$1").replace(/\s+/g, " ").trim();
  return s && s.split(" ").length <= 24 ? s : null;
}

function power(e: string, w: Record<string, string>): string {
  const x = e.trim();
  if (x === "2") return ` ${w.squared} `;
  if (x === "3") return ` ${w.cubed} `;
  if (/^\\(circ|degree)$/.test(x)) return " ° ";
  return ` ${w.power} ${x} `;
}

/** One section of notes as short sentences. Long speech stops after some seconds in Chrome, so each piece stays under `max` characters. */
export function sayNotes(md: string, lang: Lang, max = 220): string[] {
  const w = W[lang], out: string[] = [];
  const text = md.replace(/\r\n?/g, "\n")
    .replace(/```[\s\S]*?```/g, `\n${w.code}\n`)
    .replace(/(^\|.*\|[ \t]*\n?)+/gm, `\n${w.table}\n`)
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, m: string) => { const s = sayTex(m, lang); return s ? `\n${s}.\n` : `\n${w.formula}\n`; })
    .replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (_, m: string) => sayTex(m, lang) ?? w.formula);
  for (const line of text.split("\n")) {
    const plain = line
      .replace(/^\s*(#{1,6}|>|[-*+]|\d+[.)])\s+/, "").replace(/^\s*(-{3,}|\*{3,})\s*$/, "")
      .replace(/[\w.\-]+\.(pdf|pptx?|m|slx|xlsx?)\b,?\s*/gi, "").replace(/\(\s*\)/g, "") // a file name says nothing aloud
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|__|`|~~/g, "").replace(/(^|[\s(])[*_]([^*_]+)[*_](?=[\s).,:;—–?!"”'’]|$)/g, "$1$2")
      .replace(/(\d)\s*[–—]\s*(\d)/g, "$1–$2").replace(/→/g, ", ").replace(/≈/g, ` ${w.approx} `).replace(/\s+/g, " ").trim();
    if (!/[\p{L}\p{N}]/u.test(plain)) continue;
    const done = /[.!?:;]$/.test(plain) ? plain : plain + ".";
    let now = "";
    for (const part of done.split(/(?<=[.!?;:])\s+(?=[\p{L}\p{N}“"'(])/u).flatMap((p) => cut(p, max))) {
      if (now && now.length + part.length + 1 > max) { out.push(now); now = ""; }
      now = now ? `${now} ${part}` : part;
    }
    if (now) out.push(now);
  }
  // The same notice twice in a row says nothing new.
  return out.filter((s, i) => s !== out[i - 1]);
}

/** A sentence longer than `max` cut at commas, or at spaces. */
function cut(s: string, max: number): string[] {
  const out: string[] = [];
  while (s.length > max) {
    const at = Math.max(s.lastIndexOf(", ", max), s.lastIndexOf(" (", max));
    const i = at > max / 3 ? at + 1 : s.lastIndexOf(" ", max) > 0 ? s.lastIndexOf(" ", max) : max;
    out.push(s.slice(0, i).trim());
    s = s.slice(i).trim();
  }
  if (s) out.push(s);
  return out;
}
