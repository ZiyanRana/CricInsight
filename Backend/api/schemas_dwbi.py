from typing import Literal

from pydantic import BaseModel


class EtlRunRequest(BaseModel):
    mode: Literal["incremental", "full"] = "incremental"
    dry_run: bool = False
    fixture: bool = True  # True: cached weather only, no network
