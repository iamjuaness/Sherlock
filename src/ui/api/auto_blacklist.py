"""
Blacklist automática: recalcula las reglas ``"auto": true`` de league_penalties.json
a partir de los picks guardados. Las reglas manuales no se tocan.

Una regla cubre liga + familia + lado + línea (lo mismo que se bloquea a mano en
/leagues) y entra si el mercado tiene al menos ``min_picks`` picks resueltos,
rentabilidad negativa y ventaja de acierto sobre el equilibrio < ``min_advantage``.
Se miden todos los picks apostables, incluidos los descartados por correlación.
"""

from __future__ import annotations

import json

from src.ui.api.compare import (
    _market_family,
    _market_line,
    _market_side,
    evaluate_pick_eligibility,
    is_underdog_pick,
)
from src.ui.api.compare_models import ValueIndicator
from src.ui.api.shared import (
    _calculate_pick_profit,
    _check_pick_success,
    _is_pick_hit,
    get_profitable_leagues,
)

MIN_PICKS = 5
MIN_ADVANTAGE_PP = 3.0
_LINELESS_FAMILIES = {"result", "double_chance", "btts"}
_RESULT_FIELDS = [
    f"final_{stat}_{side}"
    for stat in ("score", "corners", "yellow_cards", "red_cards", "shots", "shots_on_target", "fouls", "offsides")
    for side in ("home", "away")
]


# model_fields es una propiedad de clase cara: consultarla por clave dominaba el tiempo.
_INDICATOR_FIELDS = frozenset(ValueIndicator.model_fields)


def unblacklisted_indicator(pick: dict) -> ValueIndicator:
    """El pick tal como quedaría sin blacklist; conserva los demás bloqueos."""
    blocks = [r for r in pick.get("eligibility_hard_blocks") or [] if r != "blacklisted"]
    # Un pick bloqueado por blacklist al generarse no llegó a registrar la gobernanza.
    if pick.get("segment_status") == "blocked" and "segment_governance_blocked" not in blocks:
        blocks.append("segment_governance_blocked")
    data = {k: v for k, v in pick.items() if k in _INDICATOR_FIELDS and v is not None}
    data.update(is_blacklisted=False, eligibility_hard_blocks=blocks, quality_score=None)
    data.setdefault("model_prob", 0.0)
    data.setdefault("edge_ev", 0.0)
    return ValueIndicator(**data)


def _is_candidate(pick: dict) -> bool:
    """
    ¿Es apostable ignorando blacklist, correlación y tope de exposición?

    Esos tres dependen de qué mercados están bloqueados: si la muestra dependiera
    de ellos, las reglas cambiarían en cada recálculo aunque no haya datos nuevos.
    """
    if pick.get("is_rule_blocked"):
        return False
    blocks = [
        r for r in pick.get("eligibility_hard_blocks") or []
        if not str(r).startswith(("correlation_blocked", "portfolio_scaled_below_min_stake"))
    ]
    v = unblacklisted_indicator(
        {**pick, "eligibility_hard_blocks": blocks, "correlation_blocked": False, "stake_units": None}
    )
    decision = evaluate_pick_eligibility(v)
    return not decision.is_hard_blocked and (decision.publishable or is_underdog_pick(v))


def find_unprofitable_markets(
    histories, min_picks: int = MIN_PICKS, min_advantage: float = MIN_ADVANTAGE_PP
) -> list[dict]:
    """Mercados por liga que cumplen la regla, como entradas de league_penalties.json."""
    groups: dict[tuple, list[tuple[bool, float, float]]] = {}
    listed = {name.lower() for name in get_profitable_leagues()}
    for h in histories:
        league = (h.competition or "").strip()
        if not league or h.final_score_home is None:
            continue
        # Se miden todas las ligas (una que salió de Rentabilidad debe poder volver);
        # dentro de las listadas se respetan los partidos desmarcados.
        if h.count_in_profitability is False and league.lower() in listed:
            continue
        try:
            picks = json.loads(h.picks_calculados or "[]")
        except ValueError:
            continue
        results = {k: getattr(h, k, None) for k in _RESULT_FIELDS}
        for pick in picks if isinstance(picks, list) else []:
            selection = pick.get("selection")
            odds = float(pick.get("odds") or 0)
            if not selection or odds <= 1 or not _is_candidate(pick):
                continue
            outcome = _check_pick_success(pick, results)
            if outcome is None or outcome == "void":
                continue
            family, line = _market_family(selection), _market_line(selection)
            if line is None and family not in _LINELESS_FAMILIES:
                continue  # sin línea, la regla bloquearía todas las líneas de la familia
            key = (league, family, _market_side(selection), line)
            groups.setdefault(key, []).append(
                (_is_pick_hit(outcome), _calculate_pick_profit(outcome, odds), 1 / odds)
            )

    rules = []
    for (league, family, side, line), bets in sorted(groups.items(), key=lambda g: str(g[0])):
        n = len(bets)
        if n < min_picks:
            continue
        profit = sum(b[1] for b in bets)
        advantage = 100 * sum(b[0] - b[2] for b in bets) / n
        if profit < 0 and advantage < min_advantage:
            rules.append({
                "league": league,
                "market_family": family,
                "market_side": side,
                "line": line,
                "auto": True,
                "n_picks": n,
                "roi": round(100 * profit / n, 1),
                "advantage_pp": round(advantage, 1),
            })
    return rules


def merge_rules(existing: list, computed: list[dict]) -> list:
    """Reemplaza las reglas automáticas; una regla manual del mismo mercado prevalece."""
    def key(r):
        return (str(r.get("league", "")).strip().lower(), r.get("market_family"), r.get("market_side"), r.get("line"))

    manual = [r for r in existing if not (isinstance(r, dict) and r.get("auto"))]
    taken = {key(r) for r in manual if isinstance(r, dict)}
    return manual + [r for r in computed if key(r) not in taken]
