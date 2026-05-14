// ─── WCAG 2.2 Side Panel Script ───────────────────────────────────────────────

const $ = id => document.getElementById(id);
const CIRC = 2 * Math.PI * 29;

let currentAudit = null;
let currentFixed  = null;
let activeFilter  = 'all';

// ── Colour helpers ────────────────────────────────────────────────────────────
const scoreColor = s => s >= 80 ? '#15803d' : s >= 60 ? '#b45309' : '#b91c1c';
const scoreClass = s => s >= 80 ? 'pass'    : s >= 60 ? 'warn'    : 'fail';

// ── Highlight element on page ─────────────────────────────────────────────────
function highlightElement(selector, snippet) {
  chrome.runtime.sendMessage({ type: 'HIGHLIGHT_ELEMENT', selector, snippet }, () => {});
}

// ── Tab switching ─────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    $('panel-' + tab.dataset.tab).classList.add('active');
    // Lazy-load UI quality tab
    if (tab.dataset.tab === 'ui-quality' && !$('panel-ui-quality').dataset.loaded) {
      runUIAudit();
    }
  });
});

// ── Principle icons ───────────────────────────────────────────────────────────
const PICONS = { perceivable:'👁', operable:'⌨', understandable:'💡', robust:'⚙' };

// ── WCAG 2.2 new criteria IDs ─────────────────────────────────────────────────
const NEW22 = new Set(['2.4.11','2.4.12','2.4.13','2.5.7','2.5.8','3.2.6','3.3.7','3.3.8','3.3.9']);

// ── Level badge HTML ──────────────────────────────────────────────────────────
function levelBadge(lvl) {
  const cls = { A:'lbadge-A', AA:'lbadge-AA', AAA:'lbadge-AAA' }[lvl] || '';
  return `<span class="chk-lbadge ${cls}">${lvl}</span>`;
}

// ── Impact border class ───────────────────────────────────────────────────────
function impactClass(impact) {
  return { critical:'ic-critical', serious:'ic-serious', moderate:'ic-moderate', minor:'ic-minor' }[impact] || 'ic-minor';
}

