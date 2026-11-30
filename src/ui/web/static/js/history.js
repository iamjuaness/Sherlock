// Sherlock - Historial de análisis (/history)
let visibleHistoryLimit = 50;

const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const showError = (message) => alert(message);

function toNullableNumber(id) {
  const el = document.getElementById(id);
  if (!el) return null;
  const raw = el.value;
  if (raw === "" || raw === null || raw === undefined) return null;
  const v = parseFloat(raw);
  return isNaN(v) ? null : v;
}

// ── Cargar y pintar la lista del historial ─────────────────────
async function loadHistory() {
  // Sync checkbox state
  const useGeneralCheck = document.getElementById("history-use-general-stats");
  const generalStatsDate = document.getElementById(
    "history-general-stats-date",
  );
  if (useGeneralCheck && !useGeneralCheck.dataset.initialized) {
    useGeneralCheck.dataset.initialized = "true";
    const saved = localStorage.getItem("use_general_stats_system") === "true";
    useGeneralCheck.checked = saved;
    if (generalStatsDate) {
      generalStatsDate.style.display = saved ? "inline-block" : "none";
    }
  }

  const sportSelect = document.getElementById("history-sport-filter");
  const sport = sportSelect ? sportSelect.value : "";
  const dateFrom = document.getElementById("history-date-from")?.value || "";
  const dateTo = document.getElementById("history-date-to")?.value || "";

  const list = document.getElementById("history-list");
  if (!list) return;
  list.innerHTML = "<tr><td colspan='5'>Cargando historial...</td></tr>";

  try {
    let url = `/api/v1/analysis?lite=true&`;
    if (sport) url += `sport=${sport}&`;
    if (dateFrom) url += `match_date_from=${dateFrom}&`;
    if (dateTo) url += `match_date_to=${dateTo}&`;

    const r = await fetch(url);
    const entries = await r.json();

    if (entries.length === 0) {
      list.innerHTML =
        "<tr><td colspan='5'>No hay registros previos que coincidan.</td></tr>";
      return;
    }

    // Guardamos globalmente para filtrar en UI sin recargar
    window._historyEntries = entries;
    visibleHistoryLimit = 50; // reset pagination limit
    // Build a lookup map so openResultsModal can safely retrieve titles without
    // embedding them inside onclick attributes (which breaks on special chars).
    window._historyMap = {};
    entries.forEach((e) => {
      window._historyMap[e.id] = e;
    });
    renderHistoryList(entries);
  } catch (e) {
    list.innerHTML =
      "<tr><td colspan='5'>Error al cargar el historial.</td></tr>";
  }
}

