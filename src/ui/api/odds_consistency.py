"""Validación cruzada entre casas de las curvas Over/Under (usado al fusionar mejores cuotas)."""

from __future__ import annotations

import re


_LINE_FAMILIES = [
    ("goalsOverOdds", "goalsUnderOdds", "goals_over_odds", "goals_under_odds"),
    ("cornersOverOdds", "cornersUnderOdds", "corners_over_odds", "corners_under_odds"),
    ("cardsOverOdds", "cardsUnderOdds", "cards_over_odds", "cards_under_odds"),
    ("shotsOverOdds", "shotsUnderOdds", "shots_over_odds", "shots_under_odds"),
    (
        "shotsTargetOverOdds",
        "shotsTargetUnderOdds",
        "shots_target_over_odds",
        "shots_target_under_odds",
    ),
]


def _survival_curve(odds: dict, keys: tuple) -> tuple[dict[float, float], float]:
    """P(over) sin margen por línea de una casa, y su mayor margen (overround - 1)."""
    over = odds.get(keys[0]) or odds.get(keys[2]) or {}
    under = odds.get(keys[1]) or odds.get(keys[3]) or {}
    curve: dict[float, float] = {}
    margin = 0.0
    for line, o in over.items():
        u = under.get(line)
        try:
            o, u, ln = float(o), float(u), float(line)
        except (TypeError, ValueError):
            continue
        if o <= 1.0 or u <= 1.0:
            continue
        ov = 1.0 / o + 1.0 / u
        curve[ln] = (1.0 / o) / ov
        margin = max(margin, ov - 1.0)
    return curve, margin


_TAG = re.compile(r"\(([^)]{2,})\)")
_COUNTRY_CODE = re.compile(r"^[A-Z]{2,3}$")  # 'Universidad Católica (CHI)' es un club real


def _has_gamer_tag(name) -> bool:
    return any(not _COUNTRY_CODE.match(t) for t in _TAG.findall(name or ""))


def is_esports_source(odds: dict) -> bool:
    """Partido de e-football: AMBOS equipos con alias de gamer, p.ej. 'Milan (palkan)'."""
    return _has_gamer_tag(odds.get("home_team")) and _has_gamer_tag(odds.get("away_team"))


def drop_inconsistent_line_markets(sources: dict) -> dict:
    """Descarta, por familia, la casa cuya curva Over/Under contradice a otra.

    Para un mismo total, P(Over L) debe ser no creciente en L, también entre casas. Si una
    casa da P(Over Lb) > P(Over La) + margen para La <= Lb de otra casa, no ofrecen el mismo
    mercado (p.ej. el parser tomó otro 'Total'); mezclarlas con "mejor cuota" fabrica edges
    imposibles. Se conserva la casa con más familias pobladas (mejor cobertura del parser).
    """
    sources = {k: v for k, v in sources.items() if not (isinstance(v, dict) and is_esports_source(v))}
    if len(sources) < 2:
        return sources
    cleaned = {k: dict(v) if isinstance(v, dict) else v for k, v in sources.items()}
    coverage = {
        k: sum(1 for f in _LINE_FAMILIES if v.get(f[0]) or v.get(f[2]))
        for k, v in cleaned.items()
        if isinstance(v, dict)
    }
    for fam in _LINE_FAMILIES:
        curves = {}
        for k, v in cleaned.items():
            if isinstance(v, dict):
                c, m = _survival_curve(v, fam)
                if c:
                    curves[k] = (c, m)
        keys = sorted(curves)
        for i, a in enumerate(keys):
            for b in keys[i + 1 :]:
                if a not in curves or b not in curves:
                    continue
                (ca, ma), (cb, mb) = curves[a], curves[b]
                tol = ma + mb
                conflict = any(
                    (pb > pa + tol) if lb >= la else (pa > pb + tol)
                    for la, pa in ca.items()
                    for lb, pb in cb.items()
                )
                if conflict:
                    loser = a if coverage.get(a, 0) < coverage.get(b, 0) else b
                    for f in fam:
                        cleaned[loser].pop(f, None)
                    stem = fam[2].replace("_over_odds", "")
                    for lk in (f"{stem}_lines", stem.split("_")[0] + "Lines", stem + "Lines"):
                        cleaned[loser].pop(lk, None)
                    del curves[loser]
    return cleaned
