from src.ui.api.shared import _merge_best_odds

BETANO = {
    "home": 2.0, "draw": 3.2, "away": 3.5,
    "goals_lines": [2.5, 3.5, 4.5],
    "goalsOverOdds": {"2.5": 1.8, "3.5": 2.9, "4.5": 5.1},
    "goalsUnderOdds": {"2.5": 2.0, "3.5": 1.42, "4.5": 1.17},
    "cornersOverOdds": {"9.5": 1.9}, "cornersUnderOdds": {"9.5": 1.9},
}
BETPLAY_OTHER_MARKET = {
    "goals_lines": [4.5, 6.5],
    "goalsOverOdds": {"4.5": 1.11, "6.5": 1.71},
    "goalsUnderOdds": {"4.5": 4.8, "6.5": 1.96},
}


def test_mismatched_book_market_is_dropped():
    out = _merge_best_odds({"betano": BETANO, "betplay": BETPLAY_OTHER_MARKET})["odds_update"]
    assert out["goals_under_odds"]["4.5"] == 1.17
    assert "6.5" not in out["goals_under_odds"]
    assert out["goals_lines"] == [2.5, 3.5, 4.5]


def test_consistent_books_still_shop_best_price():
    other = {"goalsOverOdds": {"2.5": 1.85}, "goalsUnderOdds": {"2.5": 1.95}, "goals_lines": [2.5]}
    out = _merge_best_odds({"a": BETANO, "b": other})["odds_update"]
    assert out["goals_over_odds"]["2.5"] == 1.85


def test_esports_source_dropped_entirely():
    esports = {"home_team": "Milan (palkan)", "away_team": "Torino (femzzi)", "home": 1.5,
               "goalsOverOdds": {"7.5": 1.14}, "goalsUnderOdds": {"7.5": 4.4}}
    out = _merge_best_odds({"betplay": esports})["odds_update"]
    assert out == {}


def test_country_code_in_name_is_not_esports():
    from src.ui.api.odds_consistency import is_esports_source
    assert not is_esports_source({"home_team": "Universidad Católica (CHI)", "away_team": "Cobresal"})
    assert not is_esports_source({"home_team": "Al Faisaly (KSA)", "away_team": "Neom (KSA)"})
    assert is_esports_source({"home_team": "Milan (palkan)", "away_team": "Torino (femzzi)"})
