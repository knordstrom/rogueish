# Accessibility

## UI contrast audit (I16)

Status: complete for the automated Chromium audit at 1024×768 and 1440×900. The remaining manual I16
release-validation checks (manual Safari/iOS and Windows checks, the final new-game-to-ending browser
run, performance measurements, and final sign-off) were waived by the product owner on 2026-12-27 and
were not executed. The audit limitations below remain. See the historical
[I16 release validation checklist](PLAN.md#i16-release-validation-checklist) and the
[waiver record](RELEASE_VALIDATION.md).

### Scope

The audit covers rendered interface text, muted hints, secondary labels, errors, placeholders,
text-entry boundaries, focus indicators, selected/pressed states, progress indicators, and dialogs
at both release viewports:

- pre-run shell, the New game wizard (all four steps plus name and seed errors);
- run shell, character status, the desktop character pane, the map footer, the map legend and
  actions panels, the Overmap, the skill tree, and the Character, Pack, Journal, Log, and Craft
  sidebar tabs;
- Help & Controls, Display settings, Admin (including key capture and a conflict error), Games
  (empty and populated), the delete-all-player-data confirmation, Dialogue, Vendor, the run-end
  summary, the save-paused banner, and the tail-recovery dialog;
- selected tabs, pressed calling cards, checked preference radios, the active Games card, the
  current Overmap site, tracked and completed quests, expanded map panels, Admin key capture,
  progress bars, checked inputs, and the resting boundaries of text-entry controls.

Excluded by design:

- **Disabled controls.** WCAG 1.4.3 exempts text that is part of an inactive user interface
  component. The audit skips disabled subtrees and makes no contrast claim for them.
- **The canvas map and its metadata glyphs.** Palette glyph contrast against the void is already
  covered by `tests/unit/colors.test.ts`. Legend glyph colours use the same palette and are part of
  the rendered UI scan; the canvas itself is not sampled.
- **Hidden, inert, or modal-obscured content.** When a dialog is open, the background is inert and
  `aria-hidden`; only the top layer is audited. Closed panels and hidden tabs are audited while open.
- **Browser-native tooltips and native control chrome.** See Limitations.

### Method

Two layers back the audit:

1. **Computed-style browser audit.** `tests/e2e/contrastAudit.spec.ts` uses the helpers in
   `tests/e2e/contrastAudit.ts`. It runs in both Chromium Playwright projects (1024×768 and
   1440×900). It reads `getComputedStyle`, composites translucent ancestor backgrounds over the
   root (and over the canvas CSS base for map overlays), and applies WCAG relative-luminance math.
   - **Text:** direct text nodes, input and textarea values, selected select options, and input and
     textarea placeholders. Placeholder opacity is applied to the measured foreground. Computed
     styles resolve `!important` declarations.
   - **Focus:** every visible tabbable control plus visible dialog roots is focused after keyboard
     modality so `:focus-visible` styles are the ones measured. Outline and border-colour indicators
     are checked. A box-shadow-only focus style is not measured and would be reported as an
     unverified/missing indicator; no current focus style uses box-shadow.
   - **State:** selected, completed, expanded, and capture borders are compared **per side** with a
     matching resting baseline (for example, an unselected tab or card), so one passing border side
     cannot hide a deficient side. Progress bars and checked inputs are checked through their
     author-set `accent-color`.
   - **Text-entry boundaries:** each bordered side is checked against both the fill inside and the
     surface outside. A control with no border falls back to fill-versus-surroundings. Every
     bordered side must reach 3:1; a fill alone need not reach 3:1 when a border already provides
     the boundary.
   - **Positive coverage:** every scenario asserts probe counts and expected text, focus, state,
     and input selectors; state scenarios assert that the expected state rule matched. Scenarios
     therefore cannot pass because a scan returned no probes. The self-tests also inject deficient
     text, focus, state, and input-boundary probes, a disabled low-contrast control, and
     textarea/select/placeholder-opacity/`!important` cases to prove the checks detect them. A
     state self-test gives one border side a passing colour and another a deficient colour and
     asserts that only the deficient side is reported.
2. **Static checks.** `tests/unit/uiContrast.test.ts` validates the shared contrast math and the
   declarations that make up the design system: text tokens, every literal or token text colour (including
   `!important`; inherited values resolve from their ancestors) against all dark surfaces, focus outline and
   `accent-color` declarations, text-input boundary colours, placeholder styling, the
   completed-quest state border, and representative error/hover tint pairs.

Thresholds follow WCAG 2.x relative luminance and are not configurable or weakened in the tests:

| Content | Minimum | Source |
|---|---|---|
| Normal text (under 24px, or under 18.66px bold) | 4.5:1 | WCAG 1.4.3 |
| Large text (24px+, or 18.66px+ bold) | 3:1 | WCAG 1.4.3 |
| Focus rings and required UI state indicators | 3:1 | WCAG 1.4.11 |
| Text-entry control boundaries | 3:1 | WCAG 1.4.11 |

Focus outlines are checked against the adjacent surface. Border indicators must reach 3:1 against
both the control and its surroundings. `:focus-visible` must match the focused control.

### Representative pairs and results

| Pair (foreground on background) | Ratio | Requirement |
|---|---:|---|
| `--muted` `#8fa3b7` on `--panel` `#0e1720` | 6.96:1 | 4.5:1 |
| `--muted` on `--panel-raised` `#132130` | 6.28:1 | 4.5:1 |
| Body text `#e7eef6` on `--panel` | 15.45:1 | 4.5:1 |
| `--accent` `#e6b45d` on `--panel` | 9.51:1 | 4.5:1 |
| Placeholder (`--muted`) on the wizard input (`#070d12` effective) | 7.52:1 | 4.5:1 |
| Placeholder (`--muted`) on the Games recovery input (`#081018`) | 7.37:1 | 4.5:1 |
| Status separator `#768b9f` on the top bar `#0b131b` | 5.31:1 | 4.5:1 |
| Error text `#ffd6df` on the danger tint over the panel | 11.50:1 | 4.5:1 |
| Focus outline (`--accent`) on the panel | 9.51:1 | 3:1 |
| Wizard input border `#55718b` on its fill / the overlay | 3.83:1 / 3.94:1 | 3:1 |
| Games recovery input border `#55718b` on its fill / the panel | 3.75:1 / 3.55:1 | 3:1 |
| Completed-quest border on the panel / card background | 3.67:1 / 3.58:1 | 3:1 |
| HP progress accent `#d76868` on the status surface `#0a121a` | 5.45:1 | 3:1 |

The browser audit passes all nine scenarios at both viewports (18 tests); the unit file passes
all eight tests. The full rendered audit checks every rendered text colour and the boundary,
focus, and state probes on each opened surface, not just the representative pairs above. Text-entry
fills alone remain low-contrast (the wizard fill is about 1.03:1 against the overlay); the raised
3:1 borders are what now identify the fields.

### Defects found and fixed

The audit was added first and failed against the existing styles. The fixes and the assertions
that caught them are:

| Defect | Before | After |
|---|---:|---:|
| Top-bar status separator was decorative but read as text and failed at 2.31:1 | 2.31:1 | 5.31:1 (`#768b9f`) |
| Inputs relied on the user-agent placeholder colour; wizard inputs were 4.24:1 and the recovery input 4.15:1 | 4.24:1 / 4.15:1 | explicit `::placeholder` at 7.52:1 / 7.37:1 |
| The completed-quest border was only 2.21:1 against its panel | 2.21:1 | 3.67:1 / 3.58:1 (`rgba(230, 180, 93, 0.55)`) |
| Resting wizard input border was 2.71:1 (fill 1.03:1) | 2.71:1 | 3.83:1 / 3.94:1 (`#55718b`) |
| Resting Games recovery input border was 1.84:1 against its fill / 1.73:1 against the panel | 1.84:1 / 1.73:1 | 3.75:1 / 3.55:1 (`#55718b`) |

All other audited text pairs, focus rings, selected/pressed state indicators, progress indicators,
and text-entry boundaries met their thresholds before the fixes. The thresholds were not changed.

### Limitations

- **Chromium automation only.** The audit runs in the two Chromium viewport projects. Firefox and
  WebKit run only the focused release smoke; real Safari on macOS and iOS, Windows browsers, and
  the production deployment drill were in the manual I16 matrix; the product owner waived those
  checks on 2026-12-27 and they were not executed. Contrast ratios from the same
  CSS values should be engine-independent, but the computed-style checks were not run in those
  engines.
- **Map overlays are approximated.** Legend and action panels, and the map-overlay controls' focus
  rings and outer edges, sit over the canvas. The audit inserts the canvas CSS base colour into the
  background chain and composites the overlays' alpha values; it does not sample the rendered map
  pixels underneath. Actual map pixels can be brighter than that base, so light text and any focus
  ring or boundary drawn outside a map-overlay control can have less margin than the audit reports.
  Map-overlay focus rings and outer edges adjacent to rendered map pixels are therefore **not fully
  machine-checkable** by this audit. The legend and action panels are at least 90% opaque, so their
  own text is dominated by audited panel colours. The canvas itself is excluded and its glyph
  palette is tested separately.
- **Canvas and native chrome are not sampled.** Title tooltips, the native progress track and
  check/radio glyphs, scrollbars, select dropdown popups, and validation popups are browser-owned.
  Only author-set colours (`accent-color`, progress accent colours, borders) and the rendered text
  values (including the selected option's displayed text) are checked.
- **Decorative dividers and resting button borders are not standalone requirements.** Text-entry
  boundaries are audited as described above. Decorative dividers and resting borders of buttons are
  not treated as required non-text indicators: those controls are identified by visible labels and
  explicit state/focus indicators. This is an explicit interpretation of WCAG 1.4.11, not a
  threshold change.
- **Hover states are not exhaustively audited.** The browser audit measures resting and
  selected/focused states. The unit checks cover a few representative hover tint pairs
  (accent-soft and blue-gray secondary/hover tints), not every `:hover` rule, and the browser audit
  does not run an interactive hover pass.
- **Focus styles using only box-shadow are not measured.** Outlines and border-colour changes are
  evaluated; a future box-shadow-only focus style would be reported as missing/unverified.
- **Text-size preferences are not re-scanned separately.** Ratios depend on colours, not scale, and
  the large-text threshold only relaxes as computed font sizes grow. The browser scan runs at the
  default text size.

### Running the checks

```bash
pnpm exec playwright test tests/e2e/contrastAudit.spec.ts
pnpm exec vitest run tests/unit/uiContrast.test.ts
```

`pnpm test` includes the unit file; `pnpm test:e2e` includes the browser audit at both release
viewports.
