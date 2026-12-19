"""Small in-process sliding-window rate limiter.

Good enough for a single API instance (the current Render setup). If the API
is ever scaled to several instances, move this to Redis so the limit is shared.
"""
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException

_lock = threading.Lock()
_hits: dict[str, deque] = defaultdict(deque)


def check(bucket: str, key: str, limit: int, window_seconds: int) -> None:
    """Raise 429 when `key` has made more than `limit` calls in the window."""
    now = time.monotonic()
    k = f"{bucket}:{key}"
    with _lock:
        q = _hits[k]
        while q and now - q[0] > window_seconds:
            q.popleft()
        if len(q) >= limit:
            retry = int(window_seconds - (now - q[0])) + 1
            raise HTTPException(429, f"Too many requests. Please wait {retry} seconds and try again.",
                                headers={"Retry-After": str(retry)})
        q.append(now)
        if len(_hits) > 50_000:            # keep memory bounded
            for stale in [x for x, v in _hits.items() if not v][:10_000]:
                _hits.pop(stale, None)
