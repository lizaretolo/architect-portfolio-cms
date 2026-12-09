# Architect Portfolio CMS

A portfolio website for an architect with its own **visual CMS**: the owner edits every part of the site — including
long-form project pages built from 20+ slide layouts — directly on the live page, without touching code.

**▶ Live demo: [architect-portfolio-cms.vercel.app](https://architect-portfolio-cms.vercel.app)** — open the
[admin](https://architect-portfolio-cms.vercel.app/admin) and try the CMS, no sign-up needed. The demo runs without the
server: the API is replaced in the browser (`client/src/demo`), and your changes are saved only in your browser.

**Stack:** React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · React Router 7 · ASP.NET Core 9 (Minimal APIs) · EF Core · SQLite · SkiaSharp · nginx · Docker

![The card image "flies" into the project page and back](docs/flight.gif)

| Home page | Project page |
|---|---|
| ![Home page](docs/home.jpg) | ![Project page cover](docs/page-cover.jpg) |
| ![Images with text slide](docs/page-media.jpg) | ![Big numbers and carousel slides](docs/page-numbers.jpg) |

| Slide editor | Layout picker (22 layouts) |
|---|---|
| ![Slide editor](docs/editor-content.jpg) | ![Layout picker](docs/layout-picker.jpg) |

| Phone | |
|---|---|
| ![Project page on a phone](docs/m-cover.jpg) | ![Slide on a phone](docs/m-media.jpg) |

*Screenshots use the demo content: a fictional architect and photos from Unsplash.*

## Highlights

**Visual editor ("edit in place")**
- The admin panel is the site itself with edit controls on top. All edits go into an in-memory draft and are saved
  with one *Save changes* button.
- Project pages are assembled from slides. **One layout registry** describes each layout's data (images min/max,
  text blocks, options) *and* its renderer, and the editor form is generated from the same description. A new layout
  = one registry entry + CSS + a small preview scheme.
- 22 layouts: image rows, mosaic, masonry, carousel (coverflow / slide / fade, autoplay, drag with velocity-matched easing),
  before/after slider, sticky text, panorama, big numbers, steps, quotes, credits and more.
- Per-slide look: backgrounds (color, gradient, SVG patterns, image), dividers, decorative drawings (safe SVG),
  reveal animations, text color/width/spacing, an image viewer with a magnifier lens.

**Data model and saving**
- The whole site is **one JSON document** stored as revisions in SQLite (last 50 kept). Restore = a new revision,
  history is never rewritten.
- **Optimistic concurrency:** every save sends `baseRevision`; if someone saved in the meantime the server answers
  `409` and nothing is overwritten.
- **Server-side validation** of the entire document (limits, enums, colors, URLs, slugs) — the client is never trusted.
  Old revisions are upgraded on the client by a normalizer, so any field has a default.
- Project URLs (`/project/<slug>`): slug conflicts are rejected; renamed pages keep `previousSlugs` and redirect.
- 3 languages (pl / en / uk) with a fallback chain.

**Frontend polish**
- "Flight" transitions: the clicked image (card, hero slide, carousel) flies into the project cover and back
  (Web Animations API + View Transitions), with scroll restoration and correct *Back/Forward* behaviour.
- Responsive images: the server generates 480/1200/2400 px WebP variants (SkiaSharp), the client uses `srcset`
  and falls back to the original if a variant fails. Performance changes were measured (headless Chrome, long frames)
  and the ones that made things worse were rolled back.
- Touch gestures: swipe-to-close viewers and menus, pinch/double-tap zoom, drag carousels.
- Animated loading screen and error pages (404, offline, server error with auto-retry, crash boundary).
- Respects `prefers-reduced-motion`.

**Security**
- Cookie auth (HttpOnly, SameSite), passwords stored as PBKDF2-SHA256 (600k iterations) hashes,
  session version claim to revoke all sessions at once.
- CSRF protection via Origin checks on all state-changing admin routes, rate limiting per IP (IPv6 /64).
- Upload validation by file content; **SVG sanitizer** (XML parsed with DTD disabled, element/attribute whitelist,
  no scripts, event handlers, external references) plus a restrictive CSP on served SVG files.
- Strict Content-Security-Policy in nginx (inline loader script allowed by hash), HSTS, security headers.
- Deployment hardening: API in a read-only Docker container, non-root user, custom seccomp profile, memory limit,
  secrets only in an env file outside the app.

**Privacy-friendly analytics (self-hosted)**
- No third-party trackers. Visitors are identified by `HMAC(secret, IP + User-Agent)`, optionally rotated daily;
  raw IPs are not stored. Bot detection, retention period, visit timeline, stats and deletion tools in the admin.

## Repository structure

```
client/   React app: public site + admin (same components, admin adds controls via "slots")
  src/admin/          editor: draft state, modals, data layer, normalizer, page operations
  src/projectPage/    project pages: layout registry, slides, viewer, zoom, reveal animations
  src/utils/          navigation & flight transitions, images, slugs, gestures
server/   ASP.NET Core 9 API
  PortfolioApi/Endpoints   site, project, auth, uploads, analytics
  PortfolioApi/Services    revision store, validator, SVG check, image variants, analytics
deploy/   nginx config, systemd unit, Docker Compose + seccomp profile, backup script, step-by-step guide
```

## Running locally

Requirements: Node.js 22, .NET SDK 9.

```bash
# API → http://localhost:5080 (creates portfolio.db with demo content on first run)
cd server/PortfolioApi
dotnet run

# Site → http://localhost:8443
cd client
cp .env.example .env.development
npm ci
npm run dev
```

The admin panel (`/admin`) needs an account. Create a password hash and pass it via configuration
(user secrets or environment variables — never commit it):

```bash
cd server/PortfolioApi
dotnet run -- hash-password
dotnet user-secrets set "Admin:Username" "admin"
dotnet user-secrets set "Admin:PasswordHash" "<hash from the previous command>"
```

## Notes

- Code comments are in Russian; the admin UI is in English, the public site in Polish, English and Ukrainian.
- Demo content uses a fictional architect and Unsplash photos.
