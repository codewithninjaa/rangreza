# Rangreza — Design System

**Concept:** *Rangreza* (the one who dyes colour) — a women's ethnic-wear store. The UI borrows from Indian textile craft: block-print repeats, jaali lattice, the jharokha arch, and gold zari thread. Modern layout, traditional soul. Motion is inspired by [reactbits.dev](https://reactbits.dev) (split text, marquee, spotlight cards, tilt, magnet buttons) but re-implemented in vanilla JS and kept subtle.

## 1. Colour (named after dyes & dyes' sources)

| Token | Hex | Use |
|---|---|---|
| `sindoor` | `#7A1230` | Primary brand, headings on light, primary buttons |
| `sindoor-deep` | `#4A0A1C` | Dark sections, footer |
| `haldi` | `#E9A820` | Accent, highlights, sale tags |
| `zari` | `#C79A3B` | Gold lines, borders, ornaments |
| `mor` | `#0F5C5E` | Peacock teal — secondary accent, "new" tags |
| `kesar` | `#E4572E` | Warm CTA hover / urgency |
| `malmal` | `#FBF3E4` | Page background (ivory muslin) |
| `sandal` | `#F1E2C6` | Cards / alt sections |
| `kajal` | `#241418` | Body text |

Rules: one dominant (sindoor or malmal), one accent per section (haldi **or** mor). Gold is for lines and ornament only, never body text. Text on `sindoor`/`sindoor-deep` uses `malmal`. Body contrast ≥ 4.5:1.

## 2. Typography

- **Display:** `Cormorant Garamond` 500/600/700 (+ italic for emphasis words) — headings, prices.
- **Body/UI:** `Jost` 400/500/600 — everything else.
- Scale: `display 4.5–7rem` · `h1 3rem` · `h2 2.25rem` · `h3 1.5rem` · `body 1rem` · `caption .8rem` uppercase tracking `.18em`.
- Hindi/Devanagari accent words (e.g. रंगरेज़) use `Tiro Devanagari Hindi` sparingly, hero eyebrow only.

## 3. Shape, space, elevation

- **Signature shape:** the *jharokha arch* — image frames use `border-radius: 999px 999px 1.25rem 1.25rem`. Use for hero image and product media. Everything else: `radius-md 14px`, buttons fully round.
- Spacing: 4px base; section padding `6rem` desktop / `4rem` mobile; container `max-w-7xl`, gutter 16px mobile.
- Elevation: `shadow-soft` (warm, sindoor-tinted), `shadow-lift` on hover. No grey shadows.
- Borders: 1px `zari/40`; ornamental double-border for feature cards.

## 4. Motifs (SVG, inline, low opacity)

- **Jaali:** repeating lattice pattern, `opacity .06–.1`, used as section background.
- **Paisley / buta:** hero ornament and dividers.
- **Zari divider:** thin gold line with centred diamond.

## 5. Components

- **Button** — `primary` (sindoor fill, malmal text), `ghost` (zari outline), `gold` (haldi fill, kajal text). Pill, 48px high, magnet effect on hover.
- **Tag** — pill, uppercase caption; `new` = mor, `sale` = haldi, `bestseller` = sindoor.
- **Product card** — arch image, spotlight hover glow following the cursor, tilt ≤ 6°, name (display), fabric/caption, price, quick-add button, wishlist heart.
- **Category chip** — pill filter; active = sindoor fill.
- **Marquee** — endless ticker of craft names (Banarasi · Chikankari · Bandhani · Zardozi …).
- **Cart drawer** — slides from right, sandal background.
- **Section header** — caption eyebrow + display heading + zari divider.

## 6. Motion (inspired by ReactBits, kept calm)

| Effect | Where | Notes |
|---|---|---|
| Split-text reveal | Hero headline | words rise + fade, 60ms stagger |
| Aurora / gradient blobs | Hero background | slow, blurred haldi/sindoor/mor |
| Marquee | Between hero & grid | pauses on hover |
| Spotlight card | Product cards | radial gold glow follows cursor |
| Tilt | Product media | max 6°, perspective 800px |
| Magnet button | Hero CTAs | 12px pull |
| Count-up | Stats strip | on scroll into view |
| Scroll reveal | Sections | translateY 24px → 0 |

All motion respects `prefers-reduced-motion` (disabled) and uses `transform`/`opacity` only. Durations 300–700ms, easing `cubic-bezier(.2,.7,.2,1)`.

## 7. Layout of the homepage

1. Announcement bar → 2. Sticky nav (logo, links, search, cart) → 3. Hero (arch image + split-text headline + CTAs) → 4. Craft marquee → 5. Shop-by-category tiles → 6. **Product grid** (filter chips + sort) → 7. Craft story / stats → 8. Newsletter → 9. Footer with image credits.

## 8. Imagery

Openly licensed photos from Wikimedia Commons (credits in `data/credits.json`, shown in footer). Images are `object-cover`, arch-masked, slightly warmed with a `sepia(.05) saturate(1.05)` filter for a cohesive look.
