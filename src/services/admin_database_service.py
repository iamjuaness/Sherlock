"""Database viewer/editor: browse every table, edit rows safely, run read-only SQL.

Reads use plain SQL so values appear exactly as stored (compressed text is unpacked).
Writes go through the ORM model when there is one, so its hooks keep derived columns in sync.
"""

from __future__ import annotations

import csv
import io
import json
import sqlite3
import time
import zlib
from collections.abc import Iterator
from datetime import date, datetime
from typing import Any

import sqlalchemy as sa
from fastapi import HTTPException
from sqlalchemy import exc, text
from sqlalchemy.orm import Session

from src.core import domain  # noqa: F401  (registers the ORM models)
from src.core.compressed_text import CompressedText, unpack
from src.core.database import Base
from src.schemas.admin import (
    ColumnSchemaInfo,
    DatabaseRowsOut,
    DatabaseRowUpdate,
    DatabaseTableInfo,
    DatabaseTableSchema,
    PaginationMeta,
)
from src.services.admin_audit_service import log_admin_action
from src.ui.api.shared import _invalidate_stats_cache

READ_ONLY_TABLES = {"admin_audit_log"}

TABLE_DESCRIPTIONS = {
    "analysis_history": "Análisis, picks, estadísticas y resultados finales de partidos.",
    "competitions": "Competiciones, ligas y torneos.",
    "competition_sources": "Torneos de SofaScore asociados a cada competición.",
    "teams": "Equipos.",
    "matches": "Partidos programados o finalizados.",
    "players": "Jugadores.",
    "betting_lines": "Líneas de apuestas y cuotas por partido.",
    "stat_lines_team": "Estadísticas por equipo y partido.",
    "stat_lines_player": "Estadísticas por jugador y partido.",
    "season_starts": "Fechas de inicio de temporada.",
    "team_season_stats": "Estadísticas por equipo y temporada.",
    "league_parameters": "Parámetros calibrados por liga.",
    "calibration_history": "Historial de calibraciones.",
    "admin_audit_log": "Auditoría de cambios hechos desde esta web (solo lectura).",
}

PREVIEW_CHARS = 200
MAX_PAGE_SIZE = 500
MAX_QUERY_ROWS = 1000
QUERY_TIMEOUT_S = 15.0

_OPERATORS = {"eq": "=", "ne": "!=", "gt": ">", "ge": ">=", "lt": "<", "le": "<="}


def _q(identifier: str) -> str:
    return '"' + identifier.replace('"', '""') + '"'


def _bad(detail: str, code: int = 400) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


def _decode(value: Any) -> Any:
    """Stored value -> JSON-safe value (zlib text unpacked, other blobs summarized)."""
    if isinstance(value, (bytes, memoryview)):
        try:
            return unpack(value)
        except (zlib.error, UnicodeDecodeError):
            return f"<BLOB {len(bytes(value))} bytes>"
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def _table_names(db: Session) -> list[str]:
    rows = db.execute(
        text(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' "
            "ORDER BY name"
        )
    )
    return [r[0] for r in rows]


def _require_table(db: Session, table_name: str) -> None:
    """Table names reach SQL text, so only names that exist in the database pass."""
    if table_name not in _table_names(db):
        raise _bad(f"La tabla '{table_name}' no existe.", 404)


def _pragma(db: Session, pragma: str, name: str) -> list[Any]:
    return db.execute(text(f"PRAGMA {pragma}({_q(name)})")).mappings().all()


def _model_for(table_name: str):
    return next(
        (m.class_ for m in Base.registry.mappers if m.local_table.name == table_name), None
    )


def _sa_table(db: Session, table_name: str) -> sa.Table:
    model = _model_for(table_name)
    if model is not None:
        return model.__table__
    return sa.Table(table_name, sa.MetaData(), autoload_with=db.connection())


