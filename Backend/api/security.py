import os

from fastapi import Header, HTTPException

LEVELS = {"viewer": 1, "selector_analyst": 2, "admin_etl": 3}
ENV = {"VIEWER_API_KEY": "viewer", "ANALYST_API_KEY": "selector_analyst", "ADMIN_API_KEY": "admin_etl"}


def require(role: str):
    def check(x_api_key: str = Header(default="")) -> str:
        keys = {os.environ[k]: v for k, v in ENV.items() if os.getenv(k)}
        if x_api_key not in keys:
            raise HTTPException(401, "missing or invalid X-API-Key")
        if LEVELS[keys[x_api_key]] < LEVELS[role]:
            raise HTTPException(403, f"requires role {role}")
        return keys[x_api_key]
    return check
