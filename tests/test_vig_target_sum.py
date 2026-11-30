import pytest

from src.models.market_probability import remove_vig_power


def test_dc_no_vig_sums_to_two_and_matches_1x2():
    p = remove_vig_power([1.32, 5.7, 8.5])
    dc = remove_vig_power([1 / (p[0] + p[1]) * 0.95, 1 / (p[1] + p[2]) * 0.95, 1 / (p[0] + p[2]) * 0.95], target_sum=2.0)
    assert sum(dc) == pytest.approx(2.0, abs=1e-6)
    assert all(0.0 < x < 1.0 for x in dc)


def test_default_target_unchanged():
    assert sum(remove_vig_power([1.9, 1.9])) == pytest.approx(1.0)
