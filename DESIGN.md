# Meridian Design System

Meridian is a project and operations workspace for service teams, agencies, and consultancies. Give the next decision and the records behind it the most space. Keep chrome quiet, reserve accent color for primary actions and selection, and reflect live workspace data everywhere.

## 1. Hue-Locked OKLCH Surfaces, Accent & Status Tokens

All tokens live in [src/app/globals.css](src/app/globals.css). Every neutral step is locked to hue angle `185°` (zero mixed grays). Elevation shadows are tinted with the same `185°` surface hue.

| Role                                            | Token           | Light OKLCH              | Dark OKLCH               |
| ----------------------------------------------- | --------------- | ------------------------ | ------------------------ |
| Canvas                                          | `--background`  | `oklch(0.995 0.001 185)` | `oklch(0.165 0.006 185)` |
| Rail & quiet panels                             | `--surface-1`   | `oklch(0.973 0.006 185)` | `oklch(0.145 0.006 185)` |
| Record cards & tables                           | `--surface-2`   | `oklch(1 0 0)`           | `oklch(0.195 0.007 185)` |
| Controls & hover wells                          | `--surface-3`   | `oklch(0.965 0.004 185)` | `oklch(0.23 0.008 185)`  |
| Hairline divider (`1px`)                        | `--border`      | `oklch(0.9 0.009 185)`   | `oklch(1 0 0 / 8%)`      |
| Brand accent (Von Restorff: 1 primary CTA/view) | `--brand`       | `oklch(0.445 0.089 176)` | `oklch(0.795 0.108 172)` |
| Semantic success (≥4.5:1 AA)                    | `--success`     | `oklch(0.46 0.115 155)`  | `oklch(0.7 0.14 155)`    |
| Semantic warning (≥4.5:1 AA)                    | `--warning`     | `oklch(0.5 0.12 64)`     | `oklch(0.8 0.14 75)`     |
| Semantic destructive (≥4.5:1 AA)                | `--destructive` | `oklch(0.55 0.22 25)`    | `oklch(0.68 0.19 25)`    |
| Semantic info (≥4.5:1 AA)                       | `--info`        | `oklch(0.47 0.12 235)`   | `oklch(0.7 0.12 235)`    |

- Never hardcode raw hex or generic purple/indigo gradients in UI components.
- Use 8-stop eased `oklab` scrims (`.meridian-scrim-bottom`, `.meridian-scrim-top`) for sticky/overlay transitions.

## 2. Typography, Radii & Table Density

- **Typefaces:** `Geist` (`--font-geist-sans`) for UI/prose and `Geist Mono` (`--font-geist-mono`) for keys, IDs, keyboard shortcuts, durations, and currency.
- **Numerals:** Apply `.tabular` (`font-variant-numeric: slashed-zero tabular-nums`) on every metric, ID, version, date, and amount.
- **Weight floor:** Minimum `font-normal` (`400`) on all UI text ≤16px (never `font-light` or `font-thin`).
- **Radii:** `4px` (`rounded-sm`) for badges and chips, `8px` (`rounded-lg`) for inputs and buttons, `12px` (`rounded-xl`) for record panels and cards.
- **Table density:** Desktop tables run `36px` headers (`h-9`) and `40px` rows (`h-10`) inside `overflow-x-auto` containers; mobile rows expand to `44px` minimum touch targets.
- **Buttons:** Always single-line (`whitespace-nowrap`); button groups wrap cleanly on 320–390px screens.

## 3. Centralized Primitives & URL State

All reusable primitives live in `src/components/ui/`:

- `button.tsx`, `badge.tsx`, `input.tsx`, `select.tsx`, `table.tsx`, `dialog.tsx`, `sheet.tsx`, `tabs.tsx`, `dropdown-menu.tsx`, `command.tsx`, `sonner.tsx`, `tooltip.tsx`, `skeleton.tsx`.
- `avatar.tsx`: `AvatarGroup` uses `isolation: isolate` so overlapping team avatars fade smoothly as a single composite group.
- `record-side-panel.tsx` uses Radix tabs for project and client details. Project quick links preserve the project filter and respect workspace permissions. The inspector retains the underlying view and scroll position.
- `project-schedule.tsx`: Common-scale schedule & milestone view alongside tabular list views.
- `affect-patterns.tsx`: Centralized AffectUI patterns (`FilterChipBar`, `ChangeSummaryStrip`, `TraceWaterfall`).
- **URL State:** Workspace filters, view modes, and search queries persist in URL query parameters via `nuqs` (`NuqsAdapter` in `src/components/providers/index.tsx`) across Projects, Tasks, Clients, Documents, Approvals, and Inbox.