function renderHistoryList(entries) {
  const list = document.getElementById("history-list");
  if (!list) return;

  const paginated = entries.slice(0, visibleHistoryLimit);
  const rowsHtml = paginated
    .map((e) => {
      let accuracy = "—";
      if (e.accuracy_percentage != null) {
        accuracy = `${e.accuracy_percentage.toFixed(0)}%`;
        if (e.picks_hits_summary) {
          accuracy += ` <small style="opacity: 0.8; font-size: 0.8em;">(${e.picks_hits_summary})</small>`;
        }
      } else if (e.picks_hits_summary) {
        accuracy = `<small style="opacity: 0.8;">(${e.picks_hits_summary})</small>`;
      }

      const accClass =
        e.accuracy_percentage >= 70
          ? "success"
          : e.accuracy_percentage >= 40
            ? "warning"
            : "error";

      let statusDot = "";
      if (e.accuracy_percentage != null) {
        if (e.accuracy_percentage >= 70) statusDot = "🟢";
        else if (e.accuracy_percentage >= 30) statusDot = "🟡";
        else statusDot = "🔴";
      }

      // ── Calcular unidades ganadas/perdidas en este partido ──
      let matchUnits = null;
      let matchUnitsText = "";
      if (e.picks_calculados) {
        try {
          const parsed =
            typeof e.picks_calculados === "string"
              ? JSON.parse(e.picks_calculados)
              : e.picks_calculados;
          const picks = Array.isArray(parsed) ? parsed : [];
          // Si el partido está resuelto, sumamos el beneficio de cada pick
          if (e.accuracy_percentage != null && picks.length > 0) {
            let totalProfit = 0;
            let countProfit = false;
            picks.forEach((p) => {
              if (p.success !== null) {
                countProfit = true;
                if (p.success === true) {
                  totalProfit += p.odds - 1;
                } else if (p.success === false) {
                  totalProfit -= 1;
                }
              }
            });
            if (countProfit) {
              matchUnits = totalProfit;
              const sign = totalProfit >= 0 ? "+" : "";
              const color = totalProfit >= 0 ? "#22c55e" : "#ef4444";
              matchUnitsText = `<span style="color: ${color}; font-weight: bold; margin-left: 6px; font-size: 0.9em;">(${sign}${totalProfit.toFixed(2)}u)</span>`;
            }
          }
        } catch (err) {
          console.warn("Error calculating match profit:", err);
        }
      }

      // ── Determinar categorías de picks ──
      let pickCategories = [];

      // Parsear picks_calculados (string JSON de la BD)
      let picks = [];
      if (e.picks_calculados) {
        try {
          const parsed =
            typeof e.picks_calculados === "string"
              ? JSON.parse(e.picks_calculados)
              : e.picks_calculados;
          picks = Array.isArray(parsed) ? parsed : [];
        } catch {
          picks = [];
        }
      }

      if (picks.length > 0) {
        const hasProfessional = picks.some(
          (p) =>
            p.is_publishable === true ||
            (p.is_value === true &&
              p.is_underdog !== true &&
              p.is_high_confidence !== true &&
              Number(p.odds || 0) <= 3.5),
        );
        const hasUnderdog = picks.some((p) => p.is_underdog === true);

        if (hasProfessional)
          pickCategories.push({
            label: "Profesional",
            icon: "🎯",
            color: "#4CAF50",
          });
        if (hasUnderdog)
          pickCategories.push({
            label: "Underdog",
            icon: "🚀",
            color: "#FF9800",
          });
      }

      // Construir los badges de categorías
      let categoryBadges = "";
      if (pickCategories.length === 0) {
        categoryBadges = `<span title="Sin Picks" style="margin-right: 5px; opacity: 0.3; cursor: help;">⭕</span>`;
      } else {
        categoryBadges = pickCategories
          .map(
            (cat) =>
              `<span title="${cat.label}" style="margin-right: 4px; cursor: help; font-size: 0.9em;">${cat.icon}</span>`,
          )
          .join("");
      }

      let competition = "—";
      if (e.payload) {
        try {
          const p =
            typeof e.payload === "string" ? JSON.parse(e.payload) : e.payload;
          if (p.competition) competition = p.competition;
        } catch {}
      }

      return `
      <tr>
        <td>${new Date(e.match_date || e.date).toLocaleDateString()}</td>
        <td style="font-size: 0.85em; color: var(--color-text-muted, #94a3b8);">${esc(competition)}</td>
        <td style="text-align: left;">
          ${categoryBadges}
          ${esc(e.match_title)} ${statusDot} ${matchUnitsText}
        </td>
        <td><span class="badge badge--${accClass}">${accuracy}</span></td>
        <td>
          <div style="display: flex; gap: 0.4rem; justify-content: center;">
            <button class="btn-preset" title="Cargar Datos" onclick="openInComparator('${e.id}')">📂</button>
            <button class="btn-preset" title="Reanalizar" onclick="openInComparator('${e.id}', true)">🔄</button>
            <button class="btn-preset" title="Registrar Resultado" onclick="openResultsModal('${e.id}')">🏆</button>
            <button class="btn-preset" style="color: var(--red);" title="Eliminar" onclick="deleteHistoryEntry('${e.id}')">🗑️</button>
          </div>
        </td>
      </tr>
    `;
    })
    .join("");

  list.innerHTML = rowsHtml;

  // Add load-more button if there are remaining matches
  if (entries.length > visibleHistoryLimit) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 5;
    td.style.textAlign = "center";
    td.style.padding = "1rem";

    const btn = document.createElement("button");
    btn.style.cssText =
      "background: rgba(99,102,241,0.15); border: 1px solid var(--accent); color: var(--accent-light); padding: 0.5rem 2rem; border-radius: 6px; font-weight: 600; cursor: pointer; transition: all 0.2s;";
    btn.textContent = `⚡ Cargar más partidos (mostrando ${visibleHistoryLimit} de ${entries.length})`;
    btn.onclick = () => {
      visibleHistoryLimit += 50;
      renderHistoryList(entries);
    };

    td.appendChild(btn);
    tr.appendChild(td);
    list.appendChild(tr);
  }
}

