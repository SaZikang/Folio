---
name: Folio
description: A disciplined personal finance workspace with a four-color asset index.
colors:
  bg: "#f0f2f6"
  surface: "#fff"
  text: "#191926"
  muted: "#656578"
  line: "#e4e6ee"
  soft: "#f5f5fa"
  accent: "#5544d9"
  green: "#167d57"
  red: "#bc3140"
  control-border: "#858d99"
  dark-bg: "#090a0c"
  dark-surface: "#141619"
  dark-text: "#f6f7f9"
  dark-muted: "#a6adb8"
  dark-line: "#2c3037"
  dark-soft: "#202329"
  dark-accent: "#89aaff"
  dark-green: "#5fd6a1"
  dark-red: "#ff8995"
  dark-control-border: "#687280"
  black: "#000"
  white: "#fff"
  cash: "#167d57"
  stocks: "#356ae6"
  gold: "#a46b0a"
  pokemon: "#8754be"
  cash-tint: "#e6f5ee"
  stocks-tint: "#eaf0ff"
  gold-tint: "#fff4dc"
  pokemon-tint: "#f1eafa"
  gold-icon: "#99650b"
  danger: "#b62838"
typography:
  display:
    fontFamily: "IBM Plex Sans, sans-serif"
    fontSize: "52px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-2px"
  headline:
    fontFamily: "IBM Plex Sans, sans-serif"
    fontSize: "30px"
    fontWeight: 550
    lineHeight: 1.2
    letterSpacing: "-0.8px"
  title:
    fontFamily: "IBM Plex Sans, sans-serif"
    fontSize: "18px"
    fontWeight: 550
    lineHeight: 1.5
    letterSpacing: "-0.3px"
  body:
    fontFamily: "IBM Plex Sans, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "IBM Plex Sans, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.5
  small:
    fontFamily: "IBM Plex Sans, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  pill: "5px"
  range: "7px"
  field: "8px"
  button: "9px"
  asset: "10px"
  menu: "12px"
  popover: "14px"
  panel: "16px"
  dialog: "18px"
spacing:
  tight: "8px"
  control-gap: "10px"
  compact: "12px"
  mobile-grid: "14px"
  regular: "16px"
  mobile-gutter: "18px"
  compact-panel: "20px"
  grid: "22px"
  panel: "24px"
  heading: "32px"
  desktop-gutter: "38px"
components:
  button-primary:
    backgroundColor: "{colors.text}"
    textColor: "{colors.surface}"
    rounded: "{rounded.button}"
    padding: "9px 15px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.button}"
    padding: "9px 15px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.soft}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: "9px 15px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.field}"
    padding: "10px 12px"
  select-control:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.field}"
    padding: "10px 12px"
    height: "44px"
  panel:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.panel}"
    padding: "24px"
  chip:
    backgroundColor: "{colors.soft}"
    rounded: "{rounded.pill}"
    padding: "4px 8px"
---

# Design System: Folio

## Overview

**Creative North Star: "Collector’s index"**

Folio is a spacious, precise finance workspace. Its black-and-white identity lands as near-neutral canvas and surfaces, restrained rounded containers, and a consistent four-color index for cash, stocks, gold and Pokémon. The interface serves scanning, comparison and direct action; brand expression sits in typography, alignment and the asset index.

This record describes the shipped code-led Operate app, without an approved image comp. Folio remains a working product name. Source authority is `app/globals.css`, `app/layout.tsx`, `components/primitives.tsx`, `components/dashboard.tsx`, `lib/config.ts` and `lib/theme-reveal.ts`; product commitments and approved language come from `PRODUCT.md` and the parent surface contract.

**Key Characteristics:**
- Neutral surfaces with semantic asset colors.
- One self-hosted type family and tabular financial figures.
- Flat panels, fine borders and generous spacing.
- Responsive navigation, visible focus and reduced-motion support.

## Colors

The palette is neutral first, with color identifying assets, focus and financial status.

### Primary

Text and surface invert for the primary action. Pure black and white anchor the brand mark and authentication story. Accent identifies focus, selected utilities and progress.

### Secondary

Cash, stocks, gold and Pokémon are stable identities across charts, legends, summaries and report indicators. Asset icons pair their foreground with a pale tint; gold icons use the separate gold-icon foreground. Gains and losses use theme-aware green and red; destructive buttons use danger.

