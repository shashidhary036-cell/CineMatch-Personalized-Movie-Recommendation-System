import { useState } from "react";
import { Star } from "lucide-react";

export default function StarRating({
  value = 0,
  onChange,
  size = 18,
  readonly = false,
  showLabel = false,
}) {
  const [hovered, setHovered] = useState(0);
  const activeValue = hovered || value;

  return (
    <div className="inline-flex items-center gap-1.5">
      <div
        className="inline-flex items-center gap-0.5"
        onMouseLeave={() => !readonly && setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeValue;
          return (
            <button
              key={star}
              type="button"
              disabled={readonly}
              onMouseEnter={() => !readonly && setHovered(star)}
              onClick={() => !readonly && onChange?.(star)}
              aria-label={`Rate ${star} out of 5`}
              className={`p-0.5 transition-transform duration-150 ${
                readonly
                  ? "cursor-default"
                  : "cursor-pointer hover:scale-115 focus:outline-none"
              }`}
            >
              <Star
                size={size}
                className={
                  filled
                    ? "fill-amber-400 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.45)]"
                    : "text-slate-600 hover:text-slate-400"
                }
              />
            </button>
          );
        })}
      </div>
      {showLabel && (
        <span className="text-xs font-mono text-slate-400">
          {value > 0 ? `${value}.0 / 5` : "Not rated"}
        </span>
      )}
    </div>
  );
}
