/**
 * Sherlock data views (picks, stats, database) client script.
 * Handles dynamic UI rendering, filters state, Chart.js integrations, and server API calls.
 */

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('admin-view-root');
  if (!root) return;

  const activeTab = root.getAttribute('data-active-tab') || 'picks';
  initAdminView(activeTab);
});

// State object
const adminState = {
  activeTab: 'picks',
  filters: {
    date_range: '',
    date_from: '',
    date_to: '',
    competition: '',
    market: '',
    category: '',
    bookmaker: '',
    status: '',
    count_in_profitability: 'true',
    publication: 'published',
    filter_correlated: 'false',
    search: '',
    page: 1,
    page_size: 50,
    sort_by: 'match_date',
    sort_dir: 'desc',
    min_sample: 10,
    group_by: 'competition',
  },
};

function initAdminView(tab) {
  adminState.activeTab = tab;
  parseUrlParams();

  if (tab === 'picks') {
    renderPicksView();
  } else if (tab === 'stats') {
    renderStatsView();
  } else if (tab === 'database') {
    renderDatabaseView();
  }
}

function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  for (const [key, val] of params.entries()) {
    if (key in adminState.filters) {
      adminState.filters[key] = val;
    }
  }
}

function syncUrlParams() {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(adminState.filters)) {
    if (val !== '' && val !== null && val !== undefined) {
      params.set(key, val);
    }
  }
  const newUrl = `${window.location.pathname}?${params.toString()}`;
  window.history.replaceState({}, '', newUrl);
}

// ---------------------------------------------------------------------------
// TAB 2: Picks Explorer View
// ---------------------------------------------------------------------------

