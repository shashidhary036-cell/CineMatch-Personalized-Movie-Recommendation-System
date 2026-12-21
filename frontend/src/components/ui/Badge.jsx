const TONES = {
  default: "bg-white/[0.06] text-slate-200 border-white/10",
  accent: "bg-violet-500/15 text-violet-200 border-violet-400/30",
  blue: "bg-blue-500/15 text-blue-200 border-blue-400/30",
  emerald: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  amber: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  rose: "bg-rose-500/15 text-rose-300 border-rose-400/30",
};

export default function Badge({ children, tone = "default", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${TONES[tone] || TONES.default} ${className}`}
    >
      {children}
    </span>
  );
}
