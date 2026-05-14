// ─── WCAG 2.2 Audit Engine ───────────────────────────────────────────────────
// Full WCAG 2.2 implementation — 9 new criteria, 4.1.1 Parsing removed
// Covers all 4 Principles across Level A, AA, AAA

if (!window.__WCAGEngine) { const WCAGEngine = (() => {

  // ── Helpers ──────────────────────────────────────────────────────────────

  function getContrastRatio(fg, bg) {
    const l1 = relativeLuminance(fg);
    const l2 = relativeLuminance(bg);
    const lighter = Math.max(l1, l2);
    const darker  = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function relativeLuminance(rgb) {
    const vals = parseRGB(rgb);
    if (!vals) return 0;
    return vals.map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }).reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
  }

  function parseRGB(str) {
    if (!str || str === 'transparent') return [255, 255, 255];
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    return m ? [+m[1], +m[2], +m[3]] : null;
  }

  function getEffectiveBg(el) {
    let cur = el;
    while (cur && cur !== document.body) {
      const bg = getComputedStyle(cur).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
      cur = cur.parentElement;
    }
    return 'rgb(255,255,255)';
  }

  function hasAttr(el, ...attrs) {
    return attrs.some(a => el.hasAttribute(a));
  }

  function getTextContent(el) {
    return (el.textContent || '').trim();
  }

  function isHidden(el) {
    const s = getComputedStyle(el);
    return s.display === 'none' || s.visibility === 'hidden' || el.getAttribute('aria-hidden') === 'true';
  }

  function serialize(el) {
    if (typeof el === 'string') return el;
    return el.outerHTML.slice(0, 200);
  }

  // Build a unique CSS path by walking up the ancestor chain.
  // Stops at the first ancestor with an id (produces a short rooted path).
  function getSelector(el) {
    if (!el || typeof el !== 'object' || !el.tagName) return null;
    try {
      const parts = [];
      let cur = el;
      while (cur && cur.tagName && cur !== document.documentElement) {
        const tag = cur.tagName.toLowerCase();
        if (cur.id) {
          parts.unshift('#' + CSS.escape(cur.id));
          break;
        }
        const rawCls = (typeof cur.className === 'string') ? cur.className.trim() : '';
        const cls = rawCls.split(' ').filter(Boolean).slice(0, 2)
          .map(function(c) { return '.' + CSS.escape(c); }).join('');
        let nthPart = '';
        if (cur.parentElement) {
          const sameTag = Array.from(cur.parentElement.children)
            .filter(function(c) { return c.tagName === cur.tagName; });
          if (sameTag.length > 1) {
            nthPart = ':nth-of-type(' + (sameTag.indexOf(cur) + 1) + ')';
          }
        }
        parts.unshift(tag + cls + nthPart);
        cur = cur.parentElement;
        if (parts.length >= 4) break;
      }
      return parts.join(' > ') || null;
    } catch(e) { return null; }
  }

  function mkIssue(el, message, impact, extra) {
    const isStr = typeof el === 'string';
    const base = {
      el: isStr ? el : (el.outerHTML || '').slice(0, 200),
      selector: isStr ? null : getSelector(el),
      message,
      impact
    };
    return extra ? Object.assign(base, extra) : base;
  }



  // ─────────────────────────────────────────────────────────────────────────
  // PERCEIVABLE
  // ─────────────────────────────────────────────────────────────────────────

  function checkImgAlt() {
    const issues = [];
    document.querySelectorAll('img, [role="img"]').forEach(img => {
      if (isHidden(img)) return;
      if (!hasAttr(img, 'alt')) {
        issues.push(mkIssue(img, 'Image missing alt attribute', 'critical'));
      } else if (img.alt && /^(image|photo|picture|img|graphic|icon)\s*(of)?$/i.test(img.alt.trim())) {
        issues.push(mkIssue(img, `Alt text "${img.alt}" is non-descriptive`, 'moderate'));
      }
    });
    document.querySelectorAll('svg:not([aria-hidden="true"])').forEach(svg => {
      if (isHidden(svg)) return;
      const hasTitle = svg.querySelector('title');
      const hasLabel = svg.hasAttribute('aria-label') || svg.hasAttribute('aria-labelledby');
      const role = svg.getAttribute('role');
      if (!hasTitle && !hasLabel && role && role !== 'presentation' && role !== 'none') {
        issues.push(mkIssue(svg, 'SVG with role missing accessible name — add <title> or aria-label', 'serious'));
      }
    });
    return issues;
  }

  function checkVideoAudio() {
    const issues = [];
    document.querySelectorAll('video').forEach(v => {
      if (!v.querySelector('track[kind="captions"]') && !v.querySelector('track[kind="subtitles"]')) {
        issues.push(mkIssue(v, 'Video missing captions/subtitles track (SC 1.2.2)', 'critical'));
      }
      if (!v.querySelector('track[kind="descriptions"]')) {
        issues.push(mkIssue(v, 'Video missing audio description track (SC 1.2.5)', 'serious'));
      }
    });
    document.querySelectorAll('audio').forEach(a => {
      issues.push(mkIssue(a, 'Audio element — verify transcript is available nearby (SC 1.2.1)', 'moderate'));
    });
    return issues;
  }

  function checkTableStructure() {
    const issues = [];
    document.querySelectorAll('table').forEach((table, i) => {
      if (isHidden(table)) return;
      const isPresentation = table.getAttribute('role') === 'presentation' || table.getAttribute('role') === 'none';
      if (!isPresentation) {
        if (!table.querySelector('th') && !table.querySelector('[scope]') && !table.getAttribute('aria-label')) {
          issues.push(mkIssue(table, 'Data table missing header cells (<th> or scope)', 'serious'));
        }
        if (!table.querySelector('caption') && !table.getAttribute('aria-label') && !table.getAttribute('aria-labelledby')) {
          issues.push(mkIssue(table, 'Table missing caption or accessible label', 'moderate'));
        }
      }
    });
    return issues;
  }

  function checkHeadingOrder() {
    const issues = [];
    const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(h => !isHidden(h));
    let prev = 0;
    headings.forEach(h => {
      const level = parseInt(h.tagName[1]);
      if (prev && level > prev + 1) {
        issues.push(mkIssue(h, `Heading skips from H${prev} to H${level}`, 'moderate'));
      }
      if (!getTextContent(h)) {
        issues.push(mkIssue(h, 'Empty heading tag', 'serious'));
      }
      prev = level;
    });
    if (!document.querySelector('h1')) {
      issues.push(mkIssue('<body>', 'Page has no H1 heading', 'serious'));
    }
    return issues;
  }

  function checkOrientationLock() {
    const issues = [];
    try {
      [...document.styleSheets].forEach(sheet => {
        [...(sheet.cssRules || [])].forEach(rule => {
          if (rule.type === CSSRule.MEDIA_RULE) {
            const cond = rule.conditionText || '';
            if (cond.includes('orientation') && (cond.includes('portrait') || cond.includes('landscape'))) {
              issues.push(mkIssue('<style>', 'CSS orientation media query found — verify content is not locked to one orientation (SC 1.3.4)', 'moderate'));
            }
          }
        });
      });
    } catch(e) {}
    return issues;
  }

  function checkInputType() {
    const issues = [];
    document.querySelectorAll('input').forEach(el => {
      if (isHidden(el)) return;
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      const name = (el.getAttribute('name') || el.getAttribute('autocomplete') || '').toLowerCase();
      if (type === 'text') {
        if (name.includes('email')) issues.push(mkIssue(el, 'Input appears to be email but uses type="text" — use type="email"', 'moderate'));
        if (name.includes('phone') || name.includes('tel')) issues.push(mkIssue(el, 'Input appears to be phone — use type="tel"', 'moderate'));
      }
      if (!el.getAttribute('autocomplete')) {
        const knownNames = ['name','email','tel','street-address','postal-code','cc-number','bday','username','new-password','current-password'];
        if (knownNames.some(n => name.includes(n))) {
          issues.push(mkIssue(el, 'Consider adding autocomplete attribute for easier form completion (SC 1.3.5)', 'minor'));
        }
      }
    });
    return issues;
  }

  function checkColorOnly() {
    const issues = [];
    document.querySelectorAll('a').forEach(a => {
      if (isHidden(a)) return;
      const s = getComputedStyle(a);
      if (s.textDecorationLine === 'none' && a.parentElement) {
        const parentColor = getComputedStyle(a.parentElement).color;
        if (parentColor === s.color) {
          issues.push(mkIssue(a, 'Link has no underline and same color as surrounding text — color alone distinguishes it (SC 1.4.1)', 'serious'));
        }
      }
    });
    return issues;
  }

  function checkColorContrast() {
    const issues = [];
    const textEls = document.querySelectorAll('p, span, h1, h2, h3, h4, h5, h6, li, td, th, label, a, button');
    let checked = 0;
    textEls.forEach(el => {
      if (isHidden(el) || checked > 200) return;
      const text = getTextContent(el);
      if (!text || text.length < 2) return;
      checked++;
      const style = getComputedStyle(el);
      const fg = style.color;
      const bg = getEffectiveBg(el);
      const fgRGB = parseRGB(fg);
      const bgRGB = parseRGB(bg);
      if (!fgRGB || !bgRGB) return;
      const ratio = getContrastRatio(fg, bg);
      const fontSize = parseFloat(style.fontSize);
      const bold = parseInt(style.fontWeight) >= 700;
      const isLarge = fontSize >= 18 || (bold && fontSize >= 14);
      const requiredAA  = isLarge ? 3 : 4.5;
      const requiredAAA = isLarge ? 4.5 : 7;
      if (ratio < requiredAA) {
        issues.push(mkIssue(el, `Contrast ratio ${ratio.toFixed(2)}:1 fails AA (${requiredAA}:1) (SC 1.4.3)`, 'critical', { ratio, requiredAA, requiredAAA }));
      } else if (ratio < requiredAAA) {
        issues.push(mkIssue(el, `Contrast ratio ${ratio.toFixed(2)}:1 fails AAA (${requiredAAA}:1) (SC 1.4.6)`, 'minor', { ratio, requiredAA, requiredAAA, level: 'AAA' }));
      }
    });
    return issues;
  }

  function checkTextResize() {
    const issues = [];
    document.querySelectorAll('*').forEach(el => {
      const style = getComputedStyle(el);
      const fs = style.fontSize;
      if (fs && fs.endsWith('px')) {
        const size = parseFloat(fs);
        if (size < 10 && getTextContent(el).length > 1) {
          issues.push(mkIssue(el, `Font size ${size}px may be too small to read (SC 1.4.4)`, 'moderate'));
        }
      }
    });
    return issues;
  }

  function checkReflow() {
    const issues = [];
    document.querySelectorAll('[style]').forEach(el => {
      const style = el.getAttribute('style') || '';
      const m = style.match(/width\s*:\s*(\d+)px/);
      if (m && parseInt(m[1]) > 320) {
        issues.push(mkIssue(el, `Fixed inline width ${m[1]}px may cause horizontal scrolling at 320px viewport (SC 1.4.10 Reflow)`, 'moderate'));
      }
    });
    return issues;
  }

  function checkNonTextContrast() {
    const issues = [];
    document.querySelectorAll('input, button, select, textarea').forEach(el => {
      if (isHidden(el)) return;
      const s = getComputedStyle(el);
      const borderColor = s.borderColor;
      const bg = getEffectiveBg(el.parentElement || document.body);
      if (borderColor && borderColor !== 'transparent' && parseRGB(borderColor)) {
        const ratio = getContrastRatio(borderColor, bg);
        if (ratio < 3) {
          issues.push(mkIssue(el, `UI component border contrast ${ratio.toFixed(2)}:1 is below 3:1 minimum (SC 1.4.11)`, 'serious'));
        }
      }
    });
    return issues;
  }

  function checkTextSpacing() {
    const issues = [];
    const blocks = document.querySelectorAll('p, li, td, th');
    let checked = 0;
    blocks.forEach(el => {
      if (checked > 100 || isHidden(el)) return;
      checked++;
      const style = getComputedStyle(el);
      const lh = parseFloat(style.lineHeight);
      const fs = parseFloat(style.fontSize);
      if (fs && lh && lh < fs * 1.5) {
        issues.push(mkIssue(el, `Line height (${(lh/fs).toFixed(2)}×) is below 1.5× recommendation (SC 1.4.12)`, 'minor'));
      }
    });
    return issues;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // OPERABLE
  // ─────────────────────────────────────────────────────────────────────────

  function checkKeyboardFocus() {
    const issues = [];
    document.querySelectorAll('a, button, input, select, textarea, [tabindex]').forEach(el => {
      if (isHidden(el)) return;
      const style = getComputedStyle(el);
      if (style.outlineStyle === 'none' || style.outlineWidth === '0px') {
        const hasShadow = style.boxShadow && style.boxShadow !== 'none';
        if (!hasShadow) {
          issues.push(mkIssue(el, 'Element may have no visible focus indicator — outline removed (SC 2.4.7)', 'serious'));
        }
      }
    });
    return issues;
  }

  function checkSkipLinks() {
    const issues = [];
    const hasSkip = document.querySelector('a[href^="#"]');
    if (!hasSkip) {
      issues.push(mkIssue('<body>', 'No skip navigation link found (SC 2.4.1)', 'moderate'));
    }
    if (!document.querySelector('main, [role="main"]')) {
      issues.push(mkIssue('<body>', 'No <main> landmark — screen readers cannot navigate to main content (SC 2.4.1)', 'serious'));
    }
    return issues;
  }

  function checkPageTitle() {
    const issues = [];
    if (!document.title || !document.title.trim()) {
      issues.push(mkIssue('<title>', 'Page has no title (SC 2.4.2)', 'serious'));
    }
    return issues;
  }

  function checkTabindex() {
    const issues = [];
    document.querySelectorAll('[tabindex]').forEach(el => {
      const val = parseInt(el.getAttribute('tabindex'));
      if (val > 0) {
        issues.push(mkIssue(el, `tabindex="${val}" disrupts natural tab order (SC 2.4.3)`, 'moderate'));
      }
    });
    return issues;
  }

  function checkLinks() {
    const issues = [];
    const vagueTerms = ['click here', 'here', 'read more', 'more', 'link', 'this', 'learn more', 'go', 'details'];
    document.querySelectorAll('a').forEach(a => {
      if (isHidden(a)) return;
      const text = getTextContent(a) || a.getAttribute('aria-label') || a.getAttribute('title') || '';
      if (!text.trim()) {
        issues.push(mkIssue(a, 'Link has no accessible text (SC 2.4.4)', 'critical'));
      } else if (vagueTerms.includes(text.toLowerCase())) {
        issues.push(mkIssue(a, `Link text "${text}" is non-descriptive (SC 2.4.4)`, 'moderate'));
      }
    });
    return issues;
  }

  // NEW in WCAG 2.2 — SC 2.4.11 Focus Not Obscured Minimum (AA)
  function checkFocusNotObscured() {
    const issues = [];
    const stickyEls = [];
    document.querySelectorAll('*').forEach(el => {
      const s = getComputedStyle(el);
      if ((s.position === 'sticky' || s.position === 'fixed') && !isHidden(el)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 100 && rect.height > 30) stickyEls.push({ el, pos: s.position });
      }
    });
    if (stickyEls.length > 0) {
      const hasScrollMargin = [...document.styleSheets].some(sheet => {
        try {
          return [...(sheet.cssRules || [])].some(r => r.cssText && r.cssText.includes('scroll-margin'));
        } catch(e) { return false; }
      });
      if (!hasScrollMargin) {
        issues.push(mkIssue(stickyEls[0].el, `${stickyEls[0].pos === 'fixed' ? 'Fixed' : 'Sticky'} element may obscure focused components — add scroll-margin to focusable elements (SC 2.4.11 Focus Not Obscured)`, 'serious'));
      }
    }
    return issues;
  }

  // NEW in WCAG 2.2 — SC 2.4.12 Focus Not Obscured Enhanced (AAA)
  function checkFocusNotObscuredEnhanced() {
    const issues = [];
    let count = 0;
    document.querySelectorAll('*').forEach(el => {
      if (count > 0) return;
      const s = getComputedStyle(el);
      if (s.position === 'fixed' && !isHidden(el)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 100 && rect.height > 30) {
          count++;
          issues.push(mkIssue(el, 'Fixed element present — AAA requires focus is never even partially obscured (SC 2.4.12)', 'minor'));
        }
      }
    });
    return issues;
  }

  // NEW in WCAG 2.2 — SC 2.4.13 Focus Appearance (AAA)
  function checkFocusAppearance() {
    const issues = [];
    document.querySelectorAll('a, button, input, select, textarea').forEach(el => {
      if (isHidden(el)) return;
      const s = getComputedStyle(el);
      const outlineWidth = parseFloat(s.outlineWidth);
      if (outlineWidth > 0 && outlineWidth < 2) {
        issues.push(mkIssue(el, `Focus outline is ${outlineWidth}px — AAA requires ≥2px (SC 2.4.13 Focus Appearance)`, 'minor'));
      }
    });
    return issues;
  }

  function checkLabelInName() {
    const issues = [];
    document.querySelectorAll('button, a, [role="button"], [role="link"]').forEach(el => {
      if (isHidden(el)) return;
      const visibleText = getTextContent(el);
      const ariaLabel = el.getAttribute('aria-label') || '';
      if (ariaLabel && visibleText && !ariaLabel.toLowerCase().includes(visibleText.toLowerCase())) {
        issues.push(mkIssue(el, `aria-label "${ariaLabel}" doesn't contain visible text "${visibleText}" — speech users can't activate by voice (SC 2.5.3)`, 'serious'));
      }
    });
    return issues;
  }

  // NEW in WCAG 2.2 — SC 2.5.7 Dragging Movements (AA)
  function checkDraggingMovements() {
    const issues = [];
    document.querySelectorAll('[draggable="true"]').forEach(el => {
      if (isHidden(el)) return;
      const hasAlt = el.querySelector('button') || el.getAttribute('aria-description');
      if (!hasAlt) {
        issues.push(mkIssue(el, 'Draggable element has no single-pointer alternative — motor-impaired users need a button/click alternative (SC 2.5.7)', 'serious'));
      }
    });
    document.querySelectorAll('[data-sortable], .sortable, .drag-list').forEach(el => {
      issues.push(mkIssue(el, 'Sortable/draggable container detected — verify pointer alternative exists (SC 2.5.7)', 'moderate'));
    });
    return issues;
  }

  function checkPointerTarget() {
    const issues = [];
    document.querySelectorAll('a, button, [role="button"], [role="link"], [role="menuitem"], input[type="checkbox"], input[type="radio"]').forEach(el => {
      if (isHidden(el)) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (rect.width < 24 || rect.height < 24)) {
        const isInlineLink = el.tagName === 'A' && el.parentElement && getComputedStyle(el.parentElement).display !== 'block';
        if (!isInlineLink) {
          issues.push(mkIssue(el, `Target size ${Math.round(rect.width)}×${Math.round(rect.height)}px is below 24×24px (SC 2.5.8)`, 'moderate'));
        }
      }
    });
    return issues;
  }

  function checkMotion() {
    const issues = [];
    let hasAnimation = false;
    [...document.styleSheets].forEach(sheet => {
      try {
        [...(sheet.cssRules || [])].forEach(r => { if (r.type === CSSRule.KEYFRAMES_RULE) hasAnimation = true; });
      } catch(e) {}
    });
    if (hasAnimation) {
      const hasReducedMotion = [...document.styleSheets].some(sheet => {
        try {
          return [...(sheet.cssRules || [])].some(r =>
            r.type === CSSRule.MEDIA_RULE && r.conditionText && r.conditionText.includes('prefers-reduced-motion'));
        } catch(e) { return false; }
      });
      if (!hasReducedMotion) {
        issues.push(mkIssue('<style>', 'CSS animations detected but no prefers-reduced-motion media query found (SC 2.3.3)', 'moderate'));
      }
    }
    return issues;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // UNDERSTANDABLE
  // ─────────────────────────────────────────────────────────────────────────

  function checkLang() {
    const issues = [];
    const html = document.documentElement;
    if (!html.getAttribute('lang')) {
      issues.push(mkIssue('<html>', 'Page language not declared — missing lang attribute (SC 3.1.1)', 'serious'));
    } else {
      const lang = html.getAttribute('lang');
      if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang)) {
        issues.push(mkIssue('<html>', `lang="${lang}" is not a valid BCP-47 tag (SC 3.1.1)`, 'moderate'));
      }
    }
    return issues;
  }

  function checkLangOfParts() {
    const issues = [];
    document.querySelectorAll('[lang]').forEach(el => {
      const lang = el.getAttribute('lang');
      if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang)) {
        issues.push(mkIssue(el, `lang="${lang}" on element is not a valid BCP-47 tag (SC 3.1.2)`, 'moderate'));
      }
    });
    return issues;
  }

  function checkReadingLevel() {
    const issues = [];
    const body = document.body;
    if (body) {
      const text = body.innerText || '';
      const words = text.split(/\s+/).filter(w => w.length > 0);
      const longWords = words.filter(w => w.length > 8).length;
      const ratio = words.length > 0 ? longWords / words.length : 0;
      if (ratio > 0.3) {
        issues.push(mkIssue('<body>', `${Math.round(ratio*100)}% of words are long (>8 chars) — consider a simplified version (SC 3.1.5)`, 'minor'));
      }
    }
    return issues;
  }

  // NEW in WCAG 2.2 — SC 3.2.6 Consistent Help (A)
  function checkConsistentHelp() {
    const issues = [];
    const helpSelectors = '[href*="help" i], [href*="support" i], [href*="contact" i], [aria-label*="help" i], [aria-label*="support" i], [id*="help" i]';
    const helpEls = document.querySelectorAll(helpSelectors);
    const hasForms = document.querySelectorAll('form').length > 0;
    const hasComplexUI = document.querySelectorAll('[role="application"], [role="dialog"], [role="tabpanel"]').length > 0;
    if (helpEls.length === 0 && (hasForms || hasComplexUI)) {
      issues.push(mkIssue('<body>', 'No help/support mechanism found on interactive page — help links must appear in a consistent location across pages (SC 3.2.6)', 'minor'));
    }
    return issues;
  }

  function checkFormLabels() {
    const issues = [];
    document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), textarea, select').forEach(el => {
      if (isHidden(el)) return;
      const id = el.id;
      const hasLabel = (id && document.querySelector(`label[for="${id}"]`)) ||
                       el.closest('label') ||
                       hasAttr(el, 'aria-label', 'aria-labelledby', 'title');
      if (!hasLabel) {
        issues.push(mkIssue(el, 'Form control has no accessible label (SC 3.3.1 / 3.3.2)', 'critical'));
      }
      if ((el.hasAttribute('required') || el.getAttribute('aria-required') === 'true')) {
        const label = id && document.querySelector(`label[for="${id}"]`);
        if (label && !label.textContent.includes('*') && !label.textContent.toLowerCase().includes('required')) {
          issues.push(mkIssue(el, 'Required field — consider marking label with * or "required" (SC 3.3.2)', 'moderate'));
        }
      }
    });
    return issues;
  }

  // NEW in WCAG 2.2 — SC 3.3.7 Redundant Entry (A)
  function checkRedundantEntry() {
    const issues = [];
    document.querySelectorAll('form').forEach(form => {
      const inputs = [...form.querySelectorAll('input[name], textarea[name], select[name]')].filter(el => !isHidden(el));
      const names = inputs.map(el => el.getAttribute('name'));
      const dupes = names.filter((n, i) => names.indexOf(n) !== i);
      if (dupes.length > 0) {
        issues.push(mkIssue(form, `Duplicate input names (${[...new Set(dupes)].join(', ')}) — avoid asking for same info twice (SC 3.3.7)`, 'moderate'));
      }
    });
    const hasSteps = document.querySelector('[aria-label*="step" i], [class*="wizard"], [class*="stepper"], [role="progressbar"]');
    if (hasSteps) {
      issues.push(mkIssue(hasSteps, 'Multi-step process detected — ensure previously entered info is auto-populated or re-selectable (SC 3.3.7 Redundant Entry)', 'moderate'));
    }
    return issues;
  }

  // NEW in WCAG 2.2 — SC 3.3.8 Accessible Authentication Minimum (AA)
  function checkAccessibleAuth() {
    const issues = [];
    const hasCaptcha = document.querySelector('[class*="captcha" i], [id*="captcha" i], .g-recaptcha, iframe[src*="recaptcha"], iframe[src*="captcha"]');
    if (hasCaptcha) {
      const hasAudioAlt = document.querySelector('[class*="captcha-audio" i], a[href*="audio"]');
      if (!hasAudioAlt) {
        issues.push(mkIssue(hasCaptcha, 'CAPTCHA without accessible audio alternative — cognitive function test blocks users (SC 3.3.8)', 'critical'));
      }
    }
    document.querySelectorAll('input[type="password"]').forEach(el => {
      const ac = el.getAttribute('autocomplete');
      if (ac === 'off') {
        issues.push(mkIssue(el, 'Password field has autocomplete="off" — prevents password managers (SC 3.3.8)', 'serious'));
      }
      const onpaste = el.getAttribute('onpaste') || '';
      if (onpaste.includes('return false') || onpaste.includes('preventDefault')) {
        issues.push(mkIssue(el, 'Password field blocks paste — prevents password managers (SC 3.3.8)', 'critical'));
      }
    });
    return issues;
  }

  // NEW in WCAG 2.2 — SC 3.3.9 Accessible Authentication Enhanced (AAA)
  function checkAccessibleAuthEnhanced() {
    const issues = [];
    const hasCaptcha = document.querySelector('[class*="captcha" i], .g-recaptcha, iframe[src*="recaptcha"]');
    if (hasCaptcha) {
      issues.push(mkIssue(hasCaptcha, 'CAPTCHA present — AAA (SC 3.3.9) prohibits all cognitive tests including object recognition', 'minor'));
    }
    return issues;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // ROBUST
  // ─────────────────────────────────────────────────────────────────────────

  function checkARIAUsage() {
    const issues = [];
    const validRoles = ['alert','alertdialog','application','article','banner','button','cell','checkbox',
      'columnheader','combobox','complementary','contentinfo','definition','dialog','directory','document',
      'feed','figure','form','grid','gridcell','group','heading','img','link','list','listbox','listitem',
      'log','main','marquee','math','menu','menubar','menuitem','menuitemcheckbox','menuitemradio',
      'navigation','none','note','option','presentation','progressbar','radio','radiogroup','region',
      'row','rowgroup','rowheader','scrollbar','search','searchbox','separator','slider','spinbutton',
      'status','switch','tab','table','tablist','tabpanel','term','textbox','timer','toolbar','tooltip',
      'tree','treegrid','treeitem'];
    document.querySelectorAll('[role]').forEach(el => {
      const role = el.getAttribute('role');
      if (!validRoles.includes(role)) {
        issues.push(mkIssue(el, `Invalid ARIA role: "${role}" (SC 4.1.2)`, 'serious'));
      }
    });
    document.querySelectorAll('[aria-labelledby]').forEach(el => {
      const id = el.getAttribute('aria-labelledby');
      if (!document.getElementById(id)) {
        issues.push(mkIssue(el, `aria-labelledby references non-existent id: "${id}" (SC 4.1.2)`, 'serious'));
      }
    });
    document.querySelectorAll('[aria-describedby]').forEach(el => {
      const id = el.getAttribute('aria-describedby');
      if (!document.getElementById(id)) {
        issues.push(mkIssue(el, `aria-describedby references non-existent id: "${id}" (SC 4.1.2)`, 'moderate'));
      }
    });
    // Duplicate ID check
    const allIds = [...document.querySelectorAll('[id]')].map(el => el.id);
    const dupeIds = allIds.filter((id, i) => allIds.indexOf(id) !== i);
    [...new Set(dupeIds)].slice(0, 5).forEach(id => {
      issues.push({ el: `id="${id}"`, message: `Duplicate id="${id}" — IDs must be unique (SC 4.1.2)`, impact: 'serious' });
    });
    return issues;
  }

  function checkStatusMessages() {
    const issues = [];
    document.querySelectorAll('[class*="notification" i], [class*="toast" i], [class*="alert" i], [class*="message" i]').forEach(el => {
      if (isHidden(el)) return;
      if (!el.getAttribute('role') && !el.getAttribute('aria-live')) {
        issues.push(mkIssue(el, 'Dynamic notification missing role="status"/role="alert" or aria-live — screen readers won\'t announce it (SC 4.1.3)', 'serious'));
      }
    });
    document.querySelectorAll('.error, .form-error, [class*="error-msg" i]').forEach(el => {
      if (isHidden(el)) return;
      if (!el.getAttribute('role') && !el.getAttribute('aria-live')) {
        issues.push(mkIssue(el, 'Error message missing role="alert" or aria-live="assertive" (SC 4.1.3)', 'serious'));
      }
    });
    return issues;
  }

  function checkFramesTitles() {
    const issues = [];
    document.querySelectorAll('iframe, frame').forEach(frame => {
      if (!frame.getAttribute('title') && !frame.getAttribute('aria-label')) {
        issues.push(mkIssue(frame, 'iframe/frame missing title attribute (SC 4.1.4)', 'serious'));
      }
    });
    return issues;
  }

  // ── Run All Checks ────────────────────────────────────────────────────────

  function runAudit() {
    const checks = [
      // 1. PERCEIVABLE
      { id: '1.1.1',  level: 'A',   principle: 'perceivable',    name: 'Non-text Content',                    fn: checkImgAlt },
      { id: '1.2.2',  level: 'A',   principle: 'perceivable',    name: 'Captions (Prerecorded)',               fn: checkVideoAudio },
      { id: '1.3.1',  level: 'A',   principle: 'perceivable',    name: 'Info & Relationships',                 fn: checkTableStructure },
      { id: '1.3.3',  level: 'A',   principle: 'perceivable',    name: 'Sensory Characteristics / Headings',   fn: checkHeadingOrder },
      { id: '1.3.4',  level: 'AA',  principle: 'perceivable',    name: 'Orientation',                          fn: checkOrientationLock },
      { id: '1.3.5',  level: 'AA',  principle: 'perceivable',    name: 'Identify Input Purpose',               fn: checkInputType },
      { id: '1.4.1',  level: 'A',   principle: 'perceivable',    name: 'Use of Color',                         fn: checkColorOnly },
      { id: '1.4.3',  level: 'AA',  principle: 'perceivable',    name: 'Contrast (Minimum)',                   fn: () => checkColorContrast().filter(i => !i.level) },
      { id: '1.4.4',  level: 'AA',  principle: 'perceivable',    name: 'Resize Text',                          fn: checkTextResize },
      { id: '1.4.6',  level: 'AAA', principle: 'perceivable',    name: 'Contrast (Enhanced)',                  fn: () => checkColorContrast().filter(i => i.level === 'AAA') },
      { id: '1.4.10', level: 'AA',  principle: 'perceivable',    name: 'Reflow',                               fn: checkReflow },
      { id: '1.4.11', level: 'AA',  principle: 'perceivable',    name: 'Non-text Contrast',                    fn: checkNonTextContrast },
      { id: '1.4.12', level: 'AA',  principle: 'perceivable',    name: 'Text Spacing',                         fn: checkTextSpacing },

      // 2. OPERABLE
      { id: '2.1.1',  level: 'A',   principle: 'operable',       name: 'Keyboard',                             fn: checkKeyboardFocus },
      { id: '2.3.3',  level: 'AAA', principle: 'operable',       name: 'Animation from Interactions',          fn: checkMotion },
      { id: '2.4.1',  level: 'A',   principle: 'operable',       name: 'Bypass Blocks',                        fn: checkSkipLinks },
      { id: '2.4.2',  level: 'A',   principle: 'operable',       name: 'Page Titled',                          fn: checkPageTitle },
      { id: '2.4.3',  level: 'A',   principle: 'operable',       name: 'Focus Order',                          fn: checkTabindex },
      { id: '2.4.4',  level: 'A',   principle: 'operable',       name: 'Link Purpose',                         fn: checkLinks },
      { id: '2.4.7',  level: 'AA',  principle: 'operable',       name: 'Focus Visible',                        fn: checkKeyboardFocus },
      { id: '2.4.11', level: 'AA',  principle: 'operable',       name: 'Focus Not Obscured (Minimum)',         fn: checkFocusNotObscured,           wcag22: true },
      { id: '2.4.12', level: 'AAA', principle: 'operable',       name: 'Focus Not Obscured (Enhanced)',        fn: checkFocusNotObscuredEnhanced,   wcag22: true },
      { id: '2.4.13', level: 'AAA', principle: 'operable',       name: 'Focus Appearance',                     fn: checkFocusAppearance,            wcag22: true },
      { id: '2.5.3',  level: 'A',   principle: 'operable',       name: 'Label in Name',                        fn: checkLabelInName },
      { id: '2.5.7',  level: 'AA',  principle: 'operable',       name: 'Dragging Movements',                   fn: checkDraggingMovements,          wcag22: true },
      { id: '2.5.8',  level: 'AA',  principle: 'operable',       name: 'Target Size (Minimum)',                fn: checkPointerTarget,              wcag22: true },

      // 3. UNDERSTANDABLE
      { id: '3.1.1',  level: 'A',   principle: 'understandable', name: 'Language of Page',                     fn: checkLang },
      { id: '3.1.2',  level: 'AA',  principle: 'understandable', name: 'Language of Parts',                    fn: checkLangOfParts },
      { id: '3.1.5',  level: 'AAA', principle: 'understandable', name: 'Reading Level',                        fn: checkReadingLevel },
      { id: '3.2.6',  level: 'A',   principle: 'understandable', name: 'Consistent Help',                      fn: checkConsistentHelp,             wcag22: true },
      { id: '3.3.1',  level: 'A',   principle: 'understandable', name: 'Error Identification',                 fn: checkFormLabels },
      { id: '3.3.2',  level: 'A',   principle: 'understandable', name: 'Labels or Instructions',               fn: checkFormLabels },
      { id: '3.3.7',  level: 'A',   principle: 'understandable', name: 'Redundant Entry',                      fn: checkRedundantEntry,             wcag22: true },
      { id: '3.3.8',  level: 'AA',  principle: 'understandable', name: 'Accessible Authentication (Minimum)',  fn: checkAccessibleAuth,             wcag22: true },
      { id: '3.3.9',  level: 'AAA', principle: 'understandable', name: 'Accessible Authentication (Enhanced)', fn: checkAccessibleAuthEnhanced,     wcag22: true },

      // 4. ROBUST  (4.1.1 Parsing REMOVED in WCAG 2.2)
      { id: '4.1.2',  level: 'A',   principle: 'robust',         name: 'Name, Role, Value',                    fn: checkARIAUsage },
      { id: '4.1.3',  level: 'AA',  principle: 'robust',         name: 'Status Messages',                      fn: checkStatusMessages },
      { id: '4.1.4',  level: 'AA',  principle: 'robust',         name: 'Frame Titles',                         fn: checkFramesTitles },
    ];

    const results = checks.map(check => {
      let issues = [];
      try { issues = check.fn(); } catch(e) { console.warn('WCAG 2.2 check error:', check.id, e); }
      return {
        id: check.id,
        level: check.level,
        principle: check.principle,
        name: check.name,
        wcag22: !!check.wcag22,
        issues,
        passed: issues.length === 0
      };
    });

    const principles = ['perceivable','operable','understandable','robust'];
    const levels = ['A','AA','AAA'];

    const principleScores = {};
    principles.forEach(p => {
      const pChecks = results.filter(r => r.principle === p);
      const passed = pChecks.filter(r => r.passed).length;
      principleScores[p] = { passed, total: pChecks.length, score: pChecks.length ? Math.round(passed/pChecks.length*100) : 100 };
    });

    const levelScores = {};
    levels.forEach(l => {
      const cumulative = levels.slice(0, levels.indexOf(l)+1);
      const lChecks = results.filter(r => cumulative.includes(r.level));
      const passed = lChecks.filter(r => r.passed).length;
      levelScores[l] = { passed, total: lChecks.length, score: lChecks.length ? Math.round(passed/lChecks.length*100) : 100 };
    });

    const totalIssues = results.reduce((acc, r) => acc + r.issues.length, 0);
    const overallScore = results.length ? Math.round(results.filter(r => r.passed).length / results.length * 100) : 100;

    const wcag22Results = results.filter(r => r.wcag22);
    const wcag22Issues  = wcag22Results.reduce((a, r) => a + r.issues.length, 0);
    const wcag22Passed  = wcag22Results.filter(r => r.passed).length;

    return {
      url: location.href,
      title: document.title,
      timestamp: new Date().toISOString(),
      wcagVersion: '2.2',
      results,
      principleScores,
      levelScores,
      overallScore,
      totalIssues,
      wcag22Issues,
      wcag22Passed,
      wcag22Total: wcag22Results.length
    };
  }

  return { runAudit };
})();

window.__WCAGEngine = WCAGEngine; }
