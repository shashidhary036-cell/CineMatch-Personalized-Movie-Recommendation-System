from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import Movie, Rating, User, UserPreference

SEED_MOVIES: list[dict] = [
    {
        "slug": "interstellar",
        "title": "Interstellar",
        "year": 2014,
        "genre": "Sci-Fi",
        "genres": ["Sci-Fi", "Drama", "Adventure"],
        "rating": 8.7,
        "runtime": "169 min",
        "director": "Christopher Nolan",
        "cast": ["Matthew McConaughey", "Anne Hathaway", "Jessica Chastain"],
        "language": "English",
        "moods": ["Emotional", "Visually Iconic", "Philosophical"],
        "tagline": "Mankind was born on Earth. It was never meant to die here.",
        "synopsis": (
            "When Earth's ecosystem nears collapse, a former NASA pilot leads an "
            "interstellar expedition through a newly discovered wormhole near Saturn "
            "in search of a habitable world for humanity."
        ),
        "featured": True,
        "trending": True,
        "poster_theme": {
            "from": "#0b1026",
            "via": "#1e1b4b",
            "to": "#060812",
            "accent": "#60a5fa",
            "glow": "#8b5cf6",
            "motif": "orbit",
        },
    },
    {
        "slug": "blade-runner-2049",
        "title": "Blade Runner 2049",
        "year": 2017,
        "genre": "Sci-Fi",
        "genres": ["Sci-Fi", "Mystery", "Drama"],
        "rating": 8.0,
        "runtime": "164 min",
        "director": "Denis Villeneuve",
        "cast": ["Ryan Gosling", "Harrison Ford", "Ana de Armas"],
        "language": "English",
        "moods": ["Atmospheric", "Visually Iconic", "Philosophical", "Slow Burn"],
        "tagline": "The key to the future is finally unearthed.",
        "synopsis": (
            "A young LAPD blade runner uncovers a buried secret that threatens to plunge "
            "what remains of human and replicant society into chaos, leading him on a "
            "quest to locate Rick Deckard."
        ),
        "featured": True,
        "trending": True,
        "poster_theme": {
            "from": "#1e112b",
            "via": "#3b1742",
            "to": "#090a14",
            "accent": "#f59e0b",
            "glow": "#a855f7",
            "motif": "horizon",
        },
    },
    {
        "slug": "inception",
        "title": "Inception",
        "year": 2010,
        "genre": "Sci-Fi",
        "genres": ["Sci-Fi", "Action", "Thriller"],
        "rating": 8.8,
        "runtime": "148 min",
        "director": "Christopher Nolan",
        "cast": ["Leonardo DiCaprio", "Joseph Gordon-Levitt", "Elliot Page"],
        "language": "English",
        "moods": ["Mind-Bending", "High-Stakes", "Adrenaline"],
        "tagline": "Your mind is the scene of the crime.",
        "synopsis": (
            "A skilled extractor who steals corporate secrets through shared dream "
            "architecture is offered a chance at redemption if he can accomplish the "
            "impossible: planting an idea inside a target's subconscious."
        ),
        "featured": True,
        "trending": True,
        "poster_theme": {
            "from": "#0c1829",
            "via": "#1d3557",
            "to": "#070912",
            "accent": "#38bdf8",
            "glow": "#6366f1",
            "motif": "prism",
        },
    },
    {
        "slug": "dune-part-two",
        "title": "Dune: Part Two",
        "year": 2024,
        "genre": "Sci-Fi",
        "genres": ["Sci-Fi", "Adventure", "Action"],
        "rating": 8.6,
        "runtime": "166 min",
        "director": "Denis Villeneuve",
        "cast": ["Timothée Chalamet", "Zendaya", "Rebecca Ferguson"],
        "language": "English",
        "moods": ["Visually Iconic", "High-Stakes", "Atmospheric"],
        "tagline": "Long live the fighters.",
        "synopsis": (
            "Paul Atreides unites with Chani and the Fremen of Arrakis while on a path "
            "of revenge against the conspirators who destroyed his family, facing a "
            "choice between love and the fate of the universe."
        ),
        "featured": True,
        "trending": True,
        "poster_theme": {
            "from": "#24150c",
            "via": "#3f2213",
            "to": "#09080f",
            "accent": "#fb923c",
            "glow": "#8b5cf6",
            "motif": "eclipse",
        },
    },
    {
        "slug": "parasite",
        "title": "Parasite",
        "year": 2019,
        "genre": "Thriller",
        "genres": ["Thriller", "Drama", "Mystery"],
        "rating": 8.5,
        "runtime": "132 min",
        "director": "Bong Joon-ho",
        "cast": ["Song Kang-ho", "Lee Sun-kyun", "Cho Yeo-jeong"],
        "language": "Korean",
        "moods": ["High-Stakes", "Mind-Bending", "Atmospheric"],
        "tagline": "Act like you own the place.",
        "synopsis": (
            "Greed and class discrimination threaten the newly formed symbiotic "
            "relationship between the wealthy Park family and the destitute Kim clan "
            "as they infiltrate every corner of the Parks' household."
        ),
        "featured": False,
        "trending": True,
        "poster_theme": {
            "from": "#0c1f1d",
            "via": "#173332",
            "to": "#08090f",
            "accent": "#34d399",
            "glow": "#3b82f6",
            "motif": "bars",
        },
    },
    {
        "slug": "the-dark-knight",
        "title": "The Dark Knight",
        "year": 2008,
        "genre": "Action",
        "genres": ["Action", "Crime", "Drama"],
        "rating": 9.0,
        "runtime": "152 min",
        "director": "Christopher Nolan",
        "cast": ["Christian Bale", "Heath Ledger", "Aaron Eckhart"],
        "language": "English",
        "moods": ["High-Stakes", "Adrenaline", "Atmospheric"],
        "tagline": "Welcome to a world without rules.",
        "synopsis": (
            "When the anarchic criminal mastermind known as the Joker unleashes chaos "
            "across Gotham City, Batman must confront one of the greatest psychological "
            "and moral tests of his ability to fight injustice."
        ),
        "featured": False,
        "trending": True,
        "poster_theme": {
            "from": "#0a0d1a",
            "via": "#172554",
            "to": "#06070c",
            "accent": "#60a5fa",
            "glow": "#7c3aed",
            "motif": "beam",
        },
    },
    {
        "slug": "arrival",
        "title": "Arrival",
        "year": 2016,
        "genre": "Sci-Fi",
        "genres": ["Sci-Fi", "Mystery", "Drama"],
        "rating": 7.9,
        "runtime": "116 min",
        "director": "Denis Villeneuve",
        "cast": ["Amy Adams", "Jeremy Renner", "Forest Whitaker"],
        "language": "English",
        "moods": ["Philosophical", "Emotional", "Slow Burn", "Mind-Bending"],
        "tagline": "Why are they here?",
        "synopsis": (
            "A linguist works with the military to decode the nonlinear written "
            "language of extraterrestrial visitors whose twelve spacecraft have touched "
            "down across Earth, altering her perception of time."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#12131f",
            "via": "#242742",
            "to": "#08090f",
            "accent": "#a78bfa",
            "glow": "#38bdf8",
            "motif": "ring",
        },
    },
    {
        "slug": "oppenheimer",
        "title": "Oppenheimer",
        "year": 2023,
        "genre": "Drama",
        "genres": ["Drama", "Thriller"],
        "rating": 8.4,
        "runtime": "180 min",
        "director": "Christopher Nolan",
        "cast": ["Cillian Murphy", "Emily Blunt", "Robert Downey Jr."],
        "language": "English",
        "moods": ["High-Stakes", "Philosophical", "Atmospheric"],
        "tagline": "The world forever changes.",
        "synopsis": (
            "The gripping portrait of theoretical physicist J. Robert Oppenheimer, "
            "whose leadership of the Manhattan Project forged the atomic age and "
            "ignited a lifelong moral and political reckoning."
        ),
        "featured": False,
        "trending": True,
        "poster_theme": {
            "from": "#241114",
            "via": "#451a1d",
            "to": "#09080e",
            "accent": "#f97316",
            "glow": "#6366f1",
            "motif": "burst",
        },
    },
    {
        "slug": "spider-verse",
        "title": "Spider-Man: Across the Spider-Verse",
        "year": 2023,
        "genre": "Animation",
        "genres": ["Animation", "Action", "Adventure"],
        "rating": 8.6,
        "runtime": "140 min",
        "director": "Joaquim Dos Santos",
        "cast": ["Shameik Moore", "Hailee Steinfeld", "Oscar Isaac"],
        "language": "English",
        "moods": ["Visually Iconic", "Adrenaline", "Emotional"],
        "tagline": "It's how you wear the mask that matters.",
        "synopsis": (
            "Miles Morales catapults across the Multiverse, encountering an elite team "
            "of Spider-People charged with protecting its existence—forcing him to "
            "redefine what it means to be a hero."
        ),
        "featured": False,
        "trending": True,
        "poster_theme": {
            "from": "#250d2e",
            "via": "#4c1d95",
            "to": "#0c122e",
            "accent": "#ec4899",
            "glow": "#3b82f6",
            "motif": "prism",
        },
    },
    {
        "slug": "prisoners",
        "title": "Prisoners",
        "year": 2013,
        "genre": "Thriller",
        "genres": ["Thriller", "Crime", "Mystery"],
        "rating": 8.2,
        "runtime": "153 min",
        "director": "Denis Villeneuve",
        "cast": ["Hugh Jackman", "Jake Gyllenhaal", "Viola Davis"],
        "language": "English",
        "moods": ["High-Stakes", "Slow Burn", "Atmospheric"],
        "tagline": "Every moment matters.",
        "synopsis": (
            "When two young girls disappear in a small Pennsylvania town, a desperate "
            "father takes matters into his own hands while a methodical detective "
            "uncovers a dark labyrinth of clues."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#12151f",
            "via": "#1e293b",
            "to": "#07080e",
            "accent": "#94a3b8",
            "glow": "#4f46e5",
            "motif": "bars",
        },
    },
    {
        "slug": "ex-machina",
        "title": "Ex Machina",
        "year": 2014,
        "genre": "Sci-Fi",
        "genres": ["Sci-Fi", "Thriller", "Mystery"],
        "rating": 7.7,
        "runtime": "108 min",
        "director": "Alex Garland",
        "cast": ["Domhnall Gleeson", "Alicia Vikander", "Oscar Isaac"],
        "language": "English",
        "moods": ["Mind-Bending", "Philosophical", "Atmospheric"],
        "tagline": "To erase the line between man and machine is to obscure the line between men and gods.",
        "synopsis": (
            "A young programmer is selected to spend a week at a secluded mountain "
            "estate to administer the Turing test to an extraordinarily intelligent "
            "humanoid AI."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#111827",
            "via": "#1e1b4b",
            "to": "#070910",
            "accent": "#22d3ee",
            "glow": "#a855f7",
            "motif": "ring",
        },
    },
    {
        "slug": "spirited-away",
        "title": "Spirited Away",
        "year": 2001,
        "genre": "Animation",
        "genres": ["Animation", "Fantasy", "Adventure"],
        "rating": 8.6,
        "runtime": "125 min",
        "director": "Hayao Miyazaki",
        "cast": ["Rumi Hiiragi", "Miyu Irino", "Mari Natsuki"],
        "language": "Japanese",
        "moods": ["Visually Iconic", "Emotional", "Atmospheric"],
        "tagline": "The tunnel led Chihiro to a mysterious town.",
        "synopsis": (
            "During her family's move to the suburbs, ten-year-old Chihiro wanders into "
            "a realm ruled by spirits, gods, and witches, where she must find her "
            "courage to free her parents."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#111b33",
            "via": "#312e81",
            "to": "#0a0c1c",
            "accent": "#818cf8",
            "glow": "#ec4899",
            "motif": "orbit",
        },
    },
    {
        "slug": "se7en",
        "title": "Se7en",
        "year": 1995,
        "genre": "Crime",
        "genres": ["Crime", "Mystery", "Thriller"],
        "rating": 8.6,
        "runtime": "127 min",
        "director": "David Fincher",
        "cast": ["Brad Pitt", "Morgan Freeman", "Gwyneth Paltrow"],
        "language": "English",
        "moods": ["Atmospheric", "High-Stakes", "Slow Burn"],
        "tagline": "Seven deadly sins. Seven ways to die.",
        "synopsis": (
            "Two detectives—a retiring veteran and an impulsive rookie—hunt a "
            "methodical serial killer who uses the seven deadly sins as the chilling "
            "motif for his crimes."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#161117",
            "via": "#2d1b2e",
            "to": "#07070c",
            "accent": "#c084fc",
            "glow": "#ef4444",
            "motif": "beam",
        },
    },
    {
        "slug": "past-lives",
        "title": "Past Lives",
        "year": 2023,
        "genre": "Romance",
        "genres": ["Romance", "Drama"],
        "rating": 7.9,
        "runtime": "106 min",
        "director": "Celine Song",
        "cast": ["Greta Lee", "Teo Yoo", "John Magaro"],
        "language": "English",
        "moods": ["Emotional", "Slow Burn", "Philosophical"],
        "tagline": "Love and destiny across two decades.",
        "synopsis": (
            "Nora and Hae Sung, two deeply connected childhood sweethearts, are "
            "separated when Nora's family emigrates from South Korea—reuniting in New "
            "York twenty years later for one fateful week."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#171329",
            "via": "#2e1f5e",
            "to": "#090b17",
            "accent": "#93c5fd",
            "glow": "#c084fc",
            "motif": "horizon",
        },
    },
    {
        "slug": "the-matrix",
        "title": "The Matrix",
        "year": 1999,
        "genre": "Sci-Fi",
        "genres": ["Sci-Fi", "Action"],
        "rating": 8.7,
        "runtime": "136 min",
        "director": "Lana & Lilly Wachowski",
        "cast": ["Keanu Reeves", "Laurence Fishburne", "Carrie-Anne Moss"],
        "language": "English",
        "moods": ["Mind-Bending", "Adrenaline", "Philosophical", "Visually Iconic"],
        "tagline": "Free your mind.",
        "synopsis": (
            "A disillusioned computer hacker discovers the shocking truth about reality "
            "and joins a rebellion against the intelligent machines holding humanity "
            "captive inside a simulated world."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#071a18",
            "via": "#0f2e2b",
            "to": "#06090d",
            "accent": "#2dd4bf",
            "glow": "#3b82f6",
            "motif": "bars",
        },
    },
    {
        "slug": "whiplash",
        "title": "Whiplash",
        "year": 2014,
        "genre": "Drama",
        "genres": ["Drama"],
        "rating": 8.5,
        "runtime": "106 min",
        "director": "Damien Chazelle",
        "cast": ["Miles Teller", "J.K. Simmons", "Paul Reiser"],
        "language": "English",
        "moods": ["High-Stakes", "Emotional", "Adrenaline"],
        "tagline": "The road to greatness can take you to the edge.",
        "synopsis": (
            "A promising young jazz drummer enrolls at an elite conservatory where his "
            "relentless ambition is pushed to the breaking point by a ruthless, "
            "perfectionist instructor."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#21160d",
            "via": "#3b2314",
            "to": "#08080e",
            "accent": "#fbbf24",
            "glow": "#7c3aed",
            "motif": "burst",
        },
    },
    {
        "slug": "the-prestige",
        "title": "The Prestige",
        "year": 2006,
        "genre": "Mystery",
        "genres": ["Mystery", "Drama", "Thriller"],
        "rating": 8.5,
        "runtime": "130 min",
        "director": "Christopher Nolan",
        "cast": ["Hugh Jackman", "Christian Bale", "Scarlett Johansson"],
        "language": "English",
        "moods": ["Mind-Bending", "Atmospheric", "High-Stakes"],
        "tagline": "Are you watching closely?",
        "synopsis": (
            "In 1890s London, two rival stage magicians become locked in an obsessive "
            "battle to create the ultimate illusion, sacrificing everything they love "
            "in pursuit of theatrical immortality."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#121024",
            "via": "#261d4d",
            "to": "#070812",
            "accent": "#818cf8",
            "glow": "#38bdf8",
            "motif": "eclipse",
        },
    },
    {
        "slug": "anatomy-of-a-fall",
        "title": "Anatomy of a Fall",
        "year": 2023,
        "genre": "Crime",
        "genres": ["Crime", "Drama", "Mystery"],
        "rating": 7.8,
        "runtime": "151 min",
        "director": "Justine Triet",
        "cast": ["Sandra Hüller", "Swann Arlaud", "Milo Machado-Graner"],
        "language": "French",
        "moods": ["Slow Burn", "Philosophical", "High-Stakes"],
        "tagline": "Did she do it?",
        "synopsis": (
            "A celebrated writer is suspected of her husband's murder after he falls "
            "from their remote Alpine chalet, turning a courtroom trial into an "
            "unflinching dissection of their marriage."
        ),
        "featured": False,
        "trending": False,
        "poster_theme": {
            "from": "#0f172a",
            "via": "#1e293b",
            "to": "#090a12",
            "accent": "#60a5fa",
            "glow": "#8b5cf6",
            "motif": "beam",
        },
    },
]


