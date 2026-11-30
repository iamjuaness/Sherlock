"""
Familias de mercado y correlación entre picks para Sherlock.

────────────────────────────────────────────────────────────────────────
CORRELACIÓN ENTRE PICKS: de heurística de texto a evidencia medida
────────────────────────────────────────────────────────────────────────
`sherlock_picks_audit_notebook.ipynb` mide el coeficiente phi empírico entre
picks sobre el histórico real en `sherlock.db` y lo exporta a
`data/market_correlation.json`. La clave de cada par en ese JSON NO es solo
la familia de mercado ("goals", "btts") — es familia + lado
("goals_over", "btts_yes", "result_home", "doublechance_home_draw"). Mezclar
Over y Under (o Sí/No) bajo la misma clave colapsaba la varianza real y
producía correlaciones en NaN; separarlas por lado lo corrigió y además
reveló correlaciones cruzadas reales que a nivel de familia agregada se
diluían (ej. goals_over↔btts_yes ≈ 0.41, antes ≈ invisible).

Este módulo replica esa misma clave familia_lado con `market_group()`, para
que la búsqueda en `data/market_correlation.json` encuentre exactamente lo
que el notebook midió. Dos particularidades a tener en cuenta:

  · Los NOMBRES de familia no son idénticos entre este módulo y el notebook
    (aquí "double_chance" / "shots_target" con guión bajo; en el notebook
    "doublechance" / "shotstarget" sin él, por historia de cada codebase).
    `_NOTEBOOK_FAMILY_ALIASES` traduce de un lado al otro SOLO para la
    búsqueda en la matriz de correlación — `market_family()` en sí no
    cambia, para no romper nada que ya dependa de su valor exacto
    (pick_rules.json, etc.).
  · Regla A (máximo 1 pick por mercado) sigue operando sobre la familia
    gruesa (`market_family()`), no sobre familia_lado: Over 2.5 y Under 2.5
    de goles deben seguir excluyéndose entre sí aunque sean "grupos"
    distintos, porque son apuestas contradictorias sobre el mismo mercado.
    Regla B (correlación cruzada) es la que ahora usa la clave fina.

  · Si hay `rho` medido con muestra confiable para el par de grupos:
      - |rho| >= block_above_abs_rho      -> bloqueo duro (como antes)
      - |rho| >= penalize_above_abs_rho   -> penalización de stake, NO bloqueo
      - en otro caso                      -> sin restricción
  · Si NO hay `rho` medido (grupo sin datos suficientes todavía): se usa
    `fallback_exclusive_groups`, evaluado sobre la familia gruesa (no tiene
    sentido pedirle al fallback una granularidad que no tiene evidencia).
"""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Any

# ─────────────────────────────────────────────────────────────
# Market family / side extraction (idéntico al de compare.py,
# centralizado aquí para que ambos flujos usen exactamente el mismo)
# ─────────────────────────────────────────────────────────────
from src.domain.market_taxonomy import (
    normalize_market_family,
    normalize_market_side,
)

logger = logging.getLogger("sherlock.pick_rules")


def normalize_text(text: str) -> str:
    return " ".join((text or "").strip().lower().split())


def market_family(text: str) -> str:
    """Wrapper para la taxonomía canónica."""
    return normalize_market_family(text)


def market_side(text: str) -> str:
    """Wrapper para la taxonomía canónica."""
    return normalize_market_side(text)


def market_line(text: str) -> float | None:
    """
    Extrae la línea numérica de la selección (ej. 2.5 de "Over 2.5 goles").
    Devuelve None si no se encuentra un valor numérico explícito.
    """
    s = normalize_text(text)
    match = re.search(r"(\d+(?:\.\d+)?)", s)
    if match:
        try:
            return float(match.group(1))
        except ValueError:
            return None
    return None


_NOTEBOOK_FAMILY_ALIASES: dict[str, str] = {
    "double_chance": "doublechance",
    # Issue #60: shots_target → shotstarget (sin guión bajo) para coincidir con
    # las claves medidas por el notebook en data/market_correlation.json.
    # IMPORTANTE: la clave de fallback_exclusive_groups sigue usando
    # la familia gruesa (shots / shots_target) — NO el alias.
    "shots_target": "shotstarget",
    # fouls y offsides se dejan sin alias; sus claves en el JSON son idénticas.
    "generic": "otro",
}


def market_group(text: str) -> str:
    """
    Clave familia_lado usada para consultar data/market_correlation.json.
    """
    fam = market_family(text)
    fam_alias = _NOTEBOOK_FAMILY_ALIASES.get(fam, fam)
    side = market_side(text)
    if side and side != "none":
        return f"{fam_alias}_{side}"
    return fam_alias


