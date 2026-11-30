"""La lista "Contar en Rentabilidad" entra y sale sola según el historial."""

import json

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.core.database import Base
from src.core.domain import AnalysisHistory, Sport
from src.ui.api.profitability import sync_profitable_leagues
from src.ui.api.routes.stats_routes import get_leagues_stats
from src.ui.api.shared import get_profitable_leagues, save_profitable_leagues


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def _league(db, name, wins, losses, counts, has_real_stats=True):
    """Un partido por pick "Over 2.5" a cuota 2.0 y 1u: ROI = (aciertos - fallos) / total."""
    for i in range(wins + losses):
        pick = {"selection": "Over 2.5 Goals", "odds": 2.0, "stake_units": 1.0, "is_publishable": True}
        db.add(AnalysisHistory(
            sport=Sport.FOOTBALL, match_title=f"{name} {i}", payload="{}", competition=name,
            picks_calculados=json.dumps([pick]), count_in_profitability=counts,
            has_real_stats=has_real_stats, final_score_home=3 if i < wins else 0, final_score_away=0,
        ))
    db.commit()


def _counting(db, name):
    rows = db.query(AnalysisHistory.count_in_profitability).filter_by(competition=name)
    return {flag for (flag,) in rows}


def test_leagues_enter_and_leave_with_margin(db):
    save_profitable_leagues({"Mala", "Margen", "Corta", "Sin datos"})
    _league(db, "Buena", 60, 40, counts=False)   # +20 %: entra
    _league(db, "Mala", 52, 48, counts=True)     # +4 %: sale
    _league(db, "Margen", 109, 91, counts=True)  # +9 %: dentro del margen, se queda
    _league(db, "Nueva", 109, 91, counts=False)  # +9 %: no llega para entrar
    _league(db, "Corta", 40, 10, counts=True)    # pocos picks: sale

    assert sync_profitable_leagues(db) == {"added": ["Buena"], "removed": ["Corta", "Mala"]}
    assert get_profitable_leagues() == {"Buena", "Margen", "Sin datos"}
    assert _counting(db, "Buena") == {True}
    assert _counting(db, "Mala") == {False}
    assert _counting(db, "Margen") == {True}
    assert sync_profitable_leagues(db) == {"added": [], "removed": []}


def test_sync_can_be_limited_and_keeps_matches_without_stats_out(db):
    save_profitable_leagues({"Mala"})
    _league(db, "Mala", 10, 90, counts=True)
    _league(db, "Buena", 60, 40, counts=False)
    _league(db, "Buena", 1, 0, counts=False, has_real_stats=False)

    assert sync_profitable_leagues(db, ["Buena", None]) == {"added": ["Buena"], "removed": []}
    assert _counting(db, "Mala") == {True}
    flags = db.query(AnalysisHistory.has_real_stats, AnalysisHistory.count_in_profitability)
    assert {tuple(r) for r in flags.filter_by(competition="Buena")} == {(True, True), (False, False)}


def test_sync_uses_the_same_figures_as_the_leagues_page(db):
    save_profitable_leagues({"Otra"})
    _league(db, "Buena", 61, 40, counts=False)
    stats = {row["name"]: row for row in get_leagues_stats(use_stake=True, db=db)}
    from src.ui.api.profitability import league_records

    assert league_records(db)["Buena"] == (stats["Buena"]["total_picks"], stats["Buena"]["roi"])
