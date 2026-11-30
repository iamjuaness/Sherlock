"""Domain model – common entities for all sports.

All datasource adapters map their API responses to these entities.
No API-specific formats should leak beyond the datasources layer.
"""

from __future__ import annotations

import enum
import uuid

from datetime import date, datetime

from sqlalchemy import (
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    String,
    UniqueConstraint,
    Integer,
    Boolean,
    Text,
)
from sqlalchemy import event, inspect as _sa_inspect
from sqlalchemy.orm import relationship

from src.core.compressed_text import CompressedText
from src.core.database import Base


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------


class Sport(str, enum.Enum):
    FOOTBALL = "football"

class MarketType(str, enum.Enum):
    MONEYLINE = "moneyline"
    OVER_UNDER = "over_under"


# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------


def _new_id() -> str:
    return str(uuid.uuid4())


# ---------------------------------------------------------------------------
# SQLAlchemy ORM models
# ---------------------------------------------------------------------------


class Competition(Base):
    """League, tournament or cup."""

    __tablename__ = "competitions"

    id = Column(String(36), primary_key=True, default=_new_id)
    sport = Column(Enum(Sport), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    country = Column(String(100), nullable=True)
    season = Column(String(20), nullable=True)
    external_id = Column(String(100), nullable=True)
    source = Column(String(50), nullable=True)
    # ── Datos de SofaScore (sync desde Watson) ──
    slug = Column(String(200), nullable=True)
    category = Column(String(100), nullable=True)  # grupo/pais de SofaScore (ej. "Colombia", "Europe")
    country_code = Column(String(3), nullable=True)  # alpha2 (CO); NULL en torneos internacionales
    tier = Column(Integer, nullable=True)  # 1 = primera division / maximo nivel
    user_count = Column(Integer, nullable=True)  # popularidad en SofaScore
    primary_color = Column(String(9), nullable=True)
    secondary_color = Column(String(9), nullable=True)
    logo_id = Column(Integer, nullable=True)
    season_id = Column(String(30), nullable=True)  # temporada vigente (SofaScore season id)
    season_name = Column(String(200), nullable=True)
    season_year = Column(String(20), nullable=True)  # "2026" o "2025/2026"
    active = Column(Boolean, nullable=False, default=True, server_default="1")
    synced_at = Column(DateTime, nullable=True)
    aliases = Column(Text, nullable=True)  # JSON: otros nombres con los que llegan partidos (ej. "Liga DIMAYOR")
    # Las columnas de arriba (external_id, season_*, tier...) son un espejo de la fuente vigente;
    # la verdad por torneo de SofaScore vive en `sources`.

    matches = relationship("Match", back_populates="competition")
    sources = relationship("CompetitionSource", back_populates="competition", cascade="all, delete-orphan")

    __table_args__ = (
        UniqueConstraint("sport", "name", "season", name="uq_competition_sport_name_season"),
    )

    def __repr__(self) -> str:
        return f"<Competition {self.name} ({self.sport.value}, {self.season})>"


class CompetitionSource(Base):
    """Un unique-tournament de SofaScore que alimenta una competencia.

    Primera A: 1 fuente. Liga MX: 2 (Apertura y Clausura son unique-tournaments distintos).
    """

    __tablename__ = "competition_sources"

    id = Column(String(36), primary_key=True, default=_new_id)
    competition_id = Column(String(36), ForeignKey("competitions.id"), nullable=False, index=True)
    external_id = Column(String(100), nullable=False, unique=True)  # SofaScore unique-tournament id
    name = Column(String(200), nullable=True)  # nombre en SofaScore (ej. "Liga MX, Apertura")
    stage = Column(String(50), nullable=True)  # "Apertura" / "Clausura"; NULL si no aplica
    slug = Column(String(200), nullable=True)
    tier = Column(Integer, nullable=True)
    grade = Column(String(30), nullable=True)  # meta.grade (professional...)
    user_count = Column(Integer, nullable=True)
    primary_color = Column(String(9), nullable=True)
    secondary_color = Column(String(9), nullable=True)
    logo_id = Column(Integer, nullable=True)
    teams_count = Column(Integer, nullable=True)
    rounds_count = Column(Integer, nullable=True)
    games_count = Column(Integer, nullable=True)
    tables_count = Column(Integer, nullable=True)  # >1 = grupos/fases
    relegating_teams_count = Column(Integer, nullable=True)
    frequency = Column(Integer, nullable=True)
    season_id = Column(String(30), nullable=True)
    season_name = Column(String(200), nullable=True)
    season_year = Column(String(20), nullable=True)
    current_round = Column(Integer, nullable=True)
    active = Column(Boolean, nullable=False, default=True, server_default="1")
    synced_at = Column(DateTime, nullable=True)  # NULL = descubierta, sin enriquecer

    competition = relationship("Competition", back_populates="sources")


class SeasonStart(Base):
    """Inicio real de cada temporada por liga, derivado de analysis_history.

    Poblada por scripts/extract_season_starts.py (refresh completo).
    start_date = primer partido observado en la DB para esa temporada.
    """

    __tablename__ = "season_starts"

    id = Column(String(36), primary_key=True, default=_new_id)
    competition_id = Column(String(36), ForeignKey("competitions.id"), nullable=False, index=True)
    competition_name = Column(String(200), nullable=False)
    season_id = Column(String(30), nullable=True, index=True)  # SofaScore season id (un torneo = un id)
    season_key = Column(String(30), nullable=True)  # "2025/2026" o "2026"
    part = Column(Integer, nullable=False, default=1, server_default="1")  # 1 o 2: mitad de un season_id partido (Apertura/Clausura)
    start_date = Column(DateTime, nullable=False)
    end_date = Column(DateTime, nullable=True)  # NULL = temporada activa
    matches_count = Column(Integer, nullable=False)
    extracted_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("competition_id", "season_key", "season_id", "part", name="uq_season_start"),
    )

    def __repr__(self) -> str:
        return f"<SeasonStart {self.competition_name} {self.season_key} {self.start_date}>"