async function renderPicksView() {
  const root = document.getElementById('admin-view-root');
  root.innerHTML = `
    ${renderFiltersBarHtml(true)}
    <div id="picks-content">
      <div style="text-align: center; padding: 3rem; color: #94a3b8;">Cargando picks históricos...</div>
    </div>
  `;
  bindFiltersBarEvents(() => renderPicksView());

  try {
    const query = buildFilterQueryString();
    const resp = await fetch(`/api/v1/admin/picks?${query}`);
    if (!resp.ok) throw new Error('Error al consultar picks');
    const data = await resp.json();

    const container = document.getElementById('picks-content');

    if (data.pagination.warning) {
      container.innerHTML = `<div class="warning-banner">${data.pagination.warning}</div>`;
    } else {
      container.innerHTML = '';
    }

    container.innerHTML += `
      <div class="table-container">
        <table class="admin-table">
          <thead>
            <tr>
              <th onclick="setSort('match_date')">Fecha ⇕</th>
              <th onclick="setSort('match_title')">Partido ⇕</th>
              <th onclick="setSort('competition')">Liga ⇕</th>
              <th>Mercado</th>
              <th>Selección</th>
              <th>Estado</th>
              <th>Categoría</th>
              <th>Cuota</th>
              <th>Prob. Modelo</th>
              <th>Prob. Calibrada</th>
              <th>Edge</th>
              <th>Kelly</th>
              <th onclick="setSort('stake_units')">Stake ⇕</th>
              <th>Beneficio</th>
              <th>ROI</th>
              <th onclick="setSort('bookmaker')">Bookmaker ⇕</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${data.picks.map(p => `
              <tr style="cursor: pointer;" onclick="openPickDetail('${p.analysis_id}', '${p.id}')">
                <td>${formatDate(p.match_date)}</td>
                <td><strong>${escapeHtml(p.match_title)}</strong></td>
                <td>${escapeHtml(p.competition || '')}</td>
                <td>${escapeHtml(p.market)}</td>
                <td><span style="color:#38bdf8; font-weight:600;">${escapeHtml(p.selection)}</span></td>
                <td><span class="badge badge-${p.status}">${p.status}</span></td>
                <td><span class="badge ${!p.is_published ? 'badge-pending' : p.category === 'Underdog' ? 'badge-push' : 'badge-won'}">${escapeHtml(p.category || 'Profesional')}</span></td>
                <td>${p.odds}</td>
                <td>${(p.model_prob * 100).toFixed(1)}%</td>
                <td style="color:#a7f3d0;">${p.calibrated_prob ? (p.calibrated_prob * 100).toFixed(1) + '%' : '-'}</td>
                <td style="color:${p.edge >= 0 ? '#34d399' : '#f87171'};">+${(p.edge * 100).toFixed(1)}%</td>
                <td>${(p.kelly * 100).toFixed(1)}%</td>
                <td>${p.stake} u</td>
                <td style="font-weight:700; color:${p.profit > 0 ? '#34d399' : (p.profit < 0 ? '#f87171' : '#cbd5e1')};">
                  ${p.profit > 0 ? '+' : ''}${p.profit} u
                </td>
                <td>${p.roi !== null ? p.roi + '%' : '-'}</td>
                <td>${escapeHtml(p.bookmaker || '')}</td>
                <td onclick="event.stopPropagation();">
                  <button class="btn-admin btn-secondary" onclick="openEditOperationalModal('${p.analysis_id}')">⚙️ Editar</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ${renderPaginationHtml(data.pagination)}
    `;
  } catch (err) {
    document.getElementById('picks-content').innerHTML = `
      <div class="warning-banner">Error al consultar picks: ${err.message}</div>
    `;
  }
}

async function openPickDetail(analysisId, pickId) {
  try {
    const resp = await fetch(`/api/v1/admin/picks/${analysisId}?pick_id=${encodeURIComponent(pickId)}`);
    if (!resp.ok) throw new Error('No se pudo cargar el detalle del pick.');
    const data = await resp.json();

    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');

    titleEl.innerText = `Audit Pick: ${data.analysis.match_title}`;
    bodyEl.innerHTML = `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem;">
        <div>
          <h4 style="color:#38bdf8; margin-bottom:0.5rem;">ℹ️ Información del Pick</h4>
          <p><strong>Liga:</strong> ${data.analysis.competition}</p>
          <p><strong>Mercado:</strong> ${data.pick.market} | <strong>Selección:</strong> ${data.pick.selection}</p>
          <p><strong>Cuota Tomada:</strong> ${data.pick.odds} | <strong>Bookmaker:</strong> ${data.analysis.bookmaker}</p>
          <p><strong>Probabilidad Modelo:</strong> ${(data.pick.model_prob * 100).toFixed(1)}% | <strong>Prob. Implícita:</strong> ${(data.pick.implied_prob * 100).toFixed(1)}%</p>
          <p><strong>Edge Calculado:</strong> +${(data.pick.edge * 100).toFixed(1)}% | <strong>Kelly Recomendado:</strong> ${(data.pick.kelly * 100).toFixed(1)}%</p>
          <p><strong>Stake Aplicado:</strong> ${data.pick.stake} u | <strong>Beneficio Final:</strong> ${data.pick.profit} u</p>
        </div>
        <div>
          <h4 style="color:#818cf8; margin-bottom:0.5rem;">📊 Contexto Predictivo</h4>
          <p><strong>xG Predicho Local:</strong> ${data.predictive_context.expected_goals_home || 'N/A'}</p>
          <p><strong>xG Predicho Visitante:</strong> ${data.predictive_context.expected_goals_away || 'N/A'}</p>
          <p><strong>Rentabilidad:</strong> ${data.analysis.count_in_profitability ? 'Incluido' : 'Excluido'}</p>
          <p><strong>Marcado para Recálculo:</strong> ${data.analysis.needs_recalc ? 'Sí' : 'No'}</p>
        </div>
      </div>

      <div style="margin-top:1.5rem; background:#0f172a; padding:1rem; border-radius:0.5rem; border:1px solid #334155;">
        <h4 style="color:#f59e0b; margin-bottom:0.4rem;">🔎 Auditoría Final del Partido</h4>
        <p style="font-size:0.9rem; color:#e2e8f0; line-height:1.4;">${data.post_match_audit.audit_explanation}</p>
      </div>

      <div style="margin-top:1.5rem; display:flex; gap:1rem;">
        <button class="btn-admin" onclick="triggerMarkRecalculation('${data.analysis.id}')">🔄 Marcar para Recálculo</button>
        <button class="btn-admin btn-secondary" onclick="closeAdminModal()">Cerrar</button>
      </div>
    `;

    document.getElementById('admin-modal').classList.add('show');
  } catch (err) {
    alert(err.message);
  }
}

async function triggerMarkRecalculation(analysisId) {
  try {
    const resp = await fetch(`/api/v1/admin/picks/${analysisId}/mark-for-recalculation`, { method: 'POST' });
    if (!resp.ok) throw new Error('Falló el recálculo');
    alert('Pick marcado para recálculo exitosamente.');
    closeAdminModal();
    renderPicksView();
  } catch (err) {
    alert(err.message);
  }
}

function openEditOperationalModal(analysisId) {
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');

  titleEl.innerText = 'Editar Campos Operativos Autorizados';
  bodyEl.innerHTML = `
    <form id="edit-op-form" onsubmit="submitOperationalEdit(event, '${analysisId}')">
      <div class="filter-group" style="margin-bottom:1rem;">
        <label class="filter-label">Liga / Competición</label>
        <input type="text" id="op-comp" class="filter-input" placeholder="Nombre de competición" style="width:100%;">
      </div>
      <div class="filter-group" style="margin-bottom:1rem;">
        <label class="filter-label">Casa de Apuestas Principal</label>
        <input type="text" id="op-bookie" class="filter-input" placeholder="Nombre de bookmaker" style="width:100%;">
      </div>
      <div class="filter-group" style="margin-bottom:1rem;">
        <label class="filter-label">Stake Unidades</label>
        <input type="number" step="0.1" id="op-stake" class="filter-input" placeholder="1.0" style="width:100%;">
      </div>
      <div class="filter-group" style="margin-bottom:1rem;">
        <label class="filter-label">Incluir en Rentabilidad Global</label>
        <select id="op-profit" class="filter-select" style="width:100%;">
          <option value="true">Sí (Incluir)</option>
          <option value="false">No (Excluir)</option>
        </select>
      </div>
      <div style="display:flex; gap:1rem; margin-top:1.5rem;">
        <button type="submit" class="btn-admin">Guardar Cambios</button>
        <button type="button" class="btn-admin btn-secondary" onclick="closeAdminModal()">Cancelar</button>
      </div>
    </form>
  `;
  document.getElementById('admin-modal').classList.add('show');
}

async function submitOperationalEdit(event, analysisId) {
  event.preventDefault();
  const comp = document.getElementById('op-comp').value.trim();
  const bookie = document.getElementById('op-bookie').value.trim();
  const stakeVal = document.getElementById('op-stake').value;
  const profVal = document.getElementById('op-profit').value === 'true';

  const payload = {};
  if (comp) payload.competition = comp;
  if (bookie) payload.bookmaker = bookie;
  if (stakeVal) payload.stake_units = parseFloat(stakeVal);
  payload.count_in_profitability = profVal;

  try {
    const resp = await fetch(`/api/v1/admin/picks/${analysisId}/operational-fields`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) throw new Error('Error al actualizar campos.');
    alert('Campos operativos actualizados.');
    closeAdminModal();
    if (adminState.activeTab === 'picks') renderPicksView();
  } catch (err) {
    alert(err.message);
  }
}

// ---------------------------------------------------------------------------
// TAB 3: Advanced Stats View
// ---------------------------------------------------------------------------

async function renderStatsView() {
  const root = document.getElementById('admin-view-root');
  root.innerHTML = `
    ${renderFiltersBarHtml(false)}
    <div class="filters-bar">
      <div class="filter-group">
        <label class="filter-label">Agrupar Estadísticas Por</label>
        <select id="stat-group-by" class="filter-select" onchange="adminState.filters.group_by=this.value; renderStatsView();">
          <option value="competition" ${adminState.filters.group_by==='competition'?'selected':''}>Liga / Competición</option>
          <option value="market" ${adminState.filters.group_by==='market'?'selected':''}>Mercado</option>
          <option value="category" ${adminState.filters.group_by==='category'?'selected':''}>Categoría Pick</option>
          <option value="bookmaker" ${adminState.filters.group_by==='bookmaker'?'selected':''}>Casa de Apuestas</option>
          <option value="odds_range" ${adminState.filters.group_by==='odds_range'?'selected':''}>Rango de Cuota</option>
          <option value="edge_range" ${adminState.filters.group_by==='edge_range'?'selected':''}>Rango de Edge</option>
        </select>
      </div>
      <div class="filter-group">
        <label class="filter-label">Muestra Mínima (Picks)</label>
        <input type="number" class="filter-input" value="${adminState.filters.min_sample}" min="1" onchange="adminState.filters.min_sample=parseInt(this.value)||1; renderStatsView();">
      </div>
      <div class="filter-group" style="margin-left: auto; align-self: flex-end;">
        <button class="btn-admin" onclick="triggerExport('csv')">📥 Exportar CSV</button>
        <button class="btn-admin btn-secondary" onclick="triggerExport('excel')">📊 Exportar Excel</button>
      </div>
    </div>

    <div id="stats-content">
      <div style="text-align: center; padding: 3rem; color: #94a3b8;">Cargando segmentaciones...</div>
    </div>
  `;

  bindFiltersBarEvents(() => renderStatsView());

  try {
    const resp = await fetch(`/api/v1/admin/stats/grouped?${buildFilterQueryString()}`);
    if (!resp.ok) throw new Error('Error al consultar estadísticas.');
    const data = await resp.json();

    const container = document.getElementById('stats-content');
    container.innerHTML = `
      <div class="table-container">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Segmento (${data.group_by})</th>
              <th>Picks Totales</th>
              <th>Resueltos</th>
              <th>Ganados</th>
              <th>Perdidos</th>
              <th>Hit Rate %</th>
              <th>Cuota Prom.</th>
              <th>Stake Total</th>
              <th>Beneficio Neto</th>
              <th>ROI %</th>
              <th>Break-Even %</th>
              <th>Edge Prom.</th>
              <th>Max Drawdown</th>
              <th>Racha Pérdidas</th>
            </tr>
          </thead>
          <tbody>
            ${data.items.map(i => `
              <tr>
                <td><strong>${escapeHtml(i.segment_name)}</strong></td>
                <td>${i.total_picks}</td>
                <td>${i.resolved_picks}</td>
                <td>${i.won_picks}</td>
                <td>${i.lost_picks}</td>
                <td><strong style="color:${i.hit_rate>=50?'#34d399':'#f87171'};">${i.hit_rate}%</strong></td>
                <td>${i.avg_odds}</td>
                <td>${i.total_stake} u</td>
                <td style="font-weight:700; color:${i.net_profit>=0?'#34d399':'#f87171'};">${i.net_profit > 0 ? '+' : ''}${i.net_profit} u</td>
                <td><strong style="color:${i.roi>=0?'#34d399':'#f87171'};">${i.roi}%</strong></td>
                <td>${i.break_even_rate}%</td>
                <td>${(i.avg_edge * 100).toFixed(2)}%</td>
                <td style="color:#f87171;">-${i.max_drawdown} u</td>
                <td>${i.max_losing_streak}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    document.getElementById('stats-content').innerHTML = `
      <div class="warning-banner">Error: ${err.message}</div>
    `;
  }
}

function triggerExport(fmt) {
  window.open(`/api/v1/admin/stats/export?export_format=${fmt}&${buildFilterQueryString()}`, '_blank');
}

function triggerPicksExport(fmt) {
  const query = buildFilterQueryString();
  window.open(`/api/v1/admin/picks/export?export_format=${fmt}&${query}`, '_blank');
}

function renderFiltersBarHtml(includeSearch = false) {
  return `
    <div class="filters-bar">
      <div class="filter-group">
        <label class="filter-label">Publicación</label>
        <select class="filter-select" onchange="adminState.filters.publication=this.value; onFilterChange();">
          <option value="published" ${adminState.filters.publication==='published'?'selected':''}>Publicados</option>
          <option value="unpublished" ${adminState.filters.publication==='unpublished'?'selected':''}>No publicados</option>
          <option value="all" ${adminState.filters.publication==='all'?'selected':''}>Todos (mezclados)</option>
        </select>
      </div>
      ${includeSearch ? `
        <div class="filter-group">
          <label class="filter-label">Búsqueda Libre</label>
          <input type="text" class="filter-input" placeholder="Equipo, Liga..." value="${adminState.filters.search}" oninput="adminState.filters.search=this.value; debounceSearch();">
        </div>
      ` : ''}
      <div class="filter-group">
        <label class="filter-label">Rango Fecha</label>
        <select class="filter-select" onchange="adminState.filters.date_range=this.value; onFilterChange();">
          <option value="">Todo el historial</option>
          <option value="today" ${adminState.filters.date_range==='today'?'selected':''}>Hoy</option>
          <option value="3d" ${adminState.filters.date_range==='3d'?'selected':''}>Últimos 3 días</option>
          <option value="7d" ${adminState.filters.date_range==='7d'?'selected':''}>Últimos 7 días</option>
          <option value="30d" ${adminState.filters.date_range==='30d'?'selected':''}>Últimos 30 días</option>
        </select>
      </div>
      <div class="filter-group">
        <label class="filter-label">Competición / Liga</label>
        <input type="text" class="filter-input" placeholder="Filtrar liga..." value="${adminState.filters.competition}" onchange="adminState.filters.competition=this.value; onFilterChange();">
      </div>
      <div class="filter-group">
        <label class="filter-label">Estado</label>
        <select class="filter-select" onchange="adminState.filters.status=this.value; onFilterChange();">
          <option value="">Todos los estados</option>
          <option value="won" ${adminState.filters.status==='won'?'selected':''}>Ganado</option>
          <option value="lost" ${adminState.filters.status==='lost'?'selected':''}>Perdido</option>
          <option value="push" ${adminState.filters.status==='push'?'selected':''}>Nulo / Push</option>
          <option value="pending" ${adminState.filters.status==='pending'?'selected':''}>Pendiente</option>
        </select>
      </div>
      <div class="filter-group">
        <label class="filter-label">Rentabilidad</label>
        <select class="filter-select" onchange="adminState.filters.count_in_profitability=this.value; onFilterChange();">
          <option value="">Todos</option>
          <option value="true" ${adminState.filters.count_in_profitability==='true'?'selected':''}>Incluido en Rentabilidad</option>
          <option value="false" ${adminState.filters.count_in_profitability==='false'?'selected':''}>Excluido</option>
        </select>
      </div>
      ${includeSearch ? `
        <div class="filter-group">
          <label class="filter-label">Correlacionados</label>
          <select class="filter-select" onchange="adminState.filters.filter_correlated=this.value; onFilterChange();">
            <option value="true" ${adminState.filters.filter_correlated==='true'?'selected':''}>Ocultar correlacionados</option>
            <option value="false" ${adminState.filters.filter_correlated==='false'?'selected':''}>Mostrar todos</option>
          </select>
        </div>
        <div class="filter-group" style="margin-left: auto; align-self: flex-end;">
          <button class="btn-admin" onclick="triggerPicksExport('csv')">📥 Exportar CSV</button>
          <button class="btn-admin btn-secondary" onclick="triggerPicksExport('excel')">📊 Exportar Excel</button>
        </div>
      ` : ''}
    </div>
  `;
}

function bindFiltersBarEvents(callback) {
  window.onFilterChange = (keepPage) => {
    if (!keepPage) adminState.filters.page = 1;
    syncUrlParams();
    callback();
  };

  let debounceTimer;
  window.debounceSearch = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onFilterChange();
    }, 400);
  };
}

function buildFilterQueryString() {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(adminState.filters)) {
    if (v !== '' && v !== null && v !== undefined) params.set(k, v);
  }
  return params.toString();
}

function renderPaginationHtml(meta) {
  return `
    <div class="pagination-bar">
      <div>Mostrando página ${meta.page} de ${meta.total_pages} (${meta.total_records} registros)</div>
      <div class="pagination-controls">
        <button class="btn-admin btn-secondary" ${!meta.has_prev ? 'disabled' : ''} onclick="adminState.filters.page--; onFilterChange(true);">◀ Anteriores</button>
        <button class="btn-admin btn-secondary" ${!meta.has_next ? 'disabled' : ''} onclick="adminState.filters.page++; onFilterChange(true);">Siguientes ▶</button>
      </div>
    </div>
  `;
}

function setSort(col) {
  if (adminState.filters.sort_by === col) {
    adminState.filters.sort_dir = adminState.filters.sort_dir === 'asc' ? 'desc' : 'asc';
  } else {
    adminState.filters.sort_by = col;
    adminState.filters.sort_dir = 'asc';
  }
  if (window.onFilterChange) window.onFilterChange();
}

function closeAdminModal() {
  document.getElementById('admin-modal').classList.remove('show');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatDate(dtStr) {
  if (!dtStr) return '-';
  try {
    const d = new Date(dtStr);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return dtStr;
  }
}
