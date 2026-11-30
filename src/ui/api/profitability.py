"""
Lista "Contar en Rentabilidad" automática.

Una liga entra con MIN_PICKS o más picks publicados liquidados y ROI (stake variable)
mayor a ENTER_ROI; sale si el ROI baja de LEAVE_ROI o la muestra cae bajo MIN_PICKS.
El margen evita que una liga al límite entre y salga con cada resultado.
"""

from __future__ import annotations

import json
import logging
from collections import defaultdict
from collections.abc import Iterable

from sqlalchemy.orm import Session

from src.core.domain import AnalysisHistory
from src.ui.api.shared import (
    _calculate_pick_profit,
    _check_pick_success,
    _invalidate_stats_cache,
    _resolve_stake_from_pick,
    get_profitable_leagues,
    save_profitable_leagues,
)

logger = logging.getLogger(__name__)

MIN_PICKS = 100
ENTER_ROI = 10.0
LEAVE_ROI = 8.0

_RESULT_COLUMNS = [c.name for c in AnalysisHistory.__table__.columns if c.name.startswith("final_")]


def is_published_pick(pick: dict) -> bool:
    """El pick que cuenta en las cifras de /leagues."""
    if pick.get("is_blacklisted") or pick.get("is_rule_blocked"):
        return False
    return bool(pick.get("is_publishable") or pick.get("is_underdog") or pick.get("is_value"))


def league_records(db: Session, competitions: set[str] | None = None) -> dict[str, tuple[int, float]]:
    """{liga: (picks liquidados, ROI %)} con las mismas reglas que /api/v1/stats/leagues."""
    h = AnalysisHistory
    query = db.query(
        h.competition, h.picks_calculados, *(getattr(h, name) for name in _RESULT_COLUMNS)
    ).filter(
        h.competition.isnot(None), h.picks_calculados.isnot(None), h.final_score_home.isnot(None)
    )
    if competitions is not None:
        query = query.filter(h.competition.in_(competitions))

    totals: dict[str, list] = defaultdict(lambda: [0, 0.0, 0.0])  # picks, beneficio, apostado
    for row in query:
        results = {name: getattr(row, name) for name in _RESULT_COLUMNS}
        try:
            for pick in json.loads(row.picks_calculados):
                if not is_published_pick(pick):
                    continue
                success = _check_pick_success(pick, results)
                if success is None or success == "void":
                    continue
                stake = _resolve_stake_from_pick(pick)
                profit = _calculate_pick_profit(success, pick.get("odds", 0.0)) * stake
                total = totals[row.competition]
                total[0] += 1
                total[1] += profit
                total[2] += stake
        except Exception:
            logger.warning("Rentabilidad: partido ilegible en %s", row.competition, exc_info=True)

    return {
        name: (picks, round(round(profit, 2) / staked * 100, 1))
        for name, (picks, profit, staked) in totals.items()
        if staked > 0
    }


def sync_profitable_leagues(db: Session, competitions: Iterable[str | None] | None = None) -> dict:
    """
    Mete y saca ligas de la lista según su historial y marca sus partidos.

    Llamar después del commit que cambió resultados o picks. `competitions` limita la
    revisión. Nunca propaga errores: no debe tumbar el registro de un resultado.
    Una liga sin picks liquidados no se toca (una DB vacía no vacía la lista).
    """
    changes: dict[str, list[str]] = {"added": [], "removed": []}
    try:
        if competitions is not None:
            competitions = {c for c in competitions if c}
            if not competitions:
                return changes
        records = league_records(db, competitions)
        listed = get_profitable_leagues()
        if not listed:  # sin lista (o ilegible) todas las ligas cuentan: no inventar una
            return changes
        listed_lower = {name.lower() for name in listed}

        for name, (picks, roi) in sorted(records.items()):
            if name.lower() in listed_lower:
                if picks < MIN_PICKS or roi < LEAVE_ROI:
                    changes["removed"].append(name)
            elif picks >= MIN_PICKS and roi > ENTER_ROI:
                changes["added"].append(name)
        if not changes["added"] and not changes["removed"]:
            return changes

        h = AnalysisHistory
        for name in changes["added"]:
            # Los guardados sin estadísticas reales nunca cuentan.
            db.query(h).filter(h.competition == name, h.has_real_stats.isnot(False)).update(
                {h.count_in_profitability: True}, synchronize_session=False
            )
        for name in changes["removed"]:
            db.query(h).filter(h.competition == name).update(
                {h.count_in_profitability: False}, synchronize_session=False
            )
        db.commit()

        gone = {name.lower() for name in changes["removed"]}
        save_profitable_leagues(
            {name for name in listed if name.lower() not in gone} | set(changes["added"])
        )
        _invalidate_stats_cache()
        logger.info("Rentabilidad: entran %s, salen %s", changes["added"], changes["removed"])
    except Exception:
        db.rollback()
        logger.warning("No se pudo sincronizar la lista de rentabilidad", exc_info=True)
        return {"added": [], "removed": []}
    return changes
