import json
import logging
import os
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from .routers import analytics, dwbi

logging.basicConfig(level=logging.INFO, format="%(message)s")
log = logging.getLogger("cricinsight.api")
app = FastAPI(title="CricInsight DWBI API", version="1.0.0")


def error(request: Request, status: int, message, code: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {
        "code": code, "message": message, "request_id": getattr(request.state, "request_id", None)}})


@app.middleware("http")
async def request_context(request: Request, call_next):
    request.state.request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    start = time.monotonic()
    try:
        response = await call_next(request)
    except Exception:
        log.exception("unhandled error")
        response = error(request, 500, "internal server error", "internal_error")
    response.headers["X-Request-ID"] = request.state.request_id
    log.info(json.dumps({"request_id": request.state.request_id, "path": request.url.path,
                         "status": response.status_code, "ms": round(1000 * (time.monotonic() - start))}))
    return response


app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","),
                   allow_methods=["*"], allow_headers=["*"], expose_headers=["X-Request-ID"])


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return error(request, exc.status_code, exc.detail, f"http_{exc.status_code}")


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    return error(request, 422, [{"loc": e["loc"], "msg": e["msg"]} for e in exc.errors()], "validation_error")


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(analytics.router)
app.include_router(dwbi.router)
