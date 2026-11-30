"""Regresión: líneas 12/12.5 no deben clasificarse como Doble Oportunidad (\b12\b coincide con '12.5')."""
import pytest

from src.domain.market_taxonomy import normalize_market_family


@pytest.mark.parametrize(
    "text,family",
    [
        ("Over 12.5 Tiros a Pta", "shots_target"),
        ("Under 12.5 Tiros a Pta", "shots_target"),
        ("Over 12 Tiros", "shots"),
        ("Under 12 Goles", "goals"),
        ("Doble Oportunidad 12", "double_chance"),
        ("Doble Oportunidad 1X", "double_chance"),
        ("Doble Oportunidad X2", "double_chance"),
        ("1X", "double_chance"),
    ],
)
def test_family(text, family):
    assert str(normalize_market_family(text)) == family