### Neutral

The light and dark token sets each provide canvas, surface, text, muted copy, dividers, soft selections and stronger control outlines. Asset identity colors and pale icon tints stay fixed across themes. Dark mode switches semantic variables rather than recoloring the asset index.

### Named Rules

**The Asset Index Rule.** Keep each asset’s identity consistent across every financial view.

**The Meaningful Color Rule.** Use color to identify an asset, status or interaction; preserve the neutral reading surface.

## Typography

**Display Font:** IBM Plex Sans, with sans-serif fallback.  
**Body Font:** IBM Plex Sans, with sans-serif fallback.

**Character:** Direct and readable, with gently tightened headings. Local Fontsource imports supply weights 400, 500, 600 and 700. The source requests intermediate weights 550 for headings and strong copy and 650 for the wordmark; these are CSS requests, not separately shipped font files.

### Hierarchy

- **Display:** Total balance uses the display token; on phones it becomes (42px). Report totals use (40px).
- **Headline:** Page headings use the headline token; phones use (26px).
- **Title:** Section headings use the title token. Dashboard headings use (16px), compact desktop (15px), mobile asset headings (13px).
- **Body:** Body uses the body token; mobile body becomes (14px). Paragraphs stop at (75ch).
- **Label:** Field labels use the label token. Small contextual copy uses the small token; selected dense financial annotations use (11px).
- **Financial figures:** Summary values use (25px) with tightened tracking (-0.6px); mobile portfolio summaries use (22px). Balance, summary values and table cells use tabular numerals.

### Named Rules

**The Comparable Figures Rule.** Keep financial columns aligned and preserve locale-aware currency formatting.

## Layout

The desktop shell has a fixed left rail (224px), an (82px) topbar and centered main content with a maximum width (1700px), padding (34px 38px 50px). Manual collapse reduces the rail to (84px). There is no automatic collapse at 1280px. At widths at or below (1150px), the base rail becomes (190px), main gutters become (24px), settings stack and asset summaries use half-width cards.

The dashboard uses a twelve-column grid with the grid spacing token. History and activity span eight columns; allocation and budgets use four; each asset summary spans three; performance spans the full grid. Standard panels use the panel spacing token; asset summary panels use compact-panel spacing. Detail tables scroll within their own containers.

At or below (760px), the sidebar disappears and the workspace loses its rail offset. The topbar is (66px), main padding is (25px 18px 30px), dashboard becomes two columns with mobile-grid gaps, and asset summaries remain paired with (16px) internal padding. Other widgets span both columns. The history chart is (240px) tall, compared with (280px) desktop and (320px) at or above (1600px).

Mobile bottom navigation scrolls horizontally, preserving all destinations. Each item has minimum dimensions (76px × 52px), with icon above its label, safe-area bottom padding, and an active soft surface. Footer padding reserves room below content for navigation. The recorded phone review size is (375px).

## Elevation & Depth

Panels are flat at rest, separated by a one-pixel divider border and canvas contrast. Popovers and dialogs use the theme shadow; the selected range has a small contact shadow. Dialog backdrops darken and blur the underlying workspace (4px). This is restrained ambient depth, not offset decoration.

### Shadow Vocabulary

Exact shadow values live in the sidecar: overlay light, overlay dark, and selected range. A legacy summary selector retains a small hover lift; the current dashboard uses flat panel widgets rather than that selector.

### Named Rules

**The Flat Workspace Rule.** Give persistent dashboard panels borders and spacing; reserve overlay shadows for temporary surfaces.

## Shapes

Use restrained rounded rectangles. The frontmatter records field, button, panel and dialog radii; asset markers use rounded squares, while avatars and legend dots are circular. Dividers stay thin. The theme reveal uses a circle clipped from the toggle position and does not change the component silhouette system.

## Components

### Buttons

Primary actions invert text and surface; secondary actions use bordered surfaces. Standard buttons have a minimum height (44px), with the frontmatter padding and radius. Hover softens secondary surfaces; primary hover changes opacity (0.86). Disabled controls reduce opacity (0.5). Quiet actions have transparent backgrounds and no border; icon actions use square targets. Keyboard focus is a (3px) accent outline offset (3px). Dashboard tools are visible on hover or focus, always visible on touch/compact layouts; mobile tool targets are (44px).

