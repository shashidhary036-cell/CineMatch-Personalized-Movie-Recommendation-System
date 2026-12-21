export const GENRES = [
  "Sci-Fi",
  "Thriller",
  "Drama",
  "Action",
  "Crime",
  "Mystery",
  "Animation",
  "Fantasy",
  "Romance",
  "Adventure",
];

export const DECADES = ["1990s", "2000s", "2010s", "2020s"];

export const MOODS = [
  "Mind-Bending",
  "Atmospheric",
  "High-Stakes",
  "Emotional",
  "Visually Iconic",
  "Slow Burn",
  "Philosophical",
  "Adrenaline",
];

export const LANGUAGES = ["English", "Korean", "Japanese", "French", "Spanish"];

export const DEFAULT_GENRE_WEIGHTS = GENRES.reduce((acc, genre) => {
  acc[genre] = 5;
  return acc;
}, {});
