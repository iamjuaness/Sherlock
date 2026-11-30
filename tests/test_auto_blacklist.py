import json
from types import SimpleNamespace

from src.ui.api import auto_blacklist
from src.ui.api.auto_blacklist import (
    find_unprofitable_markets,
    merge_rules,
    unblacklisted_indicator,
)


def _pick(selection="Over 2.5 Goals", odds=2.0, **extra):
    return {
        "selection": selection, "odds": odds, "is_publishable": True, "model_prob": 60.0,
        "calibrated_prob": 60.0, "edge": 10.0, "edge_ev": 0.2, "stake_units": 1.0, **extra,
    }


def _match(goals, picks, league="Liga X", counts=True):
    return SimpleNamespace(
        competition=league, count_in_profitability=counts, picks_calculados=json.dumps(picks),
        final_score_home=goals, final_score_away=0,
    )


def test_blocks_only_losing_markets_with_enough_picks(monkeypatch):
    monkeypatch.setattr(auto_blacklist, "get_profitable_leagues", lambda: {"Liga W"})
    losing = [_match(0, [_pick()]) for _ in range(4)] + [_match(3, [_pick()])]  # 20 % a cuota 2.0
    winning = [_match(3, [_pick()], league="Liga Y") for _ in range(5)]
    short = [_match(0, [_pick()], league="Liga Z") for _ in range(4)]
    ignored = [_match(0, [_pick()], league="Liga W", counts=False) for _ in range(5)]
    rules = find_unprofitable_markets(losing + winning + short + ignored)
    assert [(r["league"], r["market_family"], r["market_side"], r["line"]) for r in rules] == [
        ("Liga X", "goals", "over", 2.5)
    ]
    assert rules[0]["auto"] is True and rules[0]["roi"] == -60.0 and rules[0]["advantage_pp"] == -30.0


def test_sample_does_not_depend_on_blacklist_correlation_or_exposure():
    off = {"is_publishable": False, "quality_score": -1}
    blocked = _pick(**off, is_blacklisted=True, eligibility_hard_blocks=["blacklisted"])
    correlated = _pick(**off, correlation_blocked=True, eligibility_hard_blocks=["correlation_blocked"])
    capped = _pick(**{**off, "stake_units": 0.0}, eligibility_hard_blocks=["portfolio_scaled_below_min_stake (x)"])
    for variant in (blocked, correlated, capped):
        assert len(find_unprofitable_markets([_match(0, [variant]) for _ in range(5)])) == 1
    ruled = {**blocked, "is_rule_blocked": True}
    assert find_unprofitable_markets([_match(0, [ruled]) for _ in range(5)]) == []
    governed = {**blocked, "segment_status": "blocked"}
    assert find_unprofitable_markets([_match(0, [governed]) for _ in range(5)]) == []
    assert "segment_governance_blocked" in unblacklisted_indicator(governed).eligibility_hard_blocks


def test_merge_keeps_manual_rules_and_replaces_auto_ones():
    manual = {"league": "Liga X", "market_family": "goals", "market_side": "over", "line": 2.5}
    stale = {"league": "Liga Y", "market_family": "result", "market_side": "away", "line": None, "auto": True}
    computed = [{**manual, "auto": True}, {**manual, "line": 3.5, "auto": True}]
    assert merge_rules([manual, stale], computed) == [manual, computed[1]]


def test_unlisted_league_is_measured_even_if_not_counting(monkeypatch):
    monkeypatch.setattr(auto_blacklist, "get_profitable_leagues", lambda: {"Otra"})
    out = [_match(0, [_pick()], league="Liga W", counts=False) for _ in range(5)]
    assert [r["league"] for r in find_unprofitable_markets(out)] == ["Liga W"]

