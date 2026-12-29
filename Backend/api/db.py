import os
from collections.abc import Iterator

import psycopg

from etl.common import Db

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://cricinsight:cricinsight@localhost:5432/cricinsight")


def get_db() -> Iterator[Db]:
    with psycopg.connect(DATABASE_URL) as conn:
        yield Db(conn)
