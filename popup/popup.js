// ─── WCAG 2.2 Popup Script ────────────────────────────────────────────────────

let currentAudit = null;
const $ = id => document.getElementById(id);
const CIRC = 2 * Math.PI * 29; // r=29

function scoreColor(s) { return s >= 80 ? '#15803d' : s >= 60 ? '#b45309' : '#b91c1c'; }
function scoreClass(s)  { return s >= 80 ? 'pass' : s >= 60 ? 'warn' : 'fail'; }

function renderAudit(audit) {
  currentAudit = audit;
  $('results').style.display = 'block';
  $('loading').style.display = 'none';

  // Ring
  const score = audit.overallScore;
  const offset = CIRC - (score / 100) * CIRC;
  $('ring-fill').style.strokeDashoffset = offset;
  $('ring-fill').style.stroke = scoreColor(score);
  $('overall-score').textContent = score;
  $('overall-score').style.color = scoreColor(score);

  // URL + badge
  try { $('page-url').textContent = new URL(audit.url).hostname; } catch(e) { $('page-url').textContent = audit.url; }
  const badge = $('issues-badge');
  if (audit.totalIssues === 0) {
    badge.textContent = '✓ No issues found';
    badge.style.background = '#dcfce7'; badge.style.color = '#15803d';
  } else {
    badge.textContent = `⚠ ${audit.totalIssues} issue${audit.totalIssues > 1 ? 's' : ''} found`;
    badge.style.background = '#fee2e2'; badge.style.color = '#b91c1c';
  }

  // WCAG 2.2 new criteria banner
  const newPassed = audit.wcag22Passed || 0;
  const newTotal  = audit.wcag22Total  || 9;
  const newIssues = audit.wcag22Issues || 0;
  $('wcag22-sub').textContent = `${newPassed}/${newTotal} new 2.2 criteria pass`;
  $('wcag22-stat').textContent = newIssues === 0 ? '✓' : `${newIssues}`;
  $('wcag22-stat').style.color = newIssues === 0 ? '#15803d' : '#7c3aed';
  $('wcag22-banner').style.borderColor = newIssues === 0 ? '#86efac' : '#c4b5fd';
  $('wcag22-banner').style.background = newIssues === 0
    ? 'linear-gradient(135deg,#f0fdf4,#dcfce7)'
    : 'linear-gradient(135deg,#f3e8ff,#ede9fe)';

  // Level cards
  ['A','AA','AAA'].forEach(lvl => {
    const ls = audit.levelScores[lvl];
    if (!ls) return;
    $(`score-${lvl}`).textContent = ls.score + '%';
    $(`status-${lvl}`).textContent = `${ls.passed}/${ls.total} criteria`;
    $(`level-${lvl}`).className = 'level-card ' + scoreClass(ls.score);
  });

  // Principle bars
  const icons = { perceivable:'#2563eb', operable:'#15803d', understandable:'#b45309', robust:'#7c3aed' };
  ['perceivable','operable','understandable','robust'].forEach(p => {
    const ps = audit.principleScores[p];
    if (!ps) return;
    const bar = $(`bar-${p}`);
    bar.style.width = ps.score + '%';
    bar.style.background = scoreColor(ps.score);
    $(`pct-${p}`).textContent = ps.score + '%';
  });

  chrome.runtime.sendMessage({ type: 'STORE_AUDIT', data: audit });
}

function showError(msg) {
  $('loading').style.display = 'none';
  $('error-msg').style.display = 'block';
  $('error-msg').textContent = '⚠ ' + msg;
}

$('scan-btn').addEventListener('click', () => {
  $('scan-btn').disabled = true;
  $('results').style.display = 'none';
  $('error-msg').style.display = 'none';
  $('loading').style.display = 'flex';
  chrome.runtime.sendMessage({ type: 'RUN_AUDIT' }, response => {
    $('scan-btn').disabled = false;
    if (chrome.runtime.lastError || !response) { showError('Could not scan this page. Try refreshing.'); return; }
    if (response.error) { showError(response.error); return; }
    renderAudit(response.audit);
  });
});

$('open-panel-btn').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL' });
  window.close();
});

$('preview-btn').addEventListener('click', () => {
  if (!currentAudit) return;
  chrome.runtime.sendMessage({ type: 'GET_FIXED_HTML', auditData: currentAudit }, resp => {
    if (!resp || resp.error) { alert('Could not generate fixed version.'); return; }
    const blob = new Blob([resp.fixed.html], { type: 'text/html' });
    chrome.tabs.create({ url: URL.createObjectURL(blob) });
  });
});

$('download-btn').addEventListener('click', () => {
  if (!currentAudit) return;
  chrome.runtime.sendMessage({ type: 'GET_FIXED_HTML', auditData: currentAudit }, resp => {
    if (!resp || resp.error) { alert('Could not generate fixed version.'); return; }
    const blob = new Blob([resp.fixed.html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    try { a.download = new URL(currentAudit.url).hostname.replace(/\./g,'-') + '-wcag22-fixed.html'; } catch(e) { a.download = 'wcag22-fixed.html'; }
    a.href = url; a.click();
    URL.revokeObjectURL(url);
  });
});
