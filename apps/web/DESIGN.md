---
name: Agent Dashboard
colors:
  primary: "#106753"
  primary-hover: "#0A5141"
  on-primary: "#FFFCF6"
  secondary: "#EDEADF"
  surface: "#F8F5ED"
  card: "#FFFCF6"
  on-surface: "#5D5B50"
  ink: "#26281F"
  accent: "#E1EEE7"
  border: "#D4D0C4"
  control-border: "#878476"
  muted: "#6A675D"
  chart-codex: "#106753"
  chart-claude: "#D75C33"
  chart-grok: "#45434F"
  chart-gemini: "#3E70AE"
  success: "#23714E"
  error: "#B0372B"
  warning: "#895808"
  info: "#295D89"
typography:
  heading-lg:
    fontFamily: "Source Serif 4"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
  heading-md:
    fontFamily: "Source Serif 4"
    fontSize: 22px
    fontWeight: 500
    lineHeight: 28px
  body-md:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
  label-md:
    fontFamily: Geist
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
  numeric-md:
    fontFamily: "JetBrains Mono"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
  numeric-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
rounded:
  md: 6px
---

# Design System

## Overview

Agent Dashboard is a personal, local-first web application for monitoring AI coding agents including Codex, Claude Code, Grok and Gemini via Antigravity CLI.

The Paper theme takes its cues from a printed weekly report. Warm ivory surfaces, serif headings, and fine horizontal rules give the page structure. Forest green highlights the main action and the lead metric. Terracotta, graphite and blue distinguish Claude Code, Grok and Gemini in charts.

Make three questions easy to answer at a glance. How much did the agents use, what did it cost, and which sessions contributed most?

## Colors

- **Primary** (#106753) — Primary actions, active navigation, links, and the lead metric.
- **Primary hover** (#0A5141) — Hover state for primary actions and links.
- **On-primary** (#FFFCF6) — Text and icons on solid primary buttons.
- **Secondary** (#EDEADF) — Secondary controls and hovered table rows.
- **Surface** (#F8F5ED) — Warm ivory background for the page and sidebar.
- **Card** (#FFFCF6) — Raised surfaces for dialogs, menus, and standalone panels.
- **On-surface** (#5D5B50) — Descriptions, supporting text, and chart labels.
- **Ink** (#26281F) — Headings, body text, numerical values, and major rules.
- **Accent** (#E1EEE7) — Selected rows and active sidebar backgrounds.
- **Border** (#D4D0C4) — Subtle dividers, table rules, and chart gridlines.
- **Control border** (#878476) — Input outlines and boundaries needed to identify controls.
- **Muted** (#6A675D) — Timestamps, metadata, and secondary axis labels.
- **Chart Codex** (#106753) — Codex bars, lines, and legend markers.
- **Chart Claude** (#D75C33) — Claude Code bars, lines, and legend markers. Use ink for the accompanying text.
- **Chart Grok** (#45434F) — Grok bars, lines, and legend markers.
- **Chart Gemini** (#3E70AE) — Gemini bars, lines, and legend markers.
- **Success** (#23714E) — Completed sessions and successful imports.
- **Error** (#B0372B) — Failed operations and validation errors.
- **Warning** (#895808) — Pending approvals and incomplete imports.
- **Info** (#295D89) — Active processing and informational events.

### Spacing System

- Use a 4px spacing scale and prefer standard Tailwind spacing utilities.
- Reuse the same spacing for equivalent components across pages.

| Token | Value | Usage |
|---|---|---|
| 1 | 4px | Heading and subtitle |
| 2 | 8px | Icons, labels, and related controls |
| 3 | 12px | Compact controls and table cell padding |
| 4 | 16px | Component gaps and mobile page padding |
| 6 | 24px | Desktop page padding and section gaps |
| 8 | 32px | Report header and content separation |
| 12 | 48px | Major report divisions |
| 16 | 64px | Large page sections |

### Page Layout

- Use a desktop-first responsive layout with a 224px sidebar. Separate it from the report with a 1px vertical rule.
- Use 24px horizontal padding on desktop and 16px on mobile. Keep 24px between major sections.
- Place the page title on the left and the date range and agent filters on the right. Wrap filters below the title when space is limited.
- On Overview, place estimated cost, total tokens, and session count in a narrow column beside a wider daily usage chart. Give the chart about three quarters of the available width.
- Place the recent sessions table below the summary at full width.
- On mobile, collapse the sidebar into a drawer and stack the summary, chart, and sessions in reading order.

### Cards & Panels

- Group related metrics on a shared surface. Separate sections with 1px rules and use a 2px ink rule below the report header.
- Keep report sections and tables square. Use the 6px radius for controls, dialogs, and standalone cards.
- Use 16px padding for compact cards, 24px for standard cards, and 16px gaps between cards.
- Keep shadows subtle and reserve them for floating menus and dialogs. Avoid nested cards.

### Forms & Controls

- Use 4–8px between labels and inputs, 16px between fields, and 8px between related buttons.
- Keep desktop controls 36px tall and provide touch targets of at least 44px on mobile.
- Use a solid forest green fill for the main action and a light neutral fill for secondary actions.
- Use a single-select agent dropdown beside the date range. Show **All agents** first in reports. Group eligible agents under **Use a subscription** and hide empty groups.
- Include enabled sources and agents with saved sessions regardless of CLI sign-in. Mark the selection with a check and an accent background.
- In the menu and **Add provider**, show Gemini with the caption “via Antigravity CLI”. Keep the closed control compact.
- Display one profile per provider in two columns on desktop and one on narrow screens.
- Give keyboard focus a visible 2px primary outline with a 2px offset.

### Typography Spacing

- Use Source Serif 4 for the product name, page titles, and report section headings.
- Use Geist for navigation, descriptions, buttons, labels, and table headings.
- Use JetBrains Mono with tabular figures for metrics, timestamps, costs, and token counts. Use the smaller size for logs, commands, and file paths.
- Leave 4–8px between headings and descriptions, 12–16px between paragraphs, and 16–24px between content groups.

### Tables & Activity Logs

- Use compact rows, subtle horizontal rules, and a stronger rule above the header row.
- Left-align project names, agents, and models. Right-align token counts, durations, and estimated costs.
- Format timestamps consistently and show the time zone in the column heading.
- Pair each agent marker with its name. Show operation status in a separate field with a text label or icon.
- Allow long logs and file paths to expand in place. On narrow screens, show the agent below the project name and keep tokens and cost visible.

### Charts & Analytics

- Compare daily token use with grouped bars. Order visible series as Codex, Claude Code, Grok and Gemini with a gap between bars.
- For trend lines, use solid for Codex, dashed for Claude Code, dotted for Grok and dash-dot for Gemini. Keep the same agent colors across all views.
- Label units and dates. Use compact axis labels and show exact values on hover, tap, or keyboard focus.
- Label estimated costs explicitly. Show missing data as unavailable and reserve zero for measured zero usage.
- Apply the selected agent and date range consistently to the summary, charts, and session table.

### Visual Guidelines

- Use warm paper tones, clear type hierarchy, and fine rules to organize dense information.
- Reserve terracotta for chart marks and small decorative details. Keep small text in ink, on-surface, or muted.
- Keep report surfaces flat. Avoid paper textures, gradients, heavy shadows, and decorative effects behind data.
- Use subtle transitions for interactive states and respect reduced-motion preferences.
- Pair color with labels, icons, or line styles so that status and agent identity remain clear in grayscale.
