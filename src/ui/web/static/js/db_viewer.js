/**
 * Database viewer (/database): tables, data, structure, row editor and read-only SQL console.
 */
(function () {
  const API = '/api/v1/admin/database';
  const OPERATORS = {
    contains: 'contiene', eq: '=', ne: '≠', gt: '>', ge: '≥', lt: '<', le: '≤',
    null: 'es NULL', notnull: 'no es NULL',
  };

  const state = {
    tables: [], table: 'analysis_history', view: 'data', schema: null, rows: [],
    page: 1, pageSize: 50, search: '', sortBy: '', sortDir: 'desc', filters: [],
    sql: 'SELECT id, match_title, competition, unzip(picks_calculados) AS picks\nFROM analysis_history\nWHERE picks_calculados IS NOT NULL\nORDER BY date DESC\nLIMIT 20',
    sqlResult: null, request: 0,
  };

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const $ = (sel, root = document) => root.querySelector(sel);
  const pkName = () => state.schema.columns.find((c) => c.primary_key)?.name;
  const tableUrl = (suffix = '') => `${API}/tables/${encodeURIComponent(state.table)}${suffix}`;

  async function api(url, options) {
    const resp = await fetch(url, options);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join(', ') : data.detail;
      throw new Error(detail || `Error ${resp.status}`);
    }
    return data;
  }
  const send = (url, method, body) =>
    api(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });

  function cell(value) {
    if (value === null || value === undefined) return '<span class="db-null">NULL</span>';
    const s = String(value);
    return s.length > 60 ? `${esc(s.slice(0, 60))}…` : esc(s);
  }

  function showError(el, err) {
    el.innerHTML = `<div class="warning-banner">${esc(err.message)}</div>`;
  }

  // ── Layout ──────────────────────────────────────────────────────────
  window.renderDatabaseView = async function () {
    const params = new URLSearchParams(location.search);
    if (params.get('table')) state.table = params.get('table');
    const root = document.getElementById('admin-view-root');
    root.innerHTML = `
      <div class="db-layout">
        <aside class="db-sidebar" aria-label="Tablas"></aside>
        <section class="db-main"></section>
      </div>`;
    root.addEventListener('click', onClick);
    document.getElementById('admin-modal').addEventListener('click', onClick);
    try {
      state.tables = await api(`${API}/tables`);
      if (!state.tables.some((t) => t.name === state.table)) state.table = state.tables[0].name;
      await openTable(state.table);
    } catch (err) {
      showError($('.db-main'), err);
    }
  };

  function renderSidebar() {
    $('.db-sidebar').innerHTML = `
      <button class="db-table ${state.view === 'sql' ? 'is-active' : ''}" data-action="sql">⌨️ Consola SQL</button>
      <div class="db-sidebar__title">Tablas (${state.tables.length})</div>
      ${state.tables.map((t) => `
        <button class="db-table ${state.view !== 'sql' && t.name === state.table ? 'is-active' : ''}"
                data-action="table" data-table="${esc(t.name)}" title="${esc(t.description)}">
          <span>${esc(t.name)}${t.editable ? '' : ' 🔒'}</span><small>${t.approx_rows.toLocaleString()}</small>
        </button>`).join('')}`;
  }

  async function openTable(name, filters = []) {
    Object.assign(state, {
      table: name, view: state.view === 'sql' ? 'data' : state.view,
      page: 1, search: '', sortBy: '', sortDir: 'desc', filters,
    });
    history.replaceState({}, '', `${location.pathname}?table=${encodeURIComponent(name)}`);
    renderSidebar();
    const main = $('.db-main');
    main.innerHTML = '<div class="db-empty">Cargando…</div>';
    try {
      const schema = await api(tableUrl('/schema'));
      if (state.table !== name) return;
      state.schema = schema;
      renderTable();
    } catch (err) {
      showError(main, err);
    }
  }

  function renderTable() {
    const s = state.schema;
    $('.db-main').innerHTML = `
      <header class="db-header">
        <div><h3><code>${esc(s.table_name)}</code> ${s.editable ? '' : '<span class="badge badge-pending">solo lectura</span>'}</h3>
          <p>${esc(s.description)}</p></div>
        <div class="db-tabs">
          <button class="btn-admin ${state.view === 'data' ? '' : 'btn-secondary'}" data-action="view" data-view="data">Datos</button>
          <button class="btn-admin ${state.view === 'structure' ? '' : 'btn-secondary'}" data-action="view" data-view="structure">Estructura</button>
        </div>
      </header>
      <div id="db-body"></div>`;
    if (state.view === 'structure') renderStructure();
    else renderData();
  }

  // ── Structure ───────────────────────────────────────────────────────
  function renderStructure() {
    const s = state.schema;
    $('#db-body').innerHTML = `
      <div class="table-container"><table class="admin-table">
        <thead><tr><th>Columna</th><th>Tipo</th><th>NULL</th><th>Clave</th><th>Referencia</th><th>Índice</th><th>Por defecto</th><th>Editable</th></tr></thead>
        <tbody>${s.columns.map((c) => `
          <tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.type)}</td><td>${c.nullable ? 'sí' : 'no'}</td>
          <td>${c.primary_key ? '🔑 PK' : ''}</td><td>${esc(c.foreign_target)}</td><td>${c.is_indexed ? 'sí' : ''}</td>
          <td>${esc(c.default_value)}</td><td>${c.editable ? 'sí' : 'no'}</td></tr>`).join('')}
        </tbody></table></div>
      <h4>Índices (${s.indexes.length})</h4>
      <pre class="db-code">${esc(s.indexes.map((i) => i.sql || `${i.name} (${i.columns.join(', ')})${i.unique ? ' UNIQUE' : ''}`).join('\n') || 'Sin índices')}</pre>
      <h4>DDL</h4>
      <pre class="db-code">${esc(s.ddl)}</pre>`;
  }

  // ── Data grid ───────────────────────────────────────────────────────
  function renderData() {
    const s = state.schema;
    $('#db-body').innerHTML = `
      <form class="filters-bar" id="db-search-form">
        <div class="filter-group"><label class="filter-label" for="db-search">Buscar en toda la tabla</label>
          <input id="db-search" class="filter-input" value="${esc(state.search)}" placeholder="Texto…"></div>
        <div class="filter-group"><label class="filter-label" for="db-col">Filtro por columna</label>
          <div class="db-inline">
            <select id="db-col" class="filter-select">${s.columns.map((c) => `<option>${esc(c.name)}</option>`).join('')}</select>
            <select id="db-op" class="filter-select" aria-label="Operador">${Object.entries(OPERATORS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
            <input id="db-val" class="filter-input" aria-label="Valor del filtro" placeholder="Valor">
          </div></div>
        <button type="submit" class="btn-admin">Aplicar</button>
        <div class="db-actions">
          <select id="db-size" class="filter-select" aria-label="Filas por página">${[25, 50, 100, 500].map((n) => `<option ${n === state.pageSize ? 'selected' : ''}>${n}</option>`).join('')}</select>
          <button type="button" class="btn-admin btn-secondary" data-action="refresh">↻ Recargar</button>
          <button type="button" class="btn-admin btn-secondary" data-action="export" data-format="csv">CSV</button>
          <button type="button" class="btn-admin btn-secondary" data-action="export" data-format="json">JSON</button>
          ${s.editable ? '<button type="button" class="btn-admin" data-action="insert">+ Nuevo registro</button>' : ''}
        </div>
      </form>
      <div class="db-chips"></div>
      <div id="db-grid"></div>`;

    $('#db-search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      state.search = $('#db-search').value;
      const op = $('#db-op').value;
      const value = $('#db-val').value;
      if (value !== '' || op === 'null' || op === 'notnull') {
        state.filters.push({ column: $('#db-col').value, op, value });
        $('#db-val').value = '';
      }
      state.page = 1;
      loadRows();
    });
    $('#db-size').addEventListener('change', (e) => {
      state.pageSize = Number(e.target.value);
      state.page = 1;
      loadRows();
    });
    loadRows();
  }

  function queryString(extra = {}) {
    const q = new URLSearchParams({ sort_dir: state.sortDir, ...extra });
    if (state.search) q.set('search', state.search);
    if (state.sortBy) q.set('sort_by', state.sortBy);
    if (state.filters.length) q.set('filters', JSON.stringify(state.filters));
    return q.toString();
  }

  async function loadRows() {
    $('.db-chips').innerHTML = state.filters.map((f, i) => `
      <button class="db-chip" data-action="unfilter" data-index="${i}" title="Quitar filtro">
        ${esc(f.column)} ${OPERATORS[f.op]} ${['null', 'notnull'].includes(f.op) ? '' : esc(f.value)} ✕</button>`).join('');
    const grid = $('#db-grid');
    const request = ++state.request;
    grid.style.opacity = '0.5';
    try {
      const data = await api(tableUrl(`/rows?${queryString({ page: state.page, page_size: state.pageSize })}`));
      if (request !== state.request) return;
      state.rows = data.rows;
      const p = data.pagination;
      grid.innerHTML = `
        <div class="table-container db-grid"><table class="admin-table">
          <thead><tr><th>Acciones</th>${data.columns.map((c) => `
            <th data-action="sort" data-column="${esc(c.name)}" title="${esc(c.type)}">${esc(c.name)} ${c.primary_key ? '🔑' : ''}
              ${state.sortBy === c.name ? (state.sortDir === 'asc' ? '▲' : '▼') : ''}</th>`).join('')}</tr></thead>
          <tbody>${data.rows.map((row, i) => `
            <tr><td class="db-sticky">
              <button class="btn-admin btn-secondary" data-action="open" data-index="${i}">${data.columns.some((c) => c.editable) ? '✏️ Editar' : '👁 Ver'}</button>
              ${data.columns.some((c) => c.editable) ? `<button class="btn-admin btn-secondary" data-action="delete" data-index="${i}" aria-label="Eliminar registro">🗑</button>` : ''}
            </td>${data.columns.map((c) => `
              <td>${c.foreign_target && row[c.name] !== null
                ? `<button class="db-link" data-action="follow" data-target="${esc(c.foreign_target)}" data-value="${esc(row[c.name])}">${cell(row[c.name])} ↗</button>`
                : cell(row[c.name])}</td>`).join('')}</tr>`).join('')
            || `<tr><td colspan="${data.columns.length + 1}">Sin registros.</td></tr>`}
          </tbody></table></div>
        <div class="pagination-bar">
          <div>${p.total_records.toLocaleString()} registros · página ${p.page} de ${p.total_pages}</div>
          <div class="pagination-controls">
            <button class="btn-admin btn-secondary" data-action="page" data-page="1" ${p.has_prev ? '' : 'disabled'}>⏮</button>
            <button class="btn-admin btn-secondary" data-action="page" data-page="${p.page - 1}" ${p.has_prev ? '' : 'disabled'}>◀</button>
            <button class="btn-admin btn-secondary" data-action="page" data-page="${p.page + 1}" ${p.has_next ? '' : 'disabled'}>▶</button>
            <button class="btn-admin btn-secondary" data-action="page" data-page="${p.total_pages}" ${p.has_next ? '' : 'disabled'}>⏭</button>
          </div>
        </div>`;
    } catch (err) {
      showError(grid, err);
    } finally {
      grid.style.opacity = '';
    }
  }

  // ── Row editor ──────────────────────────────────────────────────────
  const asText = (v) => (v === null || v === undefined ? '' : String(v));
  const looksJson = (v) => typeof v === 'string' && /^\s*[[{]/.test(v);
  const pretty = (v) => {
    try { return looksJson(v) ? JSON.stringify(JSON.parse(v), null, 2) : asText(v); } catch { return asText(v); }
  };

  function field(column, value, isNew) {
    const name = esc(column.name);
    const disabled = column.editable ? '' : 'disabled';
    const initial = pretty(value);
    const type = column.type.toUpperCase();
    const options = column.options || (type === 'BOOLEAN' ? ['1', '0'] : null);
    let input;
    if (options) {
      const current = column.options ? options.find((o) => o.toLowerCase() === asText(value).toLowerCase()) : asText(value);
      input = `<select class="filter-select" data-field="${name}" ${disabled}>
        <option value=""></option>${options.map((o) => `<option value="${esc(o)}" ${current === o ? 'selected' : ''}>${type === 'BOOLEAN' ? (o === '1' ? 'true' : 'false') : esc(o)}</option>`).join('')}</select>`;
    } else if (looksJson(value) || initial.length > 80 || type === 'TEXT') {
      input = `<textarea class="filter-input db-textarea" data-field="${name}" rows="${looksJson(value) ? 8 : 2}" ${disabled}>${esc(initial)}</textarea>`;
    } else {
      input = `<input class="filter-input" data-field="${name}" value="${esc(initial)}" ${disabled}
        placeholder="${type.startsWith('DATE') ? 'AAAA-MM-DD HH:MM:SS' : ''}">`;
    }
    const nullBox = column.editable && column.nullable
      ? `<label class="db-nullbox"><input type="checkbox" data-null="${name}" ${!isNew && value === null ? 'checked' : ''}> NULL</label>` : '';
    return `<div class="db-field">
      <div class="db-field__head"><strong>${name}</strong> <small>${esc(column.type)}${column.primary_key ? ' · PK' : ''}${column.foreign_target ? ` · → ${esc(column.foreign_target)}` : ''}${column.nullable ? '' : ' · obligatorio'}</small>${nullBox}</div>
      ${input}</div>`;
  }

  function openEditor(record) {
    const isNew = !record;
    const columns = state.schema.columns;
    const editable = columns.some((c) => c.editable);
    $('#modal-title').textContent = isNew ? `Nuevo registro en ${state.table}` : `${state.table} · ${record[pkName()]}`;
    $('#modal-body').innerHTML = `
      <form id="db-form">
        ${columns.filter((c) => !(isNew && c.primary_key)).map((c) => field(c, isNew ? null : record[c.name], isNew)).join('')}
        <div id="db-form-error" role="alert"></div>
        <div class="db-form-actions">
          <button type="button" class="btn-admin btn-secondary" onclick="closeAdminModal()">Cerrar</button>
          ${editable ? `<button type="submit" class="btn-admin">${isNew ? 'Crear' : 'Guardar cambios'}</button>` : ''}
        </div>
      </form>`;
    const form = $('#db-form');
    // Typing in a field clears its NULL mark.
    form.addEventListener('input', (e) => {
      const name = e.target.dataset.field;
      if (!name) return;
      const box = form.querySelector(`[data-null="${CSS.escape(name)}"]`);
      if (box) box.checked = false;
    });
    const read = () => {
      const values = {};
      for (const c of columns.filter((col) => col.editable)) {
        const input = form.querySelector(`[data-field="${CSS.escape(c.name)}"]`);
        const isNull = form.querySelector(`[data-null="${CSS.escape(c.name)}"]`)?.checked;
        values[c.name] = isNull ? null : input.value;
      }
      return values;
    };
    const before = read();
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      // Only touched fields travel; on insert, empty ones fall back to the database default.
      const updates = Object.fromEntries(Object.entries(read()).filter(([k, v]) =>
        isNew ? v !== null && v !== '' : v !== before[k]));
      const errorBox = $('#db-form-error');
      if (!isNew && !Object.keys(updates).length) { errorBox.innerHTML = '<div class="warning-banner">No hay cambios.</div>'; return; }
      if (!isNew && !confirm(`¿Guardar cambios en: ${Object.keys(updates).join(', ')}?`)) return;
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        await send(tableUrl(isNew ? '/rows' : `/rows/${encodeURIComponent(record[pkName()])}`), isNew ? 'POST' : 'PATCH', { updates });
        closeAdminModal();
        await refreshCounts();
        loadRows();
      } catch (err) {
        showError(errorBox, err);
        submit.disabled = false;
      }
    });
    document.getElementById('admin-modal').classList.add('show');
  }

  async function refreshCounts() {
    state.tables = await api(`${API}/tables`);
    renderSidebar();
  }

  // ── SQL console ─────────────────────────────────────────────────────
  function renderSql() {
    state.view = 'sql';
    renderSidebar();
    $('.db-main').innerHTML = `
      <header class="db-header"><div><h3>Consola SQL</h3>
        <p>Solo lectura (una sentencia SELECT). Máximo 1000 filas. Usa <code>unzip(columna)</code> para las columnas comprimidas.</p></div></header>
      <textarea id="db-sql" class="filter-input db-textarea" rows="8" spellcheck="false" aria-label="Consulta SQL">${esc(state.sql)}</textarea>
      <div class="db-form-actions">
        <button class="btn-admin btn-secondary" data-action="sql-csv">Exportar CSV</button>
        <button class="btn-admin" data-action="run">▶ Ejecutar (Ctrl+Enter)</button>
      </div>
      <div id="db-sql-result"></div>`;
    $('#db-sql').addEventListener('input', (e) => { state.sql = e.target.value; });
    $('#db-sql').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runSql(); }
    });
    state.sqlResult = null;
  }

  async function runSql() {
    const out = $('#db-sql-result');
    out.innerHTML = '<div class="db-empty">Ejecutando…</div>';
    try {
      const r = await send(`${API}/query`, 'POST', { sql: state.sql });
      state.sqlResult = r;
      out.innerHTML = `
        <p>${r.rows.length} filas en ${r.elapsed_ms} ms${r.truncated ? ' (resultado recortado a 1000)' : ''}. Clic en una celda para verla completa.</p>
        <div class="table-container db-grid"><table class="admin-table">
          <thead><tr>${r.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${r.rows.map((row, i) => `<tr>${row.map((v, j) => `<td data-action="cell" data-row="${i}" data-col="${j}">${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>`;
    } catch (err) {
      state.sqlResult = null;
      showError(out, err);
    }
  }

  function downloadSqlCsv() {
    const r = state.sqlResult;
    if (!r) return alert('Ejecuta primero una consulta.');
    const line = (row) => row.map((v) => `"${asText(v).replace(/"/g, '""')}"`).join(',');
    const blob = new Blob(['﻿' + [r.columns, ...r.rows].map(line).join('\r\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'consulta.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ── Events ──────────────────────────────────────────────────────────
  async function onClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const { action } = el.dataset;
    const row = state.rows[Number(el.dataset.index)];
    try {
      if (action === 'table') { state.view = 'data'; await openTable(el.dataset.table); }
      else if (action === 'sql') renderSql();
      else if (action === 'view') { state.view = el.dataset.view; renderTable(); }
      else if (action === 'refresh') { await refreshCounts(); loadRows(); }
      else if (action === 'page') { state.page = Number(el.dataset.page); loadRows(); }
      else if (action === 'unfilter') { state.filters.splice(Number(el.dataset.index), 1); state.page = 1; loadRows(); }
      else if (action === 'sort') {
        const column = el.dataset.column;
        state.sortDir = state.sortBy === column && state.sortDir === 'asc' ? 'desc' : 'asc';
        state.sortBy = column;
        state.page = 1;
        loadRows();
      }
      else if (action === 'export') location.href = tableUrl(`/export?${queryString({ export_format: el.dataset.format })}`);
      else if (action === 'insert') openEditor(null);
      else if (action === 'open') openEditor(await api(tableUrl(`/rows/${encodeURIComponent(row[pkName()])}`)));
      else if (action === 'delete') {
        const id = row[pkName()];
        if (!confirm(`¿Eliminar el registro ${id} de ${state.table}? Esta acción no se puede deshacer desde la web.`)) return;
        await send(tableUrl(`/rows/${encodeURIComponent(id)}`), 'DELETE');
        await refreshCounts();
        loadRows();
      }
      else if (action === 'follow') {
        const [table, column] = el.dataset.target.split('.');
        state.view = 'data';
        await openTable(table, [{ column, op: 'eq', value: el.dataset.value }]);
      }
      else if (action === 'run') runSql();
      else if (action === 'sql-csv') downloadSqlCsv();
      else if (action === 'cell') {
        const value = state.sqlResult.rows[el.dataset.row][el.dataset.col];
        $('#modal-title').textContent = state.sqlResult.columns[el.dataset.col];
        $('#modal-body').innerHTML = `<pre class="db-code">${value === null ? 'NULL' : esc(pretty(value))}</pre>`;
        document.getElementById('admin-modal').classList.add('show');
      }
    } catch (err) {
      alert(err.message);
    }
  }
})();
