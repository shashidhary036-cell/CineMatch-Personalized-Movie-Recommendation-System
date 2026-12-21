import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import MovieCard from "./MovieCard";

export default function MovieRow({ movies, layout = "grid" }) {
  const railRef = useRef(null);

  const scrollByAmount = (direction) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({
      left: direction * 340,
      behavior: "smooth",
    });
  };

  if (!movies || movies.length === 0) {
    return null;
  }

  if (layout === "rail") {
    return (
      <div className="relative group/rail">
        <button
          type="button"
          onClick={() => scrollByAmount(-1)}
          aria-label="Scroll left"
          className="hidden md:flex absolute -left-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full glass-panel text-slate-200 hover:text-white hover:border-violet-400/50 transition opacity-0 group-hover/rail:opacity-100 cursor-pointer"
        >
          <ChevronLeft size={18} />
        </button>

        <div
          ref={railRef}
          className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory"
        >
          {movies.map((movie) => (
            <div
              key={movie.id}
              className="w-[210px] sm:w-[228px] shrink-0 snap-start"
            >
              <MovieCard movie={movie} compact />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollByAmount(1)}
          aria-label="Scroll right"
          className="hidden md:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full glass-panel text-slate-200 hover:text-white hover:border-violet-400/50 transition opacity-0 group-hover/rail:opacity-100 cursor-pointer"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
      {movies.map((movie) => (
        <MovieCard key={movie.id} movie={movie} />
      ))}
    </div>
  );
}
