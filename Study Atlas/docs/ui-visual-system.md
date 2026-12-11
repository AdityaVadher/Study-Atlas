# Study Atlas UI Visual System

This note explains how the current Study Atlas styling works, where the visual decisions live, and how to make new UI changes without fighting the existing CSS.

## Styling Stack

Study Atlas uses:

- Next.js App Router pages and components.
- Tailwind CSS utilities in the JSX.
- Global CSS variables in `src/app/globals.css`.
- Theme switching through `html[data-theme="dark"]`.
- Fonts loaded in `src/app/layout.tsx` through `next/font/google`.

Most visual changes should start with the CSS variables in `globals.css`, then use Tailwind classes that reference those variables.

## Core CSS Variables

The app's design tokens are declared in `:root`:

- `--background` and `--foreground` control base page and text colors.
- `--foreground-soft` is used for softer body text.
- `--card`, `--panel`, and `--panel-strong` define layered surfaces.
- `--muted` is for small labels, metadata, and secondary text.
- `--accent` and `--accent-soft` are used for active states and emphasis.
- `--border-soft` and `--border-strong` control subtle and stronger outlines.
- `--page-bg` defines the full page background gradient.
- `--topbar-bg`, `--nav-bg`, and `--nav-active-bg` control the navigation shell.
- `--shadow-color` is the shared shadow tint.

Dark mode overrides the same variables inside `html[data-theme="dark"]`. This means components do not need separate dark mode logic most of the time; they can keep using the same variable names.

## Tailwind Token Mapping

The `@theme inline` block maps CSS variables into Tailwind theme names:

```css
--color-background: var(--background);
--color-foreground: var(--foreground);
--color-panel: var(--panel);
--color-panel-strong: var(--panel-strong);
--color-muted: var(--muted);
--color-accent: var(--accent);
```

Because of this, components can use classes like:

```tsx
bg-[color:var(--panel-strong)]
text-[color:var(--foreground)]
border-[color:var(--border-soft)]
```

Prefer these variable-backed classes over hard-coded colors when building shared UI.

## Visual Language

The current UI direction is soft, rounded, modern, and dashboard-like:

- Rounded panels, usually around `1rem` to `1.75rem`.
- White or translucent cards on a pale green-blue page background.
- Black text for hierarchy, muted green-gray text for secondary details.
- Bright green only for data, progress, success, or active analysis signals.
- Dark cards are used sparingly for contrast-heavy analytics panels.
- Borders should be visible but soft, not heavy.
- Shadows should be subtle and atmospheric, not harsh.

The design should feel polished and calm, not dense or decorative.

## Reusable Surface Classes

`globals.css` defines a few shared classes:

- `.atlas-card`: stronger bordered card with panel background and shared shadow.
- `.atlas-subcard`: lighter nested surface.
- `.atlas-modal-backdrop`: translucent modal overlay.
- `.atlas-modal-panel`: modal surface that adapts to dark mode.

Use these when a component needs the same app-wide surface behavior. For one-off page sections, using Tailwind with the same variables is also fine.

## Typography

The app currently uses `Space Grotesk` as the main UI font and `JetBrains Mono` for mono/editorial labels.

Typography patterns:

- Big page titles use tight tracking and heavy weight.
- Card headings are bold, compact, and usually `text-2xl` or smaller.
- Eyebrows use uppercase text, wide tracking, and `--muted`.
- Body text should use `--foreground-soft` or `--muted` unless it is primary content.

Avoid oversized headings inside compact cards. The analysis page especially needs tighter text so charts and data remain the focus.

## Controls

Buttons, links, and controls should stay compact and predictable:

- Minimum touch target is handled globally with `min-height: 44px`.
- For dense chart controls, use smaller visual shapes inside a normal clickable area.
- Avoid absolute-positioning card controls over titles.
- If a control cannot fit beside a title, let it wrap below the title.
- Do not use heavy shadows or giant pills for period selectors.
- Arrows should be simple dark-gray chevrons unless they need strong emphasis.

For page navigation, avoid hover movement that visually jumps the layout. Motion should feel like feedback, not reflow.

## Motion

Global route and control motion is defined in `globals.css`:

- `.route-transition` fades and lightly lifts page content in.
- `.route-progress-bar` animates while route navigation is pending.
- Links, buttons, and summaries get short transitions.
- Reduced motion users get near-instant animations through the `prefers-reduced-motion` block.

Keep new animations short, around 100-160ms. Do not add slow or bouncy transitions to dashboard controls.

## Dark Mode

Dark mode is variable-based. Before adding explicit `dark:` classes, check whether the component can use existing variables instead.

Good dark mode rules:

- Use `--panel`, `--panel-strong`, and `--border-soft`.
- Keep text contrast high with `--foreground`.
- Use `--muted` for secondary labels, but verify it remains readable.
- Avoid pale text on pale translucent panels.
- Avoid making whole pages pure black unless the card is intentionally a contrast panel.

## Charts And Analysis Cards

Analysis cards should prioritize readability:

- Controls belong in the top-right of the card header only when they do not cover text.
- Every chart needs enough labeling to be understandable without guessing.
- Use consistent chart treatment for cards that sit side by side.
- Green is the main data color.
- Black or dark gray can represent comparison series.
- Do not duplicate a chart with large written summaries below unless the text adds new insight.

For heatmaps, future or neutral days should stay readable in both light and dark mode.

## Modal And Overlay Behavior

Modal overlays should dim and blur the background cleanly. Avoid half-transparent dark blocks that look accidental.

Use:

- A translucent full-screen backdrop.
- A clear centered panel.
- Editable fields directly inside the visible content when possible.
- Minimal separate edit modes unless the user needs advanced controls.

## Practical Rules For New UI

When changing UI:

1. Start by checking `src/app/globals.css`.
2. Reuse CSS variables before adding hard-coded colors.
3. Keep controls small, but maintain usable click targets.
4. Test both light and dark mode.
5. Check that controls do not overlap titles on narrow widths.
6. Keep dashboard cards focused on the actual content.
7. Prefer one polished shared component over repeated one-off styles.