### Chips

Pills use soft backgrounds, compact padding and small text. Range selection is a softly grouped segmented control with a surface-colored selected button and contact shadow. Keep the compact treatment for financial metadata and filtering.

### Cards / Containers

Panels use surface fill, line border and the panel radius. The frontmatter panel padding is the general default; dashboard summaries and mobile panels use the smaller observed spacing. Dashboard widget titles are links to detail views, with separate reorder and hide controls. Reordering also has a keyboard route in Settings.

### Inputs / Fields

Fields use surface fill and the stronger control-border variable, the field radius and frontmatter padding. Minimum height is (43px); mobile filter controls become (44px). All mobile inputs and selects use (16px) type. Focus uses the shared accent outline. Errors are inline messages with red text and border. Dialogs use native modal behavior, constrained width (600px or viewport minus 32px), maximum height (88dvh), internal scroll and contained overscroll.

### Selects and Suggestions

Dropdowns use custom triggers and floating menus across transaction, budget, recurring, import, filter, report and currency controls. The trigger matches the field radius, with a chevron and minimum height (44px). Menus use the menu radius, the existing overlay shadow, a minimum width (220px), viewport collision handling and internal scroll. Currency options pair their code with a smaller readable name; selected options show a check. Opening takes (140ms) and respects reduced motion.

Category and asset suggestions keep focus in the input, support arrow keys and Enter, and dismiss with Escape without closing the parent dialog. Category inputs also accept a new category. Menus mount inside an open native dialog when applicable. Maintain keyboard selection, visible focus and working form values alongside mouse and touch behavior.

### Navigation

Desktop navigation uses muted labels and rounded rows; hover and active states add soft fill, with stronger active text. The collapsed rail retains icons and accessible names. Mobile navigation follows the scrolling bottom pattern described in Layout. Lucide SVG icons supply functional symbols.
The mobile topbar replaces the workspace breadcrumb with the Folio mark and wordmark, which link to Overview. The link has a minimum height (44px); desktop retains its breadcrumb.

### Financial Values and Charts

Money values animate from the previous value for (550ms) with cubic ease-out. History uses Recharts monotone lines, stroke width (2.5px), dashed horizontal grid, distinct dash patterns and a (1,200ms) drawing animation. Allocation uses a separated ring with inner radius (70%), outer radius (92%) and a (1,100ms) animation. Missing valuations display unavailable context rather than invented history or a numeric zero.

The circular theme transition uses an inert, aria-hidden DOM snapshot with pointer events disabled, animated for (450ms) from the toggle. The live app remains clickable; a new pointer action completes the reveal. Reduced motion applies the theme directly and disables the value, chart, page-entrance and skeleton animations. Page headings settle in 420ms. Cards use a 900ms floating entrance with a gentle 28px rise and a soft settling tail. IntersectionObserver reveals each card once when it enters the viewport; cards below the fold wait for scrolling. Newly visible siblings stagger in 65ms steps capped at 195ms. No scrolling is intercepted.

## Do's and Don'ts

### Do:
- **Do** preserve the four-color asset index and theme-aware status colors.
- **Do** maintain visible keyboard focus and mobile target sizes.
- **Do** use locale-aware amounts, tabular figures and explicit unavailable states.
- **Do** honor reduced motion and keep transitions interruptible.

### Don't:
- **Don't** replace the restrained neutral workspace with decorative color fills.
- **Don't** substitute ornamental labels for clear task and section names.
- **Don't** invent financial history to fill empty charts.
- **Don't** treat a visual review as execution certification: external provider keys and account-deletion execution not visually certified.

CSV import is a secondary utility row after the main ledger content and before any import history. It uses a thin divider and existing spacing, with text and action side by side on desktop and stacked on phones.

Financial chart axes use calendar dates and proportional time spacing. Tooltips show the transaction day, not a snapshot creation clock time. Period controls change the date window; prior balances carry forward. The first entry has a zero opening point; later ranges retain opening balances. Investment history explains the 11:59 PM Malaysia close, today’s live value and purchase-cost fallback. Captured closes preserve historical quotes and FX.

