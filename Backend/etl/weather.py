"""Open-Meteo historical weather with a disk cache. offline=True never touches the network."""
import json
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from .common import LAKE

URL = "https://archive-api.open-meteo.com/v1/archive"
FIELDS = "temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,cloud_cover,dew_point_2m"


def fetch(lat: float, lon: float, day: str, offline: bool) -> dict | None:
    cache = LAKE / "cache" / "open_meteo" / f"{float(lat):.4f}_{float(lon):.4f}_{day}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    if offline:
        return None
    query = urlencode({"latitude": lat, "longitude": lon, "start_date": day, "end_date": day,
                       "hourly": FIELDS, "timezone": "auto"})
    request = Request(f"{URL}?{query}", headers={"User-Agent": "CricInsight-university-project/1.0"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=15) as response:
                data = json.load(response)
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(data))
            return data
        except (OSError, ValueError):
            time.sleep(2 ** attempt)
    return None  # a weather miss never fails the batch
