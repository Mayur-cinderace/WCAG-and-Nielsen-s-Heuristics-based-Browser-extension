// ─── UI Quality Auditor ────────────────────────────────────────────────────────
// Evaluates UI against Nielsen's 10 Usability Heuristics, Google Material Design
// principles, and general visual design best practices.
// Returns structured results with element selectors for click-to-highlight.

if (!window.__UIAuditor) { window.__UIAuditor = (() => {

  function serialize(el) {
    if (!el) return '';
    return el.outerHTML ? el.outerHTML.slice(0, 200) : String(el);
  }

  function cssVal(el, prop) {
    return getComputedStyle(el)[prop];
  }

  function isVisible(el) {
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0';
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

  // ── 1. Visual Hierarchy & Typography ──────────────────────────────────────
  function checkTypography() {
    const issues = [];
    const passes = [];

    // Check for heading hierarchy
    const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6'));
    const h1s = headings.filter(h => h.tagName === 'H1');
    if (h1s.length === 0) {
      issues.push({ message: 'No H1 found — pages should have a clear primary heading', el: serialize(document.body.querySelector('header, main') || document.body), selector: 'body', impact: 'serious' });
    } else if (h1s.length > 1) {
      issues.push({ message: `${h1s.length} H1 elements found — use a single primary heading for clear visual hierarchy`, el: serialize(h1s[1]), selector: getSelector(h1s[1]), impact: 'moderate' });
    } else {
      passes.push('Single H1 provides clear page hierarchy');
    }

    // Font size variety (good design uses a scale)
    const bodyText = Array.from(document.querySelectorAll('p, li, td, span')).filter(isVisible);
    if (bodyText.length > 0) {
      const sizes = bodyText.map(el => parseFloat(cssVal(el, 'fontSize'))).filter(Boolean);
      const minSize = Math.min(...sizes);
      if (minSize < 13) {
        const tinyEl = bodyText.find(el => parseFloat(cssVal(el, 'fontSize')) < 13);
        issues.push({ message: `Text as small as ${minSize.toFixed(0)}px found — minimum recommended is 13-14px for body text`, el: serialize(tinyEl), selector: getSelector(tinyEl), impact: 'moderate' });
      } else {
        passes.push(`Body text size ${minSize.toFixed(0)}px+ meets readability minimums`);
      }
    }

    // Line height check on paragraphs
    const paras = Array.from(document.querySelectorAll('p')).filter(isVisible).slice(0, 10);
    if (paras.length > 0) {
      const badLineHeight = paras.filter(p => {
        const lh = parseFloat(cssVal(p, 'lineHeight'));
        const fs = parseFloat(cssVal(p, 'fontSize'));
        return fs > 0 && lh > 0 && (lh / fs) < 1.3;
      });
      if (badLineHeight.length > 0) {
        issues.push({ message: 'Paragraphs with tight line-height (< 1.3×) — recommended 1.4–1.6× for reading comfort', el: serialize(badLineHeight[0]), selector: getSelector(badLineHeight[0]), impact: 'minor' });
      } else if (paras.length > 0) {
        passes.push('Paragraph line-height supports comfortable reading');
      }
    }

    return { id: 'typography', name: 'Typography & Visual Hierarchy', issues, passes, category: 'visual' };
  }

  // ── 2. Colour & Contrast (beyond WCAG — aesthetic) ─────────────────────
  function checkColour() {
    const issues = [];
    const passes = [];

    // Check for overly light placeholder text
    const inputs = Array.from(document.querySelectorAll('input[placeholder], textarea[placeholder]')).filter(isVisible).slice(0,5);
    // Heuristic: if main text color is very different from placeholder, flag
    let placeholderIssue = false;
    inputs.forEach(inp => {
      const textColor = cssVal(inp, 'color');
      const rgb = textColor.match(/\d+/g);
      if (rgb) {
        const brightness = (parseInt(rgb[0]) * 0.299 + parseInt(rgb[1]) * 0.587 + parseInt(rgb[2]) * 0.114);
        if (brightness > 200) {
          if (!placeholderIssue) {
            issues.push({ message: 'Input text color appears very light — ensure sufficient contrast for typed content', el: serialize(inp), selector: getSelector(inp), impact: 'minor' });
            placeholderIssue = true;
          }
        }
      }
    });

    // Check that interactive elements have distinct hover/focus styles
    const links = Array.from(document.querySelectorAll('a')).filter(isVisible).slice(0, 5);
    const unstyledLinks = links.filter(a => {
      const deco = cssVal(a, 'textDecoration');
      const color = cssVal(a, 'color');
      // Heuristic: link with no underline and same color as body is indistinguishable
      const bodyColor = cssVal(document.body, 'color');
      return deco.includes('none') && color === bodyColor;
    });
    if (unstyledLinks.length > 0) {
      issues.push({ message: 'Links without underline or distinct color are hard to distinguish from body text', el: serialize(unstyledLinks[0]), selector: getSelector(unstyledLinks[0]), impact: 'moderate' });
    } else if (links.length > 0) {
      passes.push('Links are visually distinguishable from body text');
    }

    // Background variety — very flat pages (all white) lack depth cues
    const sections = Array.from(document.querySelectorAll('section, article, aside, .card, [class*="card"], [class*="section"]')).filter(isVisible).slice(0,10);
    const bgColors = new Set(sections.map(s => cssVal(s, 'backgroundColor')).filter(c => c !== 'rgba(0, 0, 0, 0)'));
    if (sections.length > 3 && bgColors.size < 2) {
      issues.push({ message: 'All sections share identical backgrounds — subtle colour variation helps users parse page structure', el: serialize(sections[0]), selector: getSelector(sections[0]), impact: 'minor' });
    } else if (sections.length > 3) {
      passes.push('Visual sections use colour variety to aid page scanning');
    }

    return { id: 'colour', name: 'Colour & Visual Distinction', issues, passes, category: 'visual' };
  }

  // ── 3. Spacing & Layout ───────────────────────────────────────────────────
  function checkSpacing() {
    const issues = [];
    const passes = [];

    // Crowded buttons / links
    const btns = Array.from(document.querySelectorAll('button, [role="button"], a.btn, a[class*="button"]')).filter(isVisible).slice(0,20);
    const crowded = btns.filter(b => {
      const rect = b.getBoundingClientRect();
      return rect.width > 0 && rect.height < 28;
    });
    if (crowded.length > 0) {
      issues.push({ message: `${crowded.length} button(s) with height < 28px — recommended minimum is 32–44px for comfortable tapping`, el: serialize(crowded[0]), selector: getSelector(crowded[0]), impact: 'moderate' });
    } else if (btns.length > 0) {
      passes.push('Interactive controls meet comfortable click/tap target sizing');
    }

    // Wide line length for readability
    const paras = Array.from(document.querySelectorAll('p, .body, article p')).filter(isVisible).filter(p => p.textContent.trim().length > 60).slice(0,5);
    const tooWide = paras.filter(p => {
      const rect = p.getBoundingClientRect();
      const fs = parseFloat(cssVal(p, 'fontSize')) || 16;
      const charsPerLine = rect.width / (fs * 0.55);
      return charsPerLine > 90;
    });
    if (tooWide.length > 0) {
      issues.push({ message: 'Paragraphs wider than ~80 characters per line — consider max-width for optimal readability', el: serialize(tooWide[0]), selector: getSelector(tooWide[0]), impact: 'minor' });
    } else if (paras.length > 0) {
      passes.push('Paragraph line lengths support comfortable reading');
    }

    // Check for content touching viewport edge
    const bodyPad = parseFloat(cssVal(document.body, 'paddingLeft')) + parseFloat(cssVal(document.body, 'marginLeft'));
    if (bodyPad < 8) {
      const firstPara = document.querySelector('p, main, article');
      if (firstPara) {
        const rect = firstPara.getBoundingClientRect();
        if (rect.left < 8) {
          issues.push({ message: 'Content appears to touch the viewport edge — add page margins for breathing room', el: serialize(firstPara), selector: getSelector(firstPara), impact: 'minor' });
        }
      }
    } else {
      passes.push('Page has adequate margins preventing content from touching edges');
    }

    return { id: 'spacing', name: 'Spacing & Layout Density', issues, passes, category: 'layout' };
  }

  // ── 4. Nielsen Heuristic: Visibility of System Status ────────────────────
  function checkFeedback() {
    const issues = [];
    const passes = [];

    // Forms without submit feedback
    const forms = Array.from(document.querySelectorAll('form')).filter(isVisible);
    const formsWithoutFeedback = forms.filter(f => {
      const hasAlert = f.querySelector('[role="alert"], [aria-live], .error, .success, .message, [class*="error"], [class*="success"]');
      return !hasAlert;
    });
    if (formsWithoutFeedback.length > 0) {
      issues.push({ message: `${formsWithoutFeedback.length} form(s) without visible error/success feedback regions — users need status confirmation`, el: serialize(formsWithoutFeedback[0]), selector: getSelector(formsWithoutFeedback[0]), impact: 'moderate' });
    } else if (forms.length > 0) {
      passes.push('Forms include feedback regions for status communication');
    }

    // Loading indicators
    const asyncBtns = Array.from(document.querySelectorAll('button[type="submit"], button[data-loading], .loading, [aria-busy]')).filter(isVisible);
    if (asyncBtns.some(b => b.getAttribute('aria-busy') === 'true')) {
      passes.push('Loading state communicated via aria-busy');
    }

    // Progress indicators for multi-step flows
    const steps = document.querySelectorAll('[class*="step"], [class*="wizard"], [class*="progress"], nav[class*="breadcrumb"]');
    if (steps.length > 0) passes.push('Multi-step progress indicators found');

    return { id: 'feedback', name: 'System Status & Feedback (Nielsen H1)', issues, passes, category: 'ux' };
  }

  // ── 5. Nielsen Heuristic: Consistency & Standards ─────────────────────────
  function checkConsistency() {
    const issues = [];
    const passes = [];

    // Multiple primary button styles (inconsistency)
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(isVisible).slice(0, 30);
    const bgColors = buttons.map(b => cssVal(b, 'backgroundColor')).filter(c => c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent');
    const uniqueBGs = new Set(bgColors);
    if (uniqueBGs.size > 4) {
      issues.push({ message: `${uniqueBGs.size} different button background colours found — consider a consistent button system`, el: serialize(buttons[0]), selector: getSelector(buttons[0]), impact: 'minor' });
    } else if (buttons.length > 1) {
      passes.push('Button styles are consistent across the interface');
    }

    // Consistent icon usage
    const iconLibs = [];
    if (document.querySelector('i[class*="fa-"], i[class*="fas "], i[class*="far "]')) iconLibs.push('Font Awesome');
    if (document.querySelector('i[class*="material-"], span[class*="material-icons"]')) iconLibs.push('Material Icons');
    if (document.querySelector('svg use, symbol')) iconLibs.push('SVG sprites');
    if (iconLibs.length > 1) {
      issues.push({ message: `Multiple icon libraries in use (${iconLibs.join(', ')}) — inconsistent icon styles reduce visual coherence`, el: null, selector: null, impact: 'minor' });
    } else if (iconLibs.length === 1) {
      passes.push(`Consistent icon library used (${iconLibs[0]})`);
    }

    // Check for mixed font families
    const textEls = Array.from(document.querySelectorAll('p, h1, h2, h3, button')).filter(isVisible).slice(0,20);
    const fonts = new Set(textEls.map(e => cssVal(e, 'fontFamily').split(',')[0].trim()));
    if (fonts.size > 3) {
      issues.push({ message: `${fonts.size} different font families detected — limit to 2-3 for visual consistency`, el: null, selector: null, impact: 'minor' });
    } else {
      passes.push(`Font families are limited to ${fonts.size} — good typographic consistency`);
    }

    return { id: 'consistency', name: 'Consistency & Design Standards (Nielsen H4)', issues, passes, category: 'ux' };
  }

  // ── 6. Nielsen Heuristic: Error Prevention ────────────────────────────────
  function checkErrorPrevention() {
    const issues = [];
    const passes = [];

    const inputs = Array.from(document.querySelectorAll('input, select, textarea')).filter(isVisible);

    // Required fields without visual indicator
    const required = inputs.filter(i => i.required || i.getAttribute('aria-required') === 'true');
    const unmarked = required.filter(inp => {
      const label = document.querySelector(`label[for="${inp.id}"]`);
      if (!label) return false;
      return !label.textContent.includes('*') && !label.querySelector('[aria-label*="required"]');
    });
    if (unmarked.length > 0) {
      issues.push({ message: `${unmarked.length} required field(s) without a visual indicator (e.g. *) — users need to know what's required before submitting`, el: serialize(unmarked[0]), selector: getSelector(unmarked[0]), impact: 'moderate' });
    } else if (required.length > 0) {
      passes.push('Required fields are visually marked');
    }

    // Password fields without show/hide toggle
    const passwords = inputs.filter(i => i.type === 'password');
    const withToggle = passwords.filter(p => {
      const parent = p.closest('div, fieldset, form');
      return parent && parent.querySelector('button, [role="button"], [type="button"]');
    });
    if (passwords.length > 0 && withToggle.length === 0) {
      issues.push({ message: 'Password field(s) without show/hide toggle — users cannot verify their input, leading to errors', el: serialize(passwords[0]), selector: getSelector(passwords[0]), impact: 'moderate' });
    } else if (passwords.length > 0) {
      passes.push('Password fields include show/hide toggle');
    }

    // Confirm dialogs for destructive actions
    const deleteButtons = Array.from(document.querySelectorAll('button, [role="button"]')).filter(b =>
      /delete|remove|destroy|clear all/i.test(b.textContent) && isVisible(b)
    );
    if (deleteButtons.length > 0) {
      const hasDialog = document.querySelector('[role="dialog"], [role="alertdialog"], dialog');
      if (!hasDialog) {
        issues.push({ message: 'Destructive action buttons found without confirmation dialog in DOM — consider adding confirmation', el: serialize(deleteButtons[0]), selector: getSelector(deleteButtons[0]), impact: 'moderate' });
      } else {
        passes.push('Destructive actions have confirmation dialogs');
      }
    }

    return { id: 'error-prevention', name: 'Error Prevention (Nielsen H5)', issues, passes, category: 'ux' };
  }

  // ── 7. Navigation & Findability ───────────────────────────────────────────
  function checkNavigation() {
    const issues = [];
    const passes = [];

    // Breadcrumb for deep pages
    const depth = window.location.pathname.split('/').filter(Boolean).length;
    const hasBreadcrumb = !!document.querySelector('[aria-label*="breadcrumb"], nav[class*="breadcrumb"], [class*="breadcrumb"]');
    if (depth >= 2 && !hasBreadcrumb) {
      issues.push({ message: 'Page appears to be 2+ levels deep without breadcrumb navigation — users may lose track of location', el: null, selector: null, impact: 'minor' });
    } else if (hasBreadcrumb) {
      passes.push('Breadcrumb navigation helps users understand location');
    }

    // Search functionality
    const hasSearch = !!document.querySelector('input[type="search"], input[placeholder*="search" i], input[placeholder*="find" i], [role="search"]');
    if (!hasSearch) {
      const linkCount = document.querySelectorAll('a[href]').length;
      if (linkCount > 20) {
        issues.push({ message: 'No search functionality found on a page with many links — consider adding search for findability', el: null, selector: null, impact: 'minor' });
      }
    } else {
      passes.push('Search functionality supports content findability');
    }

    // Main navigation landmark
    const hasNav = !!document.querySelector('nav, [role="navigation"]');
    if (!hasNav) {
      issues.push({ message: 'No <nav> landmark found — navigation should be in a semantic nav element', el: serialize(document.querySelector('header, body')), selector: 'header', impact: 'moderate' });
    } else {
      passes.push('Navigation uses semantic <nav> landmark');
    }

    // Logo/home link
    const hasHomeLink = !!document.querySelector('a[href="/"], a[href="./"], header a:first-of-type, [class*="logo"] a, a [class*="logo"]');
    if (!hasHomeLink) {
      issues.push({ message: 'No obvious home/logo link found — users expect clicking the logo to return home', el: null, selector: null, impact: 'minor' });
    } else {
      passes.push('Logo/home link provides expected navigation shortcut');
    }

    return { id: 'navigation', name: 'Navigation & Findability', issues, passes, category: 'ux' };
  }

  // ── 8. Mobile & Responsive Design ────────────────────────────────────────
  function checkResponsive() {
    const issues = [];
    const passes = [];

    // Viewport meta
    const viewportMeta = document.querySelector('meta[name="viewport"]');
    if (!viewportMeta) {
      issues.push({ message: 'Missing <meta name="viewport"> — page will not scale correctly on mobile devices', el: null, selector: 'head', impact: 'serious' });
    } else {
      const content = viewportMeta.getAttribute('content') || '';
      if (content.includes('user-scalable=no') || content.includes('maximum-scale=1')) {
        issues.push({ message: 'Viewport meta prevents user scaling — this breaks accessibility on mobile', el: serialize(viewportMeta), selector: 'meta[name="viewport"]', impact: 'serious' });
      } else {
        passes.push('Viewport meta tag properly configured for responsive design');
      }
    }

    // Fixed pixel widths on containers
    const containers = Array.from(document.querySelectorAll('div, section, article, main')).filter(isVisible).slice(0, 30);
    const fixedWidth = containers.filter(c => {
      const w = cssVal(c, 'width');
      return w.endsWith('px') && parseFloat(w) > 600;
    });
    if (fixedWidth.length > 3) {
      issues.push({ message: `${fixedWidth.length} containers with fixed pixel widths > 600px — use max-width with % or vw for better responsiveness`, el: serialize(fixedWidth[0]), selector: getSelector(fixedWidth[0]), impact: 'moderate' });
    } else {
      passes.push('Containers use flexible widths for responsive layout');
    }

    // Horizontal scroll
    const bodyWidth = document.body.scrollWidth;
    const viewportWidth = window.innerWidth;
    if (bodyWidth > viewportWidth + 10) {
      issues.push({ message: `Page content (${bodyWidth}px) wider than viewport (${viewportWidth}px) — causes horizontal scrolling on mobile`, el: null, selector: 'body', impact: 'serious' });
    } else {
      passes.push('Page fits within viewport width — no horizontal scroll');
    }

    return { id: 'responsive', name: 'Responsive & Mobile Design', issues, passes, category: 'layout' };
  }

  // ── 9. Performance Perception ─────────────────────────────────────────────
  function checkPerformance() {
    const issues = [];
    const passes = [];

    // Unoptimised images (large natural size vs displayed size)
    const imgs = Array.from(document.querySelectorAll('img')).filter(isVisible).slice(0, 20);
    const oversized = imgs.filter(img => {
      const naturalW = img.naturalWidth;
      const displayW = img.getBoundingClientRect().width;
      return naturalW > 0 && displayW > 0 && naturalW > displayW * 2.5;
    });
    if (oversized.length > 0) {
      issues.push({ message: `${oversized.length} image(s) loaded at much larger than display size (e.g. ${oversized[0].naturalWidth}px natural vs ${Math.round(oversized[0].getBoundingClientRect().width)}px displayed) — use appropriately sized images`, el: serialize(oversized[0]), selector: getSelector(oversized[0]), impact: 'moderate' });
    } else if (imgs.length > 0) {
      passes.push('Images appear appropriately sized relative to display dimensions');
    }

    // Lazy loading on below-fold images
    const withoutLazy = imgs.filter(img => {
      const rect = img.getBoundingClientRect();
      return rect.top > window.innerHeight && img.loading !== 'lazy';
    });
    if (withoutLazy.length > 2) {
      issues.push({ message: `${withoutLazy.length} below-fold image(s) without loading="lazy" — add lazy loading to improve initial page performance`, el: serialize(withoutLazy[0]), selector: getSelector(withoutLazy[0]), impact: 'minor' });
    } else {
      passes.push('Below-fold images use lazy loading');
    }

    // Check for render-blocking scripts in head
    const syncScripts = Array.from(document.querySelectorAll('head script[src]:not([async]):not([defer])'));
    if (syncScripts.length > 1) {
      issues.push({ message: `${syncScripts.length} render-blocking <script> tags in <head> without async/defer — delays first paint`, el: serialize(syncScripts[0]), selector: 'head', impact: 'moderate' });
    } else {
      passes.push('Scripts use async/defer to avoid blocking initial render');
    }

    return { id: 'performance', name: 'Performance & Loading Perception', issues, passes, category: 'performance' };
  }

  // ── 10. Content & Readability ─────────────────────────────────────────────
  function checkContent() {
    const issues = [];
    const passes = [];

    // Wall-of-text detection
    const paras = Array.from(document.querySelectorAll('p')).filter(isVisible);
    const walls = paras.filter(p => p.textContent.trim().length > 600);
    if (walls.length > 0) {
      issues.push({ message: `${walls.length} paragraph(s) exceeding 600 characters — break up long text with subheadings, lists, or shorter paragraphs`, el: serialize(walls[0]), selector: getSelector(walls[0]), impact: 'minor' });
    } else if (paras.length > 0) {
      passes.push('Paragraphs are appropriately concise');
    }

    // Empty states
    const lists = Array.from(document.querySelectorAll('ul, ol, table')).filter(isVisible);
    const emptyLists = lists.filter(l => l.children.length === 0 || (l.tagName === 'TABLE' && !l.querySelector('tbody tr')));
    if (emptyLists.length > 0) {
      issues.push({ message: 'Empty list or table found without an empty-state message — tell users why content is absent', el: serialize(emptyLists[0]), selector: getSelector(emptyLists[0]), impact: 'moderate' });
    }

    // CTA clarity
    const ctas = Array.from(document.querySelectorAll('button, a.btn, a[class*="cta"], a[class*="button"]')).filter(isVisible).filter(b => b.textContent.trim().length < 3);
    if (ctas.length > 0) {
      issues.push({ message: `${ctas.length} button(s) with very short label (< 3 chars) — button labels should clearly describe the action`, el: serialize(ctas[0]), selector: getSelector(ctas[0]), impact: 'moderate' });
    } else if (Array.from(document.querySelectorAll('button')).filter(isVisible).length > 0) {
      passes.push('Button labels are descriptive enough for clear call-to-action');
    }

    // Image captions
    const figcaptions = document.querySelectorAll('figure img');
    const withCaption = document.querySelectorAll('figure figcaption');
    if (figcaptions.length > 2 && withCaption.length === 0) {
      issues.push({ message: 'Images in figures without captions — captions add context and improve comprehension', el: null, selector: 'figure', impact: 'minor' });
    }

    return { id: 'content', name: 'Content Quality & Readability', issues, passes, category: 'content' };
  }

  // ── 11. Contrast & Readability (Visual) ──────────────────────────────────
  function checkContrastReadability() {
    const issues = [];
    const passes = [];

    function luminance(rgb) {
      const m = rgb.match(/\d+/g);
      if (!m || m.length < 3) return null;
      const [r,g,b] = m.map(v => {
        const n = parseInt(v) / 255;
        return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
      });
      return 0.2126*r + 0.7152*g + 0.0722*b;
    }

    function contrastRatio(fg, bg) {
      const l1 = luminance(fg), l2 = luminance(bg);
      if (l1 === null || l2 === null) return null;
      const lighter = Math.max(l1, l2), darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    }

    function getEffBg(el) {
      let cur = el;
      while (cur && cur !== document.documentElement) {
        const bg = getComputedStyle(cur).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
        cur = cur.parentElement;
      }
      return 'rgb(255,255,255)';
    }

    // Sample body text elements for contrast
    const textEls = Array.from(document.querySelectorAll('p, li, td, span, div'))
      .filter(isVisible)
      .filter(el => el.childElementCount === 0 && el.textContent.trim().length > 15)
      .slice(0, 20);

    let contrastFails = 0;
    const failedEls = [];
    textEls.forEach(el => {
      const fg = cssVal(el, 'color');
      const bg = getEffBg(el);
      const ratio = contrastRatio(fg, bg);
      if (ratio !== null && ratio < 4.5) {
        contrastFails++;
        if (failedEls.length < 2) failedEls.push({ el, ratio });
      }
    });

    if (contrastFails > 0) {
      const worst = failedEls[0];
      issues.push({
        message: `${contrastFails} text element(s) with contrast ratio below 4.5:1 (worst: ${worst.ratio.toFixed(2)}:1) — severely impacts readability`,
        el: serialize(worst.el),
        selector: getSelector(worst.el),
        impact: contrastFails > 3 ? 'serious' : 'moderate'
      });
    } else if (textEls.length > 0) {
      passes.push('Sampled text elements meet minimum contrast ratio');
    }

    // Check headings contrast
    const headings = Array.from(document.querySelectorAll('h1,h2,h3')).filter(isVisible).slice(0,5);
    const hFails = headings.filter(h => {
      const ratio = contrastRatio(cssVal(h, 'color'), getEffBg(h));
      return ratio !== null && ratio < 3;
    });
    if (hFails.length > 0) {
      issues.push({
        message: `${hFails.length} heading(s) with contrast below 3:1 — headings are the first thing users see`,
        el: serialize(hFails[0]),
        selector: getSelector(hFails[0]),
        impact: 'serious'
      });
    }

    return { id: 'contrast-readability', name: 'Text Contrast & Readability', issues, passes, category: 'visual' };
  }

  // ── 12. Visual Weight & Hierarchy Strength ────────────────────────────────
  function checkVisualWeight() {
    const issues = [];
    const passes = [];

    const allText = Array.from(document.querySelectorAll('*')).filter(isVisible)
      .filter(el => el.childElementCount === 0 && el.textContent.trim().length > 3);

    if (allText.length > 0) {
      const sizes = allText.map(el => parseFloat(cssVal(el, 'fontSize'))).filter(s => s > 0);
      if (sizes.length > 0) {
        const maxSize = Math.max(...sizes);
        const minSize = Math.min(...sizes);
        const spread = maxSize / minSize;

        // Good visual hierarchy = at least 2× size difference between largest and smallest text
        if (spread < 1.5 && sizes.length > 5) {
          issues.push({
            message: `All text is nearly the same size (${minSize.toFixed(0)}–${maxSize.toFixed(0)}px, ${spread.toFixed(1)}× spread) — no visual hierarchy makes pages feel flat and hard to scan`,
            el: null, selector: null, impact: 'serious'
          });
        } else if (spread >= 2) {
          passes.push(`Good typographic scale: ${minSize.toFixed(0)}–${maxSize.toFixed(0)}px (${spread.toFixed(1)}× spread)`);
        }

        // Check if primary heading is truly dominant (should be ≥1.8× body)
        const h1s = Array.from(document.querySelectorAll('h1')).filter(isVisible);
        if (h1s.length > 0) {
          const h1Size = parseFloat(cssVal(h1s[0], 'fontSize'));
          const bodyP = document.querySelector('p');
          const bodySize = bodyP ? parseFloat(cssVal(bodyP, 'fontSize')) : 16;
          if (h1Size > 0 && bodySize > 0 && h1Size / bodySize < 1.5) {
            issues.push({
              message: `H1 (${h1Size.toFixed(0)}px) is only ${(h1Size/bodySize).toFixed(1)}× larger than body text — primary heading should be at least 1.8–2× for strong visual entry point`,
              el: serialize(h1s[0]),
              selector: getSelector(h1s[0]),
              impact: 'moderate'
            });
          }
        }
      }
    }

    // Check for walls of bold — overuse of bold removes emphasis
    const bolds = Array.from(document.querySelectorAll('strong, b, [style*="font-weight: bold"], [style*="font-weight:bold"]'))
      .filter(isVisible);
    const paras = Array.from(document.querySelectorAll('p')).filter(isVisible);
    if (bolds.length > 0 && paras.length > 0 && bolds.length / paras.length > 4) {
      issues.push({
        message: `Very high bold-to-paragraph ratio (${bolds.length} bold elements, ${paras.length} paragraphs) — overuse of bold removes emphasis and creates visual noise`,
        el: null, selector: null, impact: 'minor'
      });
    }

    return { id: 'visual-weight', name: 'Visual Weight & Hierarchy Strength', issues, passes, category: 'visual' };
  }

  // ── 13. Whitespace & Breathing Room ──────────────────────────────────────
  function checkWhitespace() {
    const issues = [];
    const passes = [];

    // Check if major sections have adequate padding
    const sections = Array.from(document.querySelectorAll('section, article, .card, main, [class*="section"], [class*="container"]'))
      .filter(isVisible).slice(0, 10);

    const crampedSections = sections.filter(s => {
      const pt = parseFloat(cssVal(s, 'paddingTop'));
      const pb = parseFloat(cssVal(s, 'paddingBottom'));
      return (pt + pb) < 16;
    });

    if (crampedSections.length > 2) {
      issues.push({
        message: `${crampedSections.length} sections with < 8px vertical padding — cramped spacing makes content feel dense and unreadable`,
        el: serialize(crampedSections[0]),
        selector: getSelector(crampedSections[0]),
        impact: 'moderate'
      });
    } else if (sections.length > 0) {
      passes.push('Sections have adequate vertical padding for breathing room');
    }

    // Check gap between consecutive interactive elements (buttons / links)
    const btns = Array.from(document.querySelectorAll('button, a[href]')).filter(isVisible).slice(0, 30);
    let touchingCount = 0;
    for (let i = 0; i < btns.length - 1; i++) {
      const r1 = btns[i].getBoundingClientRect();
      const r2 = btns[i+1].getBoundingClientRect();
      if (r1.bottom > 0 && r2.top > 0) {
        const gap = r2.top - r1.bottom;
        if (Math.abs(gap) < 4 && Math.abs(r1.left - r2.left) < r1.width) touchingCount++;
      }
    }
    if (touchingCount > 3) {
      issues.push({
        message: `${touchingCount} consecutive interactive elements with < 4px gap — insufficient whitespace between clickable areas increases mis-click risk`,
        el: null, selector: null, impact: 'moderate'
      });
    }

    // Check for extremely dense pages (element count vs viewport)
    const vpArea = window.innerWidth * window.innerHeight;
    const visibleEls = Array.from(document.querySelectorAll('*')).filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.top < window.innerHeight && r.bottom > 0;
    }).length;
    const density = visibleEls / (vpArea / 10000);
    if (density > 120) {
      issues.push({
        message: `Very high visual density: ~${visibleEls} elements visible in the viewport — cluttered UIs overwhelm users and obscure hierarchy`,
        el: null, selector: null, impact: 'moderate'
      });
    } else if (density < 80) {
      passes.push('Page element density is comfortable for scanning');
    }

    return { id: 'whitespace', name: 'Whitespace & Visual Breathing Room', issues, passes, category: 'layout' };
  }

  // ── 14. Interactive Element Affordance ────────────────────────────────────
  function checkAffordance() {
    const issues = [];
    const passes = [];

    // Primary CTA buttons should have strong visual weight (background color ≠ page bg)
    const btns = Array.from(document.querySelectorAll('button[type="submit"], button.primary, button[class*="primary"], button[class*="cta"], input[type="submit"]'))
      .filter(isVisible).slice(0, 5);

    const weakBtns = btns.filter(b => {
      const bg = cssVal(b, 'backgroundColor');
      const pageBg = cssVal(document.body, 'backgroundColor');
      // A button that shares the exact background as the page has no affordance
      return bg === pageBg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent';
    });
    if (weakBtns.length > 0) {
      issues.push({
        message: `${weakBtns.length} primary/submit button(s) with no distinct background colour — call-to-action buttons must be visually prominent`,
        el: serialize(weakBtns[0]),
        selector: getSelector(weakBtns[0]),
        impact: 'serious'
      });
    } else if (btns.length > 0) {
      passes.push('Primary action buttons have distinct visual affordance');
    }

    // Check cursor: pointer on clickable elements
    const clickable = Array.from(document.querySelectorAll('button, [role="button"], a[href]')).filter(isVisible).slice(0, 10);
    const noCursor = clickable.filter(el => cssVal(el, 'cursor') !== 'pointer');
    if (noCursor.length > clickable.length * 0.5 && clickable.length > 3) {
      issues.push({
        message: `${noCursor.length} of ${clickable.length} interactive elements lack cursor:pointer — users need visual confirmation an element is clickable`,
        el: serialize(noCursor[0]),
        selector: getSelector(noCursor[0]),
        impact: 'minor'
      });
    }

    // Input fields should have a visible border
    const inputs = Array.from(document.querySelectorAll('input[type="text"], input[type="email"], input[type="password"], textarea')).filter(isVisible).slice(0, 5);
    const borderlessInputs = inputs.filter(inp => {
      const bw = parseFloat(cssVal(inp, 'borderWidth'));
      const outline = cssVal(inp, 'outline');
      return bw < 1 && !outline.includes('px');
    });
    if (borderlessInputs.length > 0) {
      issues.push({
        message: `${borderlessInputs.length} input field(s) with no visible border — users need clear affordance for where to type`,
        el: serialize(borderlessInputs[0]),
        selector: getSelector(borderlessInputs[0]),
        impact: 'serious'
      });
    } else if (inputs.length > 0) {
      passes.push('Input fields have visible borders indicating they are editable');
    }

    return { id: 'affordance', name: 'Interactive Affordance & Clarity', issues, passes, category: 'ux' };
  }

  // ── Aggregate + Score ─────────────────────────────────────────────────────
  function runAudit() {
    const checks = [
      checkTypography(),
      checkColour(),
      checkSpacing(),
      checkFeedback(),
      checkConsistency(),
      checkErrorPrevention(),
      checkNavigation(),
      checkResponsive(),
      checkPerformance(),
      checkContent(),
      checkContrastReadability(),
      checkVisualWeight(),
      checkWhitespace(),
      checkAffordance(),
    ];

    // Per-check scoring: each check starts at 100, loses points per issue.
    // Deductions compound — two serious issues on one check = -60.
    const deductions = { serious: 28, moderate: 13, minor: 6 };

    checks.forEach(c => {
      let score = 100;
      c.issues.forEach(iss => { score -= (deductions[iss.impact] || 7); });
      c.score = Math.max(0, score);
      c.passed = c.issues.length === 0;
    });

    // Category scores (straight average within each category)
    const categories = ['visual', 'layout', 'ux', 'performance', 'content'];
    const categoryScores = {};
    categories.forEach(cat => {
      const catChecks = checks.filter(c => c.category === cat);
      if (catChecks.length === 0) { categoryScores[cat] = { score: 100, checks: 0 }; return; }
      const avg = catChecks.reduce((s, c) => s + c.score, 0) / catChecks.length;
      categoryScores[cat] = { score: Math.round(avg), checks: catChecks.length };
    });

    // Overall = weighted average of check scores, then reduced by a
    // severity-proportional penalty.  The penalty grows continuously with the
    // number and gravity of issues, so bad UIs always score lower than decent
    // ones — no thresholds, no hard floors.
    const rawAverage = checks.reduce((s, c) => s + c.score, 0) / checks.length;

    // Penalty weight per issue (tuned so ~10 serious issues → ~30% reduction)
    const weights = { serious: 0.030, moderate: 0.012, minor: 0.005 };
    let severityPenalty = 0;
    checks.forEach(c => {
      c.issues.forEach(iss => {
        severityPenalty += (weights[iss.impact] || 0.006);
      });
    });
    // Clamp penalty to [0, 0.75] so it can never zero the score by itself
    severityPenalty = Math.min(severityPenalty, 0.75);

    let overallScore = Math.round(rawAverage * (1 - severityPenalty));

    const totalIssues = checks.reduce((s, c) => s + c.issues.length, 0);

    return {
      overallScore,
      totalIssues,
      checks,
      categoryScores,
      url: window.location.href,
      title: document.title,
      timestamp: Date.now(),
    };
  }

  return { runAudit };
})(); }