import json

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.core.database import Base
from src.core.domain import AnalysisHistory, Competition, CompetitionSource
from src.schemas.admin import DatabaseRowUpdate
from src.services import admin_database_service as svc


@pytest.fixture
def db(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'viewer.db'}")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def _add_analysis(db):
    row = AnalysisHistory(
        sport="football",
        match_title="A vs B",
        payload=json.dumps({"competition": "L"}),
        picks_calculados=json.dumps([{"selection": "x" * 300}]),
    )
    db.add(row)
    db.commit()
    return row.id


def _update(db, table, record_id, **values):
    return svc.update_table_row(db, table, record_id, DatabaseRowUpdate(updates=values))


def test_browse_filter_and_full_row(db):
    rid = _add_analysis(db)
    names = [t.name for t in svc.list_whitelisted_tables(db)]
    assert {"analysis_history", "season_starts", "admin_audit_log"} <= set(names)
    schema = svc.get_table_schema(db, "analysis_history")
    assert "CREATE TABLE" in schema.ddl and schema.indexes
    flt = json.dumps([{"column": "match_title", "op": "contains", "value": "A v"}])
    page = svc.query_table_rows(db, "analysis_history", search="vs", filters=flt)
    assert page.pagination.total_records == 1
    assert page.rows[0]["picks_calculados"].endswith("…")  # preview of the unpacked text
    assert "x" * 300 in svc.get_table_row(db, "analysis_history", rid)["picks_calculados"]
    assert "A vs B" in "".join(svc.export_table(db, "analysis_history", "json"))


def test_edit_validates_types_json_and_keeps_compression(db):
    rid = _add_analysis(db)
    new = _update(
        db,
        "analysis_history",
        rid,
        final_score_home="2",
        match_date="2026-05-01T20:00:00",
        count_in_profitability="false",
        picks_calculados="[]",
    )
    assert (new["final_score_home"], new["count_in_profitability"]) == (2, 0)
    assert new["picks_calculados"] == "[]"
    db.expire_all()
    assert db.get(AnalysisHistory, rid).picks_calculados == "[]"
    for bad in (
        {"final_score_home": "2.5"},
        {"match_date": "ayer"},
        {"payload": "{roto"},
        {"match_title": None},
        {"competition_id": "no-existe"},
        {"id": "otro"},
    ):
        with pytest.raises(HTTPException):
            _update(db, "analysis_history", rid, **bad)
    assert svc.query_table_rows(db, "admin_audit_log").pagination.total_records == 1


def test_insert_delete_and_reference_guard(db):
    comp = svc.insert_table_row(db, "competitions", {"sport": "football", "name": "Liga"})
    db.add(CompetitionSource(competition_id=comp["id"], external_id="1"))
    db.commit()
    with pytest.raises(HTTPException) as err:
        svc.delete_table_row(db, "competitions", comp["id"])
    assert err.value.status_code == 409
    source = db.query(CompetitionSource).one()
    svc.delete_table_row(db, "competition_sources", source.id)
    svc.delete_table_row(db, "competitions", comp["id"])
    assert db.query(Competition).count() == 0
    with pytest.raises(HTTPException):
        svc.delete_table_row(db, "admin_audit_log", "x")


def test_sql_console_is_read_only(db, tmp_path):
    _add_analysis(db)
    out = svc.run_readonly_query(db, "SELECT unzip(picks_calculados) FROM analysis_history")
    assert out["rows"][0][0].startswith("[")
    for sql in (
        "DELETE FROM analysis_history",
        "DROP TABLE teams",
        f"ATTACH DATABASE '{tmp_path / 'x.db'}' AS x",
        "PRAGMA journal_mode=DELETE",
        "SELECT 1; DELETE FROM teams",
    ):
        with pytest.raises(HTTPException):
            svc.run_readonly_query(db, sql)
    assert db.query(AnalysisHistory).count() == 1
