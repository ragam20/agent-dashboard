--
name: Agent Monitor 
colors:
  primary: "#4F46E5"
  primary-hover: "#4338CA"
  secondary: "#F4F4F5"
  surface: "#FAFAFA"
  card: "#FFFFFF"
  on-surface: "#52525B"
  ink: "#18181B"
  accent: "#EEF2FF"
  border: "#E4E4E7"
  muted: "#71717A"
  success: "#15803D"
  error: "#DC2626"
  warning: "#A16207"
  info: "#2563EB"
typography:
  heading-lg:
    fontFamily: Geist
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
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
    fontFamily: JetBrains Mono
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
rounded:
  md: 6px
---

# Design System

## Overview

Agent Monitor is a personal, local-first web application for monitoring AI coding agents such as Codex and Claude Code.
The interface follows a modern minimalist developer dashboard aesthetic, combining monochromatic surfaces, subtle borders, compact layouts, and indigo accents.
Prioritize readability, information density, and clear visualization of agent activities.

## Colors

- **Primary** (#4F46E5) — Primary actions and interactive elements.
- **Primary hover** (#4338CA) — Primary action hover states.
- **Secondary** (#F4F4F5) — Secondary controls and hover backgrounds.
- **Surface** (#FAFAFA) — Main application background.
- **Card** (#FFFFFF) — Cards, panels, and dialogs.
- **On-surface** (#52525B) — Secondary text and descriptions.
- **Ink** (#18181B) — Headings and primary text.
- **Accent** (#EEF2FF) — Selected and highlighted backgrounds.
- **Border** (#E4E4E7) — Borders and separators.
- **Muted** (#71717A) — Metadata and timestamps.
- **Success** (#15803D) — Successful operations.
- **Error** (#DC2626) — Failed operations.
- **Warning** (#A16207) — Pending approvals.
- **Info** (#2563EB) — Active processing and informational events.

### Spacing System

- Use a consistent 4px-based spacing scale.
- Prefer Tailwind's standard spacing utilities.
- Maintain consistent spacing across similar components.
- Avoid arbitrary spacing values unless necessary.

| Token | Value | Usage |
|---|---|---|
| 1 | 4px | Tight spacing |
| 2 | 8px | Labels and icons |
| 3 | 12px | Compact components |
| 4 | 16px | Default component spacing |
| 6 | 24px | Card padding and content groups |
| 8 | 32px | Section spacing |
| 12 | 48px | Major section separation |
| 16 | 64px | Large page sections |

### Page Layout

- Use a desktop-first responsive layout.
- Use a 224px sidebar for primary navigation.
- Use 24px horizontal padding on desktop.
- Use 16px horizontal padding on mobile.
- Use 24px spacing between major sections.
- Keep page headings, filters, and actions aligned.
- Prefer full-width content for tables and activity logs.

### Cards & Panels

- Use 16px internal padding for compact cards.
- Use 24px internal padding for standard cards.
- Use 16px gaps between cards.
- Use subtle 1px borders.
- Use 6px border radius.
- Avoid heavy shadows.
- Avoid unnecessary nested cards.

### Forms & Controls

- Use 4–8px spacing between labels and inputs.
- Use 16px spacing between form fields.
- Use 8px spacing between related buttons.
- Maintain consistent control heights.
- Provide clear hover and focus states.

### Typography Spacing

- Use 4–8px between headings and descriptions.
- Use 12–16px between paragraphs.
- Use 16–24px between content groups.
- Use Geist for general interface content.
- Use JetBrains Mono for logs, commands, file paths, and numerical metrics.

### Tables & Activity Logs

- Use compact rows and subtle separators.
- Use consistent timestamp formatting.
- Right-align numerical values.
- Clearly distinguish agent identity and event type.
- Use semantic colors for activity status.
- Support expandable content for long logs.

### Visual Guidelines

- Prefer neutral colors over decorative accents.
- Use subtle transitions.
- Maintain a clean and compact interface.
- Do not rely on color alone to communicate status.