# ─────────────────────────────────────────────────────────────
# Correlación basada en evidencia: carga de data/market_correlation.json
# ─────────────────────────────────────────────────────────────

# Solo los pares (a nivel de familia gruesa) que aún NO se pueden confirmar
# ni descartar con datos. Con la matriz familia_lado ya poblada, casi todo
# lo que antes vivía aquí (goals+btts, shots+shots_target) ahora tiene rho
# medido y se decide por número, no por esta lista — el fallback solo se usa
# si classify_correlation_severity no encuentra el par en la matriz.
DEFAULT_FALLBACK_EXCLUSIVE_GROUPS: list[list[str]] = [
    ["goals", "btts"],
    ["shots", "shots_target"],
    ["fouls", "cards"],
]

DEFAULT_CORRELATION_RULES: dict[str, Any] = {
    # Nueva fuente de verdad: matriz medida sobre el histórico real, con
    # claves familia_lado (ver market_group()).
    "correlation_matrix_path": "data/market_correlation.json",
    "block_above_abs_rho": 0.3,
    "penalize_above_abs_rho": 0.2,
    # Factor por el que se multiplica el stake cuando el par cae en zona de
    # penalización (no de bloqueo). 0.25 = recorta el stake a 25%.
    "penalty_stake_factor": 0.25,
    # Se usa solo cuando NO hay rho medido con muestra confiable para el par
    # (evaluado sobre la familia gruesa, no sobre familia_lado).
    "fallback_exclusive_groups": DEFAULT_FALLBACK_EXCLUSIVE_GROUPS,
    # Se mantiene por compatibilidad hacia atrás: si algún caller viejo lee
    # "exclusive_groups" directamente, sigue viendo la lista conservadora.
    "exclusive_groups": DEFAULT_FALLBACK_EXCLUSIVE_GROUPS,
}


_correlation_matrix_cache: dict[str, tuple[float, dict[tuple[str, str], float]]] = {}

def _resolve_data_path(relative_or_abs_path: str | None) -> str:
    if relative_or_abs_path and os.path.isabs(relative_or_abs_path) and os.path.exists(relative_or_abs_path):
        return relative_or_abs_path

    # Posibles rutas relativas al proyecto Sherlock
    candidates = [
        relative_or_abs_path,
        os.path.join(os.path.dirname(__file__), "..", "..", relative_or_abs_path or "data/market_correlation.json"),
        os.path.join(os.path.dirname(__file__), "..", relative_or_abs_path or "data/market_correlation.json"),
        os.path.join(os.getcwd(), relative_or_abs_path or "data/market_correlation.json"),
        os.path.join(os.getcwd(), "data", "market_correlation.json"),
    ]

    for cand in candidates:
        if cand and os.path.exists(cand):
            return os.path.abspath(cand)

    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "market_correlation.json"))


def load_market_correlation_matrix(path: str | None = None) -> dict[tuple[str, str], float]:
    resolved_path = _resolve_data_path(path)
    cache_key = resolved_path

    mtime = 0.0
    if os.path.exists(resolved_path):
        try:
            mtime = os.path.getmtime(resolved_path)
        except Exception:
            pass

    if cache_key in _correlation_matrix_cache:
        cached_mtime, cached_matrix = _correlation_matrix_cache[cache_key]
        if cached_mtime == mtime:
            return cached_matrix

    matrix: dict[tuple[str, str], float] = {}
    if os.path.exists(resolved_path):
        try:
            with open(resolved_path, encoding="utf-8") as f:
                data = json.load(f)
            for pair in data.get("pairs", []):
                rho = pair.get("rho")
                fam_a = pair.get("family_a")
                fam_b = pair.get("family_b")
                if rho is None or not fam_a or not fam_b:
                    continue
                matrix[(fam_a, fam_b)] = float(rho)
                matrix[(fam_b, fam_a)] = float(rho)
        except Exception as e:
            logger.error("Error cargando matriz de correlación desde %s: %s", resolved_path, e)
    else:
        logger.warning(
            "pick_rules: no se encontró archivo de correlación en %s. Usando fallback_exclusive_groups.",
            resolved_path,
        )

    _correlation_matrix_cache[cache_key] = (mtime, matrix)
    return matrix


def clear_correlation_matrix_cache() -> None:
    """Útil en tests / tras regenerar market_correlation.json en caliente."""
    _correlation_matrix_cache.clear()


def market_correlation_rho(group_a: str, group_b: str, matrix: dict[tuple[str, str], float]) -> float | None:
    if group_a == group_b:
        return 1.0
    return matrix.get((group_a, group_b))


