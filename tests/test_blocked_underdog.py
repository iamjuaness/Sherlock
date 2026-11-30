import json
from types import SimpleNamespace

from src.domain.eligibility import BlockReason
from src.ui.api.compare import block_pick
from src.ui.api.compare_models import ValueIndicator
from src.ui.api.routes.analysis_routes import _disable_blocked_picks


def test_governance_block_removes_underdog_flag():
    v = ValueIndicator(selection="Over 2.5 Goles", odds=3.0, model_prob=45.0, is_underdog=True)
    block_pick(v, BlockReason.SEGMENT_GOVERNANCE_BLOCKED)
    assert v.is_underdog is False
    assert v.is_publishable is False


def test_stale_blocked_picks_are_disabled_but_lifted_blacklist_is_not():
    picks = [
        {"selection": "a", "is_underdog": True, "eligibility_hard_blocks": ["segment_governance_blocked"]},
        {"selection": "b", "is_publishable": True, "is_blacklisted": False, "eligibility_hard_blocks": ["blacklisted"]},
    ]
    history = SimpleNamespace(picks_calculados=json.dumps(picks), compare_response_snapshot=None)
    _disable_blocked_picks(history)
    a, b = json.loads(history.picks_calculados)
    assert a["is_underdog"] is False
    assert b["is_publishable"] is True
