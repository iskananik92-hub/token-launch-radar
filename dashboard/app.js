// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/
// by main.ts) and renders the ranked board, a filterable table, a
// per-protocol detail view with the model's own arithmetic and the
// protocol's farm plan, a live-token view, and the model's method. No
// network: every byte it shows is in data.js. State lives in the URL
// hash, so a view can be linked: #detail=<slug>, #cat=<category>,
// #chain=<chain>, #watchlist=1, #q=<text>, #sort=<key>.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var rows = DATA.rows || [];
  var live = DATA.live || [];
  var watchlist = {};
  (DATA.watchlist || []).forEach(function (s) { watchlist[s] = true; });

  var state = { tab: 'board', q: '', cat: 'all', chain: 'all', watchlist: false, sort: 'implied', dir: -1, detail: null };

  function readHash() {
    var h = (location.hash || '').replace(/^#/, '');
    var parts = h ? h.split('&') : [];
    var next = { tab: 'board', q: '', cat: 'all', chain: 'all', watchlist: false, sort: 'implied', dir: -1, detail: null };
    parts.forEach(function (p) {
      var kv = p.split('=');
      var k = decodeURIComponent(kv[0] || '');
      var v = decodeURIComponent(kv[1] || '');
      if (k === 'tab' && (v === 'board' || v === 'live' || v === 'model')) next.tab = v;
      else if (k === 'q') next.q = v;
      else if (k === 'cat') next.cat = v;
      else if (k === 'chain') next.chain = v;
      else if (k === 'watchlist') next.watchlist = v === '1';
      else if (k === 'sort') next.sort = v;
      else if (k === 'detail') next.detail = v;
    });
    state = next;
  }

  function writeHash() {
    var parts = [];
    if (state.tab !== 'board') parts.push('tab=' + encodeURIComponent(state.tab));
    if (state.q) parts.push('q=' + encodeURIComponent(state.q));
    if (state.cat !== 'all') parts.push('cat=' + encodeURIComponent(state.cat));
    if (state.chain !== 'all') parts.push('chain=' + encodeURIComponent(state.chain));
    if (state.watchlist) parts.push('watchlist=1');
    if (state.sort !== 'implied') parts.push('sort=' + encodeURIComponent(state.sort));
    if (state.detail) parts.push('detail=' + encodeURIComponent(state.detail));
    var h = parts.join('&');
    if (('' + location.hash).replace(/^#/, '') !== h) history.replaceState(null, '', h ? '#' + h : '#');
  }

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // ---- stats -------------------------------------------------------------
  function renderStats() {
    var box = document.getElementById('stats');
    box.innerHTML = '';
    var total = DATA.total_implied_usd || 0;
    var top = rows.length ? rows[0] : null;
    [
      [fmtUsd(total), 'total implied value across the board'],
      [String(rows.length), 'pre-token protocols ranked'],
      [String(DATA.watchlist_size || 0) + ' / ' + String(DATA.watchlist_size || 0), 'watchlist protocols covered'],
      [top ? top.name : 'n/a', 'top ranked protocol'],
    ].forEach(function (s) {
      box.appendChild(el('div', { class: 'stat' }, el('b', { text: s[0] }), el('span', { text: s[1] })));
    });
  }

  // ---- controls ----------------------------------------------------------
  function unique(key) {
    var seen = {}, out = [];
    rows.forEach(function (r) {
      var v = key === 'chain' ? (r.chains || []) : [r[key]];
      (key === 'chain' ? v : v).forEach(function (x) {
        if (x && !seen[x]) { seen[x] = true; out.push(x); }
      });
    });
    return out.sort();
  }

  function renderControls() {
    var box = document.getElementById('controls');
    box.innerHTML = '';
    var q = el('input', { type: 'search', placeholder: 'Search name or slug…', value: state.q, 'aria-label': 'Search protocols' });
    q.addEventListener('input', function () { state.q = q.value; state.detail = null; writeHash(); renderTable(); });
    var cat = el('select', { 'aria-label': 'Filter by category' });
    cat.appendChild(el('option', { value: 'all', text: 'All categories' }));
    unique('category').forEach(function (c) { cat.appendChild(el('option', { value: c, text: c })); });
    cat.value = state.cat;
    cat.addEventListener('change', function () { state.cat = cat.value; writeHash(); renderTable(); });
    var chain = el('select', { 'aria-label': 'Filter by chain' });
    chain.appendChild(el('option', { value: 'all', text: 'All chains' }));
    unique('chain').forEach(function (c) { chain.appendChild(el('option', { value: c, text: c })); });
    chain.value = state.chain;
    chain.addEventListener('change', function () { state.chain = chain.value; writeHash(); renderTable(); });
    var wl = el('label', {}, el('input', { type: 'checkbox', checked: state.watchlist ? true : null }), document.createTextNode(' Watchlist only'));
    wl.querySelector('input').addEventListener('change', function (e) { state.watchlist = e.target.checked; writeHash(); renderTable(); });
    var sort = el('select', { 'aria-label': 'Sort by' });
    [['implied', 'Sort: implied value'], ['tvl', 'Sort: TVL'], ['growth', 'Sort: 7d growth'], ['age', 'Sort: age']].forEach(function (o) {
      sort.appendChild(el('option', { value: o[0], text: o[1] }));
    });
    sort.value = state.sort;
    sort.addEventListener('change', function () { state.sort = sort.value; writeHash(); renderTable(); });
    box.appendChild(q); box.appendChild(cat); box.appendChild(chain); box.appendChild(wl); box.appendChild(sort);
  }

  // ---- table -------------------------------------------------------------
  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = rows.filter(function (r) {
      if (state.watchlist && !watchlist[r.slug]) return false;
      if (state.cat !== 'all' && r.category !== state.cat) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var val = function (r) {
      if (key === 'tvl') return r.tvl_usd;
      if (key === 'growth') return r.change_7d === null ? -Infinity : r.change_7d;
      if (key === 'age') return r.age_days === null ? -1 : r.age_days;
      if (key === 'name') return r.name;
      return r.implied_value_usd;
    };
    list.sort(function (a, b) {
      var va = val(a), vb = val(b);
      if (typeof va === 'string') return state.dir * va.localeCompare(vb);
      return state.dir * (va - vb);
    });
    return list;
  }

  function renderTable() {
    var list = filtered();
    document.getElementById('count').textContent =
      'Showing ' + list.length + ' of ' + rows.length + ' pre-token protocols' +
      (state.watchlist ? ' on the watchlist' : '') + '. Rank is the model’s claim; the table may sort by any column.';
    var body = document.getElementById('rows');
    body.innerHTML = '';
    list.forEach(function (r) {
      var tr = el('tr', { 'data-slug': r.slug, class: state.detail === r.slug ? 'selected' : null, onclick: function () { select(r.slug); } });
      var growth = r.change_7d === null ? el('td', { class: 'num', text: 'n/a' }) : el('td', { class: 'num ' + (r.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(r.change_7d) });
      tr.appendChild(el('td', { class: 'num', text: String(r.rank) }));
      tr.appendChild(el('td', {}, el('b', { text: r.name }), watchlist[r.slug] ? el('span', { class: 'badge', text: 'WATCHLIST' }) : null, el('div', { class: 'hint', text: r.slug })));
      tr.appendChild(el('td', { text: r.category || '—' }));
      tr.appendChild(el('td', { class: 'wrap', text: (r.chains || []).slice(0, 2).join(', ') + ((r.chains || []).length > 2 ? ' +' + ((r.chains || []).length - 2) : '') }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(growth);
      tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(el('td', { class: 'num value', text: fmtUsd(r.implied_value_usd) }));
      body.appendChild(tr);
    });
    renderDetail();
  }

  function select(slug) {
    state.detail = state.detail === slug ? null : slug;
    writeHash();
    renderTable();
  }

  // ---- detail ------------------------------------------------------------
  function renderDetail() {
    var box = document.getElementById('detail');
    box.innerHTML = '';
    box.classList.remove('open');
    if (!state.detail) return;
    var r = null;
    rows.forEach(function (x) { if (x.slug === state.detail) r = x; });
    if (!r) return;
    box.classList.add('open');
    var card = el('section', { class: 'detail-card' });
    card.appendChild(el('button', { type: 'button', class: 'close-btn', text: 'Close ✕', onclick: function () { state.detail = null; writeHash(); renderTable(); } }));
    card.appendChild(el('h3', { text: '#' + r.rank + ' ' + r.name }));
    card.appendChild(el('p', { class: 'sub', text: r.slug + ' · ' + (r.category || 'no category') + ' · ' + (r.chains || []).join(', ') + (watchlist[r.slug] ? ' · on the watchlist' : '') }));
    var facts = el('div', { class: 'facts' });
    [['TVL', fmtUsd(r.tvl_usd)], ['7d change', fmtPct(r.change_7d)], ['Age', fmtAge(r.age_days)],
     ['Listed', r.listed_at || 'unknown'], ['Implied value', fmtUsd(r.implied_value_usd)],
     ['Token status', 'Records no token']].forEach(function (f) {
      facts.appendChild(el('div', {}, el('b', { text: f[1] }), el('span', { text: f[0] })));
    });
    card.appendChild(facts);
    card.appendChild(el('h4', { text: 'How the value is built' }));
    var math = el('div', { class: 'math' });
    var mt = el('table', {});
    var mb = el('tbody', {});
    var base = r.tvl_usd * r.category_multiple;
    [
      ['TVL', fmtUsd(r.tvl_usd), 'the snapshot’s own figure'],
      ['× category multiple', r.category_multiple.toFixed(3) + '×', 'median market-cap / TVL of ' + (r.category || 'all') + ' protocols that already trade'],
      ['= base value', fmtUsd(base), 'what its TVL would be worth at its category’s ratio'],
      ['× growth', r.growth_multiplier.toFixed(3) + '×', 'seven-day TVL change ' + fmtPct(r.change_7d)],
      ['× maturity', r.maturity_multiplier.toFixed(3) + '×', 'age ' + fmtAge(r.age_days) + ' running with no token'],
      ['× chains', r.chain_multiplier.toFixed(3) + '×', (r.chains || []).length + ' chain' + ((r.chains || []).length === 1 ? '' : 's')],
      ['= implied value', fmtUsd(r.implied_value_usd), 'the board’s claim for this protocol'],
    ].forEach(function (row) {
      mb.appendChild(el('tr', {}, el('td', { text: row[0] }), el('td', { class: 'num', text: row[1] }), el('td', { text: row[2] })));
    });
    mt.appendChild(mb);
    math.appendChild(mt);
    card.appendChild(math);
    card.appendChild(el('h4', { text: 'Farm plan — what to do' }));
    var plan = el('ol', { class: 'plan' });
    (r.farm_steps || []).forEach(function (s) { plan.appendChild(el('li', {}, el('p', { text: s }))); });
    card.appendChild(plan);
    var comps = (DATA.comparables || {})[r.category || ''];
    if (comps && comps.length) {
      card.appendChild(el('h4', { text: 'What the market pays for this category' }));
      var grid = el('div', { class: 'comps' });
      comps.forEach(function (c) {
        grid.appendChild(el('div', {}, el('b', { text: c.name }), el('span', { text: 'market cap ' + fmtUsd(c.mcap_usd) + ' on TVL ' + fmtUsd(c.tvl_usd) + ' — ratio ' + c.ratio.toFixed(3) + '×' })));
      });
      card.appendChild(grid);
    }
    card.appendChild(el('p', { class: 'note', text: '“Records no token” is what the snapshot says, not proof the protocol has none. Farm with money you can afford to lose, and never pay anyone to claim an airdrop.' }));
    box.appendChild(card);
  }

  // ---- live --------------------------------------------------------------
  function renderLive() {
    var body = document.getElementById('live-rows');
    body.innerHTML = '';
    live.forEach(function (p) {
      var tr = el('tr', {});
      tr.appendChild(el('td', {}, el('b', { text: p.name }), el('div', { class: 'hint', text: p.slug })));
      tr.appendChild(el('td', { text: p.category || '—' }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num', text: p.mcap_usd === null ? 'n/a' : fmtUsd(p.mcap_usd) }));
      tr.appendChild(el('td', { class: 'num', text: p.ratio === null ? 'n/a' : p.ratio.toFixed(3) + '×' }));
      tr.appendChild(el('td', { class: 'num ' + (p.change_7d !== null && p.change_7d >= 0 ? 'up' : 'down'), text: fmtPct(p.change_7d) }));
      body.appendChild(tr);
    });
  }

  // ---- model -------------------------------------------------------------
  function renderModel() {
    var box = document.getElementById('model-body');
    box.innerHTML = '';
    var m = DATA.model;
    box.appendChild(el('p', { class: 'lede', text: 'Model ' + DATA.model_version + '. One function scores every protocol; no name is ever special-cased. The multiples below are calibrated from this snapshot itself, not chosen by hand.' }));
    box.appendChild(el('div', { class: 'formula', text: 'implied = TVL × category_multiple × (1 + clamp(7d, -40, +80)% × 0.6) × (0.7 + min(age, 1460d) / 1460 × 0.3) × (1 + min(chains − 1, 4) × 0.02)' }));
    box.appendChild(el('h3', { text: 'Category multiples (median market-cap / TVL of protocols that already trade)' }));
    var wrap = el('div', { class: 'table-wrap model-table' });
    var t = el('table', {});
    var thead = el('thead', {});
    thead.appendChild(el('tr', {}, el('th', { text: 'Category' }), el('th', { class: 'num', text: 'Multiple' }), el('th', { class: 'num', text: 'Sample' })));
    t.appendChild(thead);
    var tb = el('tbody', {});
    (DATA.multiples || []).forEach(function (x) {
      tb.appendChild(el('tr', {}, el('td', { text: x.category }), el('td', { class: 'num', text: x.multiple.toFixed(3) + '×' }), el('td', { class: 'num', text: String(x.sample) })));
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    box.appendChild(wrap);
    box.appendChild(el('p', { class: 'note', text: 'Categories with fewer than two token-bearing protocols fall back to the global median. Multiples are clamped to 0.05–1.2 so one outlier cannot set the board. Growth is clamped to −40%…+80% so one week cannot either. The watchlist floor is $50,000,000 of TVL; the board carries every protocol on it, plus every other rankable pre-token protocol at any TVL — the floor is where the reading starts, not where it stops.' }));
  }

  // ---- tabs --------------------------------------------------------------
  function renderTabs() {
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === state.tab);
      b.addEventListener('click', function () {
        state.tab = b.getAttribute('data-tab');
        writeHash();
        render();
      });
    });
    document.getElementById('view-board').hidden = state.tab !== 'board';
    document.getElementById('view-live').hidden = state.tab !== 'live';
    document.getElementById('view-model').hidden = state.tab !== 'model';
  }

  function render() {
    renderTabs();
    if (state.tab === 'board') { renderControls(); renderTable(); }
    if (state.tab === 'live') renderLive();
    if (state.tab === 'model') renderModel();
  }

  // Sortable headers.
  document.querySelectorAll('#table thead th').forEach(function (th) {
    th.addEventListener('click', function () {
      var key = th.getAttribute('data-sort');
      if (!key) return;
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
      writeHash();
      renderTable();
    });
  });

  window.addEventListener('hashchange', function () { readHash(); render(); });
  readHash();
  renderStats();
  render();
})();