function filterHistoryUI() {
  const query = document.getElementById("history-search").value.toLowerCase();
  if (!window._historyEntries) return;

  const filtered = window._historyEntries.filter(
    (e) =>
      e.match_title.toLowerCase().includes(query) ||
      (e.payload?.competition || "").toLowerCase().includes(query),
  );
  visibleHistoryLimit = 50; // reset pagination limit
  renderHistoryList(filtered);
}

function handleHistoryGeneralStatsChange() {
  const useGeneralCheck = document.getElementById("history-use-general-stats");
  const generalStatsDate = document.getElementById(
    "history-general-stats-date",
  );
  if (useGeneralCheck) {
    localStorage.setItem("use_general_stats_system", useGeneralCheck.checked);
    if (generalStatsDate) {
      generalStatsDate.style.display = useGeneralCheck.checked
        ? "inline-block"
        : "none";
    }
  }
}

// ── Recalcular solo accuracy/profit sin re-correr el modelo ────
async function recalculateAccuracyFast(event) {
  const btn = event?.target || document.activeElement;
  const originalText = btn?.innerHTML || "⚡";
  if (btn) {
    btn.innerHTML = "⏳ Recalculando...";
    btn.disabled = true;
  }
  try {
    const res = await fetch("/api/v1/analysis/recalculate-accuracy", {
      method: "POST",
    });
    if (!res.ok) throw new Error("Error en el servidor");
    const data = await res.json();
    alert(`✅ ${data.message}`);
    loadHistory();
  } catch (err) {
    alert("❌ Error al recalcular accuracy: " + err.message);
  } finally {
    if (btn) {
      btn.innerHTML = originalText;
      btn.disabled = false;
    }
  }
}

async function recalculateAllHistoryAccuracy() {
  if (
    !confirm(
      "¿Deseas recalcular la precisión de todos los partidos que tienen resultados registrados? Esto aplicará los nuevos criterios de filtrado a todo el historial.",
    )
  )
    return;

  const useGeneralCheck = document.getElementById("history-use-general-stats");
  const generalStatsDate = document.getElementById(
    "history-general-stats-date",
  );
  const useGeneral = useGeneralCheck ? useGeneralCheck.checked : false;
  const thresholdDate =
    generalStatsDate && generalStatsDate.value
      ? generalStatsDate.value
      : "2026-01-01";

  try {
    const btn = event.target;
    const originalText = btn.innerHTML;
    btn.innerHTML = "⏳ Recalculando...";
    btn.disabled = true;

    const response = await fetch(
      `/api/v1/analysis/recalculate-all?use_general_stats=${useGeneral}&threshold_date=${thresholdDate}`,
      {
        method: "POST",
      },
    );

    if (!response.ok) {
      throw new Error("Error en el servidor al recalcular.");
    }

    const data = await response.json();
    alert(`✅ ¡Hecho! ${data.message}`);

    // Refrescar historial
    loadHistory();


    btn.innerHTML = originalText;
    btn.disabled = false;
  } catch (error) {
    console.error("Error al recalcular todo:", error);
    alert("Hubo un error al procesar la solicitud.");
  }
}

