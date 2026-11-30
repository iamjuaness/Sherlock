"""Temporadas por liga (tabla `season_starts`) derivadas de analysis_history.

refresh_season_starts() reconstruye la tabla completa. Se ejecuta en segundo plano al
arrancar la app y cada vez que se escribe en analysis_history (request_season_starts_refresh),
sin refresh periódico.

Reglas:
- Temporada = season_id (cada torneo SofaScore). Filas sin season_id: se asignan a la
  temporada con mismo competition_id + season_key si hay exactamente una.
- Ligas de 2 torneos por año (Apertura/Clausura): si en un mismo año hay >=2 season_id
  con >= MIN_SID_MATCHES partidos, la liga es "split". Un season_id que agrupa ambos torneos
  se parte en el mayor hueco si es >= SPLIT_GAP_DAYS. Mitad 1 pierde el season_id (NULL);
  mitad 2 conserva el id real.
- start_date = primer partido de la parte (fechas en UTC-5, LOCAL_OFFSET). end_date = último partido de la parte si ya
  apareció una temporada posterior en su liga o si lleva más de INACTIVE_DAYS (40) sin
  partidos. Si no, end_date es NULL (activa).
- Filas sin season_id ni season_year/season_label se omiten.
"""

from __future__ import annotations

import logging
import threading
from collections import defaultdict
from datetime import datetime, timedelta

from sqlalchemy import select

from src.core.database import SessionLocal, init_db
from src.core.domain import AnalysisHistory, Competition, SeasonStart

MIN_SID_MATCHES = 50  # partidos para contar un season_id como torneo real
SPLIT_GAP_DAYS = 40  # receso mínimo entre torneos dentro de un mismo season_id
MIN_PART_MATCHES = 2  # partidos mínimos por mitad para partir
INACTIVE_DAYS = 40  # sin partidos más de este plazo => temporada terminada
LOCAL_OFFSET = timedelta(hours=-5)  # start/end se guardan en UTC-5 (Colombia); match_date está en UTC
NOISE_PART_MATCHES = 10  # al partir un season_id, una mitad más pequeña es ruido (fechas mal cargadas) y se descarta

_refresh_lock = threading.Lock()
_refresh_requested = threading.Event()
_worker_lock = threading.Lock()
_worker_started = False


def _split_dates(dates: list[datetime]) -> list[list[datetime]]:
    """Parte una lista ordenada de fechas en el mayor hueco si cumple los umbrales."""
    if len(dates) < 2 * MIN_PART_MATCHES:
        return [dates]
    gap, i = max(((dates[i + 1] - dates[i]).days, i) for i in range(len(dates) - 1))
    if gap >= SPLIT_GAP_DAYS and i + 1 >= MIN_PART_MATCHES and len(dates) - i - 1 >= MIN_PART_MATCHES:
        return [dates[: i + 1], dates[i + 1 :]]
    return [dates]


def _normalize_key(key: str | None, start: datetime, slash_league: bool) -> str | None:
    """En ligas con temporadas 'AAAA/BBBB' (Liga MX), una clave de un solo año se lleva a ese formato
    según el mes de inicio: jul-dic => 'Y/Y+1', ene-jun => 'Y-1/Y'."""
    if not slash_league or not key or not key.isdigit() or len(key) != 4:
        return key
    y = start.year if start.month >= 7 else start.year - 1
    return f"{y}/{y + 1}"


def refresh_season_starts() -> dict:
    """Recalcula season_starts desde analysis_history. Devuelve conteos."""
    with _refresh_lock:
        init_db()
        session = SessionLocal()
        try:
            names = dict(session.execute(select(Competition.id, Competition.name)).all())
            rows = session.execute(
                select(
                    AnalysisHistory.competition_id,
                    AnalysisHistory.season_id,
                    AnalysisHistory.season_year,
                    AnalysisHistory.season_label,
                    AnalysisHistory.match_date,
                ).where(AnalysisHistory.competition_id.is_not(None))
            ).all()

            sids_by_key: dict[tuple, set] = defaultdict(set)
            size_by_sid: dict[tuple, int] = defaultdict(int)
            for cid, sid, year, label, _ in rows:
                key = year or label
                if sid and key:
                    sids_by_key[(cid, key)].add(sid)
                if sid:
                    size_by_sid[(cid, sid)] += 1

            split_leagues = {
                cid
                for (cid, _key), sids in sids_by_key.items()
                if sum(size_by_sid[(cid, s)] >= MIN_SID_MATCHES for s in sids) >= 2
            }

            slash_leagues = {cid for (cid, key) in sids_by_key if "/" in str(key)}

            groups: dict[tuple, list[datetime]] = defaultdict(list)
            for cid, sid, year, label, mdate in rows:
                key = year or label
                if mdate is None or (sid is None and key is None):
                    continue
                if sid is None and len(sids_by_key[(cid, key)]) == 1:
                    sid = next(iter(sids_by_key[(cid, key)]))
                groups[(cid, key, sid)].append(mdate)

            entries = []  # (cid, season_id, season_key, part_no, dates)
            for (cid, key, sid), dates in sorted(
                groups.items(), key=lambda kv: (names.get(kv[0][0], ""), kv[0][1] or "")
            ):
                dates.sort()
                parts = _split_dates(dates) if (cid in split_leagues and sid is not None) else [dates]
                if len(parts) > 1:
                    parts = [p for p in parts if len(p) >= NOISE_PART_MATCHES] or parts
                for part_no, part in enumerate(parts, start=1):
                    entry_sid = None if (len(parts) > 1 and part_no == 1) else sid
                    entries.append((cid, entry_sid, _normalize_key(key, part[0], cid in slash_leagues), part_no, part))

            # Última temporada de cada liga (por inicio)
            latest_start: dict = {}
            for cid, _sid, _key, _part_no, part in entries:
                latest_start[cid] = max(latest_start.get(cid, part[0]), part[0])

            now = datetime.utcnow()
            session.query(SeasonStart).delete()
            active = 0
            for cid, entry_sid, key, part_no, part in entries:
                is_latest = part[0] == latest_start[cid]  # sin temporada posterior en su liga
                is_open = is_latest and part[-1] >= now - timedelta(days=INACTIVE_DAYS)
                active += is_open
                session.add(
                    SeasonStart(
                        competition_id=cid,
                        competition_name=names.get(cid, "?"),
                        season_id=entry_sid,
                        season_key=key,
                        part=part_no,
                        start_date=part[0] + LOCAL_OFFSET,
                        end_date=None if is_open else part[-1] + LOCAL_OFFSET,
                        matches_count=len(part),
                        extracted_at=now,
                    )
                )
            session.commit()
            return {"filas": len(entries), "activas": active, "ligas_split": len(split_leagues)}
        finally:
            session.close()


def _refresh_worker() -> None:
    while True:
        _refresh_requested.wait()
        _refresh_requested.clear()
        try:
            refresh_season_starts()
        except Exception:
            logging.exception("season_starts: refresh falló")


def request_season_starts_refresh() -> None:
    """Pide un refresh en segundo plano. Varias peticiones seguidas se agrupan en una corrida."""
    global _worker_started
    with _worker_lock:
        if not _worker_started:
            threading.Thread(target=_refresh_worker, name="season-starts-refresh", daemon=True).start()
            _worker_started = True
    _refresh_requested.set()
