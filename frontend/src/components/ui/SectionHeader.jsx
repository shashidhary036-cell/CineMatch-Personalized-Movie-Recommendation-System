import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function SectionHeader({
  eyebrow,
  title,
  subtitle,
  actionLabel,
  actionTo,
  rightSlot,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div className="space-y-1">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-400">
            {eyebrow}
          </p>
        )}
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
          {title}
        </h2>
        {subtitle && <p className="text-sm text-slate-400 max-w-2xl">{subtitle}</p>}
      </div>
      {rightSlot || (actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="inline-flex items-center gap-1 text-xs font-semibold text-violet-300 hover:text-white transition-colors group shrink-0"
        >
          <span>{actionLabel}</span>
          <ChevronRight
            size={15}
            className="transition-transform group-hover:translate-x-0.5"
          />
        </Link>
      ))}
    </div>
  );
}