## 4. Management Blueprints

- **Record Side Panels (Twenty):** Row clicks open `RecordSidePanel` with copyable record keys, lifecycle stage chevrons, and tabbed details while keeping table context intact.
- **Uniform Record Headers & Inline Tables (ERPNext):** Consistent key badge + status badge + primary action rail across project, client, and document views.
- **3-Pane Triage & Safe-Area Mobile Nav (Chatwoot):** `UnifiedInboxView` pairs a queue rail, live notifications stream, and actionable approvals/tasks inspector; mobile bottom navigation respects `env(safe-area-inset-bottom)` with 44px+ targets.
- **Instant View Switching (AppFlowy / Plane):** URL-synced switching across Table, Grid, Kanban Board, and Schedule views without full-page reloads.

## 5. The 17 Design Polish Invariants

1. **1–2 vertical alignment rails** per layout; avoid jagged mixed indents.
2. **Real Metadata + 1200×630 Open Graph image** (`src/app/layout.tsx`, `src/app/opengraph-image.tsx`).
3. **Compositor-only motion** (`transform`/`opacity`) at ≥24fps; respect `prefers-reduced-motion`.
4. **Single OKLCH hue (`185°`)** across all neutral surface and border shades.
5. **Single-line buttons (`whitespace-nowrap`)** that stack/wrap cleanly on 320–390px viewports.
6. **Eased multi-stop `oklab` gradient scrims** (`.meridian-scrim-bottom` / `.meridian-scrim-top`).
7. **`slashed-zero tabular-nums`** on every ID, key, timestamp, count, and metric.
8. **Isolated overlapping avatars (`isolation: isolate`)** via `AvatarGroup`.
9. **Bleed-out sidebar highlights (`-mx-2 px-2`)** so active nav icons never shift horizontally.
10. **OKLCH semantic status tokens** (`--success`, `--warning`, `--destructive`, `--info`) across all badges and traces.
11. **Crisp `:focus-visible` outlines** (`2px solid var(--brand)`, `3px` offset, WCAG 2.4.7).
12. **Zero horizontal page scroll** (`min-w-0`, `overflow-wrap: anywhere`, `overflow-x-auto` confined to tables/boards).
13. **Weight floor `400`** (`font-normal`) on UI text ≤16px.
14. **Urgency in words + icon** (never color alone, WCAG 1.4.1).
15. **Dynamic viewport sizing (`min-h-svh` / `100svh`)** on full-height shells and sheets.
16. **Hue-tinted elevation shadows** (`oklch(... 185 / alpha)`).
17. **Hanging quotation marks** (`.hanging-quote`: `hanging-punctuation: first; text-indent: -0.45em`) on quoted notes and reviewer commentary.

## 6. Motion and keyboard behavior

- The application shell uses strict `LazyMotion` with `domAnimation`. Use the small elements from `motion/react-m`. The workspace and product tour load projection and drag separately via `LayoutMotion`. Keep GSAP, SplitText, ScrollTrigger and Lenis inside the landing page. Tables, forms and mobile sheets use native scrolling.
- Keep keyboard selection, filtering and palette opening immediate. Use the shared 120–240 ms transitions for occasional state changes. Acknowledge failures in text. Respect reduced motion in CSS, SVG, number changes and theme transitions.
- Open search with Ctrl/Command + K or slash. Local navigation works during the 150 ms record-search debounce. Changing a query or closing the palette cancels the previous request. Keep the ten-second network deadline and the retry action.
- On phones, start drag only from the top grip. The list must still scroll while the keyboard is visible. Keep a visible dismissal button, Escape and focus restoration. Use Left/Right to change inspector tabs and J/K to move between inbox entries.
- Theme changes from the workspace menu and command palette include an Undo action. The board ignores a second move for the same task while the previous request is pending.
- Verify these interactions on a disposable local database with the browser suite in `tests/browser.mjs`. Check the 320 px sheet, tablet inbox, desktop preview and reduced-motion behavior alongside empty, slow and interrupted requests.
