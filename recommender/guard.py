"""Things every request passes through: a rate limit, caching, security headers and one log line."""

from __future__ import annotations

import hashlib
import json
import logging
import time
import uuid
from collections import OrderedDict

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

log = logging.getLogger("staffpicks")

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; "
       "img-src 'self' data: https://image.tmdb.org https://m.media-amazon.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'")


class Bucket:
    """Allows `per_minute` requests a minute per caller, with short bursts. Remembers the latest 10,000 callers."""

    def __init__(self, per_minute: int, clock=time.monotonic):
        self.size, self.clock = per_minute, clock
        self.callers: OrderedDict[str, tuple[float, float]] = OrderedDict()

    def wait(self, caller: str) -> float:
        """Seconds until the caller may try again; 0 lets this request through."""
        now = self.clock()
        left, seen = self.callers.pop(caller, (float(self.size), now))
        left = min(self.size, left + (now - seen) * self.size / 60)
        ok = left >= 1
        self.callers[caller] = (left - 1 if ok else left, now)
        if len(self.callers) > 10_000:
            self.callers.popitem(last=False)
        return 0 if ok else (1 - left) * 60 / self.size


def install(app: FastAPI, model_version: str, per_minute: int) -> None:
    bucket = Bucket(per_minute) if per_minute > 0 else None

    @app.middleware("http")
    async def guard(request: Request, call_next):
        start = time.perf_counter()
        path = request.url.path
        api = path.startswith("/api/")
        # The same address always has the same answer until the model changes, so the tag needs no body.
        cacheable = api and request.method == "GET" and path not in ("/api/poster", "/api/docs", "/api/openapi.json")
        tag = 'W/"' + hashlib.sha256(f"{model_version}{path}?{request.url.query}".encode()).hexdigest()[:20] + '"'
        wait = bucket.wait(request.client.host if request.client else "?") if bucket and api else 0
        if wait:
            response: Response = JSONResponse({"error": "Too many requests. Wait a moment and try again."}, 429, {"Retry-After": str(int(wait) + 1)})
        else:
            response = await call_next(request)
            if cacheable and response.status_code == 200:
                headers = {"ETag": tag, "Cache-Control": "public, max-age=3600"}
                if request.headers.get("if-none-match") == tag:
                    response = Response(status_code=304)
                response.headers.update(headers)
        request_id = uuid.uuid4().hex[:12]
        response.headers.update({"X-Request-ID": request_id, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin"})
        if path != "/api/docs":  # the documentation page loads its script from a CDN
            response.headers["Content-Security-Policy"] = CSP
        if path != "/health":
            # No query string: what people look for stays out of the logs.
            log.info(json.dumps({"id": request_id, "method": request.method, "path": path, "status": response.status_code,
                                 "ms": round((time.perf_counter() - start) * 1000, 1)}))
        return response
