// background.js - Service Worker de Watson (SofaScore Extractor)
// Versión corregida con standings reales + cuotas Betano automáticas (búsqueda por nombres)

importScripts("sofaScoreToSherlock.js", "betanoOdds.js", "betplayOdds.js");

const BOOKMAKER_FETCHERS = [
  { key: "betano", fetch: fetchBetanoOddsForTeams },
  { key: "betplay", fetch: fetchBetPlayOddsForTeams },
];

// ═══════════════════════════════════════════════════════════════
// INSTALACIÓN
// ═══════════════════════════════════════════════════════════════
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") {
    chrome.storage.sync.set({
      endpointUrl: "http://localhost:8000/api/v1/prefill",
      authToken: "",
      extractLineups: true,
      extractStreaks: true,
      extractHomeStats: true,
      extractAwayStats: true,
      extractIncidents: false,
      extractHeatmaps: false,
      autoSend: "never",
    });
    chrome.runtime.openOptionsPage();
  }
});

// ═══════════════════════════════════════════════════════════════
// MENSAJES
// ═══════════════════════════════════════════════════════════════
// Flag para cancelar extracción histórica
let _historicalCancelled = false;
// Flag para cancelar extracción masiva (bulk)
let _bulkCancelled = false;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "extractStats") {
    handleExtractStats(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (request.action === "sendToEndpoint") {
    handleSendToEndpoint(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (request.action === "extractResults") {
    handleExtractResults(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (request.action === "extractHistoricalData") {
    _historicalCancelled = false;
    handleExtractHistoricalData(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (request.action === "cancelHistoricalExtraction") {
    _historicalCancelled = true;
    sendResponse({ success: true });
    return true;
  }

  // NUEVO: reintentar solo la búsqueda de cuotas Betano para el partido actual
  if (request.action === "refetchBetanoOdds") {
    handleRefetchBetanoOdds(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (request.action === "syncCompetitions") {
    handleSyncCompetitions(request.data)
      .then(sendResponse)
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  // NUEVO (Punto 1): Extracción masiva de partidos del día siguiente
  if (request.action === "bulkExtractStats") {
    _bulkCancelled = false;
    handleBulkExtractStats(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  // NUEVO: Analizar Jornada Próxima (One-Click Batch Analysis)
  if (request.action === "bulkAnalyzeDay") {
    _bulkCancelled = false;
    handleBulkAnalyzeDay(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  // NUEVO (Punto 2): Extracción masiva de resultados del día actual/anterior
  if (request.action === "bulkExtractResults") {
    _bulkCancelled = false;
    handleBulkExtractResults(request.data)
      .then(sendResponse)
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (request.action === "cancelBulkExtraction") {
    _bulkCancelled = true;
    sendResponse({ success: true });
    return true;
  }
});

/**
 * Busca cuotas en todas las casas registradas, en paralelo.
 * Devuelve un objeto { betano: {...}, betplay: {...}, ... } con el resultado
 * de cada una (success true/false), sin que un fallo bloquee a las demás.
 */
/**
 * Completa un equipo (string u objeto SofaScore {id,name,shortName}) con fullName y aliases
 * guardados en Sherlock. Si falla o no existe, devuelve el equipo tal cual.
 */
async function withDbAliases(team) {
  try {
    if (!team) return team;
    const obj = typeof team === "string" ? { name: team } : team;
    const stored = await chrome.storage.sync.get(["endpointUrl"]);
    const root = (stored.endpointUrl || "http://localhost:8000").split("/api/v1")[0].replace(/\/+$/, "");
    const url = new URL(`${root}/api/v1/teams/aliases`);
    if (obj.id != null) url.searchParams.set("ext_id", String(obj.id));
    const nm = obj.shortName || obj.name;
    if (nm) url.searchParams.set("name", nm);
    const r = await fetch(url.toString());
    if (!r.ok) return team;
    const j = await r.json();
    if (!j.found) return team;
    return { ...obj, fullName: j.full_name || obj.fullName, aliases: j.aliases };
  } catch (e) {
    return team;
  }
}

async function fetchAllBookmakerOdds(homeTeam, awayTeam, leagueName) {
  [homeTeam, awayTeam] = await Promise.all([withDbAliases(homeTeam), withDbAliases(awayTeam)]);
  const results = await Promise.allSettled(
    BOOKMAKER_FETCHERS.map((b) => b.fetch(homeTeam, awayTeam, leagueName)),
  );

  const oddsByBookmaker = {};
  results.forEach((res, idx) => {
    const key = BOOKMAKER_FETCHERS[idx].key;
    if (res.status === "fulfilled") {
      oddsByBookmaker[key] = res.value;
    } else {
      oddsByBookmaker[key] = {
        success: false,
        error: res.reason?.message || "Error desconocido",
      };
    }
  });
  return oddsByBookmaker;
}

// ═══════════════════════════════════════════════════════════════
// EXTRACCIÓN DE RESULTADOS
// ═══════════════════════════════════════════════════════════════
async function handleExtractResults(data) {
  try {
    const { eventId } = data;
    const settings = await chrome.storage.sync.get(["endpointUrl"]);
    if (!settings.endpointUrl) {
      throw new Error("Endpoint no configurado");
    }

    let baseUrl = settings.endpointUrl;
    if (baseUrl.includes("/api/v1")) {
      baseUrl = baseUrl.split("/api/v1")[0];
    }

    // 1. Fetch Event Info
    const eventData = await fetchSofaScore(`/api/v1/event/${eventId}`);
    if (!eventData || !eventData.event)
      throw new Error("No se pudo obtener el evento");

    // 2. Fetch Statistics
    let statisticsData = null;
    try {
      statisticsData = await fetchSofaScore(
        `/api/v1/event/${eventId}/statistics`,
      );
    } catch (e) {
      console.warn("No statistics", e.message);
    }

    // 3. Fetch Incidents
    let incidentsData = null;
    try {
      incidentsData = await fetchSofaScore(
        `/api/v1/event/${eventId}/incidents`,
      );
    } catch (e) {
      console.warn("No incidents", e.message);
    }

    // 4. Parse results
    const payload = {
      final_score_home: eventData.event.homeScore?.normaltime || 0,
      final_score_away: eventData.event.awayScore?.normaltime || 0,
    };

    if (statisticsData && statisticsData.statistics) {
      const statPeriod = getStatsPeriod(statisticsData);
      if (statPeriod) {
        applyStatsToPayload(statPeriod, payload);
      }
    }

    if (incidentsData && incidentsData.incidents) {
      let rcHome = 0;
      let rcAway = 0;
      incidentsData.incidents.forEach((inc) => {
        if (inc.incidentType === "card" && inc.incidentClass === "red") {
          if (inc.isHome) rcHome++;
          else rcAway++;
        }
      });
      payload.final_red_cards_home = rcHome;
      payload.final_red_cards_away = rcAway;
    }

    // 5. Enviar al endpoint de resultados de Sherlock
    const homeTeamStr = String(
      eventData.event.homeTeam?.shortName || eventData.event.homeTeam?.name || "Local",
    ).trim();
    const awayTeamStr = String(
      eventData.event.awayTeam?.shortName || eventData.event.awayTeam?.name || "Visitante",
    ).trim();

    const pushBody = {
      sport: "football",
      event_id: String(eventData.event.id || eventId),
      home_team: homeTeamStr,
      away_team: awayTeamStr,
      competition: eventData.event.tournament?.uniqueTournament?.name || eventData.event.tournament?.name || "Desconocida",
      start_timestamp: eventData.event.startTimestamp || null,
      stage: stageOfEvent(eventData.event),
      ...payload,
    };

    const resPush = await fetch(`${baseUrl}/api/v1/result`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pushBody),
    });

    if (!resPush.ok) {
      const errText = await resPush.text().catch(() => "");
      throw new Error(`HTTP ${resPush.status}: ${errText || resPush.statusText}`);
    }

    const resData = await resPush.json();

    return {
      success: true,
      message: resData.message || "Resultados enviados correctamente",
    };
  } catch (error) {
    console.error("Error en extractResults:", error);
    return { success: false, error: error.message };
  }
}

// ═══════════════════════════════════════════════════════════════
// EXTRACCIÓN PRINCIPAL
// ═══════════════════════════════════════════════════════════════
async function handleExtractStats(data) {
  try {
    const {
      eventId,
      homeTeamId,
      awayTeamId,
      tournamentId,
      uniqueTournamentId,
      seasonId,
    } = data;
    const settings = await chrome.storage.sync.get([
      "extractLineups",
      "extractStreaks",
      "extractHomeStats",
      "extractAwayStats",
      "extractIncidents",
      "extractHeatmaps",
    ]);

    const result = {
      metadata: {
        extractedAt: new Date().toISOString(),
        source: "sofascore.com",
        eventId,
        url: data.url,
      },
      match: null,
      lineups: null,
      teamStreaks: null,
      incidents: null,
      homeTeamStats: null,
      awayTeamStats: null,
      standings: null,
      betanoOdds: null, // ← NUEVO: cuotas de Betano obtenidas automáticamente
    };

    // 1. Info del evento
    const eventData = await fetchSofaScore(`/api/v1/event/${eventId}`);
    result.match = eventData.event;

    // 1.b Cuotas de todas las casas registradas — búsqueda automática por
    // nombres, SIN visitar ninguna página. El envío real ocurre 1s después
    // de presionar "Enviar a Endpoint" (ver popup.js).
    try {
      const homeTeamObj = eventData.event?.homeTeam || null;
      const awayTeamObj = eventData.event?.awayTeam || null;
      const leagueName =
        eventData.event?.tournament?.uniqueTournament?.name ||
        eventData.event?.tournament?.name ||
        "";

      if (
        (homeTeamObj?.shortName || homeTeamObj?.name) &&
        (awayTeamObj?.shortName || awayTeamObj?.name)
      ) {
        result.oddsByBookmaker = await fetchAllBookmakerOdds(
          homeTeamObj,
          awayTeamObj,
          leagueName,
        );
        // Compatibilidad con el flujo anterior (popup.js usa extractedData.betanoOdds)
        result.betanoOdds = result.oddsByBookmaker.betano;
        Object.entries(result.oddsByBookmaker).forEach(([bk, res]) => {
          if (!res?.success) {
            console.warn(`[Watson] Cuotas ${bk}:`, res?.error);
          }
        });
      }
    } catch (e) {
      console.warn(
        "[Watson] Excepción obteniendo cuotas de casas de apuestas:",
        e.message,
      );
      result.oddsByBookmaker = {};
    }

    // 2. STANDINGS (para wins/draws/losses reales)
    if (tournamentId && seasonId) {
      try {
        result.standings = await fetchSofaScore(
          `/api/v1/tournament/${tournamentId}/season/${seasonId}/standings/total`,
        );
      } catch (e) {
        console.warn("Standings:", e.message);
      }
      try {
        result.leagueInfo = await fetchSofaScore(
          `/api/v1/unique-tournament/${uniqueTournamentId}/season/${seasonId}/info`,
        );
      } catch (e) {
        console.warn("League info:", e.message);
      }
    }

    // 3. Alineaciones
    if (settings.extractLineups) {
      try {
        result.lineups = await fetchSofaScore(
          `/api/v1/event/${eventId}/lineups`,
        );
      } catch (e) {
        console.warn("Lineups:", e.message);
      }
    }

    // 4. Streaks
    if (settings.extractStreaks) {
      try {
        result.teamStreaks = await fetchSofaScore(
          `/api/v1/event/${eventId}/team-streaks`,
        );
      } catch (e) {
        console.warn("Streaks:", e.message);
      }
    }

    // 5. Incidentes
    if (settings.extractIncidents) {
      try {
        result.incidents = await fetchSofaScore(
          `/api/v1/event/${eventId}/incidents`,
        );
      } catch (e) {
        console.warn("Incidents:", e.message);
      }
    }

    // 6. Stats equipo local
    if (
      settings.extractHomeStats &&
      homeTeamId &&
      uniqueTournamentId &&
      seasonId
    ) {
      try {
        result.homeTeamStats = await fetchSofaScore(
          `/api/v1/team/${homeTeamId}/unique-tournament/${uniqueTournamentId}/season/${seasonId}/statistics/overall`,
        );
      } catch (e) {
        console.warn("Home stats:", e.message);
      }
    }

    // 7. Stats equipo visitante
    if (
      settings.extractAwayStats &&
      awayTeamId &&
      uniqueTournamentId &&
      seasonId
    ) {
      try {
        result.awayTeamStats = await fetchSofaScore(
          `/api/v1/team/${awayTeamId}/unique-tournament/${uniqueTournamentId}/season/${seasonId}/statistics/overall`,
        );
      } catch (e) {
        console.warn("Away stats:", e.message);
      }
    }

    // Guardar resultado
    await chrome.storage.local.set({
      lastExtractedStats: result,
      lastExtractedAt: Date.now(),
    });

    // Auto-send
    const autoSend = (await chrome.storage.sync.get(["autoSend"])).autoSend;
    if (autoSend === "after_extract") {
      await handleSendToEndpoint(result);
    }

    return { success: true, data: result };
  } catch (error) {
    console.error("Error en extracción:", error);
    return { success: false, error: error.message };
  }
}

// ═══════════════════════════════════════════════════════════════
// REINTENTAR SOLO CUOTAS BETANO (por si el auto-match falló)
// ═══════════════════════════════════════════════════════════════
async function handleRefetchBetanoOdds(data) {
  const { homeTeamName, awayTeamName } = data || {};
  if (!homeTeamName || !awayTeamName) {
    return { success: false, error: "Faltan nombres de equipos" };
  }

  // Opcional: recuperar el leagueName del último resultado cacheado para
  // que el reintento manual también pueda usar el fallback de ligas.
  const cachedForLeague = await chrome.storage.local.get([
    "lastExtractedStats",
  ]);
  const leagueName =
    cachedForLeague.lastExtractedStats?.match?.tournament?.uniqueTournament
      ?.name ||
    cachedForLeague.lastExtractedStats?.match?.tournament?.name ||
    "";

  const betanoOdds = await fetchBetanoOddsForTeams(
    await withDbAliases(homeTeamName),
    await withDbAliases(awayTeamName),
    leagueName,
  );
  if (betanoOdds?.success) {
    betanoOdds.sentToSherlock = await sendBetanoOddsToSherlock(
      betanoOdds.payload,
    );

    // Actualizar el resultado cacheado para que el popup lo refleje
    const cached = await chrome.storage.local.get(["lastExtractedStats"]);
    if (cached.lastExtractedStats) {
      cached.lastExtractedStats.betanoOdds = betanoOdds;
      await chrome.storage.local.set({
        lastExtractedStats: cached.lastExtractedStats,
      });
    }
  }
  return betanoOdds;
}

/** Envía el payload de cuotas de Betano al endpoint /odds de Sherlock */
async function sendBetanoOddsToSherlock(payload) {
  try {
    const stored = await chrome.storage.sync.get(["endpointUrl"]);
    let endpointUrl =
      stored.endpointUrl || "http://localhost:8000/api/v1/prefill";
    endpointUrl = endpointUrl.replace(/\/+$/, ""); // sin slash final

    let oddsUrl;
    if (endpointUrl.includes("/api/v1/prefill")) {
      // Ej: http://localhost:8000/api/v1/prefill -> .../api/v1/prefill/odds
      oddsUrl = `${endpointUrl}/odds`;
    } else {
      // El usuario guardó solo la raíz (ej: http://localhost:8000)
      oddsUrl = `${endpointUrl}/api/v1/prefill/odds`;
    }

    const response = await fetch(oddsUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ odds: payload }),
    });

    if (!response.ok) {
      console.error(
        "[Watson] Error enviando cuotas Betano automáticas:",
        response.status,
        oddsUrl,
      );
    } else {
      console.log(
        "[Watson] ✅ Cuotas Betano enviadas automáticamente a",
        oddsUrl,
      );
    }
    return response.ok;
  } catch (err) {
    console.error("[Watson] Excepción enviando cuotas Betano:", err);
    return false;
  }
}

// ═══════════════════════════════════════════════════════════════
// ENVÍO AL ENDPOINT
// ═══════════════════════════════════════════════════════════════
async function handleSendToEndpoint(data) {
  const settings = await chrome.storage.sync.get(["endpointUrl", "authToken"]);

  if (!settings.endpointUrl) {
    return { success: false, error: "Endpoint no configurado" };
  }

  let endpointUrl = settings.endpointUrl;
  if (endpointUrl && !endpointUrl.includes("/api/v1/prefill")) {
    endpointUrl = endpointUrl.replace(/\/+$/, "") + "/api/v1/prefill";
  }

  let payload;
  try {
    payload = buildSherlockPayload(data);
  } catch (error) {
    return { success: false, error: `Error mapeando datos: ${error.message}` };
  }

  const headers = {
    "Content-Type": "application/json",
    "X-Source": "sofascore-extractor",
    "X-Extractor-Version": "1.1.0",
    "X-Event-Id": data.metadata?.eventId || "unknown",
  };

  if (settings.authToken) {
    headers["Authorization"] =
      settings.authToken.startsWith("Bearer") ||
      settings.authToken.startsWith("Basic")
        ? settings.authToken
        : `Bearer ${settings.authToken}`;
  }

  let statsResult;
  try {
    const response = await fetch(endpointUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    statsResult = {
      success: response.ok,
      status: response.status,
      statusText: response.statusText,
    };
  } catch (error) {
    return { success: false, error: error.message };
  }

  // ── Enviar TODAS las cuotas exitosas (Betano, BetPlay, futuras casas) ──
  // en un solo POST combinado, igual que hace popup.js en handleSendToSherlock.
  const oddsByBookmaker = data.oddsByBookmaker || {};
  const successfulEntries = Object.entries(oddsByBookmaker).filter(
    ([, res]) => res?.success,
  );

  if (statsResult.success && successfulEntries.length > 0) {
    try {
      const combinedPayload = {};
      successfulEntries.forEach(([bookmakerKey, res]) => {
        combinedPayload[bookmakerKey] = res.payload;
      });

      const base = endpointUrl.replace(/\/+$/, "");
      const oddsUrl = base.includes("/api/v1/prefill")
        ? `${base}/odds`
        : `${base}/api/v1/prefill/odds`;

      const oddsResponse = await fetch(oddsUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ odds_by_bookmaker: combinedPayload }),
      });

      statsResult.betanoOddsSent = oddsResponse.ok;
      statsResult.bookmakersSent = successfulEntries.map(([k]) => k);

      if (!oddsResponse.ok) {
        console.error(
          "[Watson] Error enviando cuotas combinadas:",
          oddsResponse.status,
          oddsUrl,
        );
      }

      // Reflejar en el caché local para que el popup lo muestre actualizado
      const cached = await chrome.storage.local.get(["lastExtractedStats"]);
      if (cached.lastExtractedStats) {
        successfulEntries.forEach(([bookmakerKey, res]) => {
          res.sentToSherlock = oddsResponse.ok;
        });
        await chrome.storage.local.set({
          lastExtractedStats: cached.lastExtractedStats,
        });
      }
    } catch (e) {
      console.warn(
        "[Watson] Error enviando cuotas combinadas tras stats:",
        e.message,
      );
      statsResult.betanoOddsSent = false;
    }
  } else if (!statsResult.success && successfulEntries.length > 0) {
    console.warn(
      "[Watson] Stats no se guardaron correctamente — se omite el envío de cuotas para mantener el orden",
    );
    statsResult.betanoOddsSent = false;
  }

  return statsResult;
}

// ═══════════════════════════════════════════════════════════════
// HELPER FETCH
// ═══════════════════════════════════════════════════════════════
async function fetchSofaScore(path, retries = 2) {
  const url = `https://www.sofascore.com${path}`;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    if (response.ok) {
      return await response.json();
    }

    // Rate limit o error transitorio del servidor: reintentar con backoff
    const isRetryable = response.status === 429 || response.status >= 500;
    if (isRetryable && attempt < retries) {
      const waitMs = 2000 * (attempt + 1); // 2s, 4s, ...
      console.warn(
        `[Watson] HTTP ${response.status} en ${path}, reintentando en ${waitMs}ms (intento ${attempt + 1}/${retries})`,
      );
      await delay(waitMs);
      continue;
    }

    throw new Error(`HTTP ${response.status} en ${path}`);
  }
}

// ═══════════════════════════════════════════════════════════════
// UTILIDADES DE ESTADÍSTICAS
// ═══════════════════════════════════════════════════════════════

/** Elige el período correcto: suma 1ST+2ND si existen, sino usa ALL */
function getStatsPeriod(statisticsData) {
  if (!statisticsData || !statisticsData.statistics) return null;
  const firstHalf = statisticsData.statistics.find((s) => s.period === "1ST");
  const secondHalf = statisticsData.statistics.find((s) => s.period === "2ND");
  const allPeriod =
    statisticsData.statistics.find((s) => s.period === "ALL") ||
    statisticsData.statistics[0];

  if (firstHalf && secondHalf) {
    return mergeStatsPeriods(firstHalf, secondHalf);
  }
  return allPeriod || null;
}

// Keys que deben promediarse (no sumarse) entre mitades
const PERCENTAGE_KEYS = new Set([
  "ballPossession",
  "aerialDuelsPercentage",
  "groundDuelsPercentage",
  "dribblesPercentage",
  "duelWonPercent",
  "wonTacklePercent",
  "expectedGoals",
]);

/** Fusiona dos períodos sumando valores numéricos (promedia los porcentajes) */
function mergeStatsPeriods(p1, p2) {
  const groups2Map = new Map((p2.groups || []).map((g) => [g.groupName, g]));
  const mergedGroups = (p1.groups || []).map((g1) => {
    const g2 = groups2Map.get(g1.groupName) || { statisticsItems: [] };
    const items2Map = new Map(
      (g2.statisticsItems || []).map((i) => [i.key, i]),
    );
    const mergedItems = (g1.statisticsItems || []).map((i1) => {
      const i2 = items2Map.get(i1.key);
      const h1 = parseFloat(i1.homeValue) || 0;
      const a1 = parseFloat(i1.awayValue) || 0;
      const h2 = i2 ? parseFloat(i2.homeValue) || 0 : 0;
      const a2 = i2 ? parseFloat(i2.awayValue) || 0 : 0;
      const isPercent = PERCENTAGE_KEYS.has(i1.key);
      return {
        ...i1,
        homeValue: String(isPercent ? (h1 + h2) / 2 : h1 + h2),
        awayValue: String(isPercent ? (a1 + a2) / 2 : a1 + a2),
      };
    });
    return { ...g1, statisticsItems: mergedItems };
  });
  return { ...p1, groups: mergedGroups };
}

/** Aplica todos los keys de estadísticas al payload (home/away) */
function applyStatsToPayload(statPeriod, payload) {
  const STAT_MAP = {
    accurateCross: ["accurate_cross_home", "accurate_cross_away"],
    accurateLongBalls: ["accurate_long_balls_home", "accurate_long_balls_away"],
    accuratePasses: ["accurate_passes_home", "accurate_passes_away"],
    accurateThroughBall: [
      "accurate_through_ball_home",
      "accurate_through_ball_away",
    ],
    aerialDuelsPercentage: [
      "aerial_duels_percentage_home",
      "aerial_duels_percentage_away",
    ],
    ballPossession: ["ball_possession_home", "ball_possession_away"],
    ballRecovery: ["ball_recovery_home", "ball_recovery_away"],
    bigChanceCreated: ["big_chance_created_home", "big_chance_created_away"],
    bigChanceMissed: ["big_chance_missed_home", "big_chance_missed_away"],
    bigChanceScored: ["big_chance_scored_home", "big_chance_scored_away"],
    blockedScoringAttempt: [
      "blocked_scoring_attempt_home",
      "blocked_scoring_attempt_away",
    ],
    cornerKicks: ["corner_kicks_home", "corner_kicks_away"],
    dispossessed: ["dispossessed_home", "dispossessed_away"],
    diveSaves: ["dive_saves_home", "dive_saves_away"],
    duelWonPercent: ["duel_won_percent_home", "duel_won_percent_away"],
    dribblesPercentage: [
      "dribbles_percentage_home",
      "dribbles_percentage_away",
    ],
    expectedGoals: ["expected_goals_home", "expected_goals_away"],
    finalThirdEntries: ["final_third_entries_home", "final_third_entries_away"],
    finalThirdPhaseStatistic: [
      "final_third_phase_statistic_home",
      "final_third_phase_statistic_away",
    ],
    fouledFinalThird: ["fouled_final_third_home", "fouled_final_third_away"],
    fouls: ["fouls_home", "fouls_away"],
    freeKicks: ["free_kicks_home", "free_kicks_away"],
    goalKicks: ["goal_kicks_home", "goal_kicks_away"],
    goalkeeperSaves: ["goalkeeper_saves_home", "goalkeeper_saves_away"],
    goalsPrevented: ["goals_prevented_home", "goals_prevented_away"],
    groundDuelsPercentage: [
      "ground_duels_percentage_home",
      "ground_duels_percentage_away",
    ],
    highClaims: ["high_claims_home", "high_claims_away"],
    hitWoodwork: ["hit_woodwork_home", "hit_woodwork_away"],
    interceptionWon: ["interception_won_home", "interception_won_away"],
    offsides: ["offsides_home", "offsides_away"],
    passes: ["passes_home", "passes_away"],
    punches: ["punches_home", "punches_away"],
    shotsOffGoal: ["shots_off_goal_home", "shots_off_goal_away"],
    shotsOnGoal: ["shots_on_goal_home", "shots_on_goal_away"],
    throwIns: ["throw_ins_home", "throw_ins_away"],
    totalClearance: ["total_clearance_home", "total_clearance_away"],
    totalShotsInsideBox: [
      "total_shots_inside_box_home",
      "total_shots_inside_box_away",
    ],
    totalShotsOnGoal: ["total_shots_on_goal_home", "total_shots_on_goal_away"],
    totalShotsOutsideBox: [
      "total_shots_outside_box_home",
      "total_shots_outside_box_away",
    ],
    totalTackle: ["total_tackle_home", "total_tackle_away"],
    touchesInOppBox: ["touches_in_opp_box_home", "touches_in_opp_box_away"],
    wonTacklePercent: ["won_tackle_percent_home", "won_tackle_percent_away"],
    yellowCards: ["yellow_cards_home", "yellow_cards_away"],
  };

  (statPeriod.groups || []).forEach((group) => {
    (group.statisticsItems || []).forEach((item) => {
      const mapping = STAT_MAP[item.key];
      if (mapping) {
        const [homeKey, awayKey] = mapping;
        const isPercent = PERCENTAGE_KEYS.has(item.key);
        payload[homeKey] = isPercent
          ? parseFloat(item.homeValue) || 0
          : parseInt(item.homeValue) || 0;
        payload[awayKey] = isPercent
          ? parseFloat(item.awayValue) || 0
          : parseInt(item.awayValue) || 0;
      }
      if (item.key === "cornerKicks") {
        payload.final_corners_home = parseInt(item.homeValue) || 0;
        payload.final_corners_away = parseInt(item.awayValue) || 0;
      }
      if (item.key === "yellowCards") {
        payload.final_yellow_cards_home = parseInt(item.homeValue) || 0;
        payload.final_yellow_cards_away = parseInt(item.awayValue) || 0;
      }
      if (item.key === "totalShotsOnGoal" || item.key === "totalShots") {
        payload.final_shots_home = parseInt(item.homeValue) || 0;
        payload.final_shots_away = parseInt(item.awayValue) || 0;
      }
      if (item.key === "shotsOnGoal") {
        payload.final_shots_on_target_home = parseInt(item.homeValue) || 0;
        payload.final_shots_on_target_away = parseInt(item.awayValue) || 0;
      }
      if (item.key === "fouls") {
        payload.final_fouls_home = parseInt(item.homeValue) || 0;
        payload.final_fouls_away = parseInt(item.awayValue) || 0;
      }
      if (item.key === "offsides") {
        payload.final_offsides_home = parseInt(item.homeValue) || 0;
        payload.final_offsides_away = parseInt(item.awayValue) || 0;
      }
    });
  });
}

// ═══════════════════════════════════════════════════════════════
// EXTRACCIÓN HISTÓRICA DE COMPETICIÓN
// ═══════════════════════════════════════════════════════════════

/** Pequeño delay para evitar bloqueo de IP */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sincroniza la tabla `competitions` de Sherlock con SofaScore (reemplaza depender de competitions.json).
 * Por cada competición: /unique-tournament/{id} (tier, país, colores, popularidad) y
 * /unique-tournament/{id}/seasons (la primera es la temporada vigente).
 * data = { baseUrl, competitions: [{ id, name, active? }] }; `name` local se envía como alias.
 * Solo sincroniza las competiciones indicadas (catálogo de la BD + competitions.json); no descubre otras.
 */
async function handleSyncCompetitions(data) {
  const { baseUrl, competitions = [] } = data;
  if (!baseUrl) throw new Error("Endpoint de Sherlock no configurado");
  if (!competitions.length) {
    throw new Error("Sin competiciones para sincronizar");
  }

  const out = [];
  for (const comp of competitions) {
    try {
      const t = await fetchSofaScore(`/api/v1/unique-tournament/${comp.id}`);
      const ut = t?.uniqueTournament;
      if (!ut) continue;
      const s = await fetchSofaScore(`/api/v1/unique-tournament/${comp.id}/seasons`);
      const cur = s?.seasons?.[0]; // la primera es la temporada vigente
      // meta (nº de equipos, rondas, fases, ascensos...) es opcional: no todos los torneos la tienen
      const meta = (
        await fetchSofaScore(`/api/v1/unique-tournament/${comp.id}/meta`).catch(() => null)
      )?.meta;
      out.push({
        id: ut.id ?? comp.id,
        name: ut.name,
        alias: comp.name,
        slug: ut.slug,
        tier: ut.tier,
        userCount: ut.userCount,
        category: ut.category?.name,
        country: ut.category?.country?.name,
        countryCode: ut.category?.country?.alpha2 || ut.category?.alpha2,
        primaryColor: ut.primaryColorHex,
        secondaryColor: ut.secondaryColorHex,
        logoId: ut.logo?.id,
        grade: meta?.grade,
        teamsCount: meta?.teamsCount,
        roundsCount: meta?.roundsCount,
        gamesCount: meta?.gamesCount,
        tablesCount: meta?.tablesCount,
        relegatingTeamsCount: meta?.relegatingTeamsCount,
        frequency: meta?.frequency,
        otherNames: meta?.otherNames,
        active: comp.active !== false,
        season: cur
          ? { id: cur.id, name: cur.name, year: normalizeSeasonYear(cur.year) }
          : undefined,
      });
    } catch (e) {
      console.warn(`[SyncCompetitions] ${comp.name} (${comp.id}):`, e.message);
    }
    await delay(400);
  }

  if (!out.length) throw new Error("SofaScore no devolvió ninguna competición");

  const res = await fetch(`${baseUrl}/api/v1/competitions/sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ competitions: out }),
  });
  if (!res.ok) throw new Error(`Sherlock respondió ${res.status} al sincronizar`);
  return { success: true, ...(await res.json()) };
}

/** Envía progreso al popup (fire-and-forget) */
function sendProgress(progressData) {
  chrome.runtime
    .sendMessage({ action: "historicalProgress", data: progressData })
    .catch(() => {});
}


/** Normaliza texto: minúsculas, sin tildes (NFD), trim, espacios múltiples a uno */
function normalizeText(str) {
  if (!str) return "";
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * 1) Extrae información plana del evento según SofaScore.
 * Si falta startTimestamp, loguea warning con event.id y no descarta el partido.
 */
function extractEventInfo(event) {
  if (!event) return {};

  let matchDate = null;
  if (event.startTimestamp) {
    try {
      matchDate = new Date(event.startTimestamp * 1000).toISOString();
    } catch (e) {
      console.warn(`[Watson] Error calculando matchDate para evento ${event.id}:`, e);
    }
  } else {
    console.warn(`[Watson] Warning: Falta startTimestamp en evento ${event.id || event.customId}`);
  }

  return {
    eventId: event.id,
    customId: event.customId,
    slug: event.slug,
    startTimestamp: event.startTimestamp,
    matchDate,
    homeId: event.homeTeam?.id ?? null,
    awayId: event.awayTeam?.id ?? null,
    homeShort: event.homeTeam?.shortName || event.homeTeam?.name || "",
    awayShort: event.awayTeam?.shortName || event.awayTeam?.name || "",
    tournamentId: event.tournament?.uniqueTournament?.id,
    tournamentName: event.tournament?.uniqueTournament?.name,
    seasonId: event.season?.id,
    seasonYear: event.season?.year,
    round: event.roundInfo?.round,
    status: event.status?.type,
  };
}

/**
 * 2) Clave de comparación buildMatchKey(info)
 * Concatenar fecha YYYY-MM-DD + local + visitante con lógica común normalizada.
 */
function buildMatchKey(info) {
  const dateStr = info.matchDate
    ? info.matchDate.slice(0, 10)
    : (info.startTimestamp ? new Date(info.startTimestamp * 1000).toISOString().slice(0, 10) : "");
  const home = normalizeText(info.homeShort || "");
  const away = normalizeText(info.awayShort || "");
  return `${dateStr}|${home}|${away}`;
}

/** "Liga DIMAYOR, Apertura" / "Liga MX, Clausura" -> "Apertura" / "Clausura"; si no aplica, undefined. */
function stageOfEvent(event) {
  for (const n of [event?.tournament?.name, event?.tournament?.uniqueTournament?.name]) {
    const m = String(n || "").match(/,\s*(Apertura|Clausura)\s*$/i);
    if (m) return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  }
  return undefined;
}

function normalizeSeasonYear(year) {
  const s = String(year ?? "").trim();
  const m = s.match(/^(\d{2}|\d{4})\s*[/-]\s*(\d{2}|\d{4})$/);
  if (!m) return s; // "2025" u otros formatos quedan igual
  const full = (v) => (v.length === 2 ? `20${v}` : v);
  return `${full(m[1])}/${full(m[2])}`;
}

async function handleExtractHistoricalData(data) {
  const { tournamentId, tournamentName, targetSeasonId, baseUrl } = data;

  if (!baseUrl) throw new Error("Endpoint de Sherlock no configurado");
  if (!tournamentId) throw new Error("ID de competición no encontrado");

  const masterKey = `tournament_${tournamentId}_events`;
  const completedKey = `tournament_${tournamentId}_completed_seasons`;

  const storedState = await chrome.storage.local.get([masterKey, completedKey]);
  const completedSeasons = new Set(storedState[completedKey] || []);
  const allEvents = storedState[masterKey] || [];

  const completedCount = completedSeasons.size;

  sendProgress({ phase: "seasons", message: "Obteniendo temporadas..." });
  const seasonsData = await fetchSofaScore(
    `/api/v1/unique-tournament/${tournamentId}/seasons`,
  );
  if (!seasonsData || !seasonsData.seasons)
    throw new Error("No se pudieron obtener las temporadas");

  // Las temporadas vienen de más reciente (índice 0) a más antigua.
  let seasons = seasonsData.seasons;
  if (targetSeasonId && targetSeasonId !== "all") {
    seasons = seasons.filter((s) => String(s.id) === String(targetSeasonId));
    if (seasons.length === 0) {
      throw new Error(
        `Temporada especificada (ID: ${targetSeasonId}) no encontrada`,
      );
    }
  }

  // "26/27" -> "2026/2027" (formato guardado en toda la DB)
  seasons = seasons.map((s) => ({ ...s, year: normalizeSeasonYear(s.year) }));

  const currentSeasonId =
    seasonsData.seasons.length > 0 ? String(seasonsData.seasons[0].id) : null;
  const pendingCount = seasons.filter(
    (s) => !completedSeasons.has(String(s.id)),
  ).length;

  sendProgress({
    phase: "seasons",
    message: `${seasons.length} temporada(s) a procesar — ${pendingCount} pendientes`,
    totalSeasons: seasons.length,
    completedSeasons: completedCount,
  });

  let totalProcessed = 0;
  let totalSaved = 0;
  let totalErrors = 0;

  for (let si = 0; si < seasons.length; si++) {
    if (_historicalCancelled) {
      sendProgress({
        phase: "cancelled",
        message: "Extracción cancelada — el progreso está guardado",
      });
      return {
        success: false,
        cancelled: true,
        totalProcessed,
        totalSaved,
        totalErrors,
      };
    }

    const season = seasons[si];
    const seasonKey = String(season.id);

    const isSingleSeasonMode = Boolean(
      targetSeasonId && targetSeasonId !== "all",
    );

    if (!isSingleSeasonMode && completedSeasons.has(seasonKey)) {
      sendProgress({
        phase: "season_skipped",
        seasonIndex: si,
        totalSeasons: seasons.length,
        seasonYear: season.year,
        message: `⏭ T.${season.year} ya completada — saltando`,
      });
      continue;
    }

    sendProgress({
      phase: "season_start",
      seasonIndex: si,
      totalSeasons: seasons.length,
      seasonYear: season.year,
      seasonId: season.id,
      message: `Temporada ${season.year} (${si + 1}/${seasons.length})`,
    });

    // 1) Cargar listado de páginas con todos los partidos de la temporada
    let page = 0;
    let hasNextPage = true;
    const rawSeasonEvents = [];
    let listingComplete = true;

    while (hasNextPage) {
      if (_historicalCancelled) break;

      try {
        const eventsData = await fetchSofaScore(
          `/api/v1/unique-tournament/${tournamentId}/season/${season.id}/events/last/${page}`,
        );
        const events = eventsData.events || [];
        hasNextPage = eventsData.hasNextPage === true;
        rawSeasonEvents.push(...events);

        sendProgress({
          phase: "fetching_events",
          seasonYear: season.year,
          seasonIndex: si,
          totalSeasons: seasons.length,
          page,
          eventsInPage: events.length,
          totalSeasonEvents: rawSeasonEvents.length,
          message: `T.${season.year} — pág ${page}: ${events.length} partidos obtenidos (${rawSeasonEvents.length} acumulados)`,
        });

        page++;
        await delay(1500);
      } catch (e) {
        console.warn(`Error en pág ${page} de temp ${season.year}:`, e.message);
        listingComplete = false;
        hasNextPage = false;
      }
    }

    // SofaScore repite eventos entre páginas de /events/last: dedup por id
    const seenIds = new Set();
    const uniqueSeasonEvents = rawSeasonEvents.filter((e) => {
      if (seenIds.has(e.id)) return false;
      seenIds.add(e.id);
      return true;
    });

    // Mapear con extractEventInfo y filtrar terminados para detalle
    const mappedSeasonEvents = uniqueSeasonEvents.map((e) => ({
      raw: e,
      info: extractEventInfo(e),
    }));

    // Guardar datos de equipos (nombre largo, slug, código, colores...) de TODOS los eventos
    try {
      const teamsById = new Map();
      for (const e of uniqueSeasonEvents) {
        for (const t of [e.homeTeam, e.awayTeam]) {
          if (t && t.id != null && !teamsById.has(t.id)) {
            teamsById.set(t.id, {
              id: t.id,
              name: t.name,
              shortName: t.shortName,
              slug: t.slug,
              nameCode: t.nameCode,
              gender: t.gender,
              country: { name: t.country?.name },
              teamColors: t.teamColors,
            });
          }
        }
      }
      if (teamsById.size > 0) {
        const tr = await fetch(`${baseUrl}/api/v1/teams/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teams: [...teamsById.values()] }),
        });
        const tj = tr.ok ? await tr.json().catch(() => ({})) : {};
        sendProgress({
          phase: "incremental_check",
          seasonYear: season.year,
          message: `T.${season.year} — equipos: ${tj.updated ?? "?"}/${teamsById.size} actualizados con nombre largo y datos`,
        });
      }
    } catch (teamErr) {
      console.warn("[Watson-Histórico] No se pudieron guardar equipos:", teamErr.message);
    }

    const finishedEvents = mappedSeasonEvents.filter(
      (item) => item.info.status === "finished",
    );

    if (finishedEvents.length === 0 && !_historicalCancelled) {
      const isCurrentSeason = String(season.id) === currentSeasonId;

      if (isCurrentSeason || isSingleSeasonMode) {
        sendProgress({
          phase: "season_skipped",
          seasonIndex: si,
          totalSeasons: seasons.length,
          seasonYear: season.year,
          message: `⏭ T.${season.year} sin partidos finalizados encontrados`,
        });
        continue;
      }

      // Para temporadas pasadas en modo automático: sin datos = llegamos al límite del historial.
      const lastSavedSeason = si > 0 ? seasons[si - 1].year : null;
      const msg = lastSavedSeason
        ? `⛔ T.${season.year} sin datos — proceso detenido. Última temporada guardada: T.${lastSavedSeason}`
        : `⛔ T.${season.year} sin datos y es la primera temporada — no se guardó nada`;

      sendProgress({
        phase: "no_data_stop",
        seasonYear: season.year,
        lastSavedSeasonYear: lastSavedSeason,
        totalSaved,
        totalErrors,
        message: msg,
      });

      break;
    }

    const enrichedSeasonEvents = finishedEvents.map((item) => ({
      ...item.raw,
      _eventInfo: item.info,
      _seasonYear: season.year,
      _seasonId: season.id,
    }));

    // 3) Comparación con la DB antes de pedir detalles
    let eventsToProcess = enrichedSeasonEvents;
    const isForce = Boolean(data.force);

    if (!isForce) {
      try {
        const histUrl = new URL(`${baseUrl}/api/v1/history/matches`);
        // Mismo nombre normalizado con el que se guarda (buildHistoricalPayload)
        histUrl.searchParams.set("competition", (tournamentName || "").split(",")[0].trim());
        histUrl.searchParams.set("season", String(season.year));
        const histRes = await fetch(histUrl.toString());

        if (histRes.ok) {
          const histData = await histRes.json();
          const dbMatches = histData.matches || [];

          // Lista virtual "local-visitante" (multiconjunto: un cruce puede repetirse en copas/playoffs)
          const pairKey = (h, a) => `${normalizeText(h || "")}-${normalizeText(a || "")}`;
          const takeFrom = (counts, key) => {
            const n = counts.get(key) || 0;
            if (n <= 0) return false;
            counts.set(key, n - 1);
            return true;
          };
          // Clave por external_id de equipo (SofaScore); si falta el id, cae a nombre
          const nameToExt = new Map();
          mappedSeasonEvents.forEach((x) => {
            for (const t of [x.raw.homeTeam, x.raw.awayTeam]) {
              if (t?.id == null) continue;
              [t.name, t.shortName].forEach((n) => n && nameToExt.set(normalizeText(n), t.id));
            }
          });
          const idKey = (hid, aid, h, a) =>
            hid != null && aid != null ? `#${hid}-${aid}` : pairKey(h, a);
          const sofaKey = (i) => idKey(i.homeId, i.awayId, i.homeShort, i.awayShort);
          const dbKey = (m) =>
            idKey(
              m.home_ext ?? nameToExt.get(normalizeText(m.home || "")),
              m.away_ext ?? nameToExt.get(normalizeText(m.away || "")),
              m.home,
              m.away,
            );
          const countKeys = (keys) => {
            const m = new Map();
            keys.forEach((k) => m.set(k, (m.get(k) || 0) + 1));
            return m;
          };

          // Solo filas de esta temporada: por season_id; si falta, por season_year;
          // si tampoco, por fecha dentro de la ventana de la temporada en SofaScore.
          const starts = mappedSeasonEvents
            .map((x) => x.info.startTimestamp * 1000)
            .filter(Boolean);
          const winMin = Math.min(...starts) - 86400000;
          const winMax = Math.max(...starts) + 86400000;
          const seasonDb = dbMatches.filter((m) => {
            if (m.season_id) return String(m.season_id) === seasonKey;
            if (m.season_year) return normalizeSeasonYear(m.season_year) === season.year;
            const t = Date.parse(`${m.match_date}T12:00:00Z`);
            return t >= winMin && t <= winMax;
          });
          // 1) Emparejar por event_id exacto; 2) lo restante por clave local-visitante
          const sofaIds = new Set(mappedSeasonEvents.map((x) => String(x.info.eventId)));
          const dbIds = new Set(seasonDb.map((m) => m.event_id).filter(Boolean));
          const dbLeft = seasonDb.filter((m) => !(m.event_id && sofaIds.has(m.event_id)));
          const sofaLeft = mappedSeasonEvents.filter((x) => !dbIds.has(String(x.info.eventId)));
          const virtualCounts = countKeys(
            sofaLeft.map((x) => sofaKey(x.info)),
          );
          // Para faltantes, una fila de DB sin resultado cuenta como ausente (se reprocesa)
          const withResult = seasonDb.filter((m) => m.has_result);
          const dbIdsRes = new Set(withResult.map((m) => m.event_id).filter(Boolean));
          const dbCounts = countKeys(
            withResult
              .filter((m) => !(m.event_id && sofaIds.has(m.event_id)))
              .map((m) => dbKey(m)),
          );

          // Backfill: filas viejas sin event_id/season_id emparejadas 1 a 1 por local-visitante
          try {
            const sofaByKey = new Map();
            mappedSeasonEvents.forEach((x) => {
              const k = sofaKey(x.info);
              sofaByKey.set(k, [...(sofaByKey.get(k) || []), x.info]);
            });
            const dbByKey = new Map();
            seasonDb
              .filter((m) => !m.event_id || !m.season_id || !m.season_year)
              .forEach((m) => {
                const k = dbKey(m);
                dbByKey.set(k, [...(dbByKey.get(k) || []), m]);
              });
            const allByKey = countKeys(seasonDb.map((m) => dbKey(m)));
            const backfill = [];
            dbByKey.forEach((rows, k) => {
              const evs = sofaByKey.get(k) || [];
              if (rows.length === 1 && evs.length === 1 && allByKey.get(k) === 1) {
                backfill.push({
                  id: rows[0].id,
                  event_id: String(evs[0].eventId),
                  season_id: String(season.id),
                  season_year: season.year,
                });
              }
            });
            if (backfill.length > 0) {
              await fetch(`${baseUrl}/api/v1/history/backfill-season`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(backfill),
              });
              console.log(`[Watson-Histórico] T.${season.year}: backfill de ${backfill.length} filas antiguas`);
            }
          } catch (bfErr) {
            console.warn("[Watson-Histórico] Backfill falló:", bfErr.message);
          }

          const totalInListing = enrichedSeasonEvents.length;
          const totalInDb = seasonDb.length;

          // /history/matches ya excluye filas sin resultado que no terminaron (< 4 h desde el inicio),
          // así que las filas sin resultado que llegan aquí son partidos terminados sin resultado.
          const noRes = seasonDb.filter((m) => !m.has_result);

          // Faltantes: terminados de SofaScore sin pareja con resultado en DB
          eventsToProcess = enrichedSeasonEvents.filter((e) => {
            const i = e._eventInfo;
            const key = sofaKey(i);
            return !dbIdsRes.has(String(i.eventId)) && !takeFrom(dbCounts, key);
          });

          // Sobrantes: filas DB (con season_id propio) sin pareja en la lista virtual
          // Protección: si algún evento de SofaScore empieza a la misma hora (±5 min) y comparte
          // al menos un equipo (nombres distintos entre DB y SofaScore), no es sobrante.
          const fuzzy = (a, b) => {
            const x = normalizeText(a || "");
            const y = normalizeText(b || "");
            return Boolean(x && y && (x === y || x.includes(y) || y.includes(x)));
          };
          const sameKickoffInSofa = (m) =>
            Boolean(m.start_timestamp) &&
            mappedSeasonEvents.some(
              (x) =>
                Math.abs((x.info.startTimestamp || 0) - m.start_timestamp) <= 300 &&
                (fuzzy(m.home, x.info.homeShort) || fuzzy(m.away, x.info.awayShort)),
            );
          const extraRows = dbLeft.filter(
            (m) =>
              !takeFrom(virtualCounts, dbKey(m)) &&
              m.season_id &&
              m.id &&
              !sameKickoffInSofa(m),
          );

          const missingCount = eventsToProcess.length;
          const missingKeys = eventsToProcess.map((e) =>
            pairKey(e._eventInfo.homeShort, e._eventInfo.awayShort), // legible (el diff usa ids)
          );
          const missingEventIds = eventsToProcess.map((e) => e._eventInfo.eventId).filter(Boolean);

          // Reporte de auditoría estructurado
          const auditReport = {
            season_id: season.id,
            competition: tournamentName || "",
            total_sofascore: totalInListing,
            total_sofascore_all: mappedSeasonEvents.length,
            total_db: totalInDb,
            db_with_result: withResult.length,
            db_without_result: noRes.length,
            missing_in_db: missingEventIds.length > 0 ? missingEventIds : missingKeys,
            extra_in_db: extraRows.map((m) => m.event_id || `${m.home}-${m.away}`),
          };
          console.log("[Watson-Histórico Audit Report]", JSON.stringify(auditReport));

          // Despachar reporte a Sherlock
          try {
            const cleanBase = baseUrl.split("/api/v1")[0];
            await fetch(`${cleanBase}/api/v1/audit/season`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(auditReport),
            });
          } catch (auditErr) {
            console.warn("[Watson-Histórico] No se pudo guardar reporte de auditoría:", auditErr.message);
          }

          console.log(
            `[Watson-Histórico] T.${season.year} => Total en listado: ${totalInListing}, Total en DB: ${totalInDb}, Faltantes: ${missingCount}`,
            missingKeys,
          );

          sendProgress({
            phase: "incremental_check",
            seasonYear: season.year,
            message: `T.${season.year} — Listado: ${totalInListing} | DB: ${totalInDb} | Faltantes: ${missingCount}`,
            totalInListing,
            totalInDb,
            missing: missingCount,
            missingKeys,
          });

          // Sobrantes: NO se borran; se reportan para verificación manual
          if (extraRows.length > 0) {
            const extraLabels = extraRows.map((m) => {
              const d = m.start_timestamp
                ? new Date(m.start_timestamp * 1000).toISOString().slice(0, 10)
                : "s/f";
              return `${m.home} vs ${m.away} (${d}, id ${m.id}${m.event_id ? `, ev ${m.event_id}` : ""})`;
            });
            console.warn(
              `[Watson-Histórico] T.${season.year}: ${extraRows.length} en DB y no en SofaScore${listingComplete ? "" : " (listado incompleto, puede ser falso)"}`,
              extraLabels,
            );
            sendProgress({
              phase: "incremental_check",
              seasonYear: season.year,
              message: `T.${season.year} — ${extraRows.length} en DB pero no en SofaScore (revisar a mano)${listingComplete ? "" : " [listado incompleto]"}:\n${extraLabels.join("\n")}`,
              extraInDb: extraLabels,
            });
          }

          if (missingCount === 0) {
            sendProgress({
              phase: "season_skipped",
              seasonIndex: si,
              totalSeasons: seasons.length,
              seasonYear: season.year,
              message: `⏭ T.${season.year} ya completa en DB — 0 faltantes`,
            });
            continue;
          }
        } else {
          throw new Error(`history/matches HTTP ${histRes.status}`);
        }
      } catch (e) {
        // Sin diff fiable no se procesa nada (antes reextraía toda la temporada)
        console.warn(`[Histórico] No se pudo consultar DB para diff incremental T.${season.year}:`, e.message);
        sendProgress({
          phase: "season_skipped",
          seasonIndex: si,
          totalSeasons: seasons.length,
          seasonYear: season.year,
          message: `⚠ T.${season.year} omitida: no se pudo consultar la DB (${e.message}). Usa --force para extraer todo`,
        });
        continue;
      }
    } else {
      console.log(`[Watson-Histórico] Modo force activo: reextrayendo todos los ${enrichedSeasonEvents.length} eventos`);
      sendProgress({
        phase: "incremental_check",
        seasonYear: season.year,
        message: `T.${season.year} — Modo --force: procesando todos los ${enrichedSeasonEvents.length} eventos`,
      });
    }

    let seasonSaved = 0;
    let seasonErrors = 0;

    for (let ei = 0; ei < eventsToProcess.length; ei++) {
      if (_historicalCancelled) break;

      const event = eventsToProcess[ei];
      totalProcessed++;

      sendProgress({
        phase: "processing_event",
        seasonYear: season.year,
        seasonIndex: si,
        totalSeasons: seasons.length,
        eventIndex: ei,
        totalSeasonEvents: eventsToProcess.length,
        eventId: event.id,
        homeTeam: event.homeTeam?.shortName || event.homeTeam?.name,
        awayTeam: event.awayTeam?.shortName || event.awayTeam?.name,
        totalProcessed,
        totalSaved,
        message: `${event.homeTeam?.shortName || event.homeTeam?.name} vs ${
          event.awayTeam?.shortName || event.awayTeam?.name
        }`,
      });

      try {
        let statisticsData = null;
        try {
          statisticsData = await fetchSofaScore(
            `/api/v1/event/${event.id}/statistics`,
          );
        } catch (e) {
          /* sin stats */
        }
        await delay(300);

        const payload = buildHistoricalPayload(
          event,
          statisticsData,
          null,
          tournamentName,
          tournamentId,
        );

        const res = await fetch(`${baseUrl}/api/v1/result`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        // El backend responde 200 aunque no cree nada (duplicado, ignorado, error): mirar el cuerpo
        const body = res.ok ? await res.json().catch(() => ({})) : {};
        if (res.ok && body.created_new) {
          totalSaved++;
          seasonSaved++;
        } else if (res.ok && body.status === "ok") {
          // Ya existía (duplicado o actualizado): no es un guardado nuevo
          console.warn(
            `[Watson-Histórico] Evento ${event.id} NO creado: ${body.message}`,
          );
          sendProgress({
            phase: "incremental_check",
            seasonYear: season.year,
            message: `⚠ ${event.homeTeam?.shortName || event.homeTeam?.name} vs ${event.awayTeam?.shortName || event.awayTeam?.name} (ev ${event.id}) no se creó: ${body.message}`,
          });
        } else {
          if (res.ok) {
            console.warn(`Evento ${event.id} rechazado: ${body.message || body.status}`);
          }
          totalErrors++;
          seasonErrors++;
          console.warn(`Error guardando evento ${event.id}: ${res.status}`);
        }
      } catch (e) {
        totalErrors++;
        seasonErrors++;
        console.warn(`Error procesando evento ${event.id}:`, e.message);
      }

      await delay(1000);
    }

    const seasonWasCancelled =
      _historicalCancelled &&
      seasonErrors === 0 &&
      enrichedSeasonEvents.length > 0;

    if (!_historicalCancelled || seasonWasCancelled === false) {
      // Agregamos la temporada actual a la lista de "Completadas"
      completedSeasons.add(seasonKey);

      // SOLO guardamos la lista de IDs de temporadas completadas y la fecha.
      // Ya no guardamos el JSON de los partidos porque eso lo maneja FastAPI.
      await chrome.storage.local.set({
        [completedKey]: Array.from(completedSeasons),
        [`tournament_${tournamentId}_lastSync`]: Date.now(),
      });

      sendProgress({
        phase: "season_saved",
        seasonYear: season.year,
        seasonIndex: si,
        totalSeasons: seasons.length,
        seasonSaved,
        seasonErrors,
        totalSaved,
        totalErrors,
        message: `✅ T.${season.year} guardada: ${seasonSaved} OK, ${seasonErrors} errores`,
      });
    }

    if (!_historicalCancelled && si < seasons.length - 1) {
      await delay(3000);
    }
  }

  const lastCompletedSeason = seasons
    .filter((s) => completedSeasons.has(String(s.id)))
    .at(-1);

  sendProgress({
    phase: "done",
    message: `Completado: ${totalSaved} guardados, ${totalErrors} errores${
      lastCompletedSeason ? ` — hasta T.${lastCompletedSeason.year}` : ""
    }`,
    totalProcessed,
    totalSaved,
    totalErrors,
    lastSavedSeasonYear: lastCompletedSeason?.year ?? null,
  });

  return { success: true, totalProcessed, totalSaved, totalErrors };
}