class Team(Base):
    """Team (football) or player-as-team."""

    __tablename__ = "teams"

    id = Column(String(36), primary_key=True, default=_new_id)
    sport = Column(Enum(Sport), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    short_name = Column(String(50), nullable=True)
    country = Column(String(100), nullable=True)
    logo_url = Column(Text, nullable=True)
    external_id = Column(String(100), nullable=True)
    source = Column(String(50), nullable=True)
    # Datos de SofaScore: `name` es la grafía usada en los títulos y puede variar;
    # full_name + aliases (JSON list) permiten reconocer el mismo equipo con otro nombre.
    full_name = Column(String(200), nullable=True)
    slug = Column(String(200), nullable=True)
    name_code = Column(String(10), nullable=True)
    gender = Column(String(5), nullable=True)
    team_colors = Column(Text, nullable=True)  # JSON {primary, secondary, text}
    aliases = Column(Text, nullable=True)  # JSON list de nombres conocidos

    __table_args__ = (
        UniqueConstraint("sport", "name", name="uq_team_sport_name"),
    )

    def __repr__(self) -> str:
        return f"<Team {self.name} ({self.sport.value})>"


class Player(Base):
    """Individual player."""

    __tablename__ = "players"

    id = Column(String(36), primary_key=True, default=_new_id)
    sport = Column(Enum(Sport), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    team_id = Column(String(36), ForeignKey("teams.id"), nullable=True)
    nationality = Column(String(100), nullable=True)
    position = Column(String(50), nullable=True)
    external_id = Column(String(100), nullable=True)
    source = Column(String(50), nullable=True)

    team = relationship("Team")

    def __repr__(self) -> str:
        return f"<Player {self.name} ({self.sport.value})>"


class Match(Base):
    """A single fixture / game between two teams or players."""

    __tablename__ = "matches"

    id = Column(String(36), primary_key=True, default=_new_id)
    sport = Column(Enum(Sport), nullable=False, index=True)
    competition_id = Column(String(36), ForeignKey("competitions.id"), nullable=True)
    date = Column(DateTime, nullable=False, index=True)

    home_team_id = Column(String(36), ForeignKey("teams.id"), nullable=True)
    away_team_id = Column(String(36), ForeignKey("teams.id"), nullable=True)
    home_score = Column(Integer, nullable=True)
    away_score = Column(Integer, nullable=True)

    status = Column(String(30), nullable=True, default="scheduled")
    venue = Column(String(200), nullable=True)
    round = Column(String(50), nullable=True)

    external_id = Column(String(100), nullable=True)
    source = Column(String(50), nullable=True)

    competition = relationship("Competition", back_populates="matches")
    home_team = relationship("Team", foreign_keys=[home_team_id])
    away_team = relationship("Team", foreign_keys=[away_team_id])
    betting_lines = relationship("BettingLine", back_populates="match")
    stat_lines_team = relationship("StatLineTeam", back_populates="match")
    stat_lines_player = relationship("StatLinePlayer", back_populates="match")

    __table_args__ = (
        UniqueConstraint("sport", "external_id", "source", name="uq_match_ext"),
    )

    def __repr__(self) -> str:
        return f"<Match {self.date} {self.sport.value}>"


class BettingLine(Base):
    """A single betting market line for a match."""

    __tablename__ = "betting_lines"

    id = Column(String(36), primary_key=True, default=_new_id)
    match_id = Column(String(36), ForeignKey("matches.id"), nullable=False, index=True)

    market_type = Column(Enum(MarketType), nullable=False)
    selection = Column(String(50), nullable=False)  # e.g. "home", "away", "over", "under"
    line = Column(Float, nullable=True)  # e.g. 2.5 for over/under
    odds = Column(Float, nullable=False)
    bookmaker = Column(String(100), nullable=True)
    timestamp = Column(DateTime, nullable=True, default=datetime.utcnow)

    match = relationship("Match", back_populates="betting_lines")

    def __repr__(self) -> str:
        return f"<BettingLine {self.market_type.value} {self.selection} @ {self.odds}>"


class StatLineTeam(Base):
    """Aggregated team stats for a single match."""

    __tablename__ = "stat_lines_team"

    id = Column(String(36), primary_key=True, default=_new_id)
    match_id = Column(String(36), ForeignKey("matches.id"), nullable=False, index=True)
    team_id = Column(String(36), ForeignKey("teams.id"), nullable=False)

    # Common stats (nullable – not all sports have all stats)
    shots = Column(Integer, nullable=True)
    shots_on_target = Column(Integer, nullable=True)
    possession = Column(Float, nullable=True)
    fouls = Column(Integer, nullable=True)
    corners = Column(Integer, nullable=True)
    corners_conceded = Column(Integer, nullable=True)
    offsides = Column(Integer, nullable=True)

    # Football-specific (detailed)
    yellow_cards = Column(Integer, nullable=True)
    red_cards = Column(Integer, nullable=True)
    saves = Column(Integer, nullable=True)
    big_chances = Column(Integer, nullable=True)
    xg = Column(Float, default=0)  # Goles esperados
    xga = Column(Float, nullable=True)
    passes = Column(Integer, nullable=True)
    passes_accurate = Column(Integer, nullable=True)

    match = relationship("Match", back_populates="stat_lines_team")
    team = relationship("Team")

    __table_args__ = (
        UniqueConstraint("match_id", "team_id", name="uq_stat_team_match"),
    )

    def __repr__(self) -> str:
        return f"<StatLineTeam match={self.match_id} team={self.team_id}>"


class StatLinePlayer(Base):
    """Individual player stats for a single match."""

    __tablename__ = "stat_lines_player"

    id = Column(String(36), primary_key=True, default=_new_id)
    match_id = Column(String(36), ForeignKey("matches.id"), nullable=False, index=True)
    player_id = Column(String(36), ForeignKey("players.id"), nullable=False)
    team_id = Column(String(36), ForeignKey("teams.id"), nullable=True)

    minutes_played = Column(Integer, nullable=True)
    points = Column(Integer, nullable=True)
    goals = Column(Integer, nullable=True)
    assists = Column(Integer, nullable=True)
    rebounds = Column(Integer, nullable=True)
    steals = Column(Integer, nullable=True)
    blocks = Column(Integer, nullable=True)
    turnovers = Column(Integer, nullable=True)
    field_goal_pct = Column(Float, nullable=True)

    match = relationship("Match", back_populates="stat_lines_player")
    player = relationship("Player")
    team = relationship("Team")

    __table_args__ = (
        UniqueConstraint("match_id", "player_id", name="uq_stat_player_match"),
    )

    def __repr__(self) -> str:
        return f"<StatLinePlayer match={self.match_id} player={self.player_id}>"


class AnalysisHistory(Base):
    """History of manual analyses performed in the comparator."""

    __tablename__ = "analysis_history"

    id = Column(String(36), primary_key=True, default=_new_id)
    sport = Column(Enum(Sport), nullable=False, index=True)
    date = Column(DateTime, nullable=False, index=True, default=datetime.utcnow)
    match_date = Column(DateTime, nullable=True, index=True)
    match_title = Column(String(200), nullable=False)  # e.g. "Real Madrid vs Barcelona"
    payload = Column(Text, nullable=False)  # JSON blob of the form data

    # Persistence & LLM
    picks_calculados = Column(CompressedText, nullable=True)  # JSON blob (zlib)
    user_context = Column(Text, nullable=True)
    llm_response = Column(Text, nullable=True)
    llm_timestamp = Column(DateTime, nullable=True)
    compare_response_snapshot = Column(CompressedText, nullable=True)  # zlib
    needs_reanalysis = Column(Boolean, default=False)
    has_odds = Column(Boolean, default=False, nullable=False, index=True, server_default="0")
    needs_recalc = Column(Boolean, default=True, nullable=False, index=True, server_default="1")
    last_recalculated_at = Column(DateTime, nullable=True)
    
    # Pre-calculated prior statistics & windows
    pre_match_stats = Column(Text, nullable=True)      # JSON: Liga y estadísticas generales/local/visitante previas
    recent_form_stats = Column(Text, nullable=True)    # JSON: Ventanas de últimos 5, 10 y 15 partidos de A y B
    historical_pick_rates = Column(Text, nullable=True) # JSON: Frecuencia de acierto (% hit rate) por mercado/equipo

    # ── Columnas desnormalizadas para evitar json_extract en queries de stats ──
    competition = Column(String(200), nullable=True, index=True)
    # Extraído de payload.competition (o payload.tournament.name como fallback)
    bookmaker = Column(String(100), nullable=True, index=True)
    # Casa de apuestas principal (payload.bookmaker o payload.sources[0].bookmaker)
    stake_units = Column(Float, nullable=True, index=True)
    # Suma de stake_units de los picks publicables del partido

    # FKs normalizadas (se rellenan solas en before_insert/before_update desde match_title y competition)
    competition_id = Column(String(36), ForeignKey("competitions.id"), nullable=True)
    home_team_id = Column(String(36), ForeignKey("teams.id"), nullable=True)
    away_team_id = Column(String(36), ForeignKey("teams.id"), nullable=True)

    # Temporada extraída de payload (season_id / season_year / season) para filtrar sin LIKE sobre el JSON.
    season_id = Column(String(30), nullable=True)
    season_year = Column(String(30), nullable=True)
    season_label = Column(String(30), nullable=True)
    # Torneo dentro de la liga ("Apertura"/"Clausura"); NULL si la liga no se parte.
    stage = Column(String(50), nullable=True)

    # Final Results
    final_score_home = Column(Integer, nullable=True)
    final_score_away = Column(Integer, nullable=True)
    final_corners_home = Column(Integer, nullable=True)
    final_corners_away = Column(Integer, nullable=True)
    final_yellow_cards_home = Column(Integer, nullable=True)
    final_yellow_cards_away = Column(Integer, nullable=True)
    final_red_cards_home = Column(Integer, nullable=True)
    final_red_cards_away = Column(Integer, nullable=True)
    final_shots_home = Column(Integer, nullable=True)
    final_shots_away = Column(Integer, nullable=True)
    final_shots_on_target_home = Column(Integer, nullable=True)
    final_shots_on_target_away = Column(Integer, nullable=True)
    final_fouls_home = Column(Integer, nullable=True)
    final_fouls_away = Column(Integer, nullable=True)
    final_offsides_home = Column(Integer, nullable=True)
    final_offsides_away = Column(Integer, nullable=True)
    accuracy_percentage = Column(Float, nullable=True)
    count_in_profitability = Column(Boolean, default=True, nullable=False, server_default="1")
    has_real_stats = Column(Boolean, default=True, nullable=False, server_default="1")

    # Detailed statistics
    expected_goals_home = Column(Float, nullable=True)
    expected_goals_away = Column(Float, nullable=True)
    ball_possession_home = Column(Float, nullable=True)
    ball_possession_away = Column(Float, nullable=True)
    aerial_duels_percentage_home = Column(Float, nullable=True)
    aerial_duels_percentage_away = Column(Float, nullable=True)
    ground_duels_percentage_home = Column(Float, nullable=True)
    ground_duels_percentage_away = Column(Float, nullable=True)
    dribbles_percentage_home = Column(Float, nullable=True)
    dribbles_percentage_away = Column(Float, nullable=True)
    duel_won_percent_home = Column(Float, nullable=True)
    duel_won_percent_away = Column(Float, nullable=True)
    won_tackle_percent_home = Column(Float, nullable=True)
    won_tackle_percent_away = Column(Float, nullable=True)
    goals_prevented_home = Column(Float, nullable=True)
    goals_prevented_away = Column(Float, nullable=True)

    accurate_cross_home = Column(Integer, nullable=True)
    accurate_cross_away = Column(Integer, nullable=True)
    accurate_long_balls_home = Column(Integer, nullable=True)
    accurate_long_balls_away = Column(Integer, nullable=True)
    accurate_passes_home = Column(Integer, nullable=True)
    accurate_passes_away = Column(Integer, nullable=True)
    accurate_through_ball_home = Column(Integer, nullable=True)
    accurate_through_ball_away = Column(Integer, nullable=True)
    ball_recovery_home = Column(Integer, nullable=True)
    ball_recovery_away = Column(Integer, nullable=True)
    big_chance_created_home = Column(Integer, nullable=True)
    big_chance_created_away = Column(Integer, nullable=True)
    big_chance_missed_home = Column(Integer, nullable=True)
    big_chance_missed_away = Column(Integer, nullable=True)
    big_chance_scored_home = Column(Integer, nullable=True)
    big_chance_scored_away = Column(Integer, nullable=True)
    blocked_scoring_attempt_home = Column(Integer, nullable=True)
    blocked_scoring_attempt_away = Column(Integer, nullable=True)
    corner_kicks_home = Column(Integer, nullable=True)
    corner_kicks_away = Column(Integer, nullable=True)
    dispossessed_home = Column(Integer, nullable=True)
    dispossessed_away = Column(Integer, nullable=True)
    dive_saves_home = Column(Integer, nullable=True)
    dive_saves_away = Column(Integer, nullable=True)
    final_third_entries_home = Column(Integer, nullable=True)
    final_third_entries_away = Column(Integer, nullable=True)
    final_third_phase_statistic_home = Column(Integer, nullable=True)
    final_third_phase_statistic_away = Column(Integer, nullable=True)
    fouled_final_third_home = Column(Integer, nullable=True)
    fouled_final_third_away = Column(Integer, nullable=True)
    fouls_home = Column(Integer, nullable=True)
    fouls_away = Column(Integer, nullable=True)
    free_kicks_home = Column(Integer, nullable=True)
    free_kicks_away = Column(Integer, nullable=True)
    goal_kicks_home = Column(Integer, nullable=True)
    goal_kicks_away = Column(Integer, nullable=True)
    goalkeeper_saves_home = Column(Integer, nullable=True)
    goalkeeper_saves_away = Column(Integer, nullable=True)
    high_claims_home = Column(Integer, nullable=True)
    high_claims_away = Column(Integer, nullable=True)
    hit_woodwork_home = Column(Integer, nullable=True)
    hit_woodwork_away = Column(Integer, nullable=True)
    interception_won_home = Column(Integer, nullable=True)
    interception_won_away = Column(Integer, nullable=True)
    offsides_home = Column(Integer, nullable=True)
    offsides_away = Column(Integer, nullable=True)
    passes_home = Column(Integer, nullable=True)
    passes_away = Column(Integer, nullable=True)
    punches_home = Column(Integer, nullable=True)
    punches_away = Column(Integer, nullable=True)
    shots_off_goal_home = Column(Integer, nullable=True)
    shots_off_goal_away = Column(Integer, nullable=True)
    shots_on_goal_home = Column(Integer, nullable=True)
    shots_on_goal_away = Column(Integer, nullable=True)
    throw_ins_home = Column(Integer, nullable=True)
    throw_ins_away = Column(Integer, nullable=True)
    total_clearance_home = Column(Integer, nullable=True)
    total_clearance_away = Column(Integer, nullable=True)
    total_shots_inside_box_home = Column(Integer, nullable=True)
    total_shots_inside_box_away = Column(Integer, nullable=True)
    total_shots_on_goal_home = Column(Integer, nullable=True)
    total_shots_on_goal_away = Column(Integer, nullable=True)
    total_shots_outside_box_home = Column(Integer, nullable=True)
    total_shots_outside_box_away = Column(Integer, nullable=True)
    total_tackle_home = Column(Integer, nullable=True)
    total_tackle_away = Column(Integer, nullable=True)
    touches_in_opp_box_home = Column(Integer, nullable=True)
    touches_in_opp_box_away = Column(Integer, nullable=True)
    yellow_cards_home = Column(Integer, nullable=True)
    yellow_cards_away = Column(Integer, nullable=True)

    def __repr__(self) -> str:
        return f"<AnalysisHistory {self.match_title} ({self.date})>"


class AdminAuditLog(Base):
    """Audit log for administrative actions in Sherlock Admin Panel."""

    __tablename__ = "admin_audit_log"

    id = Column(String(36), primary_key=True, default=_new_id)
    timestamp = Column(DateTime, nullable=False, default=datetime.utcnow, index=True)
    admin_user = Column(String(100), nullable=True)
    action = Column(String(100), nullable=False, index=True)
    target_table = Column(String(100), nullable=True, index=True)
    record_id = Column(String(100), nullable=True, index=True)
    old_values = Column(Text, nullable=True)
    new_values = Column(Text, nullable=True)
    origin = Column(String(100), nullable=True)
    status = Column(String(50), nullable=False, default="success")
    error_message = Column(Text, nullable=True)

    def __repr__(self) -> str:
        return f"<AdminAuditLog {self.action} on {self.target_table}:{self.record_id} at {self.timestamp}>"


# ---------------------------------------------------------------------------
# Mantiene los *_id de analysis_history sincronizados con match_title/competition
# ---------------------------------------------------------------------------
def _sync_entity_ids(mapper, connection, target):
    from src.core.entity_resolver import resolve_entities

    st = _sa_inspect(target)
    needs = (
        st.transient or st.pending
        or None in (target.competition_id, target.home_team_id, target.away_team_id)
        or st.attrs.match_title.history.has_changes()
        or st.attrs.competition.history.has_changes()
    )
    if not needs:
        return
    sport = target.sport.name if isinstance(target.sport, Sport) else str(target.sport).upper()
    target.competition_id, target.home_team_id, target.away_team_id = resolve_entities(
        connection, sport, target.match_title, target.competition
    )


def _sync_season(mapper, connection, target):
    from src.core.season_resolver import extract_season_columns

    st = _sa_inspect(target)
    if st.transient or st.pending or st.attrs.payload.history.has_changes():
        target.season_id, target.season_year, target.season_label = extract_season_columns(target.payload)


def _sync_stage(mapper, connection, target):
    from src.core.entity_resolver import extract_stage

    st = _sa_inspect(target)
    if st.transient or st.pending or st.attrs.payload.history.has_changes() or st.attrs.competition.history.has_changes():
        target.stage = extract_stage(target.payload, target.competition) or target.stage


event.listen(AnalysisHistory, "before_insert", _sync_stage)
event.listen(AnalysisHistory, "before_update", _sync_stage)
event.listen(AnalysisHistory, "before_insert", _sync_season)
event.listen(AnalysisHistory, "before_update", _sync_season)
event.listen(AnalysisHistory, "before_insert", _sync_entity_ids)
event.listen(AnalysisHistory, "before_update", _sync_entity_ids)