def classify_correlation_severity(
    group_a: str,
    group_b: str,
    family_a: str,
    family_b: str,
    matrix: dict[tuple[str, str], float],
    fallback_exclusive_groups: list[list[str]],
    block_above_abs_rho: float = 0.3,
    penalize_above_abs_rho: float = 0.2,
) -> tuple[str, float | None]:
    rho = market_correlation_rho(group_a, group_b, matrix)

    if rho is not None:
        abs_rho = abs(rho)
        if abs_rho >= block_above_abs_rho:
            return "block", rho
        if abs_rho >= penalize_above_abs_rho:
            return "penalize", rho
        return "ok", rho

    # Fallback por familia si no hay correlación empírica calculada
    for group in fallback_exclusive_groups:
        if family_a in group and family_b in group and family_a != family_b:
            return "block", None


    return "ok", None



_CORRELATION_CACHE: dict = {}


def load_correlation_rules(rules_path: str | None = None) -> dict:
    """``correlation_rules`` de data/pick_rules.json sobre los valores por defecto.

    Cacheado por (ruta, mtime): se llama una vez por partido.
    """
    if rules_path is None:
        rules_path = os.path.join(os.path.dirname(__file__), "..", "..", "data", "pick_rules.json")

    try:
        mtime = os.stat(rules_path).st_mtime_ns
    except OSError:
        return dict(DEFAULT_CORRELATION_RULES)
    key = (os.path.abspath(rules_path), mtime)
    hit = _CORRELATION_CACHE.get(key)
    if hit is None:
        hit = dict(DEFAULT_CORRELATION_RULES)
        try:
            with open(rules_path, encoding="utf-8") as f:
                corr = json.load(f).get("correlation_rules")
            if isinstance(corr, dict):
                hit.update(corr)
        except Exception as e:
            logger.error("Error loading correlation rules from %s: %s", rules_path, e)
        _CORRELATION_CACHE.clear()
        _CORRELATION_CACHE[key] = hit
    return dict(hit)


def _risk_imports():
    from src.domain.eligibility import BlockReason, is_hard_blocked, record_hard_block
    from src.domain.risk import load_risk_limits
    return BlockReason, is_hard_blocked, record_hard_block, load_risk_limits