// ── Eliminar un análisis del historial ─────────────────────────
async function deleteHistoryEntry(id) {
  if (!confirm("¿Estás seguro de que deseas eliminar este registro?")) return;

  try {
    const response = await fetch(`/api/v1/analysis/${id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error("No se pudo eliminar el registro de la BD.");
    }

    loadHistory();
  } catch (error) {
    console.error("Error al eliminar:", error);
    alert(error.message);
  }
}

function toggleResultsModal() {
  const modal = document.getElementById("results-modal");
  if (!modal) return;
  modal.style.display = modal.style.display === "flex" ? "none" : "flex";
}

async function openResultsModal(id) {
  // Retrieve title from in-memory map to avoid HTML-injection / special-char issues
  const entry = window._historyMap && window._historyMap[id];
  const matchTitle = entry ? entry.match_title : id;
  document.getElementById("results-analysis-id").value = id;
  document.getElementById("results-match-info").textContent = matchTitle;
  document.getElementById("results-form").reset();

  try {
    const resp = await fetch(`/api/v1/analysis/${id}`);
    if (resp.ok) {
      const data = await resp.json();
      // Populate fields if they exist
      document.getElementById("res-score-h").value =
        data.final_score_home ?? "";
      document.getElementById("res-score-a").value =
        data.final_score_away ?? "";
      document.getElementById("res-corners-h").value =
        data.final_corners_home ?? "";
      document.getElementById("res-corners-a").value =
        data.final_corners_away ?? "";
      document.getElementById("res-yellow-h").value =
        data.final_yellow_cards_home ?? "";
      document.getElementById("res-yellow-a").value =
        data.final_yellow_cards_away ?? "";
      document.getElementById("res-red-h").value =
        data.final_red_cards_home ?? "";
      document.getElementById("res-red-a").value =
        data.final_red_cards_away ?? "";
      document.getElementById("res-shots-h").value =
        data.final_shots_home ?? "";
      document.getElementById("res-shots-a").value =
        data.final_shots_away ?? "";
      document.getElementById("res-shots-target-h").value =
        data.final_shots_on_target_home ?? "";
      document.getElementById("res-shots-target-a").value =
        data.final_shots_on_target_away ?? "";
      document.getElementById("res-fouls-h").value =
        data.final_fouls_home ?? "";
      document.getElementById("res-fouls-a").value =
        data.final_fouls_away ?? "";
      document.getElementById("res-offsides-h").value =
        data.final_offsides_home ?? "";
      document.getElementById("res-offsides-a").value =
        data.final_offsides_away ?? "";
    }
  } catch (err) {
    console.error("Error loading results for editing:", err);
  }

  toggleResultsModal();
}

async function saveFinalResults(event) {
  event.preventDefault();
  const id = document.getElementById("results-analysis-id").value;

  const body = {
    final_score_home: toNullableNumber("res-score-h"),
    final_score_away: toNullableNumber("res-score-a"),
    final_corners_home: toNullableNumber("res-corners-h"),
    final_corners_away: toNullableNumber("res-corners-a"),
    final_yellow_cards_home: toNullableNumber("res-yellow-h"),
    final_yellow_cards_away: toNullableNumber("res-yellow-a"),
    final_red_cards_home: toNullableNumber("res-red-h"),
    final_red_cards_away: toNullableNumber("res-red-a"),
    final_shots_home: toNullableNumber("res-shots-h"),
    final_shots_away: toNullableNumber("res-shots-a"),
    final_shots_on_target_home: toNullableNumber("res-shots-target-h"),
    final_shots_on_target_away: toNullableNumber("res-shots-target-a"),
    final_fouls_home: toNullableNumber("res-fouls-h"),
    final_fouls_away: toNullableNumber("res-fouls-a"),
    final_offsides_home: toNullableNumber("res-offsides-h"),
    final_offsides_away: toNullableNumber("res-offsides-a"),
  };

  try {
    const res = await fetch(`/api/v1/analysis/${id}/results`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) throw new Error("Error al guardar resultados");

    const data = await res.json();
    const acc =
      data.accuracy_percentage != null
        ? data.accuracy_percentage.toFixed(1)
        : "0.0";
    toggleResultsModal();
    loadHistory(); // Recargar lista para ver el nuevo acierto
  } catch (e) {
    showError(e.message);
  }
}

function openInComparator(id, reanalyze = false) {
  location.href = `/compare?load_id=${encodeURIComponent(id)}${reanalyze ? "&reanalyze=1" : ""}`;
}

document.addEventListener("DOMContentLoaded", async () => {
  // /leagues sends here to record the result of one match.
  const resultId = new URLSearchParams(location.search).get("result");
  if (resultId) openResultsModal(resultId);
  loadHistory();
});
