import { Link } from "react-router-dom";

const VARIANTS = {
  primary:
    "accent-gradient text-white shadow-lg shadow-violet-950/50 hover:brightness-110 active:scale-[0.98] border border-violet-400/30",
  secondary:
    "bg-white/[0.06] text-slate-100 border border-white/12 hover:bg-white/[0.11] hover:border-violet-400/40 active:scale-[0.98]",
  ghost:
    "bg-transparent text-slate-300 hover:text-white hover:bg-white/[0.06] border border-transparent",
  danger:
    "bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 active:scale-[0.98]",
};

const SIZES = {
  sm: "px-3.5 py-2 text-xs rounded-xl gap-1.5",
  md: "px-5 py-2.5 text-sm rounded-xl gap-2",
  lg: "px-6 py-3.5 text-sm rounded-2xl gap-2.5",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  to,
  className = "",
  type = "button",
  ...props
}) {
  const classes = `inline-flex items-center justify-center font-medium transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size] || SIZES.md} ${className}`;

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {children}
      </Link>
    );
  }

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}