def get_table_schema(db: Session, table_name: str) -> DatabaseTableSchema:
    """Columns, foreign keys, indexes and DDL of a table."""
    _require_table(db, table_name)
    model = _model_for(table_name)
    fks = {
        r["from"]: f"{r['table']}.{r['to'] or 'id'}"
        for r in _pragma(db, "foreign_key_list", table_name)
    }

    indexes = []
    indexed: set = set()
    for idx in _pragma(db, "index_list", table_name):
        cols = [c["name"] for c in _pragma(db, "index_info", idx["name"])]
        indexed.update(c for c in cols if c)
        sql = db.execute(
            text("SELECT sql FROM sqlite_master WHERE type='index' AND name=:n"),
            {"n": idx["name"]},
        ).scalar()
        indexes.append(
            {"name": idx["name"], "unique": bool(idx["unique"]), "columns": cols, "sql": sql}
        )

    columns = []
    for c in _pragma(db, "table_info", table_name):
        name = c["name"]
        editable = table_name not in READ_ONLY_TABLES and not c["pk"]
        options = None
        if model is not None and name in model.__table__.columns:
            col_type = model.__table__.columns[name].type
            if isinstance(col_type, sa.Enum):
                options = list(col_type.enums)
        columns.append(
            ColumnSchemaInfo(
                name=name,
                type=c["type"] or "",
                nullable=not c["notnull"] and not c["pk"],
                primary_key=bool(c["pk"]),
                default_value=None if c["dflt_value"] is None else str(c["dflt_value"]),
                is_foreign_key=name in fks,
                foreign_target=fks.get(name),
                is_indexed=name in indexed,
                editable=editable,
                options=options,
            )
        )

    ddl = db.execute(
        text("SELECT sql FROM sqlite_master WHERE type='table' AND name=:n"), {"n": table_name}
    ).scalar()
    return DatabaseTableSchema(
        table_name=table_name,
        description=TABLE_DESCRIPTIONS.get(table_name, ""),
        approx_rows=db.execute(text(f"SELECT count(*) FROM {_q(table_name)}")).scalar() or 0,
        columns=columns,
        editable=table_name not in READ_ONLY_TABLES,
        indexes=indexes,
        ddl=ddl,
    )


def list_whitelisted_tables(db: Session) -> list[DatabaseTableInfo]:
    """Every table of the database with its row and column counts."""
    return [
        DatabaseTableInfo(
            name=name,
            approx_rows=db.execute(text(f"SELECT count(*) FROM {_q(name)}")).scalar() or 0,
            description=TABLE_DESCRIPTIONS.get(name, ""),
            columns_count=len(_pragma(db, "table_info", name)),
            editable=name not in READ_ONLY_TABLES,
        )
        for name in _table_names(db)
    ]


def _where(
    schema: DatabaseTableSchema, search: str | None, filters: str | None
) -> tuple[str, dict[str, Any]]:
    """WHERE clause for free search plus per-column filters (JSON [{column, op, value}])."""
    names = {c.name for c in schema.columns}
    clauses: list[str] = []
    params: dict[str, Any] = {}

    if search and search.strip():
        # Compressed (BLOB) columns cannot be searched with LIKE.
        searchable = [c.name for c in schema.columns if "BLOB" not in c.type.upper()]
        params["search"] = f"%{search.strip()}%"
        clauses.append(
            "(" + " OR ".join(f"CAST({_q(c)} AS TEXT) LIKE :search" for c in searchable) + ")"
        )

    try:
        parsed = json.loads(filters) if filters else []
        for i, f in enumerate(parsed):
            column, op, value = f["column"], f["op"], f.get("value", "")
            if column not in names:
                raise _bad(f"Columna desconocida: '{column}'.")
            col, key = _q(column), f"f{i}"
            if op == "null":
                clauses.append(f"{col} IS NULL")
            elif op == "notnull":
                clauses.append(f"{col} IS NOT NULL")
            elif op == "contains":
                clauses.append(f"CAST({col} AS TEXT) LIKE :{key}")
                params[key] = f"%{value}%"
            elif op in _OPERATORS:
                # SQLite converts the text parameter to the column's numeric affinity.
                clauses.append(f"{col} {_OPERATORS[op]} :{key}")
                column_type = next(c.type for c in schema.columns if c.name == column).upper()
                if column_type == "BOOLEAN" and str(value).lower() in ("true", "false"):
                    value = int(str(value).lower() == "true")
                params[key] = value
            else:
                raise _bad(f"Operador desconocido: '{op}'.")
    except (ValueError, KeyError, TypeError) as e:
        raise _bad(f"Filtros inválidos: {e}") from e

    return (" WHERE " + " AND ".join(clauses) if clauses else ""), params


