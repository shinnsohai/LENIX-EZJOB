# EZJOB by LENIX — Design System

Distilled from `tailwind.config.js` and `index.css` (source of truth — if this
file and the code ever disagree, the code wins and this file is stale).
Written for mechanical checking: every rule below is something a critic can
verify by inspecting a class name or a computed style, not a judgment call.

## Color tokens

**Brand accents** (the only four accent hues in the system):
- `brand-cyan` `#06b6d4`
- `brand-blue` `#3b82f6`
- `brand-magenta` `#d946ef`
- `brand-orange` `#f97316`

**Gradient text utilities** (only these three combinations are approved — no ad hoc gradients):
- `.text-gradient-lenix` — cyan → blue → magenta (135deg), for the brand wordmark / hero emphasis only
- `.text-gradient-cyan-blue` — cyan → blue (90deg), the default single-accent headline treatment
- `.text-gradient-magenta-orange` — magenta → orange (90deg), secondary/alternate emphasis only

**Shared tokens** (shadcn/ui names, defined for light and dark in `index.css`): `background`, `foreground`, `card`, `muted`, `muted-foreground`, `accent`, `primary`, `destructive`, `success`, `warning`, `border`, `input`, `ring`. New and rebuilt pages use only these (`bg-card`, `text-muted-foreground`…), never raw slate/gray/emerald classes. `primary` is the one accent for buttons, links and selected states; `success` (green) only means "it worked"; `destructive` only means "this removes something" or an error; `warning` only means "needs attention soon", such as a certificate about to expire.

**Glass utilities**: `.lenix-glass` (dark, `rgba(15,23,42,.85)` + 16px blur), `.lenix-glass-light` (light, `rgba(255,255,255,.85)` + 16px blur). Use for elevated panels over imagery/gradients only, not for plain content cards.

**Glow utilities**: `.lenix-glow-cyan`, `.lenix-glow-magenta` — soft 25px shadow glows, used sparingly on primary CTAs/hero elements, never on body content.

**Rule — Color Consistency Lock**: one locked accent per page for all functional UI (buttons, links, active states, focus rings). The tri-color ambient background gradients (cyan/blue/magenta) are decorative wallpaper only and may appear regardless of the page's locked functional accent.

## Typography

- **Sans**: Inter (`font-sans`)
- **Display**: Outfit (`font-display`, falls back to Inter) — approved for the company showcase page (`pages/CompanyProfilePage.tsx`, `components/company/*`) per the client's page spec; `font-display` was unused before, so no other page changed. Use elsewhere only with an explicit approval and doc update.
- **Mono / label**: JetBrains Mono (`font-mono`, `font-label`) — used for eyebrows, badges, technical/data labels, and form labels throughout the app (this is a distinctive, load-bearing convention, not incidental)
- Serif: not used anywhere in the system. Introducing one is a system violation.

## Dark mode

- Strategy: Tailwind `dark:` variant, driven by a `.dark` class on `<html>` (see `contexts/ThemeContext.tsx`), not `prefers-color-scheme` media queries directly in components.
- Light is the default for new visitors, whatever the device setting. Shared tokens switch by themselves. Any component still using raw colours must carry explicit `dark:` classes for any non-inherited color/background/border it sets. A color class with no `dark:` counterpart sitting on the dark page shell is a system violation (this was the exact bug fixed in the worker-dashboard wizard pass — see git history).
- No pure `#000000` or pure `#ffffff` as a dark-mode background; use the slate-950/900/800 or `surface-dark`/`surface-card-dark` scale.

## Motion

