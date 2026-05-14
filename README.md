# WCAG 2.2 Compliance Checker

A Chrome extension for auditing web pages against WCAG 2.2 and UI quality heuristics, with an auto-fix engine that generates an accessible HTML preview and downloadable fixed page.

## Overview

This extension performs a full WCAG 2.2 compliance scan across all four principles:
- Perceivable
- Operable
- Understandable
- Robust

It also includes:
- support for the 9 new WCAG 2.2 success criteria
- removal of deprecated WCAG 4.1.1 Parsing checks
- a side panel detailed report
- click-to-highlight issue localization on the active page
- an automated HTML fixer that generates a patched page copy
- a UI quality auditor based on Nielsen heuristics and design best practices

## Key Features

- **Audit web pages from the popup or side panel**
- **Detailed WCAG 2.2 results** with pass/fail status for each success criterion
- **New WCAG 2.2 criteria support** including 2.4.11, 2.4.12, 2.4.13, 2.5.7, 2.5.8, 3.2.6, 3.3.7, 3.3.8, 3.3.9
- **Auto-fix engine** that creates a fixed HTML version for review or download
- **UI quality audit** for visual, layout, UX, and content heuristics
- **Highlighting and filtering** for fast issue investigation
- **Chrome side panel integration** for an immersive audit report

## Installed Components

- `manifest.json` - Chrome extension manifest
- `background.js` - service worker handling audit commands and page scripting
- `content/content.js` - content script sentinel for injected page access
- `lib/engine.js` - WCAG 2.2 audit engine and issue detector
- `lib/fixer.js` - WCAG fix generator for patched HTML output
- `lib/ui-auditor.js` - UI and usability heuristic engine
- `popup/popup.html`, `popup/popup.js` - extension popup UI
- `sidepanel/sidepanel.html`, `sidepanel/sidepanel.js` - detailed side panel report
- `icons/` - extension icons

## How to Use

1. Open Chrome and go to `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `d:\wcag-checker-v2` folder.
4. Open any web page and click the extension icon.
5. Use the popup to run the WCAG audit.
6. Open the side panel for a full breakdown of results.
7. Generate a fixed preview or download a fixed HTML copy from the popup or side panel.

## WCAG 2.2 Rules and Heuristics Implemented

### Audit Engine (`lib/engine.js`)

The WCAG engine checks page content with a mix of success criteria rules and practical heuristics.

- **Images and graphics**
  - Detects missing `alt` attributes on `img` and `role="img"`
  - Flags weak alt text such as `image`, `photo`, `graphic`, or `icon`
  - Validates accessible names for `svg` elements with roles

- **Media and captions**
  - Checks `video` elements for captions/subtitles (`SC 1.2.2`)
  - Checks for audio description tracks (`SC 1.2.5`)
  - Flags audio elements needing transcripts (`SC 1.2.1`)

- **Data tables**
  - Verifies presence of header cells (`th` / `scope`) for data tables
  - Ensures tables have a `caption` or accessible label

- **Headings and structure**
  - Detects skipped heading levels
  - Flags empty heading tags
  - Requires at least one `h1` on the page

- **Responsive and orientation heuristics**
  - Flags orientation media queries that may lock content to one mode (`SC 1.3.4`)

- **Forms and input semantics**
  - Suggests `type="email"`/`type="tel"` for email/phone fields
  - Encourages `autocomplete` for known input names and values (`SC 1.3.5`)

- **Link visibility**
  - Detects links that rely on color alone when text decoration is absent (`SC 1.4.1`)

- **Color contrast / readability**
  - Computes contrast ratio for visible text elements
  - Skips hidden and very small text
  - Uses effective background detection through ancestor traversal

- **Hidden content detection**\n  - Ignores elements with `display:none`, `visibility:hidden`, or `aria-hidden="true"`

- **Element identification for highlighting**
  - Builds CSS selector paths by walking ancestor chains
  - Falls back to ID, tag/class heuristics, attribute matches, and outerHTML snippets

### Fix Engine (`lib/fixer.js`)

The auto-fix engine applies common accessibility improvements automatically and records each change.

- Adds `lang="en"` to the `<html>` element if missing (`SC 3.1.1`)
- Ensures a valid `<title>` exists (`SC 2.4.2`)
- Adds `alt` attributes for images missing alt text (`SC 1.1.1`)
- Injects a skip navigation link and a `<main>` landmark (`SC 2.4.1`)
- Adds missing form labels or wraps inputs with labels (`SC 3.3.2`)
- Adds descriptive `aria-label` values to vague links like `Click here` (`SC 2.4.4`)
- Promotes the first heading to `h1` if no `h1` exists (`SC 1.3.3`)
- Adds titles to iframes without accessible names (`SC 4.1.4`)
- Adds `th` headers and captions to tables (`SC 1.3.1`)
- Fixes password autocomplete for accessibility (`SC 3.3.8`)
- Adds ARIA live or alert roles to notification-like elements (`SC 4.1.3`)
- Injects WCAG-friendly CSS for:
  - visible focus indicators and focus outline contrast (`SC 2.4.7`, `SC 2.4.13`)
  - focus scroll-margin for sticky headers (`SC 2.4.11`)
  - reduced motion support (`SC 2.3.3`)
  - minimum touch target sizing (`SC 2.5.8`)
  - text spacing improvements (`SC 1.4.12`)

### UI Auditor (`lib/ui-auditor.js`)

The UI quality auditor evaluates design and usability through heuristics that complement WCAG checks.

- **Typography & hierarchy**
  - Checks for a single clear `h1`
  - Warns about multiple `h1` headings
  - Detects very small body text and low line heights

- **Colour and contrast heuristics**
  - Flags overly light placeholder text
  - Flags links with no underline and the same color as surrounding text
  - Checks section/background variety for visual scanning

- **Spacing & layout**
  - Detects crowded interactive controls with small touch/click areas
  - Detects excessively wide text blocks for readability
  - Ensures page content has sufficient page margins

- **Nielsen heuristic coverage**
  - Visibility of system status: checks forms for feedback regions and loading indicators
  - Consistency & standards: checks button style consistency and icon library usage
  - Error prevention: validates form submission and feedback patterns

## UI and Reporting

The extension provides:
- **Popup summary** with overall score, issue count, WCAG 2.2 pass metrics, and level breakdown
- **Side panel** with:
  - overview and impact summary
  - principle-based check groups
  - full criteria list with filtering by pass/fail, level, or new 2.2 criteria
  - clickable issue tiles that highlight the relevant element on the page
  - preview/download actions for the fixed HTML output

## Development Notes

- This extension is built for Chrome Manifest V3.
- `background.js` uses `chrome.scripting.executeScript` to inject auditing code into the active tab.
- The content script is intentionally minimal and only prevents repeated injection.
- The audit results are stored in memory so the side panel and popup can share the latest scan.

## Limitations and Manual Review

The fixer is designed to handle common structural and semantic issues, but manual review is still required for:
- accurate, meaningful `alt` text
- full captioning of video/audio content
- color palette adjustments to meet contrast without breaking branding
- complex custom widgets, drag interactions, and authentication flows
- advanced ARIA patterns and widget behaviors

## License

Add license information here if needed.
