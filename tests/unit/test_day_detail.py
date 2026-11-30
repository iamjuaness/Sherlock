import json
from datetime import datetime

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from src.core.database import Base
from src.core.domain import AnalysisHistory
from src.ui.api.routes.stats_routes import get_day_detail, get_global_stats


def test_day_detail_matches_the_chart_bar(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'day.db'}")
    Base.metadata.create_all(engine)
    picks = [
        {"selection": "Local", "odds": 2.0, "is_publishable": True},
        {"selection": "Visitante", "odds": 3.0, "is_underdog": True},
        {"selection": "Empate", "odds": 3.2},  # not published
        {"selection": "Local", "odds": 1.5, "is_publishable": True, "is_blacklisted": True},
    ]
    with Session(engine) as db:
        for league, day in (("Liga A", 1), ("Liga B", 2)):
            db.add(
                AnalysisHistory(
                    sport="football",
                    date=datetime(2026, 5, day),
                    match_date=datetime(2026, 5, day, 20),
                    match_title="A vs B",
                    competition=league,
                    payload="{}",
                    picks_calculados=json.dumps(picks),
                    final_score_home=1,
                    final_score_away=0,
                )
            )
        db.commit()
        args = {"date_from": None, "date_to": None, "use_stake": False, "db": db}
        detail = get_day_detail(day="2026-05-01", category="global", **args)
        bar = get_global_stats(**args)["daily_profit_series"][0]
        under = get_day_detail(day="2026-05-01", category="underdog", **args)

    assert [x["name"] for x in detail["leagues"]] == ["Liga A"]
    totals = detail["totals"]
    assert (totals["picks"], totals["won"], totals["lost"]) == (2, 1, 1)
    assert totals["profit"] == bar["daily"] == 0.0
    assert under["totals"]["picks"] == 1 and under["totals"]["profit"] == -1.0