- One approved CSS keyframe: `.animate-fade-in-up` (`lenix-fade-in-up`, 0.5s, `cubic-bezier(0.16, 1, 0.3, 1)`, translateY 12px → 0). Used sparingly for mount-in on page headers and grid cells.
- Must be wrapped in `@media (prefers-reduced-motion: no-preference)` — it already is at the CSS level; components should not re-implement their own reduced-motion gate for this specific utility.
- No JS animation library in the dependency tree (no Motion/Framer Motion, no GSAP) — animation is CSS-only or native `IntersectionObserver` (see `hooks/useInView.ts`, shared by `HomePage.tsx`, `ServicesPage.tsx`, and `SolutionsPage.tsx`). Adding an animation library is a system violation unless explicitly approved.
- **Explicit, scoped exception — Services/Solutions illustration system.** `ServicesPage.tsx`/`SolutionsPage.tsx` use 9 additional CSS keyframes (`layer-shield-stamp`, `layer-toggle`, `layer-card-fan`, `layer-route-draw`, `layer-match-found`, `layer-zone-rise`, `layer-source-shrink`/`layer-split-document`, `layer-ring-draw`, `layer-badge-tick`, `layer-spark` — see the "Services / Solutions illustration system" comment block in `index.css`) to animate a commissioned set of AI-generated illustrations via the "layered sprite" technique (one static base image plus clip-path-isolated copies of the same image, each animated independently). This is still CSS-only/`IntersectionObserver`-only — no JS animation library — but it exceeds the "one approved keyframe" rule above. Approved for, and scoped strictly to, these two pages; still not permitted anywhere else without an equally explicit approval and doc update. Uses a blanket `@media (prefers-reduced-motion: reduce) { animation-delay: 0ms !important; animation-duration: 1ms !important; }` override (a different, equally valid pattern from `.animate-fade-in-up`'s "gate the keyframe definition itself" approach) rather than being forced into that exact alternate pattern.
- **Explicit, scoped exception — company showcase page.** `components/company/CompanyHero.tsx` and `TalentMarquee.tsx` use the `motion` library (`motion/react`) for the hero entrance, the glowing company-name box, and the talent hover testimonial, plus one CSS keyframe (`company-marquee-right`, see its comment in `index.css`) for the infinite talent strip — both per the client's page spec. Scoped to that page; the page is lazy-loaded, so no other route pays for the library. Reduced motion: Motion's `useReducedMotion()` drops the entrance/glow/shimmer loops, and the marquee's keyframe is disabled (the strip scrolls by hand instead).

## Components

- Buttons, inputs, checkboxes, switches, badges, cards and dialogs come from `components/ui/` (shadcn/ui, Tailwind 3 "new-york" source, adapted). Add others from the same registry rather than hand-building them. Use `Dialog`/`AlertDialog`, never `window.confirm`.
- Worker and public pages are designed for a phone first: tap targets at least 44px, inputs at least 16px text (smaller makes iPhones zoom), dialogs rise from the bottom edge, and the main action stays reachable at the bottom.
- Supported phones are old: avoid `:has()`, `dvh` and container queries for anything a person needs to see or use.
- Applying for a job always goes through `components/useApply.tsx`, so screening questions are never skipped.

## Layout primitives

- Corner radius: `rounded-xl`/`rounded-2xl` for cards and panels, `rounded-full` for pills/badges/interactive circular controls (e.g. the wizard stepper). One radius scale per surface — don't mix sharp and pill radii on sibling elements without a documented reason.
- Page container: `max-w-7xl mx-auto` (marketing/content pages) or `max-w-3xl mx-auto` (single-column forms/wizards, e.g. the worker profile editor).
- Icons: `lucide-react` exclusively. No hand-rolled SVG icon paths, no second icon library.

## Brand lockup

- The three-logo cluster (Clarity E&C × LENIX × EZJOB) is a shared component, `components/BrandLogoCluster.tsx` — do not re-implement this markup inline in a page; import and use the component.
- EZJOB's own product logo comes from `siteAssets.logoUrl` (admin-CMS-overridable) falling back to the bundled `ezjob-logo-{light,dark}.png` — never hardcode a different EZJOB mark.

## Scope note for this design system

This system governs **marketing/content/auth surfaces** (HomePage, About, Contact, Careers, Blog, legal pages, Auth). It intentionally does not prescribe dense-product-UI patterns (data tables, multi-step wizards, admin CRUD panels) — those already have their own established conventions in `pages/AdminDashboard.tsx`, `pages/WorkerDashboard.tsx`'s wizard, and `pages/EmployerDashboard.tsx`, and should be judged for *internal* consistency with those existing patterns rather than against a marketing-site craft bar.
