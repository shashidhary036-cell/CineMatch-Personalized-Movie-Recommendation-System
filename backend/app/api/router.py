from fastapi import APIRouter

from app.api.routes import (
    auth,
    health,
    math_analysis,
    movies,
    preferences,
    ratings,
    recommendations,
    tmdb,
    users,
    watched,
    watchlist,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(movies.router)
api_router.include_router(ratings.router)
api_router.include_router(preferences.router)
api_router.include_router(watchlist.router)
api_router.include_router(watched.router)
api_router.include_router(recommendations.router)
api_router.include_router(math_analysis.router)
api_router.include_router(tmdb.router)