// ═══════════════════════════════════════════════════════════════════════════════
// RENDER OVERVIEW TAB
// ═══════════════════════════════════════════════════════════════════════════════
function renderOverview(audit) {
  const el = $('panel-overview');
  const score = audit.overallScore;
  const offset = CIRC - (score / 100) * CIRC;
  const color  = scoreColor(score);

  // Count issues by impact
  let critical = 0, serious = 0, moderate = 0, minor = 0;
  audit.results.forEach(r => r.issues.forEach(i => {
    if (i.impact === 'critical') critical++;
    else if (i.impact === 'serious') serious++;
    else if (i.impact === 'moderate') moderate++;
    else minor++;
  }));

  const passed = audit.results.filter(r => r.passed).length;
  const failed = audit.results.length - passed;

  // WCAG 2.2 chip rows
  const wcag22Checks = audit.results.filter(r => NEW22.has(r.id));
  const chipsHTML = wcag22Checks.map(r =>
    `<span class="chip ${r.passed ? 'chip-pass' : 'chip-fail'}">${r.passed ? '✓' : '✗'} SC ${r.id}</span>`
  ).join('');

  // Page info
  let hostname = audit.url;
  try { hostname = new URL(audit.url).hostname; } catch(e) {}
  const scanDate = new Date(audit.timestamp).toLocaleString();

  el.innerHTML = `
    <!-- Page info -->
    <div class="card" style="margin-bottom:10px">
      <div style="padding:12px 14px;border-bottom:1px solid var(--gray-100)">
        <div style="font-size:13px;font-weight:600;margin-bottom:2px;word-break:break-all">${audit.title || hostname}</div>
        <div style="font-size:11px;color:var(--gray-400)">${hostname}</div>
        <div style="font-size:10px;color:var(--gray-400);margin-top:3px">Scanned ${scanDate}</div>
      </div>
      <!-- Score ring + stats -->
      <div class="score-row">
        <div class="big-ring">
          <svg viewBox="0 0 76 76" xmlns="http://www.w3.org/2000/svg">
            <circle class="track" cx="38" cy="38" r="29"/>
            <circle class="fill" cx="38" cy="38" r="29"
              stroke="${color}"
              stroke-dasharray="${CIRC.toFixed(1)}"
              stroke-dashoffset="${offset.toFixed(1)}"/>
          </svg>
          <div class="ring-label">
            <span class="ring-num" style="color:${color}">${score}</span>
            <span class="ring-pct">%</span>
          </div>
        </div>
        <div class="score-stats">
          <div class="stat-grid">
            <div class="stat-box">
              <div class="val" style="color:var(--green)">${passed}</div>
              <div class="lbl">Criteria passed</div>
            </div>
            <div class="stat-box">
              <div class="val" style="color:var(--red)">${failed}</div>
              <div class="lbl">Criteria failed</div>
            </div>
            <div class="stat-box">
              <div class="val" style="color:${audit.totalIssues > 0 ? 'var(--red)' : 'var(--green)'}">${audit.totalIssues}</div>
              <div class="lbl">Total issues</div>
            </div>
            <div class="stat-box">
              <div class="val" style="color:var(--gray-700)">${audit.results.length}</div>
              <div class="lbl">Checks run</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- WCAG 2.2 new criteria -->
    <div class="wcag22-box">
      <div class="wcag22-box-hdr">
        <span class="icon">✨</span>
        <span class="title">WCAG 2.2 New Success Criteria</span>
        <span class="badge">${wcag22Checks.filter(r => r.passed).length}/${wcag22Checks.length} pass</span>
      </div>
      <div class="wcag22-chips">${chipsHTML}</div>
      <div style="padding:0 14px 10px;font-size:11px;color:#6d28d9;line-height:1.5">
        9 new criteria added in WCAG 2.2 (Oct 2023), including Focus Not Obscured (2.4.11),
        Dragging Movements (2.5.7), Target Size (2.5.8), Consistent Help (3.2.6),
        Redundant Entry (3.3.7), and Accessible Authentication (3.3.8).
        Note: SC 4.1.1 Parsing has been removed from WCAG 2.2.
      </div>
    </div>

    <!-- Conformance levels -->
    <div class="section-title" style="margin-top:4px">Conformance Levels</div>
    ${['A','AA','AAA'].map(lvl => {
      const ls = audit.levelScores[lvl];
      const cls = scoreClass(ls.score);
      const descriptions = {
        A:   'Minimum legal requirement in most regions',
        AA:  'Standard target — EN 301 549, ADA, AODA',
        AAA: 'Enhanced accessibility (aspirational)'
      };
      return `
      <div class="level-row">
        <div class="level-row-hdr">
          <span class="lbadge lbadge-${lvl}">${lvl}</span>
          <span class="level-name">${descriptions[lvl]}</span>
          <span class="level-pct" style="color:${scoreColor(ls.score)}">${ls.score}%</span>
        </div>
        <div class="progress">
          <div class="progress-fill" style="width:${ls.score}%;background:${scoreColor(ls.score)}"></div>
        </div>
        <div class="level-sub">${ls.passed} of ${ls.total} cumulative criteria pass</div>
      </div>`;
    }).join('')}

    <!-- Impact breakdown -->
    <div class="section-title" style="margin-top:8px">Issues by Impact</div>
    <div style="background:white;border:1px solid var(--gray-200);border-radius:var(--radius-lg);overflow:hidden;margin-bottom:10px">
      ${[
        { label:'Critical', val:critical, color:'#dc2626', bg:'#fef2f2' },
        { label:'Serious',  val:serious,  color:'#ea580c', bg:'#fff7ed' },
        { label:'Moderate', val:moderate, color:'#ca8a04', bg:'#fffbeb' },
        { label:'Minor',    val:minor,    color:'#6b7280', bg:'#f9fafb' },
      ].map((row,i,arr) => `
        <div style="display:flex;align-items:center;gap:10px;padding:9px 14px;
          ${i < arr.length-1 ? 'border-bottom:1px solid var(--gray-100)' : ''}">
          <span style="width:10px;height:10px;border-radius:50%;background:${row.color};flex-shrink:0"></span>
          <span style="flex:1;font-size:12px;font-weight:500">${row.label}</span>
          <span style="padding:2px 10px;border-radius:12px;font-size:12px;font-weight:700;
            background:${row.bg};color:${row.color}">${row.val}</span>
        </div>`).join('')}
    </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RENDER PRINCIPLES TAB
// ═══════════════════════════════════════════════════════════════════════════════
function renderPrinciples(audit) {
  const el = $('panel-principles');
  const principles = ['perceivable','operable','understandable','robust'];

  el.innerHTML = principles.map(p => {
    const ps = audit.principleScores[p];
    const checks = audit.results.filter(r => r.principle === p);
    const failedChecks = checks.filter(r => !r.passed);
    const color = scoreColor(ps.score);

    const checksHTML = checks.map(r => {
      const issHTML = r.issues.slice(0,3).map(iss => `
        <div class="iss ${impactClass(iss.impact)}" data-el="${encodeURIComponent(iss.el || '')}" data-selector="${encodeURIComponent(iss.selector || '')}" title="Click to locate on page">
          <div class="iss-msg">${esc(iss.message)}</div>
          ${iss.el ? `<div class="iss-el">${esc(iss.el)}</div>` : ''}
          ${(iss.el || iss.selector) ? `<div class="iss-highlight-btn">🎯 Locate on page</div>` : ''}
        </div>`).join('') +
        (r.issues.length > 3 ? `<div style="font-size:11px;color:var(--gray-400);padding:4px 0">+${r.issues.length - 3} more issues…</div>` : '');

      return `
      <div class="chk">
        <div class="chk-dot ${r.passed ? 'pass' : 'fail'}">${r.passed ? '✓' : '✗'}</div>
        <div class="chk-info">
          <div class="chk-top">
            <span class="chk-name">${esc(r.name)}</span>
            ${levelBadge(r.level)}
            ${r.wcag22 ? '<span class="new22-tag">NEW 2.2</span>' : ''}
          </div>
          <div class="chk-id">SC ${r.id}</div>
          ${!r.passed && r.issues.length ? `<div class="chk-issues">${issHTML}</div>` : ''}
        </div>
      </div>`;
    }).join('');

    return `
    <div class="pcrd" id="pcrd-${p}">
      <div class="pcrd-hdr" onclick="togglePrinciple('${p}')">
        <span class="picon">${PICONS[p]}</span>
        <span class="ptitle">${p}</span>
        <span class="ppct" style="color:${color}">${ps.score}%</span>
        ${failedChecks.length ? `<span style="background:var(--red-light);color:var(--red);font-size:10px;font-weight:700;padding:2px 7px;border-radius:10px">${failedChecks.length} failed</span>` : '<span style="background:var(--green-light);color:var(--green);font-size:10px;font-weight:700;padding:2px 7px;border-radius:10px">All pass</span>'}
        <span class="pchev">▼</span>
      </div>
      <div style="padding:8px 14px;border-bottom:1px solid var(--gray-100)">
        <div style="height:6px;background:var(--gray-200);border-radius:3px;overflow:hidden">
          <div style="height:100%;width:${ps.score}%;background:${color};border-radius:3px;transition:width .6s"></div>
        </div>
        <div style="font-size:11px;color:var(--gray-500);margin-top:4px">${ps.passed} of ${ps.total} criteria pass</div>
      </div>
      <div class="pcrd-body">${checksHTML}</div>
    </div>`;
  }).join('');
}

window.togglePrinciple = function(p) {
  const card = document.getElementById('pcrd-' + p);
  card.classList.toggle('open');
};

// ═══════════════════════════════════════════════════════════════════════════════
// RENDER ALL CRITERIA TAB
// ═══════════════════════════════════════════════════════════════════════════════
function renderCriteria(audit) {
  const el = $('panel-criteria');

  const filters = [
    { id:'all',     label:'All' },
    { id:'failed',  label:'Failed' },
    { id:'new22',   label:'New in 2.2', icon:'✨' },
    { id:'A',       label:'Level A' },
    { id:'AA',      label:'Level AA' },
    { id:'AAA',     label:'Level AAA' },
  ];

  const filterBar = `<div class="filter-bar">
    ${filters.map(f => `<button class="fbtn ${activeFilter === f.id ? 'active' : ''}" data-filter="${f.id}">${f.icon ? f.icon + ' ' : ''}${f.label}</button>`).join('')}
  </div>`;

  function filtered() {
    return audit.results.filter(r => {
      if (activeFilter === 'failed') return !r.passed;
      if (activeFilter === 'new22')  return NEW22.has(r.id);
      if (activeFilter === 'A')      return r.level === 'A';
      if (activeFilter === 'AA')     return r.level === 'AA';
      if (activeFilter === 'AAA')    return r.level === 'AAA';
      return true;
    });
  }

  function buildList() {
    const list = filtered();
    if (!list.length) return `<div style="text-align:center;padding:30px;color:var(--gray-400);font-size:13px">No criteria match this filter.</div>`;
    return list.map(r => {
      const issHTML = r.issues.map(iss => `
        <div class="iss ${impactClass(iss.impact)}" data-el="${encodeURIComponent(iss.el || '')}" data-selector="${encodeURIComponent(iss.selector || '')}" title="Click to locate on page">
          <div class="iss-msg">${esc(iss.message)}</div>
          ${iss.el ? `<div class="iss-el">${esc(iss.el)}</div>` : ''}
          ${(iss.el || iss.selector) ? `<div class="iss-highlight-btn">🎯 Locate on page</div>` : ''}
        </div>`).join('');
      return `
      <div class="chk" style="background:${r.passed ? 'white' : '#fffafa'}">
        <div class="chk-dot ${r.passed ? 'pass' : 'fail'}">${r.passed ? '✓' : '✗'}</div>
        <div class="chk-info">
          <div class="chk-top">
            <span class="chk-name">${esc(r.name)}</span>
            ${levelBadge(r.level)}
            ${r.wcag22 ? '<span class="new22-tag">NEW 2.2</span>' : ''}
          </div>
          <div class="chk-id">SC ${r.id} · ${r.principle.charAt(0).toUpperCase() + r.principle.slice(1)}</div>
          ${!r.passed && issHTML ? `<div class="chk-issues">${issHTML}</div>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  el.innerHTML = filterBar + `<div class="card" id="criteria-list">${buildList()}</div>`;

  el.querySelectorAll('.fbtn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter;
      el.querySelectorAll('.fbtn').forEach(b => b.classList.toggle('active', b === btn));
      $('criteria-list').innerHTML = buildList();
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// RENDER PREVIEW & FIX TAB
// ═══════════════════════════════════════════════════════════════════════════════
function renderPreview(audit, fixedData) {
  const el = $('panel-preview');
  const fixes = fixedData ? fixedData.fixes : [];

  // Categorise fixes
  const categories = [
    {
      key: 'structural',
      title: '🏗 Structure & Semantics',
      items: [
        { label:'Skip navigation link', desc:'Adds a "Skip to main content" link so keyboard users can bypass repeated nav.', sc:'SC 2.4.1', new22:false },
        { label:'Main landmark', desc:'Wraps body content in <main> so screen readers can jump to primary content.', sc:'SC 2.4.1', new22:false },
        { label:'Heading hierarchy', desc:'Ensures a single H1 exists and headings don\'t skip levels.', sc:'SC 1.3.3', new22:false },
        { label:'Table headers & captions', desc:'Converts first row to <th scope="col"> and adds a <caption>.', sc:'SC 1.3.1', new22:false },
        { label:'Frame titles', desc:'Adds descriptive title attributes to all iframes.', sc:'SC 4.1.4', new22:false },
      ]
    },
    {
      key: 'forms',
      title: '📝 Forms & Inputs',
      items: [
        { label:'Form labels', desc:'Associates every unlabelled control with a <label for="…">.', sc:'SC 3.3.2', new22:false },
        { label:'Autocomplete attributes', desc:'Sets autocomplete="current-password" on password fields.', sc:'SC 3.3.8', new22:true },
        { label:'Accessible authentication', desc:'Removes autocomplete="off" that blocks password managers.', sc:'SC 3.3.8', new22:true },
      ]
    },
    {
      key: 'images',
      title: '🖼 Images & Media',
      items: [
        { label:'Alt text generation', desc:'Derives alt text from image filename for previously un-labelled images.', sc:'SC 1.1.1', new22:false },
        { label:'Vague link labels', desc:'Adds descriptive aria-label to links like "Click here" or "Read more".', sc:'SC 2.4.4', new22:false },
      ]
    },
    {
      key: 'css',
      title: '🎨 CSS Accessibility Enhancements',
      items: [
        { label:'Visible focus indicators (3px, 3:1 contrast)', desc:'Applies outline:3px solid on :focus-visible — meets SC 2.4.13 ≥2px rule.', sc:'SC 2.4.7 / 2.4.13', new22:true },
        { label:'Scroll margin for sticky elements', desc:'scroll-margin-top/bottom so sticky headers don\'t obscure focused elements.', sc:'SC 2.4.11', new22:true },
        { label:'prefers-reduced-motion', desc:'Suppresses all animations when the OS reduced-motion preference is set.', sc:'SC 2.3.3', new22:false },
        { label:'Touch target minimum size', desc:'min-height/width:24px on interactive elements (non-inline).', sc:'SC 2.5.8', new22:true },
        { label:'Line height & text spacing', desc:'Sets line-height:1.5 on paragraphs and list items.', sc:'SC 1.4.12', new22:false },
        { label:'ARIA live regions', desc:'Adds role="alert" or aria-live="polite" to notification elements.', sc:'SC 4.1.3', new22:false },
      ]
    },
  ];

  const catHTML = categories.map(cat => `
    <div class="fix-cat">
      <div class="fix-cat-title">${cat.title}</div>
      <div class="fix-list">
        ${cat.items.map(item => `
          <div class="fix-item">
            <span class="fix-check">✓</span>
            <div class="fix-body">
              <div class="fix-label">
                ${esc(item.label)}
                ${item.new22 ? '<span class="new22-tag" style="font-size:9px;font-weight:700;padding:1px 6px;border-radius:8px;background:#ede9fe;color:#7c3aed">NEW 2.2</span>' : ''}
              </div>
              <div class="fix-desc">${esc(item.desc)}</div>
              <div class="fix-sc">${item.sc}</div>
            </div>
          </div>`).join('')}
      </div>
    </div>`).join('');

  el.innerHTML = `
    <div class="preview-hero">
      <div class="picon">🛠</div>
      <h2>Auto-Fix Engine</h2>
      <p>Generates a patched copy of this page with as many WCAG 2.2 issues fixed as possible automatically.</p>
    </div>
    <div class="btn-row">
      <button class="btn-primary" id="gen-preview-btn">👁 Open Fixed Preview</button>
      <button class="btn-outline" id="gen-download-btn">⬇ Download Fixed HTML</button>
    </div>

    <div class="section-title">What gets fixed automatically</div>
    ${catHTML}

    <div class="manual-warn">
      <div class="manual-warn-title">⚠ Still requires manual review</div>
      <ul>
        <li><strong>Colour contrast (SC 1.4.3 / 1.4.11):</strong> colours must be redesigned in your source CSS — auto-fixing colour can break brand identity.</li>
        <li><strong>Meaningful alt text (SC 1.1.1):</strong> filenames are used as a placeholder; replace with real descriptions.</li>
        <li><strong>Video captions (SC 1.2.2):</strong> requires human-written caption tracks or a transcription service.</li>
        <li><strong>Dragging alternatives (SC 2.5.7):</strong> interaction redesign needed in JavaScript.</li>
        <li><strong>Cognitive function / CAPTCHA (SC 3.3.8):</strong> requires replacing or providing alternative authentication.</li>
        <li><strong>ARIA patterns (SC 4.1.2):</strong> role mis-use requires JavaScript widget rework.</li>
      </ul>
    </div>`;

  $('gen-preview-btn').addEventListener('click', generateAndOpen);
  $('gen-download-btn').addEventListener('click', generateAndDownload);
}

function generateAndOpen() {
  chrome.runtime.sendMessage({ type: 'GET_FIXED_HTML', auditData: currentAudit }, resp => {
    if (!resp || resp.error) { alert('Could not generate fixed version: ' + (resp && resp.error)); return; }
    currentFixed = resp.fixed;
    updateActionBar();
    const blob = new Blob([resp.fixed.html], { type: 'text/html' });
    chrome.tabs.create({ url: URL.createObjectURL(blob) });
  });
}

function generateAndDownload() {
  chrome.runtime.sendMessage({ type: 'GET_FIXED_HTML', auditData: currentAudit }, resp => {
    if (!resp || resp.error) { alert('Could not generate fixed version.'); return; }
    currentFixed = resp.fixed;
    downloadFixed();
  });
}

function downloadFixed() {
  if (!currentFixed) return;
  const blob = new Blob([currentFixed.html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  let name = 'wcag22-fixed.html';
  try { name = new URL(currentAudit.url).hostname.replace(/\./g,'-') + '-wcag22-fixed.html'; } catch(e) {}
  a.download = name; a.href = url; a.click();
  URL.revokeObjectURL(url);
}

function updateActionBar() {
  if (!currentFixed) return;
  $('action-bar').classList.remove('hidden');
}

// ═══════════════════════════════════════════════════════════════════════════════
// CLICK-TO-HIGHLIGHT DELEGATION
// ═══════════════════════════════════════════════════════════════════════════════
document.querySelector('.content').addEventListener('click', e => {
  const iss = e.target.closest('.iss[data-selector], .iss[data-el]');
  if (!iss) return;
  const snippet  = decodeURIComponent(iss.dataset.el       || '');
  const selector = decodeURIComponent(iss.dataset.selector || '');
  if (!snippet && !selector) return;
  iss.classList.add('highlighting');
  setTimeout(() => iss.classList.remove('highlighting'), 1500);
  highlightElement(selector || null, snippet || null);
});

// ═══════════════════════════════════════════════════════════════════════════════
// UI QUALITY TAB
// ═══════════════════════════════════════════════════════════════════════════════
let currentUIAudit = null;

const UI_CAT_ICONS = {
  visual: '🎨', layout: '📐', ux: '🧭', performance: '⚡', content: '📝'
};
const UI_CAT_LABELS = {
  visual: 'Visual Design', layout: 'Layout', ux: 'UX Patterns', performance: 'Performance', content: 'Content'
};

function uiqPillClass(score) {
  return score >= 80 ? 'uiq-pill-good' : score >= 55 ? 'uiq-pill-ok' : 'uiq-pill-bad';
}

function runUIAudit() {
  const el = $('panel-ui-quality');
  el.innerHTML = `<div class="loading-wrap"><div class="spinner"></div><span>Running UI quality audit…</span></div>`;
  chrome.runtime.sendMessage({ type: 'RUN_UI_AUDIT' }, resp => {
    if (!resp || resp.error) {
      el.innerHTML = `<div class="empty"><div class="eicon">⚠️</div><h2>Audit failed</h2><p>${resp?.error || 'Unknown error'}</p></div>`;
      return;
    }
    currentUIAudit = resp.audit;
    el.dataset.loaded = '1';
    renderUIQuality(resp.audit);
  });
}

function renderUIQuality(audit) {
  const el = $('panel-ui-quality');
  const score = audit.overallScore;
  const CIRC2 = 2 * Math.PI * 27;
  const offset = CIRC2 - (score / 100) * CIRC2;
  const color = score >= 80 ? '#4ade80' : score >= 55 ? '#fbbf24' : '#f87171';

  const cats = Object.entries(audit.categoryScores);

  const checksHTML = audit.checks.map(c => {
    const issuesHTML = c.issues.map(iss => `
      <div class="uiq-issue" data-el="${encodeURIComponent(iss.el || '')}" data-selector="${encodeURIComponent(iss.selector || '')}" title="Click to highlight on page">
        <span class="uiq-issue-dot" style="background:${iss.impact === 'serious' ? '#ef4444' : iss.impact === 'moderate' ? '#f59e0b' : '#94a3b8'}"></span>
        <div style="flex:1;min-width:0">
          <div class="uiq-issue-msg">${esc(iss.message)}</div>
          ${iss.el ? `<div class="uiq-issue-el">${esc(iss.el.slice(0,120))}</div>` : ''}
          ${iss.selector ? `<div class="uiq-locate-hint">🎯 Click to locate on page</div>` : ''}
        </div>
      </div>`).join('');

    const passesHTML = c.passes.length > 0 ? `
      <div class="uiq-pass-list">
        ${c.passes.map(p => `<div class="uiq-pass-item">${esc(p)}</div>`).join('')}
      </div>` : '';

    return `
    <div class="uiq-check" id="uiq-${c.id}">
      <div class="uiq-check-hdr" onclick="toggleUICheck('${c.id}')">
        <span class="uiq-check-icon">${UI_CAT_ICONS[c.category] || '🔍'}</span>
        <span class="uiq-check-name">${esc(c.name)}</span>
        <span class="uiq-cat-badge cat-${c.category}">${UI_CAT_LABELS[c.category] || c.category}</span>
        <span class="uiq-score-pill ${uiqPillClass(c.score)}">${c.score}</span>
        <span class="uiq-chev">▼</span>
      </div>
      <div class="uiq-check-body">
        ${issuesHTML || ''}
        ${passesHTML}
        ${!issuesHTML && !passesHTML ? '<div style="padding:10px 12px;font-size:11px;color:var(--gray-400)">No issues detected</div>' : ''}
      </div>
    </div>`;
  }).join('');

  el.innerHTML = `
    <div class="uiq-hero">
      <div class="uiq-hero-top">
        <div class="uiq-ring">
          <svg viewBox="0 0 68 68" xmlns="http://www.w3.org/2000/svg">
            <circle class="track" cx="34" cy="34" r="27"/>
            <circle cx="34" cy="34" r="27" stroke="${color}"
              stroke-dasharray="${CIRC2.toFixed(1)}"
              stroke-dashoffset="${offset.toFixed(1)}"
              fill="none" stroke-width="6" stroke-linecap="round"/>
          </svg>
          <div class="uiq-ring-label">
            <span class="uiq-ring-num">${score}</span>
            <span class="uiq-ring-pct">/ 100</span>
          </div>
        </div>
        <div class="uiq-hero-text">
          <h2>UI Quality Score</h2>
          <p>${audit.totalIssues} issue${audit.totalIssues !== 1 ? 's' : ''} across ${audit.checks.length} checks covering heuristics, visual design, responsive layout &amp; content quality.</p>
        </div>
      </div>
      <div class="uiq-cat-grid">
        ${cats.map(([cat, cs]) => `
          <div class="uiq-cat-pill">
            <div class="cat-name">${UI_CAT_ICONS[cat] || ''} ${UI_CAT_LABELS[cat] || cat}</div>
            <div class="cat-score" style="color:${cs.score >= 80 ? '#4ade80' : cs.score >= 55 ? '#fbbf24' : '#f87171'}">${cs.score}</div>
          </div>`).join('')}
      </div>
      <button class="uiq-scan-btn" id="uiq-rescan-btn">↻ Re-run UI Audit</button>
    </div>

    <div style="font-size:10px;color:var(--gray-400);margin-bottom:8px;line-height:1.5;padding:0 2px">
      Evaluates <strong>Nielsen's 10 Heuristics</strong>, visual design principles, responsive design, and content quality.
      Click any issue to highlight it on the page.
    </div>

    ${checksHTML}`;

  // UI issue click-to-highlight
  el.querySelectorAll('.uiq-issue[data-selector], .uiq-issue[data-el]').forEach(row => {
    row.addEventListener('click', () => {
      const selector = decodeURIComponent(row.dataset.selector || '');
      const snippet  = decodeURIComponent(row.dataset.el || '');
      if (!selector && !snippet) return;
      row.style.background = '#fef9c3';
      setTimeout(() => row.style.background = '', 800);
      highlightElement(selector || null, snippet || null);
    });
  });

  $('uiq-rescan-btn').addEventListener('click', runUIAudit);

  // Expand first failed check automatically
  const firstFailed = audit.checks.find(c => c.issues.length > 0);
  if (firstFailed) {
    document.getElementById('uiq-' + firstFailed.id)?.classList.add('open');
  }
}

window.toggleUICheck = function(id) {
  document.getElementById('uiq-' + id)?.classList.toggle('open');
};

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN RENDER
// ═══════════════════════════════════════════════════════════════════════════════
function renderAll(audit) {
  currentAudit = audit;
  $('empty-state').classList.add('hidden');
  $('loading-state').classList.add('hidden');

  // Update tab issue counts
  const totalFailed = audit.results.filter(r => !r.passed).length;
  const new22Failed  = audit.results.filter(r => r.wcag22 && !r.passed).length;
  document.querySelectorAll('.tab').forEach(t => {
    const existing = t.querySelector('.cnt');
    if (existing) existing.remove();
  });
  const criteriaTab = document.querySelector('[data-tab="criteria"]');
  if (criteriaTab && totalFailed > 0) {
    criteriaTab.innerHTML += ` <span class="cnt">${totalFailed}</span>`;
  }

  renderOverview(audit);
  renderPrinciples(audit);
  renderCriteria(audit);
  renderPreview(audit, null);
}

// ── Escape HTML ───────────────────────────────────────────────────────────────
function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

// ── Message listener from background ─────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'AUDIT_COMPLETE') renderAll(msg.data);

  if (msg.type === 'AUDIT_LOADING') {
    $('empty-state').classList.add('hidden');
    $('loading-state').classList.remove('hidden');
  }

  // URL changed — reset panels and show loading
  if (msg.type === 'URL_CHANGED') {
    currentAudit = null;
    currentFixed  = null;
    $('panel-overview').innerHTML  = '';
    $('panel-principles').innerHTML = '';
    $('panel-criteria').innerHTML  = '';
    $('panel-preview').innerHTML   = '';
    const uiqPanel = $('panel-ui-quality');
    uiqPanel.innerHTML = '';
    delete uiqPanel.dataset.loaded;
    $('empty-state').classList.add('hidden');
    $('loading-state').classList.remove('hidden');
  }

  // UI audit finished from auto-scan
  if (msg.type === 'UI_AUDIT_COMPLETE') {
    const uiqPanel = $('panel-ui-quality');
    if (uiqPanel) renderUIQuality(msg.data);
  }

  // Audit error — show empty state
  if (msg.type === 'AUDIT_ERROR') {
    $('loading-state').classList.add('hidden');
    $('empty-state').classList.remove('hidden');
  }
});

// ── Load stored audit on open ─────────────────────────────────────────────────
chrome.runtime.sendMessage({ type: 'GET_STORED_AUDIT' }, resp => {
  if (resp && resp.audit) renderAll(resp.audit);
});

// ── Rescan button ─────────────────────────────────────────────────────────────
$('rescan-btn').addEventListener('click', () => {
  $('loading-state').classList.remove('hidden');
  $('panel-overview').innerHTML = '';
  $('panel-principles').innerHTML = '';
  $('panel-criteria').innerHTML = '';
  $('panel-preview').innerHTML = '';
  const uiqPanel = $('panel-ui-quality');
  uiqPanel.innerHTML = '';
  delete uiqPanel.dataset.loaded;
  chrome.runtime.sendMessage({ type: 'RUN_AUDIT' }, resp => {
    if (!resp || resp.error) {
      $('loading-state').classList.add('hidden');
      $('empty-state').classList.remove('hidden');
      return;
    }
    renderAll(resp.audit);
  });
});

// ── Action bar buttons ────────────────────────────────────────────────────────
$('download-btn').addEventListener('click', () => {
  if (currentFixed) { downloadFixed(); return; }
  chrome.runtime.sendMessage({ type: 'GET_FIXED_HTML', auditData: currentAudit }, resp => {
    if (resp && resp.fixed) { currentFixed = resp.fixed; downloadFixed(); }
  });
});
$('preview-open-btn').addEventListener('click', generateAndOpen);