TMDB_ID_BY_SLUG: dict[str, int] = {
    "interstellar": 157336,
    "blade-runner-2049": 335984,
    "inception": 27205,
    "dune-part-two": 693134,
    "parasite": 496243,
    "the-dark-knight": 155,
    "arrival": 329865,
    "oppenheimer": 872585,
    "spider-verse": 569094,
    "prisoners": 146233,
    "ex-machina": 264660,
    "spirited-away": 129,
    "se7en": 807,
    "past-lives": 666277,
    "the-matrix": 603,
    "whiplash": 244786,
    "the-prestige": 1124,
    "anatomy-of-a-fall": 915935,
}


def seed_movies(db: Session) -> int:
    """Seed the Movies table idempotently and ensure verified TMDB IDs are linked."""
    existing_movies = {m.slug: m for m in db.scalars(select(Movie)).all()}
    updated = False

    for slug, movie in existing_movies.items():
        verified_tmdb_id = TMDB_ID_BY_SLUG.get(slug)
        if verified_tmdb_id is not None and movie.tmdb_id is None:
            movie.tmdb_id = verified_tmdb_id
            db.add(movie)
            updated = True

    to_insert = [
        Movie(**{**item, "tmdb_id": TMDB_ID_BY_SLUG.get(item["slug"])})
        for item in SEED_MOVIES
        if item["slug"] not in existing_movies
    ]
    if to_insert:
        db.add_all(to_insert)
        updated = True

    if updated:
        db.commit()
    return len(to_insert)


