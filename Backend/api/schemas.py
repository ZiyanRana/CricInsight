from typing import Literal

from pydantic import BaseModel, Field

Format = Literal["Test", "ODI", "T20I", "FC", "ListA", "Franchise"]
Bucket = Literal["wet", "dew", "dry_humid", "bouncy", "dead"]
Role = Literal["chase_finisher", "top_order_anchor", "powerplay_enforcer", "middle_overs_spinner",
               "death_bowler", "condition_specialist"]


class RoleFitRequest(BaseModel):
    role: Role
    format: Format = "T20I"
    weights: dict[str, float] | None = None
    condition: Bucket | None = None
    min_balls: int = Field(60, ge=0)
    limit: int = Field(20, ge=1, le=100)


class XIRequest(BaseModel):
    player_sks: list[int] = Field(min_length=11, max_length=11)
    squad_sks: list[int] = []
    format: Format = "T20I"
    venue_sk: int | None = None
    condition: Bucket | None = None
    chase: bool | None = None


class ScenarioRequest(XIRequest):
    name: str = Field(min_length=1, max_length=120)
