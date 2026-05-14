// ─── WCAG 2.2 Fix Generator ──────────────────────────────────────────────────

if (!window.__WCAGFixer) { const WCAGFixer = (() => {

  function applyFixes(auditResults) {
    const parser = new DOMParser();
    const html = document.documentElement.outerHTML;
    const doc = parser.parseFromString(html, 'text/html');
    const fixes = [];

    // Fix 1: lang attribute (SC 3.1.1)
    if (!doc.documentElement.getAttribute('lang')) {
      doc.documentElement.setAttribute('lang', 'en');
      fixes.push('Added lang="en" to <html> (SC 3.1.1)');
    }

    // Fix 2: Page title (SC 2.4.2)
    if (!doc.title || !doc.title.trim()) {
      const title = doc.querySelector('title') || doc.createElement('title');
      title.textContent = document.title || location.hostname;
      doc.head.appendChild(title);
      fixes.push('Added page title (SC 2.4.2)');
    }

    // Fix 3: Images missing alt (SC 1.1.1)
    doc.querySelectorAll('img:not([alt])').forEach(img => {
      const src = img.getAttribute('src') || '';
      const filename = src.split('/').pop().split('.')[0].replace(/[-_]/g, ' ');
      img.setAttribute('alt', filename || 'Image');
      fixes.push(`Added alt="${img.alt}" to image (SC 1.1.1)`);
    });

    // Fix 4: Skip link + main landmark (SC 2.4.1)
    if (!doc.querySelector('a[href^="#main"], a[href^="#content"]')) {
      const skip = doc.createElement('a');
      skip.href = '#main-content';
      skip.className = 'wcag-skip-link';
      skip.textContent = 'Skip to main content';
      doc.body.insertBefore(skip, doc.body.firstChild);
      const main = doc.querySelector('main') || doc.querySelector('[role="main"]');
      if (!main) {
        const wrapper = doc.createElement('main');
        wrapper.id = 'main-content';
        const children = [...doc.body.children].slice(1);
        children.forEach(c => wrapper.appendChild(c));
        doc.body.appendChild(wrapper);
      } else {
        if (!main.id) main.id = 'main-content';
      }
      fixes.push('Added skip navigation link + <main> landmark (SC 2.4.1)');
    }

    // Fix 5: Form labels (SC 3.3.1 / 3.3.2)
    doc.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([aria-label]):not([aria-labelledby]), textarea:not([aria-label]), select:not([aria-label])').forEach((el, i) => {
      const hasLabel = el.id && doc.querySelector(`label[for="${el.id}"]`);
      const hasWrappingLabel = el.closest('label');
      if (!hasLabel && !hasWrappingLabel) {
        const label = doc.createElement('label');
        const id = el.id || `wcag-input-${i}`;
        el.id = id;
        label.setAttribute('for', id);
        const placeholder = el.getAttribute('placeholder') || el.getAttribute('name') || `Input ${i+1}`;
        label.textContent = placeholder.charAt(0).toUpperCase() + placeholder.slice(1);
        el.parentNode.insertBefore(label, el);
        fixes.push(`Added label for input: "${label.textContent}" (SC 3.3.2)`);
      }
    });

    // Fix 6: Vague link text (SC 2.4.4)
    const vagueTerms = ['click here','here','read more','more','link','learn more'];
    doc.querySelectorAll('a').forEach(a => {
      const text = (a.textContent || '').trim();
      if (vagueTerms.includes(text.toLowerCase())) {
        const href = a.getAttribute('href') || '';
        const hint = href.split('/').filter(Boolean).pop()?.replace(/[-_]/g, ' ')?.replace(/\.\w+$/, '') || 'this page';
        a.setAttribute('aria-label', `Read more about ${hint}`);
        fixes.push(`Added aria-label to vague link: "${text}" (SC 2.4.4)`);
      }
    });

    // Fix 7: Heading hierarchy (SC 1.3.3)
    const headings = [...doc.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    if (headings.length && !doc.querySelector('h1')) {
      const firstH = headings[0];
      const h1 = doc.createElement('h1');
      h1.innerHTML = firstH.innerHTML;
      for (const attr of firstH.attributes) h1.setAttribute(attr.name, attr.value);
      firstH.parentNode.replaceChild(h1, firstH);
      fixes.push('Promoted first heading to H1 (SC 1.3.3)');
    }

    // Fix 8: iframe titles (SC 4.1.4)
    doc.querySelectorAll('iframe:not([title]):not([aria-label])').forEach((frame, i) => {
      const src = frame.getAttribute('src') || '';
      const guess = src.includes('youtube') ? 'YouTube video' :
                    src.includes('vimeo')   ? 'Vimeo video'   :
                    src.includes('map')     ? 'Map'           : `Embedded content ${i+1}`;
      frame.setAttribute('title', guess);
      fixes.push(`Added title="${guess}" to iframe (SC 4.1.4)`);
    });

    // Fix 9: Table headers + captions (SC 1.3.1)
    doc.querySelectorAll('table').forEach((table, i) => {
      if (!table.querySelector('th') && table.getAttribute('role') !== 'presentation') {
        const firstRow = table.querySelector('tr');
        if (firstRow) {
          [...firstRow.querySelectorAll('td')].forEach(td => {
            const th = doc.createElement('th');
            th.innerHTML = td.innerHTML;
            th.setAttribute('scope', 'col');
            td.parentNode.replaceChild(th, td);
          });
          fixes.push('Converted first row to <th> headers (SC 1.3.1)');
        }
      }
      if (!table.querySelector('caption') && !table.getAttribute('aria-label')) {
        const caption = doc.createElement('caption');
        caption.textContent = `Table ${i+1}`;
        table.insertBefore(caption, table.firstChild);
        fixes.push('Added caption to table (SC 1.3.1)');
      }
    });

    // Fix 10: Password autocomplete (SC 3.3.8 — WCAG 2.2 NEW)
    doc.querySelectorAll('input[type="password"][autocomplete="off"]').forEach(el => {
      el.setAttribute('autocomplete', 'current-password');
      fixes.push('Fixed autocomplete="off" on password field → "current-password" (SC 3.3.8)');
    });

    // Fix 11: Alert/notification live regions (SC 4.1.3)
    doc.querySelectorAll('[class*="notification" i], [class*="toast" i], [class*="alert" i]').forEach(el => {
      if (!el.getAttribute('role') && !el.getAttribute('aria-live')) {
        const cls = (el.className || '').toLowerCase();
        const isAlert = cls.includes('alert') || cls.includes('error');
        el.setAttribute(isAlert ? 'role' : 'aria-live', isAlert ? 'alert' : 'polite');
        fixes.push(`Added ${isAlert ? 'role="alert"' : 'aria-live="polite"'} to notification (SC 4.1.3)`);
      }
    });

    // Fix 12: Inject comprehensive WCAG 2.2 CSS
    const fixStyle = doc.createElement('style');
    fixStyle.setAttribute('data-wcag-fix', '2.2');
    fixStyle.textContent = `
/* ── WCAG 2.2 Accessibility Fixes ─────────────────────────── */

/* SC 2.4.1 — Skip link */
.wcag-skip-link {
  position: absolute; top: -40px; left: 0;
  background: #005FCC; color: #fff;
  padding: 8px 16px; z-index: 10000;
  text-decoration: none; border-radius: 0 0 6px 0;
  font-weight: 600; font-size: 14px;
  transition: top 0.15s;
}
.wcag-skip-link:focus { top: 0; }

/* SC 2.4.7 / 2.4.13 — Visible focus indicators (WCAG 2.2: ≥2px, contrast ≥3:1) */
a:focus-visible, button:focus-visible, input:focus-visible,
select:focus-visible, textarea:focus-visible, [tabindex]:focus-visible {
  outline: 3px solid #005FCC !important;
  outline-offset: 3px !important;
  box-shadow: 0 0 0 5px rgba(0,95,204,0.25) !important;
}

/* SC 2.4.11 — Focus not obscured: compensate for sticky headers */
:focus { scroll-margin-top: 80px; scroll-margin-bottom: 80px; }

/* SC 2.3.3 — Respect reduced motion preference */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}

/* SC 2.5.8 — Minimum touch target size (24×24px) */
a:not(:where(p a, li a, td a)),
button, [role="button"], [role="menuitem"],
input[type="checkbox"], input[type="radio"] {
  min-height: 24px; min-width: 24px;
}

/* SC 3.3.2 — Form label visibility */
label { display: inline-block; margin-bottom: 4px; font-weight: 500; }

/* SC 1.4.12 — Text spacing */
p, li, td, th { line-height: 1.5; letter-spacing: 0.01em; }
`;
    doc.head.appendChild(fixStyle);
    fixes.push('Injected WCAG 2.2 CSS: focus indicators (2.4.7/2.4.13), scroll-margin (2.4.11), reduced-motion (2.3.3), touch targets (2.5.8), text spacing (1.4.12)');

    return { html: '<!DOCTYPE html>\n' + doc.documentElement.outerHTML, fixes };
  }

  return { applyFixes };
})();

window.__WCAGFixer = WCAGFixer; }
