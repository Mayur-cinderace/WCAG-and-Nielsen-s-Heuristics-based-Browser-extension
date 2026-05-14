// ─── WCAG 2.2 Background Service Worker ──────────────────────────────────────

let storedAudit = null;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  // ── Run audit on active tab ─────────────────────────────────────────────
  if (msg.type === 'RUN_AUDIT') {
    chrome.tabs.query({ active: true, currentWindow: true }, async tabs => {
      const tab = tabs[0];
      if (!tab || !tab.id) {
        sendResponse({ error: 'No active tab found.' });
        return;
      }
      // Notify sidepanel that scan is starting
      chrome.runtime.sendMessage({ type: 'AUDIT_LOADING' }).catch(() => {});

      try {
        // Inject engine + fixer
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['lib/engine.js', 'lib/fixer.js']
        });
        // Run audit
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            try { return window.__WCAGEngine.runAudit(); }
            catch(e) { return { error: e.message }; }
          }
        });
        const audit = results[0]?.result;
        if (!audit || audit.error) {
          sendResponse({ error: audit?.error || 'Audit failed.' });
          return;
        }
        storedAudit = audit;
        // Broadcast to sidepanel
        chrome.runtime.sendMessage({ type: 'AUDIT_COMPLETE', data: audit }).catch(() => {});
        sendResponse({ audit });
      } catch(e) {
        sendResponse({ error: e.message });
      }
    });
    return true; // keep channel open for async
  }

  // ── Get fixed HTML ──────────────────────────────────────────────────────
  if (msg.type === 'GET_FIXED_HTML') {
    chrome.tabs.query({ active: true, currentWindow: true }, async tabs => {
      const tab = tabs[0];
      if (!tab || !tab.id) { sendResponse({ error: 'No active tab.' }); return; }
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['lib/engine.js', 'lib/fixer.js']
        });
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (auditData) => {
            try { return window.__WCAGFixer.applyFixes(auditData); }
            catch(e) { return { error: e.message }; }
          },
          args: [msg.auditData || storedAudit]
        });
        const fixed = results[0]?.result;
        if (!fixed || fixed.error) { sendResponse({ error: fixed?.error || 'Fix failed.' }); return; }
        sendResponse({ fixed });
      } catch(e) {
        sendResponse({ error: e.message });
      }
    });
    return true;
  }

  // ── Store / retrieve audit ──────────────────────────────────────────────
  if (msg.type === 'STORE_AUDIT') {
    storedAudit = msg.data;
    sendResponse({ ok: true });
    return;
  }

  if (msg.type === 'GET_STORED_AUDIT') {
    sendResponse({ audit: storedAudit });
    return;
  }

  // ── Open side panel ─────────────────────────────────────────────────────
  if (msg.type === 'OPEN_SIDE_PANEL') {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      if (tabs[0]) chrome.sidePanel.open({ tabId: tabs[0].id });
    });
    return;
  }

  // ── Highlight element on page ────────────────────────────────────────────
  if (msg.type === 'HIGHLIGHT_ELEMENT') {
    chrome.tabs.query({ active: true, currentWindow: true }, async tabs => {
      const tab = tabs[0];
      if (!tab || !tab.id) { sendResponse({ ok: false }); return; }
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (selector, snippet) => {
            // ── Remove any existing highlight ──────────────────────────────
            document.getElementById('__wcag_highlight__')?.remove();
            document.getElementById('__wcag_tooltip__')?.remove();

            // ── Multi-strategy element finder ──────────────────────────────
            function findElement(selector, snippet) {
              // Strategy 1: Direct CSS selector (from getSelector in engine/ui-auditor)
              if (selector) {
                try {
                  const el = document.querySelector(selector);
                  if (el) return el;
                } catch(e) {}
              }

              if (!snippet || snippet === '<body>' || snippet === '<html>'
                  || snippet === '<style>' || snippet === '<title>') {
                if (snippet === '<body>') return document.body;
                if (snippet === '<html>') return document.documentElement;
                return null;
              }

              // Strategy 2: Extract id from snippet → #id
              const idM = snippet.match(/\sid="([^"]+)"/);
              if (idM) {
                try {
                  const el = document.getElementById(idM[1]);
                  if (el) return el;
                } catch(e) {}
              }

              // Strategy 3: Extract tag + class from snippet
              const tagM = snippet.match(/^<([a-z][a-z0-9-]*)/i);
              if (tagM) {
                const tag = tagM[1].toLowerCase();
                const clsM = snippet.match(/\sclass="([^"]+)"/);
                if (clsM) {
                  const firstCls = clsM[1].trim().split(/\s+/)[0];
                  try {
                    const el = document.querySelector(`${tag}.${CSS.escape(firstCls)}`);
                    if (el) return el;
                    // Try all classes combined
                    const allCls = clsM[1].trim().split(/\s+/).map(c => '.' + CSS.escape(c)).join('');
                    const el2 = document.querySelector(tag + allCls);
                    if (el2) return el2;
                  } catch(e) {}
                }

                // Strategy 4: Match by tag + key attributes (src, href, name, type)
                const attrPairs = [...snippet.matchAll(/\s(src|href|name|type|role|aria-label)="([^"]+)"/g)];
                if (attrPairs.length > 0) {
                  try {
                    const attrSel = attrPairs.slice(0,2).map(([,a,v]) => `[${a}="${CSS.escape(v)}"]`).join('');
                    const el = document.querySelector(tag + attrSel) || document.querySelector(attrSel);
                    if (el) return el;
                  } catch(e) {}
                }

                // Strategy 5: Tag + text content match
                const textM = snippet.match(/>([^<]{3,80})</);
                if (textM) {
                  const needle = textM[1].trim().toLowerCase();
                  const candidates = document.querySelectorAll(tag);
                  for (const c of candidates) {
                    if (c.textContent.trim().toLowerCase().startsWith(needle.slice(0, 40))) return c;
                  }
                }

                // Strategy 6: outerHTML prefix match (improved — use more chars)
                const snipClean = snippet.toLowerCase().replace(/\s+/g, ' ').trim();
                const prefix50 = snipClean.slice(0, 60);
                const candidates2 = document.querySelectorAll(tag);
                for (const c of candidates2) {
                  const oh = c.outerHTML.toLowerCase().replace(/\s+/g, ' ').trim();
                  if (oh.startsWith(prefix50)) return c;
                }
              }

              // Strategy 7: Full-DOM outerHTML scan (last resort)
              const all = document.querySelectorAll('*');
              const short = snippet.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 50);
              for (const node of all) {
                const oh = (node.outerHTML || '').toLowerCase().replace(/\s+/g, ' ').trim();
                if (oh.startsWith(short)) return node;
              }

              return null;
            }

            const el = findElement(selector, snippet);
            if (!el) return false;

            // ── Scroll into view ───────────────────────────────────────────
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });

            // ── Build animated spotlight overlay ───────────────────────────
            function createOverlay() {
              const rect = el.getBoundingClientRect();
              const pad = 6;
              const overlay = document.createElement('div');
              overlay.id = '__wcag_highlight__';
              overlay.style.cssText = `
                position:fixed;
                top:${rect.top - pad}px;
                left:${rect.left - pad}px;
                width:${rect.width + pad * 2}px;
                height:${rect.height + pad * 2}px;
                border:3px solid #f59e0b;
                border-radius:6px;
                background:rgba(245,158,11,0.10);
                box-shadow:0 0 0 4000px rgba(0,0,0,0.30), 0 0 20px 4px rgba(245,158,11,0.5);
                pointer-events:none;
                z-index:2147483647;
                transition:opacity 0.4s;
                animation:__wcag_pulse 1.4s ease-in-out 2;
              `;

              // Tooltip showing element tag + class/id
              const label = (el.id ? '#'+el.id : el.className ? '.'+el.className.trim().split(/\s+/)[0] : el.tagName.toLowerCase());
              const tooltip = document.createElement('div');
              tooltip.id = '__wcag_tooltip__';
              tooltip.style.cssText = `
                position:fixed;
                top:${Math.max(4, rect.top - pad - 32)}px;
                left:${rect.left - pad}px;
                background:#1e293b;color:#f8fafc;
                font:bold 12px/1 monospace;
                padding:5px 10px;border-radius:4px;
                pointer-events:none;z-index:2147483647;
                white-space:nowrap;
                box-shadow:0 2px 8px rgba(0,0,0,0.4);
              `;
              tooltip.textContent = `<${el.tagName.toLowerCase()}> ${label}`;

              // Pulse keyframes (inject once)
              if (!document.getElementById('__wcag_style__')) {
                const style = document.createElement('style');
                style.id = '__wcag_style__';
                style.textContent = `@keyframes __wcag_pulse {
                  0%,100%{box-shadow:0 0 0 4000px rgba(0,0,0,0.30),0 0 20px 4px rgba(245,158,11,0.5)}
                  50%{box-shadow:0 0 0 4000px rgba(0,0,0,0.30),0 0 28px 8px rgba(245,158,11,0.9)}
                }`;
                document.head.appendChild(style);
              }

              document.body.appendChild(overlay);
              document.body.appendChild(tooltip);

              // Update position if element moved (e.g. sticky header)
              const reposition = () => {
                const r2 = el.getBoundingClientRect();
                overlay.style.top  = `${r2.top  - pad}px`;
                overlay.style.left = `${r2.left - pad}px`;
                overlay.style.width  = `${r2.width  + pad*2}px`;
                overlay.style.height = `${r2.height + pad*2}px`;
                tooltip.style.top  = `${Math.max(4, r2.top - pad - 32)}px`;
                tooltip.style.left = `${r2.left - pad}px`;
              };
              const raf = requestAnimationFrame(function loop() {
                reposition();
                _rafId = requestAnimationFrame(loop);
              });
              let _rafId = raf;

              const dismiss = () => {
                cancelAnimationFrame(_rafId);
                overlay.style.opacity = '0';
                tooltip.style.opacity = '0';
                setTimeout(() => { overlay.remove(); tooltip.remove(); }, 400);
                document.removeEventListener('click', dismiss);
                document.removeEventListener('keydown', dismiss);
              };
              setTimeout(() => {
                document.addEventListener('click', dismiss);
                document.addEventListener('keydown', dismiss);
              }, 200);
              setTimeout(dismiss, 6000); // auto-dismiss after 6s
            }

            // Small delay so scroll settles before placing overlay
            setTimeout(createOverlay, 350);
            return true;
          },
          args: [msg.selector || null, msg.snippet || null]
        });
        sendResponse({ ok: true });
      } catch(e) {
        sendResponse({ ok: false, error: e.message });
      }
    });
    return true;
  }

  // ── Run UI quality audit ─────────────────────────────────────────────────
  if (msg.type === 'RUN_UI_AUDIT') {
    chrome.tabs.query({ active: true, currentWindow: true }, async tabs => {
      const tab = tabs[0];
      if (!tab || !tab.id) { sendResponse({ error: 'No active tab.' }); return; }
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['lib/ui-auditor.js']
        });
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            try { return window.__UIAuditor.runAudit(); }
            catch(e) { return { error: e.message }; }
          }
        });
        const audit = results[0]?.result;
        if (!audit || audit.error) { sendResponse({ error: audit?.error || 'UI audit failed.' }); return; }
        sendResponse({ audit });
      } catch(e) {
        sendResponse({ error: e.message });
      }
    });
    return true;
  }
});