The Pokémon purchase picker adds an optional set combobox above card search. Results retain the established compact image-and-label pattern, showing set/number, rarity and USD prices. A selected card exposes the shared custom condition/printing dropdown, base-currency equivalent, timestamp and inline refresh status. The collection page distinguishes portfolio history from provider card market history and labels plan restrictions inline.


Stocks, Gold and Pokémon summaries place Today's gain / loss immediately before Unrealized gain / loss, after the portfolio value. Daily amounts use existing animated money, green/red direction and small percentage text; unavailable movement uses a dash with a short muted explanation.


## Reference-inspired light surfaces and motion

The November 4 reference refinement keeps the existing layout, IBM Plex Sans and four asset colors. Light mode uses a cool grey canvas (#f0f2f6), white 16px cards, an inset white sidebar and topbar, and lavender active navigation (#eeebff with #5040ca text). Mobile navigation remains horizontally scrollable in a floating white rounded bar. Dark mode retains its existing palette and navigation surfaces.

The Folio startup is a connected shared-element sequence, not an overlay crossfade. The mark draws in the center and opens into the wordmark for a minimum 1,200ms (including real loading time). The same logo then floats to the measured desktop sidebar or mobile header logo over 760ms. Its landing aligns the real mark’s position and size. A circular seed around the landed logo extends into the sidebar; the top bar unfolds horizontally and phone bottom navigation expands into place over 540ms. The header and total net assets float in next, with numbers counting only after the content is revealed. Visible cards begin 500ms later in the user’s saved order, with 65ms steps capped at 195ms. Offscreen cards retain their layout space and reveal on first viewport entry instead of animating unseen. The complete entrance takes about four seconds when data is ready. Layout and financial refreshes do not restart it.

Reduced motion skips spatial choreography once data is ready. Resize, document hiding, or changing motion preference completes the entrance safely, removes the overlay and releases the real app. An absent logo destination or unavailable browser animation API uses a short reveal. Routine page navigation uses only the quick float; no centered logo or navigation expansion repeats. Dark/light palette, content order and layout are unchanged.

`TaskFeedback` is the reusable submission visual: two lavender orbit arcs, four asset-colored satellites and a small chart mark resolve into a drawn green ring and checkmark. Entry create/edit/sell, budget, recurring and CSV import forms show it inline in their existing dialogs. Success follows actual persistence and refresh, with a 600ms confirmation hold before closing. Draft forms stay mounted during loading; errors reveal the same inputs and inline message. Pending dialogs cannot be dismissed or resubmitted. Visibility changes pause looping animations, and reduced motion preserves static loading/success meaning. No toast is used.


### Scroll reveals and chart timing

`MotionMain` renders the same main element and manages a single observer for its page’s panels, metrics and onboarding/report cards. Nested panels move with their parent. Revealed cards stay visible while scrolling back, refreshing data or reordering; new page navigation resets the reveal. Focusing a waiting card reveals it immediately so keyboard controls never remain invisible. Reduced motion shows cards and charts immediately, and unsupported observers leave content visible. No scroll handler or animation library is required.

`useChartEntrance` waits for its containing card’s reveal, then starts drawing after 160ms. Line charts and sparklines draw over 1,200ms, and allocation rings over 1,100ms. Charts below the fold do not finish their animation behind the startup screen. Existing financial data, chart periods, tooltips and API behavior remain unchanged.


### Monthly cash-flow chart

Income/expense history uses stepped lines (stepAfter) for month-to-date totals. A saved income of 1,200 stays at 1,200 on subsequent quiet days in that month; later transactions add to their own series. The first day of a new month resets both series. This includes narrow graph windows beginning midway through a month. The caption explains the carry-forward and monthly reset. Asset/net-worth charts keep their existing smooth curves, effective dates, animation, closing-price and currency behavior.


### Overview heading and customization shortcut

Overview begins directly with Total net assets. The former visible heading, subtitle and standalone Customize button are removed. A screen-reader-only Overview h1 preserves document structure. Customize dashboard is an icon-only gear in the existing top toolbar on Overview, opening the same Settings page and dashboard layout controls. Other page headings remain. Toolbar gaps/padding and the brand adapt at small phone widths while preserving 44px action targets and matching the intro logo's final size.
