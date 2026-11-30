# Graph Report - Sherlock  (2026-11-10)

## Corpus Check
- 179 files · ~580,612 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 1, .ipynb 1)

## Summary
- 2926 nodes · 6917 edges · 161 communities (125 shown, 36 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 496 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `235d860b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- domain.py
- analysis_routes.py
- compute_segment_report
- background.js
- comparator.js
- shared.py
- compare_service.py
- Any
- BlockReason
- manual_loader.py
- test_count_negative_binomial.py
- test_calibration.py
- test_prefill_corners.py
- get_pick_rules
- models/calibration.py
- _explicit_market_support
- stats_routes.py
- catalog_routes.py
- leagues.js
- CalibrationSample
- market_probability.py
- popup.js
- test_eligibility_wiring.py
- dixon_coles.py
- EligibilityDecision
- admin.js
- Outcome
- ReturnDistribution
- LeagueStats
- admin_stats_service.py
- test_train_calibration.py
- test_risk.py
- .fit
- test_admin_panel.py
- test_invariants_and_eligibility.py
- test_calibration_wiring.py
- pathlib
- test_settlement.py
- SegmentStatus
- is_market_blacklisted_for_league
- purge_odds_before_cutoff
- test_compare_integration.py
- manifest.json
- pick_rules_engine.py
- joint_match_distribution.py
- compare.py
- LeagueMathEngine
- train_calibration.py
- extract_samples
- TemporalCutoff
- dashboard_main.js
- calculate_league_params.py
- score_matrix.py
- .create
- admin_picks_service.py
- .compute_pick_hit_rate
- AnalysisHistory
- evaluate_oof_comparison.py
- update_governance.py
- backtesting.py
- entity_resolver.py
- parse_utc
- parallel_recalc.py
- math_engine.py
- ManualLoaderAdapter
- admin_routes.py
- Watson popup UI
- stake_engine.py
- math/calibration.py
- HierarchicalCalibrator
- typing
- 🎯 Sistema de Valor y Picks
- train_model_retrospective.py
- 2. Paso a Paso del Nuevo Pipeline
- Ponytail
- caveman
- Gemini Notebook Automation
- Main dashboard KPI view (/main-dashboard)
- NotebookLMService
- get_pending_closing_odds_matches
- Rules
- main.py FastAPI app and routes
- league_penalties.json blacklist rules
- Sherlock 🕵️‍♂️ – Multi-Sport Analytics Platform
- AdminAuditLog
- .compute_league_averages
- Competition
- Comparator page (dashboard.html, /compare)
- 📈 Estadísticas Recolectadas (Fútbol)
- web_routes.py
- caveman
- notebooklm-py skill (Gemini Notebook)
- TestStakeEngine
- Leagues performance page (/leagues)
- ⚽ Motor de Predicción (Fútbol)
- 📊 Dashboard de Rendimiento
- CardsConvention
- Base
- .parse_json_fields
- test_stake_and_traceability.py
- betano_content.js
- settings.js
- sofaScoreToSherlock.js
- TOKEN OPTIMIZATION & SKILLS PROTOCOL
- config.py
- 🔄 Flujo de Trabajo Completo
- generate_football_analysis
- lambdas.py
- 🌐 API REST
- 🔌 Extensión Watson (Browser)
- get_grouped_stats
- re
- RiskPolicyConfig
- under_over_probabilities
- kelly_fractional
- run_counterfactual_analysis
- 🚀 Instalación
- PredictionRecord
- FilterReport
- save_pick_rules
- content.js
- _set_sqlite_pragma
- disable_cache_in_dev
- consume_result
- init_db
- math/__init__.py
- Cálculo de Lambdas (λ) por Mercado
- hard_blocks_from_flags
- test_threshold_families_match_the_legacy_sets
- _make_trace
- Obsidian vault context note rule
- copy
- sherlock
- _get_governance_multiplier
- set_competition_active
- openai
- sklearn_isotonic

## God Nodes (most connected - your core abstractions)
1. `AnalysisHistory` - 104 edges
2. `compare_football()` - 91 edges
3. `BlockReason` - 80 edges
4. `HierarchicalCalibrator` - 46 edges
5. `Sport` - 40 edges
6. `Outcome` - 40 edges
7. `LeagueMathEngine` - 37 edges
8. `CalibrationSample` - 36 edges
9. `good_snapshot()` - 36 edges
10. `_value_indicator()` - 35 edges

## Surprising Connections (you probably didn't know these)
- `1. Goles (`_compute_team_goals_lambda`)` --references--> `_compute_team_goals_lambda()`  [INFERRED]
  README.md → src/core/prediction/lambdas.py
- `2. Corners (`_compute_team_corners_lambda`)` --references--> `_compute_team_corners_lambda()`  [INFERRED]
  README.md → src/core/prediction/lambdas.py
- `3. Tarjetas (`_compute_team_cards_lambda`)` --references--> `_compute_team_cards_lambda()`  [INFERRED]
  README.md → src/core/prediction/lambdas.py
- `Calibración por Familia de Mercado (`apply_calibration`)` --references--> `apply_calibration()`  [INFERRED]
  README.md → src/ui/api/compare.py
- `2. Análisis del Partido` --references--> `FootballCompareRequest`  [INFERRED]
  README.md → src/ui/api/compare_models.py

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Calibration and governance pipeline** — scripts_nuevo_flujo_calibracion_y_gobernanza_calibration_pipeline, scripts_nuevo_flujo_calibracion_y_gobernanza_train_calibration, scripts_update_governance, scripts_nuevo_flujo_calibracion_y_gobernanza_oof_comparison, scripts_list_governance [EXTRACTED 1.00]
- **Caveman skill components** — agents_skills_caveman_skill_caveman, agents_skills_caveman_skill_caveman_voice, agents_skills_caveman_skill_persistence, agents_skills_caveman_skill_pre_send_check, agents_skills_caveman_skill_payload_verbatim [EXTRACTED 1.00]
- **Watson extraction and odds flow** — watson_popup_popup, watson_popup_stats_section, watson_popup_no_match_actions, claude_watson_extension, claude_betano_odds, watson_popup_sofascore_mapper [INFERRED 0.75]

## Communities (161 total, 36 thin omitted)

### Community 0 - "domain.py"
Cohesion: 0.06
Nodes (53): contextlib, datetime, enum, FastAPI, fastapi_middleware_cors, fastapi_staticfiles, fastapi_testclient, json (+45 more)

### Community 1 - "analysis_routes.py"
Cohesion: 0.03
Nodes (105): delete, Exception, get_team_names(), Completa un equipo YA existente con datos de SofaScore. No crea filas ni…, Todos los nombres conocidos de un equipo (name, full_name, short_name,…, sync_sofascore_team(), init_worker(), Initializer del ProcessPoolExecutor: corre una vez por proceso. Recibe el… (+97 more)

### Community 2 - "compute_segment_report"
Cohesion: 0.14
Nodes (15): _compute_ece(), compute_segment_report(), generate_segment_reports(), PickTrace, Módulo de trazabilidad y reportes por segmento. Implementa la Fase 13 del…, Reporte completo de un segmento league+family+side+bucket. Incluye: picks, hit…, Snapshot inmutable de trazabilidad de un pick para audit y reportes. Contiene…, Calcula el reporte completo de un segmento a partir de sus traces y resultados.… (+7 more)

### Community 3 - "background.js"
Cohesion: 0.06
Nodes (63): 1. Contexto y Diagnóstico, 2. Plan de Implementación por Módulos, A. Backend Sherlock: `POST /api/v1/compare/batch`, B. Extensión Watson: Botón "Analizar Jornada Próxima", DIRECTIVA DE EJECUCIÓN TÉCNICA: SHERLOCK & WATSON INTEGRATION, Fase 1: Diccionario de Alias y Normalización Multilingüe, Fase 2: Visualización de Fecha en UI de Datos Automáticos, Fase 3: Pipeline Batch "One-Click" (Watson & Sherlock Backend) (+55 more)

### Community 4 - "comparator.js"
Cohesion: 0.06
Nodes (55): analyzeFootball(), apiCompare(), BOOKMAKER_LABELS, buildFootballPayloadFromForm(), cancelEditing(), checkPrefill(), copyPickAnalysis(), currentMatchDate() (+47 more)

### Community 5 - "shared.py"
Cohesion: 0.05
Nodes (68): os, Fuerza la recarga del artefacto de gobernanza en la siguiente llamada (tests)., reset_governance_cache(), post, Rutas audit de la API (extraídas de main.py)., Guarda reporte de auditoría de temporada en data/audit_season_{sId}.json, save_season_audit(), blacklist_market() (+60 more)

### Community 6 - "compare_service.py"
Cohesion: 0.05
Nodes (73): asyncio, pydantic_alias_generators, clip(), main(), metrics(), prepare_odds(), A/B del split local/visitante: mismos partidos, mismo motor, con y sin…, main() (+65 more)

### Community 7 - "Any"
Cohesion: 0.20
Nodes (21): 5. Faltas / Offsides (`_compute_team_fouls_lambda`, `_compute_team_offsides_lambda`), _compute_cards_lambda(), _compute_corners_lambda(), _compute_fouls_lambda(), _compute_offsides_lambda(), _compute_shots_lambda(), _compute_shots_target_lambda(), _compute_team_cards_lambda() (+13 more)

### Community 8 - "BlockReason"
Cohesion: 0.08
Nodes (62): BlockReason, describe(), evaluate_eligibility(), evaluate_soft_filters(), is_hard(), PublicationThresholds, str, Umbrales de publicación, versionados y en un solo sitio. (+54 more)

### Community 9 - "manual_loader.py"
Cohesion: 0.13
Nodes (16): ABC, Match, A single fixture / game between two teams or players., Aggregated team stats for a single match., Individual player stats for a single match., StatLinePlayer, StatLineTeam, DataSourceAdapter (+8 more)

### Community 10 - "test_count_negative_binomial.py"
Cohesion: 0.10
Nodes (32): convolve(), CountPMF, dispersion_r(), nbinom_pmf(), nbinom_pmf_vector(), Modelo de conteos (corners, tarjetas, tiros, faltas) con Binomial Negativa…, PMF de la suma de dos conteos independientes. Convolución discreta exacta:…, PMF del total del partido (local + visitante), determinista y cacheada. La… (+24 more)

### Community 11 - "test_calibration.py"
Cohesion: 0.05
Nodes (57): random, brier_score(), CalibrationCurve, expected_calibration_error(), fit_curve(), log_loss(), pava(), _quantile_edges() (+49 more)

### Community 12 - "test_prefill_corners.py"
Cohesion: 0.07
Nodes (29): post, Guarda las cuotas de cierre para los picks de un partido en…, submit_closing_odds(), consume_prefill(), consume_prefill_odds(), push_prefill(), push_prefill_odds(), get (+21 more)

### Community 13 - "get_pick_rules"
Cohesion: 0.67
Nodes (3): get_pick_rules(), get, Returns the list of configured pick rules.

### Community 14 - "models/calibration.py"
Cohesion: 0.08
Nodes (32): extract_market_line(), line_bucket_for(), load_line_buckets(), market_group_key(), MarketFamily, MarketKey, MarketSide, normalize_market_family() (+24 more)

### Community 15 - "_explicit_market_support"
Cohesion: 0.22
Nodes (24): _clip_0_100(), _explicit_market_support(), _projected_value_by_keywords(), stat_support con penalización no lineal en colas extremas (Over > 3.5)., Soporte Under modelado independientemente con factor de ruido de partido…, Soporte probabilístico estricto y coherente para Doble Oportunidad. Evita…, stat_support = 0.60 * P_modelo_NB(over line) + 0.40 * HitRate_empírico., stat_support = 0.60 * P_modelo_NB(over line) + 0.40 * HitRate_empírico. (+16 more)

### Community 16 - "stats_routes.py"
Cohesion: 0.10
Nodes (27): fastapi_responses, openpyxl, openpyxl_utils, pandas, list_teams_count(), Devuelve la lista de todos los equipos en la base de datos (o filtrados por…, export_excel_report(), get_all_picks() (+19 more)

### Community 17 - "catalog_routes.py"
Cohesion: 0.11
Nodes (34): pydantic, CompetitionSource, Un unique-tournament de SofaScore que alimenta una competencia. Primera A: 1…, competitions_catalog(), get_pending_picks_competitions(), list_competitions(), list_matches(), list_matches_count_for_competition() (+26 more)

### Community 18 - "leagues.js"
Cohesion: 0.12
Nodes (36): addMarketToBlacklist(), applyBulkGovernance(), buildLeagueMarketMap(), changeSelectedSeason(), currentMarketsList, currentMatchesCache, deleteCurrentLeague(), deleteHistoryEntry() (+28 more)

### Community 19 - "CalibrationSample"
Cohesion: 0.08
Nodes (18): build_comparison_report(), ComparisonReport, Construye el reporte comparativo A/B/C en modo walk-forward. A: Probabilidad…, Reporte comparativo completo de los tres sistemas., CalibrationSample, Una observación histórica para ajustar la calibración., get_calibration_version_for_timestamp(), Retorna la versión de la calibración para un timestamp dado o 'unverified'. (+10 more)

### Community 20 - "market_probability.py"
Cohesion: 0.08
Nodes (32): Stake Sizing (`_calculate_stake_units`), blend_model_and_market_probability(), BlendResult, CLVResult, compute_clv(), implied_probability(), Módulo para el cálculo de probabilidades de mercado sin margen (no-vig),…, Calcula las métricas de Closing Line Value (CLV). (+24 more)

### Community 21 - "popup.js"
Cohesion: 0.12
Nodes (33): _allMatchesCache, delay(), els, fetchCompetitionCatalog(), fetchSofaScoreAPI(), formatTimestamp(), getActiveCompetitions(), handleBulkAnalyzeDayUI() (+25 more)

### Community 22 - "test_eligibility_wiring.py"
Cohesion: 0.14
Nodes (32): block_pick(), current_eligibility(), evaluate_pick_eligibility(), is_publishable_pick(), Reconstruye la decisión de elegibilidad ya acumulada sobre este pick. Une dos…, Evalúa la elegibilidad y ESCRIBE el resultado en el pick. Es el único punto que…, Emite uno o más bloqueos duros sobre un pick. Operación irreversible. Sustituye…, True si el pick es publicable AHORA, respetando todo bloqueo previo. Antes esta… (+24 more)

### Community 23 - "dixon_coles.py"
Cohesion: 0.13
Nodes (15): scipy_optimize, scipy_stats, build_dixon_coles_matrix(), ndarray, Dixon-Coles bivariate Poisson model with low-score correlation adjustment and…, Dixon-Coles adjustment factor tau(x, y, lambda, mu, rho) for low scores. tau(0,…, Exponential time decay weighting: phi(t) = exp(-xi * t) where t is days ago and…, Generates a normalized bivariate score matrix (max_goals + 1) x (max_goals + 1)… (+7 more)

### Community 24 - "EligibilityDecision"
Cohesion: 0.10
Nodes (14): _coerce_reason(), EligibilityDecision, Resultado inmutable de evaluar la elegibilidad. `hard_blocks` solo puede…, Motivos ordenados de forma estable: duros primero, luego blandos., Añade bloqueos duros. Nunca quita ninguno., Une dos decisiones sobre el mismo pick. Los bloqueos duros se unen (nunca se…, Devuelve el `quality_score` que corresponde publicar. Un pick con bloqueo duro…, Reconstruye una decisión desde una lista plana de motivos, separando duros de… (+6 more)

### Community 25 - "admin.js"
Cohesion: 0.13
Nodes (23): adminState, bindFiltersBarEvents(), buildFilterQueryString(), closeAdminModal(), escapeHtml(), formatCellVal(), formatDate(), initAdminView() (+15 more)

### Community 26 - "Outcome"
Cohesion: 0.11
Nodes (26): _combine_legs(), Outcome, outcome_hit_value(), outcome_return(), Enum, str, Motor único de liquidación de Sherlock. Este módulo es la ÚNICA fuente de…, Combina los resultados de las piernas (cada una con media unidad). Solo se usan… (+18 more)

### Community 27 - "ReturnDistribution"
Cohesion: 0.07
Nodes (25): distribution_for_total_line(), Distribución de probabilidad sobre los outcomes de UNA apuesta. Las…, Mercado sin líneas de cuarto: solo win / push / loss. Acepta probabilidades en…, Invariante del audit: la suma de probabilidades de estados = 1., Pares (probabilidad, retorno neto) con probabilidad > 0., EV correcto por unidad apostada: E[R] = Σ p_i · r_i Para win/push/loss esto…, Probabilidad de acierto condicionada a que la apuesta resuelva., Kelly sobre la distribución COMPLETA de retornos. Maximiza E[log(1 + f·R)]… (+17 more)

### Community 28 - "LeagueStats"
Cohesion: 0.38
Nodes (8): roi(), _compute_league_reliability_score(), LeagueStats, Calcula un score de confiabilidad de la liga (LRS) en rango [0.15, 1.0]. 1.…, test_lrs_bounds(), test_lrs_high_matches_with_metrics_no_picks(), test_lrs_historical_performance_adjustment(), test_lrs_zero_matches_no_metrics()

### Community 29 - "admin_stats_service.py"
Cohesion: 0.14
Nodes (24): io, AccumulatedYieldPoint, AuditLogCreate, AuditLogOut, CalibrationBand, ChartDataPoint, ColumnSchemaInfo, DashboardChartsData (+16 more)

### Community 30 - "test_train_calibration.py"
Cohesion: 0.11
Nodes (32): ExtractionStats, Ajusta, valida y (si mejora) promueve el calibrador. Promoción: el candidato…, Contabilidad auditable de la extracción. Separa ausencia de picks de JSON…, train_calibrator(), outcome_from_legacy(), Traduce un `PickOutcome` legacy al enum `Outcome`. Un valor desconocido se…, _overconfident_samples(), Tests del pipeline de entrenamiento del calibrador. Contrato: - Se calibra… (+24 more)

### Community 31 - "test_risk.py"
Cohesion: 0.08
Nodes (40): Filtra picks correlacionados en un mismo evento resolviendo conflictos por…, resolve_match_picks_correlation(), get_attr(), is_candidate_valid(), pick_merit_score(), load_risk_limits(), PublicationMode, clean_env() (+32 more)

### Community 32 - ".fit"
Cohesion: 0.14
Nodes (21): _clean_val(), compute_sample_weight(), family_key(), family_side_bucket_key(), family_side_key(), league_family_key(), league_family_side_bucket_key(), league_family_side_key() (+13 more)

### Community 33 - "test_admin_panel.py"
Cohesion: 0.13
Nodes (25): DatabaseRowsOut, DatabaseRowUpdate, DatabaseTableInfo, DatabaseTableSchema, PaginationMeta, get_table_schema(), list_whitelisted_tables(), Any (+17 more)

### Community 34 - "test_invariants_and_eligibility.py"
Cohesion: 0.10
Nodes (30): pytest, _risk_imports(), _as_float(), is_hard_blocked(), _pget(), PickSnapshot, _pset(), Any (+22 more)

### Community 35 - "test_calibration_wiring.py"
Cohesion: 0.10
Nodes (20): src_ui_api, _clean_calibrator(), fixture, Tests del cableado de la calibración en compare.py. Contrato: - Sin artefacto…, Bajar la probabilidad calibrada debe bajar el EV y el stake. Si la calibración…, Aísla cada test con su propia ruta de artefacto y caché limpia., Artefacto entrenado con sobreconfianza conocida: real ≈ shrink · p., Con edge >= 20 puntos y sin curva, se conserva el recorte antiguo. (+12 more)

### Community 36 - "pathlib"
Cohesion: 0.09
Nodes (26): argparse, backup_db(), _list_backup_files(), Backup y restauración segura de data/sherlock.db (modo WAL). Cambios sobre la…, Lista los nombres de backup válidos en BACKUP_DIR. Usa startswith/endswith…, Genera un backup consistente de data/sherlock.db en backup/., Restaura el backup más reciente sobre data/sherlock.db., restore_backup() (+18 more)

### Community 37 - "test_settlement.py"
Cohesion: 0.19
Nodes (24): line_legs(), Descompone una línea en sus piernas efectivas. x.0 -> (x.0,) una pierna, admite…, Liquida un mercado Over/Under (goles, corners, tarjetas, tiros, faltas...).…, Liquida un hándicap asiático para el equipo apostado. `margin` = goles del…, settle_asian_handicap(), settle_total(), Side, parametrize (+16 more)

### Community 38 - "SegmentStatus"
Cohesion: 0.11
Nodes (21): main(), Script de utilidad para listar segmentos por estado de gobernanza. Uso: python…, evaluate_segment_status(), get_governance_multipliers(), load_governance_config(), Enum, str, Módulo para el monitor de drift y la gobernanza automática de segmentos. (+13 more)

### Community 39 - "is_market_blacklisted_for_league"
Cohesion: 0.23
Nodes (9): get_market_stake_modifier_for_league(), is_market_blacklisted_for_league(), _load_league_penalties(), _market_line(), _market_side(), _normalize_text(), league_penalties.json parseado, cacheado por (ruta, mtime): antes se releía por…, Comprueba reglas de blacklist por: liga, familia, lado, línea y categoría. La… (+1 more)

### Community 40 - "purge_odds_before_cutoff"
Cohesion: 0.25
Nodes (9): parse_any_date(), payload_contains_odds(), purge_odds_before_cutoff(), purge_odds_recursively(), datetime, Limpia registros previos a cutoff_date donde has_odds == 1 O el payload…, Parsea formatos de fecha en string, timestamps o datetimes., Verifica recursivamente si el payload contiene alguna clave de cuotas. (+1 more)

### Community 41 - "test_compare_integration.py"
Cohesion: 0.08
Nodes (17): Regresión a nivel de `compare.py`: verifica que las correcciones P0 están…, Sin push, EV sigue siendo (p·odds) - 1, usando final_prob (#42)., Dos recálculos idénticos deben dar exactamente el mismo resultado., Over x.25 debe conservar la misma probabilidad de acierto que x.0 pero con la…, Sin pushes el resultado no cambia: no rompemos el comportamiento previo., EV <= 0 -> no se apuesta. 1/2.46 = 40.65%, así que 40.0% es EV negativo., 40.7% con cuota 2.46 sí tiene edge (implícita 40.65%), muy pequeño., El push no consume banca, así que el stake óptimo es mayor. (+9 more)

### Community 42 - "manifest.json"
Cohesion: 0.08
Nodes (23): action, default_icon, default_popup, background, service_worker, content_scripts, 128, 16 (+15 more)

### Community 43 - "pick_rules_engine.py"
Cohesion: 0.12
Nodes (22): Blacklist de Mercados por Liga (`data/league_penalties.json`), classify_correlation_severity(), clear_correlation_matrix_cache(), load_market_correlation_matrix(), market_correlation_rho(), market_family(), market_group(), market_line() (+14 more)

### Community 44 - "joint_match_distribution.py"
Cohesion: 0.12
Nodes (15): derive_joint_match_probabilities(), guardrail_away_win_recommendation(), MatchProbabilities, Modelo de Distribución Conjunta de Marcador Dixon-Coles con Validación de…, Guardrail para evitar que señales de doble oportunidad X2 se transformen…, Valida matemáticamente todos los invariantes requeridos., Deriva explícitamente todas las probabilidades de mercado desde la matriz…, test_guardrail_away_win() (+7 more)

### Community 45 - "compare.py"
Cohesion: 0.10
Nodes (22): dotenv, _poisson_over_under(), apply_calibration(), _build_history_cache_key(), calibration_is_active(), _coerce_datetime(), _dc_component_weights(), _frontend_style_strategic_score() (+14 more)

### Community 46 - "LeagueMathEngine"
Cohesion: 0.07
Nodes (19): _h2h_fixture_candidates(), LeagueMathEngine, Any, Calcula el hit rate enriquecido con ponderación por reciencia exponencial,…, Calcula el Hit Rate específico en los enfrentamientos directos previos (H2H)…, Partidos previos al kickoff entre ambos equipos (local/visitante o inverso). No…, Calcula probabilidades de partido integrando promedios por liga, fuerza…, Calcula el promedio de córners de la última jornada completada antes de… (+11 more)

### Community 47 - "train_calibration.py"
Cohesion: 0.06
Nodes (44): concurrent_futures, itertools, Grid search de --folds/--prior-strength/--min-samples por corte temporal (solo…, run_cutoff(), _active_trained_until(), _coerce_cutoff_datetime(), _coerce_datetime(), compare_with_active() (+36 more)

### Community 48 - "extract_samples"
Cohesion: 0.18
Nodes (24): extract_samples(), _pick_probability(), Un partido sirve si tiene al menos el marcador final., Extrae la probabilidad CRUDA del modelo, nunca la ya calibrada. Calibrar sobre…, Convierte el histórico liquidado en muestras para calibración. La probabilidad…, _row_has_results(), _family(), Sin fecha no se puede garantizar ausencia de fuga temporal. (+16 more)

### Community 49 - "TemporalCutoff"
Cohesion: 0.14
Nodes (9): Any, Extrae la fecha de un registro probando varias claves en orden de fiabilidad.…, Instante a partir del cual la información no existe todavía. `kickoff` siempre…, True solo si `value` es demostrablemente anterior al kickoff. Una fecha ausente…, Reparte los registros en admitidos, posteriores y sin fecha., record_date(), TemporalCutoff, En `analysis_history`, `date` es la fecha de CREACIÓN del registro, no la del… (+1 more)

### Community 50 - "dashboard_main.js"
Cohesion: 0.11
Nodes (44): axisTicks, baseOptions(), bucketChart(), buildDashboardParams(), catAxis, currentCategoryStats(), downloadExcelReport(), esc() (+36 more)

### Community 51 - "calculate_league_params.py"
Cohesion: 0.15
Nodes (21): calculate_parameters(), calculate_parameters_per_match(), extract_match_competition(), fetch_historical_matches_by_league(), main(), normalize_league_name(), print_summary(), Any (+13 more)

### Community 52 - "score_matrix.py"
Cohesion: 0.12
Nodes (17): scipy_special, _combine_nb_params(), _dc_log_likelihood(), _dc_match_probs(), _dc_tau(), _matrix_over_under(), _neg_bin_pmf(), _neg_binomial_over_under() (+9 more)

### Community 53 - ".create"
Cohesion: 0.08
Nodes (20): CutoffRequired, filter_before_cutoff(), Construye el cutoff, o None si el kickoff no es utilizable., Igual que `create` pero exige un kickoff válido. Se usa en las rutas donde…, Filtra un histórico dejando solo lo anterior al kickoff. Sin un kickoff…, Se pidió filtrar por cutoff sin un kickoff utilizable. Es un error explícito y…, Invariantes del cutoff temporal. La propiedad que se defiende aquí es una sola…, `create` no puede inventar un kickoff por defecto. Devolver un cutoff en el… (+12 more)

### Community 54 - "admin_picks_service.py"
Cohesion: 0.13
Nodes (23): PickDetailOut, PickItemOut, export_picks_file(), _extract_picks_from_analysis(), get_pick_detail(), mark_for_recalculation(), Session, query_picks() (+15 more)

### Community 55 - ".compute_pick_hit_rate"
Cohesion: 0.21
Nodes (7): Calcula el porcentaje histórico de acierto de cualquier pick para un equipo.…, _match(), Regresión directa del fallo: `current_match_date=None` devolvía las 5 muestras,…, Una muestra vacía por falta de cutoff no es lo mismo que una muestra vacía por…, Antes, comparar un `match_date` aware con un kickoff naive lanzaba TypeError…, Propiedad: adelantar el kickoff nunca puede ampliar la muestra. Si la muestra…, TestEngineHitRates

### Community 56 - "AnalysisHistory"
Cohesion: 0.06
Nodes (59): AnalysisHistory, History of manual analyses performed in the comparator., Sport, _sync_season(), find_team_id(), purge_orphans(), Borra teams/competitions sin ninguna fila de analysis_history que los use., apply_split() (+51 more)

### Community 57 - "evaluate_oof_comparison.py"
Cohesion: 0.08
Nodes (26): collections, CLV por familia de mercado desde picks con `closing_odds` (se cargan por…, compute_metrics(), load_historical_picks(), load_historical_picks_from_db(), main(), Script de evaluación OOF comparativa (Fase 16). Genera un reporte antes/después…, Carga picks históricos directamente desde la base de datos SQLite. Lee… (+18 more)

### Community 58 - "update_governance.py"
Cohesion: 0.18
Nodes (16): Manual governance overrides (auto false), data/segment_governance.json, build_output(), _classify(), compute_governance_from_calibration(), main(), merge_with_existing(), _print_summary() (+8 more)

### Community 59 - "backtesting.py"
Cohesion: 0.15
Nodes (14): calculate_roi_and_yield(), compute_brier_score(), compute_calibration_curve(), compute_log_loss(), Any, Módulo de Backtesting Temporal y Selección de Parámetros por Liga y Mercado.…, Evaluador de hiperparámetros de reciencia y priors sobre un conjunto de…, Ejecuta la búsqueda en grilla mediante validación temporal expansiva (rolling… (+6 more)

### Community 60 - "entity_resolver.py"
Cohesion: 0.13
Nodes (27): _sync_entity_ids(), _sync_stage(), backfill_entity_ids(), consolidate_competitions(), extract_stage(), find_competition_id(), _find_competition_id(), _find_id_by_name() (+19 more)

### Community 61 - "parse_utc"
Cohesion: 0.14
Nodes (11): functools, parse_utc(), _parse_utc_text(), datetime, Cutoff temporal en UTC. Impide que información posterior al saque inicial entre…, Normaliza cualquier representación de fecha a un `datetime` UTC con zona.…, Parte textual de parse_utc, memoizada: el mismo histórico se re-parsea miles de…, parametrize (+3 more)

### Community 62 - "parallel_recalc.py"
Cohesion: 0.14
Nodes (23): pickle, pack(), _annotate_best_bookmaker(), _apply_line_shopping(), _build_team_index(), _check_payload_has_odds(), _has_valid(), _check_pick_success() (+15 more)

### Community 63 - "math_engine.py"
Cohesion: 0.13
Nodes (13): math, calculate_dixon_coles_matrix(), calculate_weighted_average(), dixon_coles_tau(), estimate_nb_dispersion(), _poisson_pmf(), Motor Estadístico Matemático por Liga para Sherlock (Watson Math Engine).…, Factor de ajuste de Dixon-Coles para corregir empates / goles bajos (0-0, 1-0,… (+5 more)

### Community 64 - "ManualLoaderAdapter"
Cohesion: 0.14
Nodes (13): BettingLine, MarketType, str, Team (football) or player-as-team., A single betting market line for a match., Team, ManualLoaderAdapter, Any (+5 more)

### Community 65 - "admin_routes.py"
Cohesion: 0.15
Nodes (23): fastapi_templating, admin_mark_recalculation(), export_admin_picks(), export_admin_stats(), get_admin_audit_logs_api(), get_admin_dashboard_summary(), get_admin_database_rows(), get_admin_database_schema() (+15 more)

### Community 66 - "Watson popup UI"
Cohesion: 0.21
Nodes (14): watson/betanoOdds.js odds scraping, Watson Chrome extension (MV3), Phase 1 multilingual team alias map (TEAM_ALIASES), Phase 2 match date in UI, Phase 4 season reconciliation audit (SofaScore vs DB), Bookmaker odds section (1X2, DC, goals, corners, cards, shots), Auto-loaded data banner (prefill), Betano detected section (+6 more)

### Community 67 - "stake_engine.py"
Cohesion: 0.17
Nodes (17): compute_final_stake(), _parse_bool_env(), Módulo de política de riesgo, Kelly ponderado e inmutable y límites de…, Resultado estructurado del cálculo de stake. Usado por compute_final_stake., Calcula el stake final delegando en compute_risk_decision de stake_engine.…, StakeCalculationResult, compute_distribution_kelly(), compute_risk_decision() (+9 more)

### Community 68 - "math/calibration.py"
Cohesion: 0.17
Nodes (8): sklearn_linear_model, IsotonicCalibrator, PlattCalibrator, ndarray, Probability calibration and market normalization modules. Provides…, Platt Scaling via logistic regression over log-odds (logit): logit(p) = ln(p /…, Robust wrapper around sklearn.isotonic.IsotonicRegression., test_platt_and_isotonic_calibrators()

### Community 69 - "HierarchicalCalibrator"
Cohesion: 0.17
Nodes (11): HierarchicalCalibrator, Path, Calibrador jerárquico de 9 niveles con resolución estricta y partial pooling.…, get_calibrator(), get_calibrator_for_timestamp(), Devuelve el calibrador activo, recargándolo si el artefacto cambió en disco.…, Devuelve el calibrador activo en el momento predicted_at según el historial de…, test_improved_requires_significance_and_blend_roundtrips() (+3 more)

### Community 70 - "typing"
Cohesion: 0.09
Nodes (27): dataclasses, DirectCountPrediction, predict_cards_total(), predict_direct_total(), predict_shots_on_target_total(), Modelos directos de conteo para totales de goles, córners, tarjetas y tiros a…, Calcula la media total esperada del mercado con shrinkage hacia la media de…, Modelo específico de tarjetas integrando árbitro y disciplina. (+19 more)

### Community 71 - "🎯 Sistema de Valor y Picks"
Cohesion: 0.25
Nodes (7): Calibración por Familia de Mercado (`apply_calibration`), Categorías de Picks, Display Score (0–100), League Reliability Score (LRS), Métricas por Pick (`ValueIndicator`), 🎯 Sistema de Valor y Picks, Cuota justa: la que hace EV = 0 manteniendo la forma de la distribución.

### Community 72 - "train_model_retrospective.py"
Cohesion: 0.35
Nodes (11): requests, compute_retrospective_stats(), _extract_team_names_and_payload(), get_training_data(), _has_odds(), Any, datetime, Determina si un partido tiene cuotas/mercados de apuestas asociados. Retorna… (+3 more)

### Community 73 - "2. Paso a Paso del Nuevo Pipeline"
Cohesion: 0.17
Nodes (11): 1. ¿Qué cambió respecto al flujo antiguo?, 2. Paso a Paso del Nuevo Pipeline, 3. Resumen de Comandos de Operacion Periodica (Checklist Mensual), 4. Overrides Manuales de Governance, Flujo Antiguo:, Guía Operativa del Nuevo Flujo de Calibración, Gobernanza y Validación (Fase 1-16), Nuevo Flujo (Fase 1-16):, Paso 1: Entrenamiento de Calibración Jerárquica con Corte Temporal (+3 more)

### Community 74 - "Ponytail"
Cohesion: 0.20
Nodes (10): Quick decision matrix (phase to tool), Token optimization three-layer protocol, Before you write, Levels, Never-cut list (validation, data loss, security), Ponytail, Shortcut comment convention, Smallest complete change ladder (+2 more)

### Community 75 - "caveman"
Cohesion: 0.18
Nodes (11): Auto-clarity exception rule, Caveman output-token benchmark, Caveman sibling skills (caveman, ultracave, megacave), When to break caveman rules, caveman, Caveman voice rules (answer first, kill ceremony), Payload verbatim rule (code, paths, errors), Persistence (+3 more)

### Community 76 - "Gemini Notebook Automation"
Cohesion: 0.20
Nodes (10): Authorization Boundaries, Command Discovery, Deep Research, Failure Handling, Gemini Notebook Automation, Generation Notes, Output and Citations, Python API Baseline (+2 more)

### Community 77 - "Main dashboard KPI view (/main-dashboard)"
Cohesion: 0.22
Nodes (9): Rendimiento stats modal (analytics tabs), Market, odds, edge and daily profit charts, Date range filter (Rango de Rentabilidad), Export Excel report action, Summary KPI cards, Main dashboard KPI view (/main-dashboard), Capital simulator (flat stake), League and team rankings (+1 more)

### Community 78 - "NotebookLMService"
Cohesion: 0.16
Nodes (9): notebooklm, NotebookLMService, Any, Servicio de integración con NotebookLM (via notebooklm-py). Permite consultar…, Cliente y helper para orquestar consultas a NotebookLM., Verifica si la librería está instalada y las credenciales mínimas existen., Envía una pregunta a un notebook específico o al configurado por defecto., Lista los notebooks disponibles en la cuenta. (+1 more)

### Community 79 - "get_pending_closing_odds_matches"
Cohesion: 0.33
Nodes (6): get_pending_closing_odds_matches(), get, Session, Retorna los partidos sin resultado (final_score_home IS NULL) y próximos a…, Test get_pending_closing_odds_matches and submit_closing_odds logic., test_closing_odds_endpoints()

### Community 80 - "Rules"
Cohesion: 0.20
Nodes (10): 1. Answer first, 2. Kill ceremony, 3. Short word, 4. Articles optional, meaning never, 5. One idea per sentence, 6. Payload verbatim, 7. Tool runs: bounded status, 8. User's language (+2 more)

### Community 81 - "main.py FastAPI app and routes"
Cohesion: 0.24
Nodes (11): compare.py prediction engine, Watson to Sherlock data flow, Dixon-Coles correction (low-scoring only), main.py FastAPI app and routes, Sherlock dev commands (uv, pytest, ruff), SQLite WAL mode, POST /api/v1/compare/batch, Phase 3 one-click batch pipeline (+3 more)

### Community 82 - "league_penalties.json blacklist rules"
Cohesion: 0.19
Nodes (13): admin_routes.py admin endpoints, league_penalties.json blacklist rules, pick_rules_engine.py pick categorization, OOF promotion gate (Brier and LogLoss), Calibration and governance pipeline (Fase 1-16), Segment governance statuses (BLOCKED, REDUCED, WATCH, EXPERIMENTAL), 9-level hierarchical calibration, Invariant and eligibility test suite (+5 more)

### Community 83 - "Sherlock 🕵️‍♂️ – Multi-Sport Analytics Platform"
Cohesion: 0.22
Nodes (8): 🏗️ Arquitectura General, ⚙️ Configuración de Ligas (Blacklist/Penalties), 📁 Estructura del Proyecto, 📝 Licencia, 🗺️ Roadmap, Sherlock 🕵️‍♂️ – Multi-Sport Analytics Platform, 📋 Tabla de Contenidos, 🔑 Variables de Entorno (`.env`)

### Community 84 - "AdminAuditLog"
Cohesion: 0.16
Nodes (15): patch, AdminAuditLog, Audit log for administrative actions in Sherlock Admin Panel., OperationalFieldsUpdate, get_audit_logs(), log_admin_action(), Any, Session (+7 more)

### Community 85 - ".compute_league_averages"
Cohesion: 0.16
Nodes (8): calculate_time_decay_weight(), load_calculated_league_params(), Carga los parámetros matemáticos calculados por liga desde…, Calcula el peso temporal de un partido según la distancia entre su fecha y una…, Calcula los promedios específicos de la liga ponderados por reciencia temporal.…, Pruebas unitarias completas para las mejoras estructurales de reciencia…, TestStructuralDecayAndProfiles, unittest

### Community 86 - "Competition"
Cohesion: 0.25
Nodes (15): Competition, League, tournament or cup., Upsert de un unique-tournament de SofaScore. Devuelve 'created', 'updated' o…, sync_sofascore_competition(), post, Watson envía unique-tournaments de SofaScore (enriquecidos o solo…, sync_competitions(), _db() (+7 more)

### Community 87 - "Comparator page (dashboard.html, /compare)"
Cohesion: 0.29
Nodes (8): Bayesian shrinkage priors (prior_n), Visitante team stats form, Comparator page (dashboard.html, /compare), Stats Generales toggle, Historial modal, Local team stats form, League parameter inputs (goals, corners, cards), Results modal

### Community 88 - "📈 Estadísticas Recolectadas (Fútbol)"
Cohesion: 0.25
Nodes (8): Control y Táctica, Defensivas, Disciplina, 📈 Estadísticas Recolectadas (Fútbol), Físicas, Ofensivas, Portería (Avanzado), Rating

### Community 89 - "web_routes.py"
Cohesion: 0.42
Nodes (12): get, Request, Rutas web de la API (extraídas de main.py)., serve_dashboard(), serve_database(), serve_leagues(), serve_main_dashboard(), serve_picks() (+4 more)

### Community 90 - "caveman"
Cohesion: 0.29
Nodes (5): caveman, Example output, How to invoke, See also, What it does

### Community 91 - "notebooklm-py skill (Gemini Notebook)"
Cohesion: 0.43
Nodes (7): NotebookLM authentication and auth check, Canonical Source-to-Artifact Workflow, Chat citation offsets (UTF-16 passage resolution), Master token profile auth (master_token.json), notebooklm-py skill (Gemini Notebook), Operating Invariants, NotebookLMClient Python API baseline

### Community 92 - "TestStakeEngine"
Cohesion: 0.33
Nodes (3): compute_stake_final(), Calcula el stake final aplicando ajuste de factores, drawdown scale y límites., TestStakeEngine

### Community 93 - "Leagues performance page (/leagues)"
Cohesion: 0.29
Nodes (7): Frontend routes (/compare, /main-dashboard, /leagues, /rules), Competiciones sidebar with search and stakes toggle, Delete competition action, League detail stats (matches, picks, ROI, break-even), Leagues performance page (/leagues), Count in profitability toggle, Season filter

### Community 94 - "⚽ Motor de Predicción (Fútbol)"
Cohesion: 0.29
Nodes (7): Bayesian Shrinkage (Regresión a la Media), Blend de Probabilidades 1X2, Distribución de Poisson, Dixon-Coles (Matriz de Marcadores), Granularidad Condicional (Local / Visitante), ⚽ Motor de Predicción (Fútbol), Overround y Edge

### Community 95 - "📊 Dashboard de Rendimiento"
Cohesion: 0.29
Nodes (7): Cálculo de Profit por Pick (Stake Plano = 1 unidad), 📊 Dashboard de Rendimiento, Filtros, Gráficos, KPIs Principales, Mercados con Push/Void, Simulador de Capital

### Community 96 - "CardsConvention"
Cohesion: 0.29
Nodes (6): CardsConvention, Convención explícita para contar tarjetas. `red_weight = 1.0` -> una roja…, Total de tarjetas según la convención. None si falta la base., El audit: estadísticas de tarjetas ausentes se convertían en cero., test_cards_convention_explicit(), test_cards_missing_yellows_is_none_not_zero()

### Community 97 - "Base"
Cohesion: 0.14
Nodes (10): DeclarativeBase, Base, Declarative base for all ORM models., Player, client(), fixture, client(), fixture (+2 more)

### Community 99 - "test_stake_and_traceability.py"
Cohesion: 0.27
Nodes (4): compute_edge(), EdgeResult, Tests del motor de stake y trazabilidad., TestEdgeComputation

### Community 100 - "betano_content.js"
Cohesion: 0.48
Nodes (5): buildSherlockPayload(), checkCurrentUrl(), extractMatchInfo(), fetchAndSendOdds(), parseBetanoOdds()

### Community 101 - "settings.js"
Cohesion: 0.62
Nodes (6): loadSettings(), resetSettings(), saveSettings(), setupEventListeners(), showStatus(), testConnection()

### Community 102 - "sofaScoreToSherlock.js"
Cohesion: 0.48
Nodes (5): buildLeagueStats(), buildSherlockPayload(), extractRefereeStats(), findTeamInStandings(), mapSofaScoreToSherlockTeamStats()

### Community 103 - "TOKEN OPTIMIZATION & SKILLS PROTOCOL"
Cohesion: 0.33
Nodes (5): 1. Entrada y Contexto (NotebookLM), 2. Implementación de Código (Ponytail), 3. Respuestas y Explicaciones (Caveman), Matriz de Decisión Rápida, TOKEN OPTIMIZATION & SKILLS PROTOCOL

### Community 104 - "config.py"
Cohesion: 0.33
Nodes (5): BaseSettings, pydantic_settings, Application configuration using pydantic-settings., Sherlock platform configuration. Values are loaded from environment variables…, Settings

### Community 105 - "🔄 Flujo de Trabajo Completo"
Cohesion: 0.33
Nodes (6): 1. Carga de Datos, 2. Análisis del Partido, 3. Guardado en Historial, 4. Registro de Resultados, 5. Dashboard de Rendimiento, 🔄 Flujo de Trabajo Completo

### Community 106 - "generate_football_analysis"
Cohesion: 0.25
Nodes (7): _are_contradictory(), _canonical_pick_signature(), _deduplicate_correlated_picks(), _implied_prob_from_odds(), _is_too_similar(), _call_openrouter(), generate_football_analysis()

### Community 107 - "lambdas.py"
Cohesion: 0.25
Nodes (9): numpy, fit_gamma_prior_from_league(), Empirical Bayes and conjugate Gamma-Poisson inference for rate parameters., Fits Gamma prior (alpha, beta) using Empirical Bayes (method of moments) from…, Computes posterior expected rate lambda_post under conjugate Gamma-Poisson…, update_gamma_poisson(), _compute_team_goals_lambda(), Lambdas (goles, córners, tarjetas, tiros, faltas, offsides) por equipo y… (+1 more)

### Community 108 - "🌐 API REST"
Cohesion: 0.40
Nodes (5): Análisis, 🌐 API REST, Estadísticas, Integración (Watson / Extensiones), UI (Server-Side Rendered)

### Community 109 - "🔌 Extensión Watson (Browser)"
Cohesion: 0.40
Nodes (5): Configuración Extensión, 🔌 Extensión Watson (Browser), Flujo Betano, Flujo SofaScore, Funciones

### Community 110 - "get_grouped_stats"
Cohesion: 0.22
Nodes (10): export_stats_file(), _filter_analyses_by_params(), _get_flattened_picks(), get_grouped_stats(), Any, Session, Flatten all analyses into individual pick records., Group picks by specified dimension and compute detailed metrics per segment. (+2 more)

### Community 111 - "re"
Cohesion: 0.24
Nodes (6): re, main(), Quita del payload las cuotas de los picks marcados odds_suspect, para que…, Quita la cuota de `selection` en un dict de cuotas; devuelve cuantas entradas…, _strip(), _suspect()

### Community 113 - "under_over_probabilities"
Cohesion: 0.18
Nodes (10): outcome_probabilities_for_total(), Convierte una PMF del total (determinista) en probabilidades de outcome para…, Reemplazo DETERMINISTA de `get_nbinom_under_over_prob`. Devuelve `(p_under,…, under_over_probabilities(), El bug original: `np.random.negative_binomial` sin semilla hacía que dos…, test_determinism_across_lines_and_markets(), test_integer_line_has_push_and_half_line_does_not(), test_over_probability_decreases_with_line() (+2 more)

### Community 114 - "kelly_fractional"
Cohesion: 0.39
Nodes (3): kelly_fractional(), Función directa de Kelly Bernoulli fraccionado., TestKellyFractional

### Community 115 - "run_counterfactual_analysis"
Cohesion: 0.25
Nodes (8): Any, Simula una versión de calibración alternativa sobre la probabilidad cruda…, run_counterfactual_analysis(), _calibration_line_bucket(), _calibration_side(), _extract_line_number(), Extrae y normaliza una línea numérica presente en el texto del pick., Normaliza la polaridad del pick para resolver correctamente la curva jerárquica…

### Community 116 - "🚀 Instalación"
Cohesion: 0.50
Nodes (4): Extensión Watson, 🚀 Instalación, Pasos, Requisitos

### Community 118 - "PredictionRecord"
Cohesion: 0.33
Nodes (5): filter_selected_portfolio(), PredictionRecord, Any, Filtra y escala la cartera seleccionada resolviendo la exposición simultánea.…, Registro completo de una predicción evaluada en el universo de predicciones.

### Community 120 - "save_pick_rules"
Cohesion: 0.50
Nodes (4): Any, put, Saves the full list of pick rules and structural correlation rules (overwrite)., save_pick_rules()

### Community 122 - "_set_sqlite_pragma"
Cohesion: 0.67
Nodes (3): listens_for, Apply performance PRAGMAs on every new SQLite connection., _set_sqlite_pragma()

### Community 123 - "disable_cache_in_dev"
Cohesion: 0.67
Nodes (3): middleware, disable_cache_in_dev(), Request

### Community 124 - "consume_result"
Cohesion: 0.67
Nodes (3): consume_result(), get, Dashboard/comparator polls this to detect pending match results. Returns the…

### Community 125 - "init_db"
Cohesion: 0.33
Nodes (6): _column_exists(), create_indexes(), init_db(), Create indexes for analysis_history and related tables., Check if a column exists in a table (SQLite-compatible)., Create all tables and run idempotent schema migrations.

### Community 127 - "Cálculo de Lambdas (λ) por Mercado"
Cohesion: 0.40
Nodes (5): 1. Goles (`_compute_team_goals_lambda`), 2. Corners (`_compute_team_corners_lambda`), 3. Tarjetas (`_compute_team_cards_lambda`), 4. Tiros / Tiros a Puerta (`_compute_team_shots_lambda`, `_compute_team_shots_target_lambda`), Cálculo de Lambdas (λ) por Mercado

### Community 128 - "hard_blocks_from_flags"
Cohesion: 0.40
Nodes (5): hard_blocks_from_flags(), Traduce los flags booleanos legacy a motivos de bloqueo. Permite adoptar…, test_all_flags_combine(), test_flags_translate_to_reasons(), test_no_flags_means_no_blocks()

### Community 138 - "_get_governance_multiplier"
Cohesion: 0.50
Nodes (4): _get_governance_multiplier(), get_segment_governance(), Devuelve el artefacto de gobernanza completo, recargandolo si cambio en disco.…, Resuelve el status de gobernanza y el multiplicador de stake para un segmento.…

### Community 146 - "set_competition_active"
Cohesion: 0.67
Nodes (3): put, Activa/desactiva una competencia (y todas sus fuentes) para que Watson la…, set_competition_active()

## Knowledge Gaps
- **145 isolated node(s):** `sherlock`, `adminState`, `sherlockBtn`, `BOOKMAKER_LABELS`, `PALETTE` (+140 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1063 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AnalysisHistory` connect `AnalysisHistory` to `domain.py`, `analysis_routes.py`, `background.js`, `shared.py`, `compare_service.py`, `Any`, `test_prefill_corners.py`, `stats_routes.py`, `catalog_routes.py`, `admin_stats_service.py`, `test_admin_panel.py`, `purge_odds_before_cutoff`, `train_calibration.py`, `admin_picks_service.py`, `evaluate_oof_comparison.py`, `entity_resolver.py`, `train_model_retrospective.py`, `get_pending_closing_odds_matches`, `AdminAuditLog`, `Competition`, `Base`, `lambdas.py`, `get_grouped_stats`, `re`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Why does `compare_football()` connect `compare_service.py` to `domain.py`, `analysis_routes.py`, `shared.py`, `Any`, `BlockReason`, `market_probability.py`, `test_eligibility_wiring.py`, `is_market_blacklisted_for_league`, `compare.py`, `LeagueMathEngine`, `TemporalCutoff`, `calculate_league_params.py`, `score_matrix.py`, `.create`, `AnalysisHistory`, `parallel_recalc.py`, `stake_engine.py`, `generate_football_analysis`, `lambdas.py`, `run_counterfactual_analysis`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Why does `Fase 4: Conciliación y Reporte de Temporada (SofaScore vs DB)` connect `background.js` to `AnalysisHistory`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Are the 63 inferred relationships involving `AnalysisHistory` (e.g. with `Fase 4: Conciliación y Reporte de Temporada (SofaScore vs DB)` and `main()`) actually correct?**
  _`AnalysisHistory` has 63 INFERRED edges - model-reasoned connections that need verification._
- **Are the 9 inferred relationships involving `compare_football()` (e.g. with `AnalysisHistory` and `Sport`) actually correct?**
  _`compare_football()` has 9 INFERRED edges - model-reasoned connections that need verification._
- **Are the 62 inferred relationships involving `BlockReason` (e.g. with `evaluate_pick_rules()` and `resolve_match_picks_correlation()`) actually correct?**
  _`BlockReason` has 62 INFERRED edges - model-reasoned connections that need verification._
- **What connects `sherlock`, `adminState`, `sherlockBtn` to the rest of the system?**
  _145 weakly-connected nodes found - possible documentation gaps or missing edges._