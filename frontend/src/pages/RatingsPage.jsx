import { useMemo, useState } from "react";
import { ArrowUpRight, Compass, Edit3, Star, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import StarRating from "../components/ui/StarRating";
import MoviePoster from "../components/movies/MoviePoster";
import { useCineMatch } from "../context/CineMatchContext";
import { extractApiError } from "../services/apiClient";

export default function RatingsPage() {
  const {
    ratingItems,
    ratingSummary,
    setMovieRating,
    removeMovieRating,
    showToast,
  } = useCineMatch();

  const [starFilter, setStarFilter] = useState(0);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [draftNote, setDraftNote] = useState("");
  const [busyMovieId, setBusyMovieId] = useState(null);

  const filteredEntries = useMemo(() => {
    if (starFilter === 0) return ratingItems;
    return ratingItems.filter((item) => item.score === starFilter);
  }, [ratingItems, starFilter]);

  const startEditNote = (movieId, currentNote) => {
    setEditingNoteId(movieId);
    setDraftNote(currentNote || "");
  };

  const handleScoreUpdate = async (movieId, newScore, note, title) => {
    setBusyMovieId(movieId);
    try {
      await setMovieRating(movieId, newScore, note, title);
    } catch (err) {
      showToast(extractApiError(err, "Failed to update rating."), "warn");
    } finally {
      setBusyMovieId(null);
    }
  };

  const saveEditNote = async (movieId, score, title) => {
    setBusyMovieId(movieId);
    try {
      await setMovieRating(movieId, score, draftNote.trim(), title);
      setEditingNoteId(null);
    } catch (err) {
      showToast(extractApiError(err, "Failed to update note."), "warn");
    } finally {
      setBusyMovieId(null);
    }
  };

  const handleRemove = async (movieId, title) => {
    setBusyMovieId(movieId);
    try {
      await removeMovieRating(movieId, title);
    } catch (err) {
      showToast(extractApiError(err, "Failed to delete rating."), "warn");
    } finally {
      setBusyMovieId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Badge tone="accent">
            <Star size={12} />
            SQLite Rating History
          </Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            My Ratings
          </h1>
          <p className="text-sm text-slate-400">
            Update scores (1–5) or review notes anytime. All changes persist immediately in SQLite.
          </p>
        </div>

        <Button to="/discover" variant="secondary">
          <Compass size={15} />
          Rate More Movies
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-400">Movies Rated</p>
          <p className="font-display text-3xl font-bold text-white mt-1">
            {ratingSummary.total_rated}
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-400">Average Score Given</p>
          <p className="font-display text-3xl font-bold text-amber-300 mt-1">
            {ratingSummary.average_score !== null ? ratingSummary.average_score.toFixed(2) : "—"}
            {ratingSummary.total_rated > 0 && (
              <span className="text-sm font-normal text-slate-400"> / 5</span>
            )}
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-400">5-Star Favorites</p>
          <p className="font-display text-3xl font-bold text-violet-300 mt-1">
            {ratingSummary.five_star_count}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[0, 5, 4, 3, 2, 1].map((stars) => {
          const active = starFilter === stars;
          return (
            <button
              key={stars}
              type="button"
              onClick={() => setStarFilter(stars)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium border transition cursor-pointer ${
                active
                  ? "accent-gradient border-violet-300/40 text-white"
                  : "bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25"
              }`}
            >
              {stars === 0 ? "All Ratings" : `${stars} ★`}
            </button>
          );
        })}
      </div>

      {filteredEntries.length > 0 ? (
        <div className="space-y-4">
          {filteredEntries.map((entry) => {
            const { movie } = entry;
            const isEditing = editingNoteId === movie.id;
            const isBusy = busyMovieId === movie.id;

            return (
              <article
                key={entry.id}
                className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-5 items-start"
              >
                <Link
                  to={`/movies/${movie.slug}`}
                  className="w-24 sm:w-28 shrink-0 rounded-xl overflow-hidden border border-white/10"
                >
                  <MoviePoster movie={movie} showOverlayTitle={false} />
                </Link>

                <div className="flex-1 min-w-0 space-y-3 w-full">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/movies/${movie.slug}`}
                        className="font-display text-lg font-bold text-white hover:text-violet-300 transition inline-flex items-center gap-1.5"
                      >
                        <span>{movie.title}</span>
                        <ArrowUpRight size={15} />
                      </Link>
                      <p className="text-xs text-slate-400">
                        {movie.year} &middot; {(movie.genres || []).join(" / ")} &middot; Directed by{" "}
                        {movie.director}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <StarRating
                        value={entry.score}
                        onChange={(newScore) =>
                          handleScoreUpdate(movie.id, newScore, entry.note, movie.title)
                        }
                        size={19}
                        showLabel
                      />
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5">
                      <textarea
                        rows={2}
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        placeholder="Add your thoughts about this film..."
                        className="w-full rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={isBusy}
                          onClick={() => saveEditNote(movie.id, entry.score, movie.title)}
                        >
                          Save Note
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingNoteId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-300">
                      {entry.note || (
                        <span className="text-slate-500 italic">No personal note added.</span>
                      )}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.08]">
                    <span className="text-[11px] font-mono text-slate-500">
                      Updated {new Date(entry.updated_at).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => startEditNote(movie.id, entry.note)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white hover:border-violet-400/40 transition cursor-pointer disabled:opacity-50"
                      >
                        <Edit3 size={13} />
                        {entry.note ? "Edit Note" : "Add Note"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRemove(movie.id, movie.title)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/10 border border-rose-500/25 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20 transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 size={13} />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
          <h2 className="font-display text-xl font-bold text-white">
            No ratings in this view
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {starFilter > 0
              ? `You don't have any ${starFilter}-star ratings yet.`
              : "Open any movie details page to record your first 1–5 star rating."}
          </p>
          <div className="flex justify-center gap-3">
            {starFilter > 0 && (
              <Button variant="secondary" onClick={() => setStarFilter(0)}>
                Show All Ratings
              </Button>
            )}
            <Button to="/discover">Discover Movies</Button>
          </div>
        </div>
      )}
    </div>
  );
}