def resolve_match_picks_correlation(
    candidates: list[Any],
    correlation_rules: dict | None = None,
) -> list[Any]:
    """
    Filtra picks correlacionados en un mismo evento resolviendo conflictos por correlación.
    Nota: max_picks_per_match y max_total_stake fueron eliminados por completo (Issue #72 / #55);
    la exposición se limita exclusivamente a través de la matriz y reglas de correlación entre picks.
    """
    if not candidates:
        return candidates

    if correlation_rules is None:
        correlation_rules = load_correlation_rules()

    BlockReason, is_hard_blocked, record_hard_block, load_risk_limits = _risk_imports()

    limits = load_risk_limits(correlation_rules)

    fallback_exclusive_groups = correlation_rules.get(
        "fallback_exclusive_groups",
        correlation_rules.get("exclusive_groups", DEFAULT_FALLBACK_EXCLUSIVE_GROUPS),
    )
    # Umbrales consistentes con DEFAULT_CORRELATION_RULES (0.3 y 0.2)
    block_above_abs_rho = float(correlation_rules.get("block_above_abs_rho", 0.3))
    penalize_above_abs_rho = float(correlation_rules.get("penalize_above_abs_rho", 0.2))
    penalty_stake_factor = float(correlation_rules.get("penalty_stake_factor", 0.25))

    correlation_matrix = load_market_correlation_matrix(
        correlation_rules.get("correlation_matrix_path")
    )

    if not limits.allows_publication:
        for pick in candidates:
            record_hard_block(
                pick,
                BlockReason.MANUAL_BLOCK,
                detail="Publicación detenida por kill switch",
            )
        return candidates

    def get_attr(item: Any, key: str, default: Any = None) -> Any:
        if isinstance(item, dict):
            return item.get(key, default)
        return getattr(item, key, default)

    def set_attr(item: Any, key: str, value: Any) -> None:
        if isinstance(item, dict):
            item[key] = value
        else:
            try:
                setattr(item, key, value)
            except (AttributeError, ValueError):
                pass

    def is_candidate_valid(v: Any) -> bool:
        if is_hard_blocked(v):
            return False
        pub = get_attr(v, "is_publishable", False)
        und = get_attr(v, "is_underdog", False)
        val = get_attr(v, "is_value", False)
        return bool(pub or und or val)

    valid_picks = [v for v in candidates if is_candidate_valid(v)]
    if len(valid_picks) <= 1:
        return candidates

    def pick_merit_score(x: Any) -> tuple[float, float, float, float, str]:
        ev = get_attr(x, "edge_ev") or 0.0
        edge = get_attr(x, "edge") or 0.0
        ds = get_attr(x, "display_score") or 0.0
        qs = get_attr(x, "quality_score") or 0.0
        sel = str(get_attr(x, "selection", ""))
        return (float(ev), float(edge), float(ds), float(qs), sel)

    valid_picks.sort(key=pick_merit_score, reverse=True)

    selected_families: set[str] = set()
    selected_items: list[tuple[str, str, str, float | None]] = []  # (family, group, side, line)
    accepted_picks: list[Any] = []
    current_stake: float = 0.0

    for pick in valid_picks:
        selection = get_attr(pick, "selection", "")
        family = market_family(selection)
        group = market_group(selection)
        side = market_side(selection)
        line = market_line(selection)
        stake = float(get_attr(pick, "stake_units") or 1.0)

        # Regla A: Misma línea, lado opuesto o duplicidad en la misma familia
        is_same_line_opposite = False
        for sfam, _sgrp, sside, sline in selected_items:
            if family == sfam:
                if line is not None and sline is not None and line == sline:
                    opposite_pairs = {
                        ("over", "under"), ("under", "over"),
                        ("yes", "no"), ("no", "yes"),
                        ("home", "away"), ("away", "home"),
                    }
                    if (side, sside) in opposite_pairs:
                        is_same_line_opposite = True
                        break

        if family in selected_families or is_same_line_opposite:
            record_hard_block(
                pick,
                BlockReason.CORRELATION_BLOCKED,
                detail=f"Correlación: Bloqueo en misma línea/familia '{family}'",
            )
            continue

        # Regla B: Correlación cruzada entre picks
        is_excluded = False
        excluded_reason = ""
        applied_penalty = False
        worst_penalize_rho: float | None = None
        worst_penalize_group = ""

        for sfam, sgrp, _sside, _sline in selected_items:
            severity, rho = classify_correlation_severity(
                group,
                sgrp,
                family,
                sfam,
                correlation_matrix,
                fallback_exclusive_groups,
                block_above_abs_rho=block_above_abs_rho,
                penalize_above_abs_rho=penalize_above_abs_rho,
            )
            if severity == "block":
                is_excluded = True
                if rho is not None:
                    excluded_reason = (
                        f"Correlación medida alta entre '{group}' y '{sgrp}' "
                        f"(rho={rho:.2f} >= {block_above_abs_rho:.2f})"
                    )
                else:
                    excluded_reason = (
                        f"Correlación: '{family}' y '{sfam}' sin dato confiable "
                        f"todavía; tratado como excluyente por precaución (fallback)"
                    )
                break
            if severity == "penalize":
                applied_penalty = True
                if rho is not None and (worst_penalize_rho is None or abs(rho) > abs(worst_penalize_rho)):
                    worst_penalize_rho = rho
                    worst_penalize_group = sgrp

        if is_excluded:
            record_hard_block(
                pick, BlockReason.CORRELATION_BLOCKED, detail=excluded_reason
            )
            continue

        if applied_penalty:
            # #58: Ajuste proporcional en lugar de recorte fijo.
            # Escala lineal entre penalize_above_abs_rho (factor ~ 1.0) y block_above_abs_rho (factor ~ penalty_stake_factor).
            if worst_penalize_rho is not None and block_above_abs_rho > penalize_above_abs_rho:
                ratio = (abs(worst_penalize_rho) - penalize_above_abs_rho) / (block_above_abs_rho - penalize_above_abs_rho)
                ratio = max(0.0, min(1.0, ratio))
                # Interpolar suavemente entre 1.0 y penalty_stake_factor (piso mínimo)
                effective_factor = 1.0 - ratio * (1.0 - penalty_stake_factor)
            else:
                effective_factor = penalty_stake_factor

            penalized_stake = round(stake * effective_factor, 4)
            set_attr(pick, "stake_units", penalized_stake)
            set_attr(pick, "correlation_penalty_applied", True)
            set_attr(
                pick,
                "correlation_penalty_reason",
                f"Correlación moderada con '{worst_penalize_group}' "
                f"(rho={worst_penalize_rho:.2f}, factor={effective_factor:.2f})" if worst_penalize_rho is not None else
                "Correlación moderada detectada",
            )
            stake = penalized_stake

        selected_families.add(family)
        selected_items.append((family, group, side, line))
        accepted_picks.append(pick)
        current_stake += stake

    return candidates
