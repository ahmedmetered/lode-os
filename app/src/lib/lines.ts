// Course colours: each course picks one, and it marks that course everywhere (badge, progress, calendar).
// Eight colours chosen to stay distinct from one another.

export const LINE_COLORS = [
  "#D52B1E", // red
  "#00884A", // green
  "#F2B400", // yellow
  "#0062B0", // blue
  "#8A4FA3", // lilac
  "#D4237A", // pink (planned M6)
  "#00949A", // teal
  "#8C6239", // brown
];

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** Black or white text on a line colour, whichever has more contrast. */
export const onLine = (hex: string) => (contrast(hex, "#FFFFFF") >= contrast(hex, "#111111") ? "#FFFFFF" : "#111111");