/** Construye el payload histórico con todos los campos del planning */
function buildHistoricalPayload(
  event,
  statisticsData,
  incidentsData,
  tournamentName,
  tournamentId,
) {
  // Normalizar nombre: tomar sólo la parte antes de la primera coma (sin torneo Apertura/Clausura)
  // p.ej. "LigaPro Serie A, Playoffs" → "LigaPro Serie A"; "Liga MX, Apertura" → "Liga MX"
  const normalizedName =
    (
      event.tournament?.uniqueTournament?.name ||
      tournamentName ||
      event.tournament?.name ||
      ""
    )
      .split(",")[0]
      .trim() || null;

  const payload = {
    sport: "football",
    home_team: event.homeTeam?.shortName || event.homeTeam?.name || "",
    away_team: event.awayTeam?.shortName || event.awayTeam?.name || "",
    event_id: event.id,
    round: event.roundInfo?.round || null,
    start_timestamp: event.startTimestamp || null,
    season_year: event._seasonYear || null,
    season_id: event._seasonId || null,
    tournament_id: event.tournament?.id || null,
    // unique-tournament id (= external_id de la liga en la DB); si el evento no lo trae, el de la competición extraída
    unique_tournament_id: event.tournament?.uniqueTournament?.id || tournamentId || null,
    tournament_name: normalizedName,
    competition: normalizedName,
    stage: stageOfEvent(event),
    final_score_home: event.homeScore?.normaltime ?? 0,
    final_score_away: event.awayScore?.normaltime ?? 0,
  };

  if (statisticsData && statisticsData.statistics) {
    const statPeriod = getStatsPeriod(statisticsData);
    if (statPeriod) {
      applyStatsToPayload(statPeriod, payload);
    }
  }

  if (incidentsData && incidentsData.incidents) {
    let rcHome = 0,
      rcAway = 0;
    incidentsData.incidents.forEach((inc) => {
      if (inc.incidentType === "card" && inc.incidentClass === "red") {
        if (inc.isHome) rcHome++;
        else rcAway++;
      }
    });
    payload.red_cards_home = rcHome;
    payload.red_cards_away = rcAway;
    payload.final_red_cards_home = rcHome;
    payload.final_red_cards_away = rcAway;
  }

  return payload;
}