SEED_COHORT_USERS: list[dict] = [
    {
        "name": "Maya Lin",
        "email": "maya.lin@cinematch.edu",
        "handle": "@maya_scifi",
        "password": "cinematch2026",
        "bio": "Sci-fi and cerebral thriller enthusiast.",
        "avatar_theme": "violet-blue",
        "selected_genres": ["Sci-Fi", "Thriller", "Mystery"],
        "genre_weights": {
            "Sci-Fi": 10, "Thriller": 9, "Mystery": 8, "Drama": 6, "Action": 7,
            "Crime": 5, "Animation": 4, "Fantasy": 4, "Romance": 2, "Adventure": 7,
        },
        "ratings": {
            "interstellar": (5, "Breathtaking visual scale and score."),
            "blade-runner-2049": (5, "Masterpiece of atmospheric sci-fi."),
            "inception": (5, "Intricate layered structure."),
            "arrival": (5, "Deeply moving linguistic sci-fi."),
            "ex-machina": (4, "Sharp and unsettling chamber thriller."),
            "the-matrix": (5, "Genre-defining cyberpunk landmark."),
            "past-lives": (2, "Well-crafted but too quiet for my taste."),
            "spirited-away": (3, "Imaginative animation."),
        },
    },
    {
        "name": "Dev Patel",
        "email": "dev.patel@cinematch.edu",
        "handle": "@dev_noir",
        "password": "cinematch2026",
        "bio": "Drawn to crime thrillers, mysteries, and taut dramas.",
        "avatar_theme": "indigo-cyan",
        "selected_genres": ["Crime", "Thriller", "Mystery", "Drama"],
        "genre_weights": {
            "Sci-Fi": 5, "Thriller": 10, "Mystery": 9, "Drama": 8, "Action": 7,
            "Crime": 10, "Animation": 3, "Fantasy": 2, "Romance": 3, "Adventure": 4,
        },
        "ratings": {
            "parasite": (5, "Flawless tension and social commentary."),
            "prisoners": (5, "Relentless suspense and performances."),
            "se7en": (5, "Unforgettable neo-noir atmosphere."),
            "the-dark-knight": (5, "Peak crime-action filmmaking."),
            "the-prestige": (5, "Clever structural misdirection."),
            "anatomy-of-a-fall": (4, "Riveting courtroom drama."),
            "whiplash": (5, "Electric psychological intensity."),
            "spirited-away": (2, "Not my usual genre."),
        },
    },
    {
        "name": "Sora Takahashi",
        "email": "sora.takahashi@cinematch.edu",
        "handle": "@sora_frames",
        "password": "cinematch2026",
        "bio": "Animation, visual storytelling, and emotional cinema.",
        "avatar_theme": "fuchsia-purple",
        "selected_genres": ["Animation", "Fantasy", "Romance", "Drama"],
        "genre_weights": {
            "Sci-Fi": 5, "Thriller": 3, "Mystery": 4, "Drama": 9, "Action": 5,
            "Crime": 2, "Animation": 10, "Fantasy": 9, "Romance": 10, "Adventure": 8,
        },
        "ratings": {
            "spirited-away": (5, "Pure visual poetry."),
            "spider-verse": (5, "Groundbreaking animation artistry."),
            "past-lives": (5, "Tender, restrained, and unforgettable."),
            "interstellar": (4, "Strong emotional core."),
            "arrival": (4, "Thoughtful and resonant."),
            "se7en": (2, "Too grim for my taste."),
            "prisoners": (2, "Heavy and bleak."),
            "whiplash": (4, "Intense musical craft."),
        },
    },
    {
        "name": "Liam O'Connor",
        "email": "liam.oconnor@cinematch.edu",
        "handle": "@liam_imax",
        "password": "cinematch2026",
        "bio": "Big-screen epics, action, and sci-fi blockbusters.",
        "avatar_theme": "blue-emerald",
        "selected_genres": ["Action", "Sci-Fi", "Adventure"],
        "genre_weights": {
            "Sci-Fi": 9, "Thriller": 7, "Mystery": 6, "Drama": 6, "Action": 10,
            "Crime": 7, "Animation": 7, "Fantasy": 6, "Romance": 2, "Adventure": 9,
        },
        "ratings": {
            "dune-part-two": (5, "Monumental theatrical spectacle."),
            "the-dark-knight": (5, "Unbeatable pacing and stakes."),
            "inception": (5, "Inventive action set-pieces."),
            "the-matrix": (5, "Iconic choreography and worldbuilding."),
            "spider-verse": (5, "Relentless kinetic energy."),
            "oppenheimer": (4, "Commanding historical thriller."),
            "past-lives": (2, "Too slow-paced."),
            "anatomy-of-a-fall": (3, "Strong acting, deliberate pace."),
        },
    },
    {
        "name": "Elena Rostova",
        "email": "elena.rostova@cinematch.edu",
        "handle": "@elena_auteur",
        "password": "cinematch2026",
        "bio": "Festival dramas, character studies, and philosophical cinema.",
        "avatar_theme": "violet-blue",
        "selected_genres": ["Drama", "Mystery", "Romance", "Thriller"],
        "genre_weights": {
            "Sci-Fi": 6, "Thriller": 7, "Mystery": 8, "Drama": 10, "Action": 3,
            "Crime": 7, "Animation": 6, "Fantasy": 4, "Romance": 8, "Adventure": 4,
        },
        "ratings": {
            "anatomy-of-a-fall": (5, "Razor-sharp screenplay and ambiguity."),
            "past-lives": (5, "Subtle and deeply humane."),
            "parasite": (5, "Brilliant formal precision."),
            "oppenheimer": (5, "Ambitious biographical drama."),
            "whiplash": (5, "Taut character duel."),
            "blade-runner-2049": (4, "Haunting visual discipline."),
            "dune-part-two": (3, "Impressive scale, less intimate."),
            "the-matrix": (3, "Clever premise, action-heavy."),
        },
    },
]


