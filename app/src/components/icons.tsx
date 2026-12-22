// One authored icon set: 24px grid, 2.25 stroke, square caps, like wayfinding pictograms.

type P = { className?: string; size?: number };
const base = (size = 18) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2.25, strokeLinecap: "square" as const, strokeLinejoin: "miter" as const, "aria-hidden": true,
});

export const ArrowRight = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M4 12h15M13 6l6 6-6 6" /></svg>
);
export const ArrowLeft = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M20 12H5M11 6l-6 6 6 6" /></svg>
);
export const Check = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);
export const Download = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>
);
export const Plus = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M12 5v14M5 12h14" /></svg>
);
export const Alert = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M12 4L2.5 20h19L12 4zM12 10v4.5M12 17.2v.3" /></svg>
);
export const Search = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20" /></svg>
);
export const Print = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M7 9V4h10v5M7 17H4v-8h16v8h-3M7 14h10v6H7z" /></svg>
);
export const Sun = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></svg>
);
export const Moon = ({ className, size }: P) => (
  <svg {...base(size)} className={className}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>
);