// ═══════════════════════════════════════════════════════════════
// AUTO-DETECT EN CAMBIO DE PESTAÑA
// ═══════════════════════════════════════════════════════════════
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url && changeInfo.url.includes("sofascore.com")) {
    const eventId = extractEventIdFromUrl(changeInfo.url);
    if (eventId) {
      const autoSend = (await chrome.storage.sync.get(["autoSend"])).autoSend;
      if (autoSend === "on_detect") {
        setTimeout(async () => {
          try {
            chrome.scripting.executeScript(
              {
                target: { tabId },
                func: () => ({
                  url: window.location.href,
                  title: document.title,
                }),
              },
              async (results) => {
                if (results && results[0]) {
                  // TODO: Auto-detect & send
                }
              },
            );
          } catch (e) {
            console.warn("Auto-detect error:", e);
          }
        }, 2000);
      }
    }
  }
});

function extractEventIdFromUrl(url) {
  let match = url.match(/#id:(\d+)/);
  if (match) return match[1];
  match = url.match(/\/event\/(\d+)/);
  if (match) return match[1];
  match = url.match(/[?#&]id[=:](\d+)/);
  if (match) return match[1];
  return null;
}

function safeDiv(a, b) {
  return b > 0 ? a / b : 0;
}

// ═══════════════════════════════════════════════════════════════
// ENVÍO DE PROGRESO BULK
// ═══════════════════════════════════════════════════════════════
function sendBulkProgress(data) {
  chrome.runtime.sendMessage({ action: "bulkProgress", data }).catch(() => {});
}

// ═══════════════════════════════════════════════════════════════
// PUNTO 1: EXTRACCIÓN MASIVA DE STATS DEL DÍA SIGUIENTE
// ═══════════════════════════════════════════════════════════════
/**
 * Recorre todas las competiciones activas en competitions.json (almacenado en el storage),
 * busca los partidos del día siguiente (o del mismo día con status.type == "notstarted"),
 * extrae stats + cuotas por cada partido (mismo flujo que handleExtractStats),
 * y los envía al endpoint de Sherlock. Evita duplicados usando la BD via Sherlock.
 * Al finalizar, dispara recalculate-all con corte en la fecha del partido mas
 * temprano guardado, para incorporar los nuevos partidos al motor de picks.
 * Delays: 5s entre ligas, 5s entre partidos.
 */
async function handleBulkExtractStats(data) {
  const { baseUrl, competitions } = data;

  if (!baseUrl) throw new Error("Endpoint de Sherlock no configurado");
  if (!competitions || competitions.length === 0) {
    throw new Error("No hay competiciones activas en competitions.json");
  }

  const activeComps = competitions.filter((c) => c.active && c.season);

  sendBulkProgress({
    phase: "start",
    message: `Procesando ${activeComps.length} competiciones activas...`,
    total: activeComps.length,
    done: 0,
  });

  // Calcular timestamps del día siguiente (inicio y fin en UTC)
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const tomorrowStart = new Date(tomorrow);
  tomorrowStart.setUTCHours(0, 0, 0, 0);
  const tomorrowEnd = new Date(tomorrow);
  tomorrowEnd.setUTCHours(23, 59, 59, 999);

  // También incluir partidos de hoy que aún no empezaron
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);

  let totalProcessed = 0;
  let totalSaved = 0;
  let totalErrors = 0;
  let totalSkipped = 0;
  let earliestMatchTs = null; // timestamp (ms) del partido guardado mas temprano, para el corte de recalculate-all

  for (let ci = 0; ci < activeComps.length; ci++) {
    if (_bulkCancelled) {
      sendBulkProgress({
        phase: "cancelled",
        message: "Cancelado por el usuario",
        totalProcessed,
        totalSaved,
        totalErrors,
      });
      return {
        success: false,
        cancelled: true,
        totalProcessed,
        totalSaved,
        totalErrors,
      };
    }

    const comp = activeComps[ci];
    sendBulkProgress({
      phase: "league_start",
      message: `[${ci + 1}/${activeComps.length}] ${comp.name}...`,
      total: activeComps.length,
      done: ci,
      leagueName: comp.name,
    });

    try {
      // Obtener los próximos partidos de la competición (solo necesitamos page 0, son ~30)
      const eventsData = await fetchSofaScore(
        `/api/v1/unique-tournament/${comp.id}/season/${comp.season}/events/next/0`,
      );
      const events = eventsData?.events || [];

      // Filtrar: notstarted del día siguiente O notstarted de hoy que aún no empezaron
      const targetEvents = events.filter((e) => {
        if (e.status?.type !== "notstarted") return false;
        const ts = e.startTimestamp * 1000;
        // Día siguiente
        if (ts >= tomorrowStart.getTime() && ts <= tomorrowEnd.getTime())
          return true;
        // Hoy (no empezados todavía)
        if (ts >= now.getTime() && ts >= todayStart.getTime()) return true;
        return false;
      });

      if (targetEvents.length === 0) {
        sendBulkProgress({
          phase: "league_skip",
          message: `${comp.name}: Sin partidos para hoy/mañana`,
          done: ci + 1,
          total: activeComps.length,
        });
      } else {
        sendBulkProgress({
          phase: "league_found",
          message: `${comp.name}: ${targetEvents.length} partido(s) encontrado(s)`,
          done: ci + 1,
          total: activeComps.length,
        });

        for (let ei = 0; ei < targetEvents.length; ei++) {
          if (_bulkCancelled) break;

          const event = targetEvents[ei];
          const homeName =
            event.homeTeam?.shortName || event.homeTeam?.name || "";
          const awayName =
            event.awayTeam?.shortName || event.awayTeam?.name || "";

          sendBulkProgress({
            phase: "event_processing",
            message: `  → ${homeName} vs ${awayName}`,
            totalProcessed,
            totalSaved,
            totalErrors,
          });

          try {
            // Extraer stats completas (igual que handleExtractStats pero sin guardar en storage local)
            const result = await handleExtractStats({
              eventId: String(event.id),
              homeTeamId: event.homeTeam?.id,
              awayTeamId: event.awayTeam?.id,
              tournamentId: event.tournament?.id,
              uniqueTournamentId: comp.id,
              seasonId: comp.season,
              url: `https://www.sofascore.com/event/${event.id}`,
            });

            if (result?.success && result.data) {
              const statsData = result.data;

              // Esperar a que se recuperen las cuotas (están en result.data.oddsByBookmaker)
              // Luego enviar a Sherlock
              const sendResult = await handleSendToEndpoint(statsData);

              if (sendResult?.success) {
                totalSaved++;
                const eventTs = event.startTimestamp * 1000;
                if (earliestMatchTs === null || eventTs < earliestMatchTs) {
                  earliestMatchTs = eventTs;
                }
                sendBulkProgress({
                  phase: "event_saved",
                  message: `  ✅ ${homeName} vs ${awayName} guardado`,
                  totalProcessed,
                  totalSaved,
                  totalErrors,
                });
              } else {
                totalErrors++;
                sendBulkProgress({
                  phase: "event_error",
                  message: `  ❌ ${homeName} vs ${awayName}: ${sendResult?.error || "error"}`,
                  totalProcessed,
                  totalSaved,
                  totalErrors,
                });
              }
            } else {
              totalErrors++;
            }
            totalProcessed++;
          } catch (e) {
            totalErrors++;
            totalProcessed++;
            console.warn(
              `[Bulk Stats] Error en evento ${event.id}:`,
              e.message,
            );
          }

          // Espera entre partidos (5 segundos, rate limit solicitado)
          if (ei < targetEvents.length - 1) {
            await delay(5000);
          }
        }
      }
    } catch (e) {
      console.warn(`[Bulk Stats] Error en liga ${comp.name}:`, e.message);
      sendBulkProgress({
        phase: "league_error",
        message: `${comp.name}: Error — ${e.message}`,
        done: ci + 1,
        total: activeComps.length,
      });
    }

    // Espera entre ligas (5 segundos) para evitar bloqueos de IP
    if (ci < activeComps.length - 1 && !_bulkCancelled) {
      await delay(5000);
    }
  }

  // ── Paso final: recalcular todo el historial con corte en la fecha del
  // partido guardado mas temprano de esta corrida (hoy o manana). Esto asegura
  // que los partidos recien insertados entren al motor de picks/calibracion
  // sin tener que reprocesar todo el historico. ──
  let recalcResult = null;
  if (totalSaved > 0 && earliestMatchTs !== null) {
    const thresholdDate = new Date(earliestMatchTs).toISOString().slice(0, 10); // YYYY-MM-DD
    sendBulkProgress({
      phase: "recalculate_start",
      message: `🔁 Recalculando historial desde ${thresholdDate}...`,
      totalProcessed,
      totalSaved,
      totalErrors,
    });
    try {
      const recalcUrl = `${baseUrl}/api/v1/analysis/recalculate-all?threshold_date=${thresholdDate}`;
      const recalcRes = await fetch(recalcUrl, { method: "POST" });
      if (recalcRes.ok) {
        recalcResult = await recalcRes.json();
        sendBulkProgress({
          phase: "recalculate_done",
          message: `✅ Recalculo listo: ${recalcResult?.message || recalcResult?.updated + " actualizados"}`,
          totalProcessed,
          totalSaved,
          totalErrors,
        });
      } else {
        sendBulkProgress({
          phase: "recalculate_error",
          message: `❌ Error al recalcular: HTTP ${recalcRes.status}`,
          totalProcessed,
          totalSaved,
          totalErrors,
        });
      }
    } catch (e) {
      console.warn("[Bulk Stats] Error en recalculate-all:", e.message);
      sendBulkProgress({
        phase: "recalculate_error",
        message: `❌ Error al recalcular: ${e.message}`,
        totalProcessed,
        totalSaved,
        totalErrors,
      });
    }
  }

  sendBulkProgress({
    phase: "done",
    message: `✅ Completado: ${totalSaved} guardados, ${totalErrors} errores${recalcResult ? " — historial recalculado" : ""}`,
    totalProcessed,
    totalSaved,
    totalErrors,
  });

  return {
    success: true,
    totalProcessed,
    totalSaved,
    totalErrors,
    recalcResult,
  };
}

/**
 * Pipeline Batch "One-Click": Analizar Jornada Próxima
 * Consulta eventos del día/mañana, extrae estadísticas y cuotas en paralelo,
 * construye FootballCompareRequest para cada partido y despacha en un único POST a /api/v1/compare/batch.
 */
async function handleBulkAnalyzeDay(data) {
  const { baseUrl, competitions } = data;
  if (!baseUrl) throw new Error("Endpoint de Sherlock no configurado");
  if (!competitions || competitions.length === 0) {
    throw new Error("No hay competiciones activas");
  }

  const activeComps = competitions.filter((c) => c.active && c.season);
  sendBulkProgress({
    phase: "start",
    message: `Iniciando análisis batch de ${activeComps.length} ligas...`,
    total: activeComps.length,
    done: 0,
  });

  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowEnd = new Date(tomorrow);
  tomorrowEnd.setUTCHours(23, 59, 59, 999);
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);

  const batchPayloads = [];

  for (let ci = 0; ci < activeComps.length; ci++) {
    if (_bulkCancelled) break;
    const comp = activeComps[ci];
    try {
      const scheduledData = await fetchSofaScore(
        `/api/v1/unique-tournament/${comp.id}/season/${comp.season}/events/next/0`,
      );
      const events = scheduledData.events || [];
      const targetEvents = events.filter((e) => {
        const ts = e.startTimestamp * 1000;
        return ts >= todayStart.getTime() && ts <= tomorrowEnd.getTime();
      });

      for (let ei = 0; ei < targetEvents.length; ei++) {
        if (_bulkCancelled) break;
        const event = targetEvents[ei];
        try {
          const result = await handleExtractStats({
            eventId: String(event.id),
            homeTeamId: event.homeTeam?.id,
            awayTeamId: event.awayTeam?.id,
            tournamentId: event.tournament?.id,
            uniqueTournamentId: comp.id,
            seasonId: comp.season,
            url: `https://www.sofascore.com/event/${event.id}`,
          });

          if (result?.success && result.data) {
            const mapped = buildSherlockPayload(result.data);
            if (mapped) {
              batchPayloads.push(mapped);
              sendBulkProgress({
                phase: "event_saved",
                message: `  🎯 Agregado a lote: ${event.homeTeam?.name} vs ${event.awayTeam?.name}`,
              });
            }
          }
        } catch (e) {
          console.warn(`[Batch Analyze] Error en evento ${event.id}:`, e.message);
        }
        await delay(1000);
      }
    } catch (e) {
      console.warn(`[Batch Analyze] Error en liga ${comp.name}:`, e.message);
    }
  }

  if (batchPayloads.length === 0) {
    sendBulkProgress({
      phase: "done",
      message: "⚠️ No se encontraron partidos para analizar en la jornada.",
    });
    return { success: true, totalProcessed: 0, totalPicks: 0 };
  }

  sendBulkProgress({
    phase: "sending_batch",
    message: `🚀 Despachando ${batchPayloads.length} partidos al motor de Sherlock...`,
  });

  const cleanBaseUrl = baseUrl.split("/api/v1")[0];
  const resp = await fetch(`${cleanBaseUrl}/api/v1/compare/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(batchPayloads),
  });

  if (!resp.ok) {
    throw new Error(`Error en servidor batch: HTTP ${resp.status}`);
  }

  const batchResult = await resp.json();
  sendBulkProgress({
    phase: "done",
    message: `✅ Batch completado: ${batchResult.total_processed} partidos, ${batchResult.total_value_picks} picks con valor`,
  });

  return {
    success: true,
    totalProcessed: batchResult.total_processed,
    totalPicks: batchResult.total_value_picks,
    valuePicks: batchResult.value_picks,
  };
}

// ═══════════════════════════════════════════════════════════════
// PUNTO 2: EXTRACCIÓN MASIVA DE RESULTADOS DEL DÍA
// ═══════════════════════════════════════════════════════════════
/**
 * Recorre las competiciones activas (filtrando por picks pendientes si baseUrl los expone),
 * busca los partidos finalizados del día actual o anterior con el endpoint /events/last/0,
 * y llama a handleExtractResults por cada uno.
 * Delays: 5s entre ligas, 3s entre partidos.
 */
async function handleBulkExtractResults(data) {
  const { baseUrl, competitions } = data;

  if (!baseUrl) throw new Error("Endpoint de Sherlock no configurado");
  if (!competitions || competitions.length === 0) {
    throw new Error("No hay competiciones activas");
  }

  let activeComps = competitions.filter((c) => c.active && c.season);
  let pendingEventIdsSet = null;

  // Optimización Punto 2: Intentar consultar competiciones y partidos con picks pendientes desde Sherlock
  try {
    const resPending = await fetch(
      `${baseUrl}/api/v1/competitions/pending-picks`,
    );
    if (resPending.ok) {
      const pendingData = await resPending.json();
      const pendingList = pendingData.pending_competitions || [];
      const pendingIds = pendingData.pending_event_ids || [];

      if (Array.isArray(pendingIds) && pendingIds.length > 0) {
        pendingEventIdsSet = new Set(pendingIds.map((id) => String(id)));
      }

      if (Array.isArray(pendingList)) {
        const pendingSet = new Set(
          pendingList.map((s) => s.toLowerCase().trim()),
        );
        activeComps = activeComps.filter((c) =>
          pendingSet.has(c.name.toLowerCase().trim()),
        );
        console.log(
          `[Bulk Results] Optimizado: ${activeComps.length} ligas con picks pendientes para hoy/ayer.`,
        );
      }
    }
  } catch (e) {
    console.warn(
      "[Bulk Results] No se pudo obtener ligas pendientes de Sherlock, buscando en todas las activas:",
      e.message,
    );
  }

  if (activeComps.length === 0) {
    sendBulkProgress({
      phase: "complete",
      message: "Sin ligas activas con picks pendientes para hoy ni ayer.",
      total: 0,
      done: 0,
    });
    return { success: true, totalProcessed: 0, totalSaved: 0, totalErrors: 0 };
  }

  sendBulkProgress({
    phase: "start",
    message: `Buscando resultados en ${activeComps.length} competiciones...`,
    total: activeComps.length,
    done: 0,
  });

  // Calcular timestamps para hoy y ayer
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);

  let totalProcessed = 0;
  let totalSaved = 0;
  let totalErrors = 0;

  for (let ci = 0; ci < activeComps.length; ci++) {
    if (_bulkCancelled) {
      sendBulkProgress({
        phase: "cancelled",
        message: "Cancelado por el usuario",
        totalProcessed,
        totalSaved,
        totalErrors,
      });
      return {
        success: false,
        cancelled: true,
        totalProcessed,
        totalSaved,
        totalErrors,
      };
    }

    const comp = activeComps[ci];
    sendBulkProgress({
      phase: "league_start",
      message: `[${ci + 1}/${activeComps.length}] ${comp.name}...`,
      total: activeComps.length,
      done: ci,
      leagueName: comp.name,
    });

    try {
      const eventsData = await fetchSofaScore(
        `/api/v1/unique-tournament/${comp.id}/season/${comp.season}/events/last/0`,
      );
      const events = eventsData?.events || [];

      // Solo eventos finalizados de hoy/ayer que falten según pending_event_ids
      const targetEvents = events.filter((e) => {
        if (e.status?.type !== "finished") return false;
        const ts = e.startTimestamp * 1000;
        const isTodayOrYesterday =
          ts >= yesterdayStart.getTime() && ts <= now.getTime();
        if (!isTodayOrYesterday) return false;
        if (pendingEventIdsSet && pendingEventIdsSet.size > 0) {
          return pendingEventIdsSet.has(String(e.id));
        }
        return true;
      });

      if (targetEvents.length === 0) {
        sendBulkProgress({
          phase: "league_skip",
          message: `${comp.name}: Sin resultados del día`,
          done: ci + 1,
          total: activeComps.length,
        });
      } else {
        sendBulkProgress({
          phase: "league_found",
          message: `${comp.name}: ${targetEvents.length} resultado(s) encontrado(s)`,
          done: ci + 1,
          total: activeComps.length,
        });

        for (let ei = 0; ei < targetEvents.length; ei++) {
          if (_bulkCancelled) break;

          const event = targetEvents[ei];
          const homeName =
            event.homeTeam?.shortName || event.homeTeam?.name || "";
          const awayName =
            event.awayTeam?.shortName || event.awayTeam?.name || "";

          sendBulkProgress({
            phase: "event_processing",
            message: `  → ${homeName} vs ${awayName}`,
            totalProcessed,
            totalSaved,
            totalErrors,
          });

          try {
            const result = await handleExtractResults({
              eventId: String(event.id),
            });

            if (result?.success) {
              totalSaved++;
              sendBulkProgress({
                phase: "event_saved",
                message: `  ✅ ${homeName} vs ${awayName}`,
                totalProcessed,
                totalSaved,
                totalErrors,
              });
            } else {
              totalErrors++;
              sendBulkProgress({
                phase: "event_error",
                message: `  ❌ ${homeName} vs ${awayName}: ${result?.error || "error"}`,
                totalProcessed,
                totalSaved,
                totalErrors,
              });
            }
            totalProcessed++;
          } catch (e) {
            totalErrors++;
            totalProcessed++;
            console.warn(`[Bulk Results] Error evento ${event.id}:`, e.message);
          }

          // Espera entre partidos (mínimo 3 segundos)
          if (ei < targetEvents.length - 1) {
            await delay(3000);
          }
        }
      }
    } catch (e) {
      console.warn(`[Bulk Results] Error liga ${comp.name}:`, e.message);
      sendBulkProgress({
        phase: "league_error",
        message: `${comp.name}: Error — ${e.message}`,
        done: ci + 1,
        total: activeComps.length,
      });
    }

    // Espera entre ligas (5 segundos)
    if (ci < activeComps.length - 1 && !_bulkCancelled) {
      await delay(5000);
    }
  }

  sendBulkProgress({
    phase: "done",
    message: `✅ Resultados: ${totalSaved} guardados, ${totalErrors} errores`,
    totalProcessed,
    totalSaved,
    totalErrors,
  });

  return { success: true, totalProcessed, totalSaved, totalErrors };
}

// ═══════════════════════════════════════════════════════════════
// ALARMA Y RECOLECCIÓN DE CUOTAS DE CIERRE (CLV)
// ═══════════════════════════════════════════════════════════════
chrome.alarms.create("closingOddsAlarm", { periodInMinutes: 2 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "closingOddsAlarm") {
    handlePollClosingOdds().catch((err) => {
      console.warn(
        "[Watson CLV] Error en recolección de cuotas de cierre:",
        err.message,
      );
    });
  }
});

async function handlePollClosingOdds() {
  const stored = await chrome.storage.sync.get(["endpointUrl"]);
  let baseApi = stored.endpointUrl || "http://localhost:8000/api/v1/prefill";
  if (baseApi.endsWith("/prefill")) {
    baseApi = baseApi.substring(0, baseApi.length - 8);
  } else if (baseApi.endsWith("/")) {
    baseApi = baseApi.substring(0, baseApi.length - 1);
  }

  const pendingUrl = `${baseApi}/closing-odds/pending-matches`;
  const resp = await fetch(pendingUrl);
  if (!resp.ok) return { success: false, error: `HTTP ${resp.status}` };

  const data = await resp.json();
  const pendingMatches = data.pending_matches || [];
  const now = new Date();
  let processedCount = 0;

  for (const match of pendingMatches) {
    if (match.has_all_closing_odds) continue;
    if (!match.home_team || !match.away_team) continue;

    const matchTime = match.match_date ? new Date(match.match_date) : null;
    if (matchTime) {
      const diffMinutes = (matchTime - now) / 60000;
      // Recolectar si el partido empieza en los próximos 15 minutos (rango 10-5 min antes) o si recién empezó (hasta -10 mins)
      if (diffMinutes > 15 || diffMinutes < -10) {
        continue;
      }
    }

    console.log(
      `[Watson CLV] Buscando cuotas de cierre para: ${match.match_title}`,
    );
    const betanoResult = await fetchBetanoOddsForTeams(
      await withDbAliases(match.home_team),
      await withDbAliases(match.away_team),
      match.competition,
    );

    if (betanoResult && betanoResult.success && betanoResult.odds) {
      const submitUrl = `${baseApi}/closing-odds/submit`;
      const submitResp = await fetch(submitUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          analysis_id: match.id,
          match_title: match.match_title,
          odds_data: betanoResult.odds,
        }),
      });

      if (submitResp.ok) {
        const resJson = await submitResp.json();
        console.log(
          `[Watson CLV] ✅ Cuotas de cierre guardadas para ${match.match_title}:`,
          resJson.message,
        );
        processedCount++;
      }
    }
  }

  return { success: true, processedMatches: processedCount };
}