def seed_cohort_data(db: Session) -> int:
    """Seed an initial multi-user cohort in SQLite only when the Users table is empty.

    Provides genuine multi-user database rows (real bcrypt hashes, preferences,
    and ratings) so linear algebra modules (user similarity matrix, eigenvalues,
    SVD) immediately operate on real multi-user SQLite data out of the box.
    """
    existing_user = db.scalar(select(User.id).limit(1))
    if existing_user is not None:
        return 0

    movies_by_slug = {m.slug: m for m in db.scalars(select(Movie)).all()}
    inserted = 0

    for entry in SEED_COHORT_USERS:
        user = User(
            name=entry["name"],
            email=entry["email"],
            handle=entry["handle"],
            password_hash=hash_password(entry["password"]),
            bio=entry["bio"],
            avatar_theme=entry["avatar_theme"],
        )
        db.add(user)
        db.flush()

        pref = UserPreference(
            user_id=user.id,
            selected_genres=entry["selected_genres"],
            genre_weights=entry["genre_weights"],
            preferred_decades=["2000s", "2010s", "2020s"],
            moods=["Atmospheric", "Mind-Bending"],
            languages=["English", "Korean", "Japanese", "French"],
        )
        db.add(pref)

        for slug, (score, note) in entry["ratings"].items():
            movie = movies_by_slug.get(slug)
            if movie is not None:
                db.add(Rating(user_id=user.id, movie_id=movie.id, score=score, note=note))

        inserted += 1

    db.commit()
    return inserted
