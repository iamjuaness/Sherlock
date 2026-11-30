import sqlite3

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.ui.api.shared import data_cached


def test_data_cached_recomputes_only_after_a_commit(tmp_path):
    path = tmp_path / "c.db"
    writer = sqlite3.connect(path)
    writer.execute("CREATE TABLE t (x)")
    writer.commit()
    calls = []

    @data_cached
    def endpoint(*, db, n):
        calls.append(n)
        return len(calls)

    @data_cached(when=lambda params: params["n"] > 0)
    def conditional(*, db, n):
        calls.append(n)
        return len(calls)

    @data_cached(max_entries=1)
    def tiny(*, db, n):
        calls.append(n)
        return len(calls)

    with Session(create_engine(f"sqlite:///{path}")) as db:
        assert endpoint(db=db, n=1) == endpoint(db=db, n=1) == 1
        assert endpoint(db=db, n=2) == 2
        writer.execute("INSERT INTO t VALUES (1)")
        writer.commit()
        assert endpoint(db=db, n=1) == 3
        assert conditional(db=db, n=0) != conditional(db=db, n=0)
        assert conditional(db=db, n=1) == conditional(db=db, n=1)
        first = tiny(db=db, n=1)
        tiny(db=db, n=2)  # evicts n=1
        assert tiny(db=db, n=1) != first
    writer.close()
