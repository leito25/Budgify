import importlib
import pkgutil
from collections.abc import AsyncGenerator, Callable, Sequence
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import Engine
from starlette.middleware.base import RequestResponseEndpoint

from api import routes
from api.migrations import migrate
from api.sample_data import ensure_sample_data
from api.shared.auth import TokenVerifier
from api.shared.settings import Settings

DIST_DIR = Path(__file__).resolve().parent.parent / "dist"
# Capacitor's origin on Android. Other apps can share it, so sign-in still decides.
APP_ORIGIN = "https://localhost"


def utc_now() -> datetime:
    return datetime.now(UTC)


def include_routes(app: FastAPI) -> None:
    for module_info in pkgutil.iter_modules(routes.__path__):
        module = importlib.import_module(f"{routes.__name__}.{module_info.name}")
        router = getattr(module, "router", None)
        if isinstance(router, APIRouter):
            app.include_router(router)


def refuse_invalid_request(_request: Request, error: Exception) -> JSONResponse:
    """Name each field at fault, without echoing input (which may be infinity)."""
    assert isinstance(error, RequestValidationError)
    problems = [
        {"loc": e["loc"], "msg": e["msg"], "type": e["type"]} for e in error.errors()
    ]
    return JSONResponse({"detail": problems}, status_code=422)


async def keep_personal_out_of_caches(
    request: Request, call_next: RequestResponseEndpoint
) -> Response:
    response = await call_next(request)
    if request.url.path.startswith("/api/personal"):
        response.headers["Cache-Control"] = "no-store"
    return response


def create_app(
    settings: Settings,
    verifier: TokenVerifier,
    engine: Engine,
    today: date,
    now: Callable[[], datetime] = utc_now,
    static_dir: Path | None = DIST_DIR,
    extra_routers: Sequence[APIRouter] = (),
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
        migrate(engine)
        ensure_sample_data(engine, today, now().isoformat())
        yield

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
    app.add_exception_handler(RequestValidationError, refuse_invalid_request)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[APP_ORIGIN],
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.middleware("http")(keep_personal_out_of_caches)
    app.state.settings = settings
    app.state.verifier = verifier
    app.state.engine = engine
    app.state.now = lambda: now().isoformat()

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/config.json")
    def config() -> dict[str, str]:
        return {
            "supabaseUrl": settings.supabase_url,
            "supabasePublishableKey": settings.supabase_publishable_key,
        }

    include_routes(app)
    for router in extra_routers:
        app.include_router(router)
    if static_dir is not None and static_dir.is_dir():
        app.mount("/", StaticFiles(directory=static_dir, html=True), name="web")
    return app