// ── Auto-scan when URL changes in the active tab ─────────────────────────────
let lastScannedUrl = null;

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // Only act when the page has fully loaded and has a URL
  if (changeInfo.status !== 'complete') return;
  if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) return;

  // Check if this is the active tab in the current window
  const activeTabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeTab = activeTabs[0];
  if (!activeTab || activeTab.id !== tabId) return;

  // Only re-scan if the URL actually changed
  if (tab.url === lastScannedUrl) return;
  lastScannedUrl = tab.url;

  // Notify sidepanel that URL changed and a new scan is starting
  chrome.runtime.sendMessage({ type: 'URL_CHANGED', url: tab.url }).catch(() => {});
  chrome.runtime.sendMessage({ type: 'AUDIT_LOADING' }).catch(() => {});

  try {
    // Inject engine + fixer and run WCAG audit
    await chrome.scripting.executeScript({ target: { tabId }, files: ['lib/engine.js', 'lib/fixer.js'] });
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        try { return window.__WCAGEngine.runAudit(); }
        catch(e) { return { error: e.message }; }
      }
    });
    const audit = results[0]?.result;
    if (!audit || audit.error) {
      chrome.runtime.sendMessage({ type: 'AUDIT_ERROR', error: audit?.error || 'Audit failed.' }).catch(() => {});
      return;
    }
    storedAudit = audit;
    chrome.runtime.sendMessage({ type: 'AUDIT_COMPLETE', data: audit }).catch(() => {});

    // Also run UI audit and broadcast
    await chrome.scripting.executeScript({ target: { tabId }, files: ['lib/ui-auditor.js'] });
    const uiResults = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        try { return window.__UIAuditor.runAudit(); }
        catch(e) { return { error: e.message }; }
      }
    });
    const uiAudit = uiResults[0]?.result;
    if (uiAudit && !uiAudit.error) {
      chrome.runtime.sendMessage({ type: 'UI_AUDIT_COMPLETE', data: uiAudit }).catch(() => {});
    }
  } catch(e) {
    chrome.runtime.sendMessage({ type: 'AUDIT_ERROR', error: e.message }).catch(() => {});
  }
});