def _order(schema: DatabaseTableSchema, sort_by: str | None, sort_dir: str) -> str:
    names = [c.name for c in schema.columns]
    pk = next((c.name for c in schema.columns if c.primary_key), names[0])
    column = sort_by if sort_by in names else pk
    direction = "ASC" if sort_dir.lower() == "asc" else "DESC"
    return f" ORDER BY {_q(column)} {direction}"


def query_table_rows(
    db: Session,
    table_name: str,
    page: int = 1,
    page_size: int = 50,
    search: str | None = None,
    sort_by: str | None = None,
    sort_dir: str = "desc",
    filters: str | None = None,
) -> DatabaseRowsOut:
    """One page of a table. Long values are cut to a preview; get_table_row returns them whole."""
    schema = get_table_schema(db, table_name)
    where, params = _where(schema, search, filters)
    page_size = max(1, min(page_size, MAX_PAGE_SIZE))
    total = db.execute(text(f"SELECT count(*) FROM {_q(table_name)}{where}"), params).scalar() or 0
    sql = (
        f"SELECT * FROM {_q(table_name)}{where}{_order(schema, sort_by, sort_dir)}"
        " LIMIT :limit OFFSET :offset"
    )
    result = db.execute(
        text(sql), {**params, "limit": page_size, "offset": (page - 1) * page_size}
    ).mappings()

    rows = []
    for record in result:
        row = {}
        for name, value in record.items():
            value = _decode(value)
            if isinstance(value, str) and len(value) > PREVIEW_CHARS:
                value = value[:PREVIEW_CHARS] + "…"
            row[name] = value
        rows.append(row)

    total_pages = max(1, (total + page_size - 1) // page_size)
    return DatabaseRowsOut(
        table_name=table_name,
        columns=schema.columns,
        rows=rows,
        pagination=PaginationMeta(
            page=page,
            page_size=page_size,
            total_records=total,
            total_pages=total_pages,
            has_next=page < total_pages,
            has_prev=page > 1,
        ),
    )


def get_table_row(db: Session, table_name: str, record_id: Any) -> dict[str, Any]:
    """Full values of one record."""
    schema = get_table_schema(db, table_name)
    pk = next((c.name for c in schema.columns if c.primary_key), None)
    if pk is None:
        raise _bad(f"La tabla '{table_name}' no tiene clave primaria.")
    row = (
        db.execute(
            text(f"SELECT * FROM {_q(table_name)} WHERE {_q(pk)} = :id"), {"id": record_id}
        )
        .mappings()
        .first()
    )
    if row is None:
        raise _bad(f"Registro con ID '{record_id}' no encontrado en '{table_name}'.", 404)
    return {name: _decode(value) for name, value in row.items()}


def export_table(
    db: Session,
    table_name: str,
    export_format: str = "csv",
    search: str | None = None,
    sort_by: str | None = None,
    sort_dir: str = "desc",
    filters: str | None = None,
) -> Iterator[str]:
    """All rows matching the current search/filters, streamed as CSV or JSON."""
    schema = get_table_schema(db, table_name)
    where, params = _where(schema, search, filters)
    sql = f"SELECT * FROM {_q(table_name)}{where}{_order(schema, sort_by, sort_dir)}"
    # Fetched here: the request session closes before a streamed body is consumed.
    records = db.execute(text(sql), params).fetchall()
    names = [c.name for c in schema.columns]

    def as_csv() -> Iterator[str]:
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        buffer.write("﻿")
        writer.writerow(names)
        for record in records:
            writer.writerow([_decode(v) for v in record])
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate()
        yield buffer.getvalue()

    def as_json() -> Iterator[str]:
        yield "["
        for i, record in enumerate(records):
            row = dict(zip(names, (_decode(v) for v in record), strict=False))
            yield ("," if i else "") + json.dumps(row, ensure_ascii=False)
        yield "]"

    return as_json() if export_format == "json" else as_csv()


def _coerce(column: sa.Column, value: Any, nullable: bool) -> Any:
    """Convert a value from the form to the column's Python type, or fail with a clear message."""
    name, kind = column.name, column.type
    if value is None:
        if not nullable:
            raise _bad(f"'{name}' no admite NULL.")
        return None
    try:
        if isinstance(kind, sa.Enum):
            cls = kind.enum_class
            if cls is None:
                if value not in kind.enums:
                    raise ValueError(f"opciones: {kind.enums}")
                return value
            return cls[value] if value in cls.__members__ else cls(value)
        if isinstance(kind, sa.Boolean):
            lowered = str(value).strip().lower()
            if lowered not in ("true", "false", "1", "0"):
                raise ValueError("usa true o false")
            return lowered in ("true", "1")
        if isinstance(kind, sa.Integer):
            number = float(value)
            if not number.is_integer():
                raise ValueError("debe ser un entero")
            return int(number)
        if isinstance(kind, (sa.Float, sa.Numeric)):
            return float(str(value).replace(",", "."))
        if isinstance(kind, sa.DateTime):
            return datetime.fromisoformat(str(value).strip())
        if isinstance(kind, sa.Date):
            return date.fromisoformat(str(value).strip())
        if isinstance(kind, (sa.LargeBinary,)) and not isinstance(kind, CompressedText):
            raise ValueError("las columnas binarias no se editan")
    except (ValueError, TypeError, KeyError) as e:
        raise _bad(f"Valor inválido para '{name}': {e}") from e
    return json.dumps(value, ensure_ascii=False) if isinstance(value, (dict, list)) else str(value)


def _is_json_document(value: Any) -> bool:
    if not isinstance(value, str) or not value.lstrip().startswith(("{", "[")):
        return False
    try:
        json.loads(value)
    except ValueError:
        return False
    return True


def _prepare_values(
    db: Session,
    schema: DatabaseTableSchema,
    values: dict[str, Any],
    old: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Validate columns, types, JSON and foreign keys of the values to write."""
    columns = {c.name: c for c in schema.columns}
    table = _sa_table(db, schema.table_name)
    prepared = {}
    for name, value in values.items():
        info = columns.get(name)
        if info is None or not info.editable:
            raise _bad(
                f"No está permitido editar la columna '{name}' en la tabla '{schema.table_name}'."
            )
        value = _coerce(table.columns[name], value, info.nullable)
        if old and _is_json_document(old.get(name)) and value is not None:
            if not _is_json_document(value):
                raise _bad(f"'{name}' contiene JSON: el nuevo valor no es JSON válido.")
        if value is not None and info.foreign_target:
            target_table, target_column = info.foreign_target.split(".", 1)
            found = db.execute(
                text(f"SELECT 1 FROM {_q(target_table)} WHERE {_q(target_column)} = :v"),
                {"v": value},
            ).first()
            if not found:
                raise _bad(f"'{name}': no existe '{value}' en {info.foreign_target}.")
        prepared[name] = value
    return prepared


def _editable_schema(db: Session, table_name: str) -> DatabaseTableSchema:
    schema = get_table_schema(db, table_name)
    if not schema.editable:
        raise _bad(f"La tabla '{table_name}' es de solo lectura.", 403)
    return schema


def _commit(db: Session) -> None:
    try:
        db.commit()
    except (exc.IntegrityError, exc.StatementError) as e:
        db.rollback()
        raise _bad(f"La base de datos rechazó el cambio: {getattr(e, 'orig', e)}", 409) from e


def _pk_name(schema: DatabaseTableSchema) -> str:
    return next(c.name for c in schema.columns if c.primary_key)


def update_table_row(
    db: Session,
    table_name: str,
    record_id: str,
    update_payload: DatabaseRowUpdate,
    admin_user: str = "admin",
) -> dict[str, Any]:
    """Validate and save changes to one record; the change is written to the audit log."""
    schema = _editable_schema(db, table_name)
    old = get_table_row(db, table_name, record_id)
    changes = _prepare_values(db, schema, update_payload.updates, old)
    if not changes:
        return old

    model = _model_for(table_name)
    table = _sa_table(db, table_name)
    pk = table.columns[_pk_name(schema)]
    key = _coerce(pk, record_id, False)
    try:
        if model is not None:
            record = db.get(model, key)
            for name, value in changes.items():
                setattr(record, name, value)
        else:
            db.execute(table.update().where(pk == key).values(**changes))
        _commit(db)
    except exc.SQLAlchemyError as e:
        db.rollback()
        raise _bad(f"No se pudo guardar: {getattr(e, 'orig', e)}", 409) from e

    new = get_table_row(db, table_name, record_id)
    log_admin_action(
        db,
        action="database_row_edit",
        target_table=table_name,
        record_id=record_id,
        old_values={k: old[k] for k in changes},
        new_values={k: new[k] for k in changes},
        admin_user=admin_user,
    )
    _invalidate_stats_cache()
    return new


def insert_table_row(
    db: Session, table_name: str, values: dict[str, Any], admin_user: str = "admin"
) -> dict[str, Any]:
    """Insert a record; omitted columns take their defaults (including the generated id)."""
    schema = _editable_schema(db, table_name)
    prepared = _prepare_values(db, schema, values)
    model = _model_for(table_name)
    table = _sa_table(db, table_name)
    try:
        if model is not None:
            record = model(**prepared)
            db.add(record)
            db.flush()
            record_id = getattr(record, _pk_name(schema))
        else:
            record_id = db.execute(table.insert().values(**prepared)).inserted_primary_key[0]
        _commit(db)
    except exc.SQLAlchemyError as e:
        db.rollback()
        raise _bad(f"No se pudo insertar: {getattr(e, 'orig', e)}", 409) from e

    new = get_table_row(db, table_name, record_id)
    log_admin_action(
        db,
        action="database_row_insert",
        target_table=table_name,
        record_id=str(record_id),
        new_values=new,
        admin_user=admin_user,
    )
    _invalidate_stats_cache()
    return new


def delete_table_row(
    db: Session, table_name: str, record_id: str, admin_user: str = "admin"
) -> dict[str, Any]:
    """Delete a record unless other rows reference it. The old row is kept in the audit log."""
    schema = _editable_schema(db, table_name)
    old = get_table_row(db, table_name, record_id)

    # SQLite does not enforce foreign keys here, so orphans have to be prevented by hand.
    blockers = []
    for other in _table_names(db):
        for fk in _pragma(db, "foreign_key_list", other):
            if fk["table"] != table_name:
                continue
            value = old[fk["to"] or _pk_name(schema)]
            count = db.execute(
                text(f"SELECT count(*) FROM {_q(other)} WHERE {_q(fk['from'])} = :v"),
                {"v": value},
            ).scalar()
            if count:
                blockers.append(f"{other}.{fk['from']} ({count})")
    if blockers:
        raise _bad(
            "No se puede eliminar: otros registros lo usan en " + ", ".join(blockers) + ".", 409
        )

    pk = _pk_name(schema)
    db.execute(text(f"DELETE FROM {_q(table_name)} WHERE {_q(pk)} = :id"), {"id": record_id})
    _commit(db)
    log_admin_action(
        db,
        action="database_row_delete",
        target_table=table_name,
        record_id=record_id,
        old_values=old,
        admin_user=admin_user,
    )
    _invalidate_stats_cache()
    return old


_ALLOWED_ACTIONS = {
    sqlite3.SQLITE_SELECT,
    sqlite3.SQLITE_READ,
    sqlite3.SQLITE_FUNCTION,
    sqlite3.SQLITE_RECURSIVE,
}
_ALLOWED_PRAGMAS = {"table_info", "table_xinfo", "index_list", "index_info", "foreign_key_list"}


def _authorize(action: int, arg1: str | None, *_: Any) -> int:
    if action in _ALLOWED_ACTIONS or (action == sqlite3.SQLITE_PRAGMA and arg1 in _ALLOWED_PRAGMAS):
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY


def run_readonly_query(db: Session, sql: str) -> dict[str, Any]:
    """Run one SELECT on a read-only connection. ``unzip(col)`` reads compressed columns."""
    path = db.get_bind().url.database
    started = time.perf_counter()
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        conn.create_function("unzip", 1, unpack, deterministic=True)
        conn.set_authorizer(_authorize)
        deadline = started + QUERY_TIMEOUT_S
        conn.set_progress_handler(lambda: time.perf_counter() > deadline, 10_000)
        cursor = conn.execute(sql)
        rows = cursor.fetchmany(MAX_QUERY_ROWS + 1)
        columns = [d[0] for d in cursor.description or []]
    except (sqlite3.Error, sqlite3.Warning) as e:
        raise _bad(f"Error SQL: {e}") from e
    finally:
        conn.close()
    return {
        "columns": columns,
        "rows": [[_decode(v) for v in row] for row in rows[:MAX_QUERY_ROWS]],
        "truncated": len(rows) > MAX_QUERY_ROWS,
        "elapsed_ms": round((time.perf_counter() - started) * 1000, 1),
    }
