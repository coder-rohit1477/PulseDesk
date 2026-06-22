# PulseDesk — Final Build Blueprint

**Status:** Final scope, post-PRD review
**Stack:** Next.js 16, TypeScript, PostgreSQL, Prisma, Auth.js v5, Tailwind CSS, Shadcn/UI, React Hook Form, Zod, Recharts, Framer Motion, Groq AI
**Target:** Recruiter-grade and freelance-client-attractive portfolio project. Not a startup. Not enterprise software.

---

## STEP 3 — FINAL MVP DEFINITION

### User Roles (3, not 6)

| Role | Who | Permissions |
|---|---|---|
| **Admin** | Org owner / support lead | Everything: manage users, view all tickets, manage KB, view analytics, configure AI settings |
| **Agent** | Support rep | View/reply to assigned + unassigned tickets, write KB articles, use AI features, view own performance |
| **Customer** | End user | Submit tickets, view own ticket history, browse public KB, no dashboard access |

This is enough to demonstrate real RBAC (route guards + UI conditionals + API-level checks) without a 6-tier permission matrix nobody will read.

### Pages

**Public (unauthenticated):**
- `/` — Landing page (the product's own marketing site)
- `/login`, `/signup`
- `/kb` — Public knowledge base home
- `/kb/[category]/[slug]` — Article detail
- `/kb/search` — KB search results

**Customer-authenticated:**
- `/portal` — My tickets
- `/portal/tickets/[id]` — Ticket detail (customer view)
- `/portal/new` — Submit new ticket

**Agent/Admin workspace:**
- `/dashboard` — Home (role-aware: agent sees their queue, admin sees org overview)
- `/tickets` — Full ticket list with filters
- `/tickets/[id]` — Ticket detail (the centerpiece screen — conversation + AI sidebar)
- `/kb-admin` — Internal KB management (CRUD)
- `/kb-admin/[id]/edit`
- `/analytics` — Dashboard with charts
- `/settings` — Org settings, user management (admin only)
- `/settings/users`
- `/settings/ai` — AI configuration (model, tone presets)

### Core Features

- Ticket lifecycle: New → Open → Pending → Resolved → Closed
- Ticket creation: manual (agent) + customer portal form. **Email ingestion is explicitly deferred** — it requires inbound email parsing infra (SES/webhook setup) that adds real complexity for a feature that's invisible in a demo. Simulate the "channel" concept with `manual` and `portal` only; design the schema so email could be added later (`channel` enum already supports it).
- Priority levels: Urgent, High, Medium, Low
- Assignment: manual + simple round-robin button ("Auto-assign next agent")
- Rich text composer (Tiptap or similar) with canned responses
- Internal notes (agent-only, visually distinct from customer-facing replies)
- Single SLA timer per priority with visual countdown badge
- Tags (free-form, simple array — no predefined label groups)
- File attachments (basic upload to S3-compatible storage, reasonable size cap)

### AI Features (Groq-powered)

This is your differentiator. Build fewer, polish harder.

1. **AI Reply Suggestion** — Agent opens a ticket, AI drafts a reply using ticket content + top-matching KB articles (via pgvector similarity). Shown in composer with a "✨ AI Suggested" badge, editable before sending, with a visible confidence indicator.
2. **AI Auto-Categorization** — On ticket creation, Groq classifies category + suggests priority. Confidence score displayed. Below a threshold, shown as a suggestion chip the agent confirms instead of auto-applying silently.
3. **AI KB Recommendation** — Sidebar on ticket detail shows top 3 relevant KB articles, ranked by embedding similarity (pgvector). One-click insert into reply.
4. **AI Thread Summarization** — One-click "Summarize" button on long ticket threads — collapses to a 2-3 sentence summary + sentiment.
5. **Sentiment Badge** — Simple positive/neutral/negative badge per ticket, computed on customer messages.

Five AI features, each demoable in under 15 seconds, each backed by a real technique (RAG via pgvector, structured classification output, summarization) — this is a stronger AI story than ten shallow ones.

### Dashboard Features

**Agent dashboard:**
- My queue (assigned tickets, sorted by SLA urgency)
- Today's stats (resolved count, avg response time)
- AI suggestions pending review

**Admin dashboard:**
- Org-wide ticket volume (line chart, last 30 days)
- Avg response/resolution time
- CSAT average
- AI performance: suggestion acceptance rate
- Top ticket categories (bar/pie chart)
- Per-agent leaderboard (tickets resolved, avg CSAT) — small table, not a full "team comparison" suite

### Analytics Features

- Volume over time (created vs. resolved)
- Response & resolution time (median only — skip P90/P95, it's invisible value-add for the complexity of computing it correctly)
- CSAT score + simple trend line
- AI acceptance rate (suggestions accepted / suggestions shown)
- Filters: date range + agent (skip channel/tier/SLA-policy filters — you don't have multiple channels or tiers in MVP)

No export, no scheduled reports, no custom report builder. If a client wants exports later, that's a clearly scoped paid add-on — a great freelance upsell story, not a v1 requirement.

### Knowledge Base Features

- Article CRUD (title, rich body, category)
- 2-level categories (not 3)
- Draft / Published states only (no in-review workflow)
- Public portal with search (pgvector semantic search — reuse the same embedding infra as your AI features, which is a nice architecture story: "one embedding pipeline powers both ticket-routing AI and KB search")
- Helpful / Not Helpful voting (cheap to build, gives you a real metric for the analytics page)
- Article linking inside ticket replies (insert KB link into composer)

### Database Tables

Stripped to what the MVP actually needs:

```
organizations
├── id, name, slug, settings (jsonb), created_at, updated_at

users
├── id, organization_id, email, password_hash, name, avatar_url,
├── role (admin | agent), status (active | invited), created_at, updated_at

customers
├── id, organization_id, email, name, created_at, updated_at
(customers are NOT in the `users` table — separate concept, no org role)

tickets
├── id, organization_id, ticket_number, subject, status, priority,
├── channel (manual | portal | email -- email reserved for future),
├── customer_id, assignee_id (nullable), category, tags (text[]),
├── sentiment_score (float, nullable), ai_confidence (float, nullable),
├── first_response_at, resolved_at, closed_at, created_at, updated_at

messages
├── id, ticket_id, author_type (customer | agent | ai),
├── author_id, body_html, body_text, is_internal_note (bool),
├── ai_generated (bool), created_at, updated_at

attachments
├── id, message_id, filename, content_type, size_bytes, storage_key, created_at

kb_articles
├── id, organization_id, title, slug, body_html, body_text,
├── status (draft | published), category_id, author_id,
├── embedding (vector, pgvector), view_count, helpful_count,
├── not_helpful_count, published_at, created_at, updated_at

kb_categories
├── id, organization_id, parent_id (nullable), name, slug, sort_order

csat_responses
├── id, ticket_id, customer_id, rating (1-5), comment, created_at

ai_interactions
├── id, ticket_id, interaction_type (suggestion | categorization | summary | sentiment),
├── input_context (jsonb), output (jsonb), confidence_score,
├── accepted (bool, nullable), created_at
```

**Cut from the original PRD's schema:** `teams` / `team_members`, `sla_policies` (replaced with a hardcoded priority→minutes mapping in config, not a DB-driven policy engine), `automation_rules`, `ticket_events` (full audit log — replace with lightweight status-change logging only if needed for the activity feed UI), `kb_article_versions`. These all model real enterprise needs but none of them change what your project *demonstrates*.

---

## STEP 4 — FINAL DEVELOPMENT ROADMAP

Each phase assumes solo development, evenings/weekends pace unless stated. Adjust to your actual available hours — the relative proportions matter more than the absolute week counts.

### Phase 1: Foundation
**Goal:** Auth, data model, and project skeleton work end-to-end.

| Task | Effort | Priority |
|---|---|---|
| Next.js 16 project setup, TypeScript config, Tailwind + Shadcn/UI install | 0.5 day | P0 |
| Prisma schema for core tables (orgs, users, customers) + migrations | 1 day | P0 |
| Auth.js v5 setup: credentials provider, session, middleware route protection | 1.5 days | P0 |
| Role-based route guards (admin/agent/customer) | 1 day | P0 |
| Seed script with realistic fake data (orgs, users, customers) using faker | 0.5 day | P1 |
| Base app shell: sidebar nav, top bar, layout shells per role | 1.5 days | P0 |

**Estimated total: ~6 days**

### Phase 2: Core Ticket System
**Goal:** The actual help-desk functionality — this is the backbone everything else hangs off of.

| Task | Effort | Priority |
|---|---|---|
| Ticket + Message Prisma models, migrations | 0.5 day | P0 |
| Ticket creation (agent manual form + customer portal form) with Zod validation | 1.5 days | P0 |
| Ticket list view with filters (status, priority, assignee) | 1.5 days | P0 |
| Ticket detail view: conversation thread layout | 2 days | P0 |
| Rich text composer (Tiptap) with canned response insertion | 2 days | P0 |
| Internal notes (visually distinct, agent-only) | 0.5 day | P0 |
| Status lifecycle transitions + UI for changing status/priority/assignee | 1 day | P0 |
| Manual assignment + simple round-robin "auto-assign" action | 0.5 day | P1 |
| SLA countdown badge (computed client-side from priority + created_at) | 1 day | P1 |
| File attachment upload (S3-compatible) | 1 day | P1 |
| Customer portal: ticket list + detail (read + reply only) | 1 day | P0 |

**Estimated total: ~12.5 days**

### Phase 3: Knowledge Base
**Goal:** A second, distinct surface area that shows you can build content-management UX, not just ticketing.

| Task | Effort | Priority |
|---|---|---|
| KB article + category Prisma models | 0.5 day | P0 |
| Internal KB admin: article CRUD with rich text editor | 1.5 days | P0 |
| Category management (2-level, simple nesting UI) | 1 day | P1 |
| Public KB portal: category browse + article detail pages | 1.5 days | P0 |
| Helpful/Not Helpful voting widget | 0.5 day | P2 |
| Article insertion into ticket composer (search + insert link) | 1 day | P1 |

**Estimated total: ~6 days**

### Phase 4: AI Features
**Goal:** This is the phase that differentiates the project. Don't rush it — polish over breadth.

| Task | Effort | Priority |
|---|---|---|
| pgvector extension setup + embedding generation pipeline for KB articles | 1 day | P0 |
| AI reply suggestion: context assembly (ticket + top-matching KB via embeddings) + Groq prompt + streaming response in composer | 2.5 days | P0 |
| AI auto-categorization on ticket creation (structured output, confidence score, suggestion-vs-auto-apply threshold UI) | 1.5 days | P0 |
| AI KB recommendation sidebar (embedding similarity search, top 3 results) | 1 day | P0 |
| AI thread summarization (one-click summarize button) | 1 day | P1 |
| Sentiment badge (simple classification call per customer message) | 0.5 day | P1 |
| AI interaction logging (for the acceptance-rate analytics metric) | 0.5 day | P1 |
| Error handling / graceful degradation when Groq is slow or fails | 0.5 day | P0 |

**Estimated total: ~8.5 days**

### Phase 5: Analytics
**Goal:** Prove you can turn raw rows into a dashboard that looks like a real product's reporting tab.

| Task | Effort | Priority |
|---|---|---|
| Aggregation queries: volume over time, response/resolution time, CSAT average | 1.5 days | P0 |
| Recharts: line chart (volume), bar/pie (categories), simple CSAT trend | 1.5 days | P0 |
| AI performance metric (suggestion acceptance rate) | 0.5 day | P1 |
| Per-agent leaderboard table | 0.5 day | P2 |
| Date range filter | 0.5 day | P1 |

**Estimated total: ~4.5 days**

### Phase 6: Landing Page
**Goal:** This is what gets clicked first. Treat it as seriously as the app itself.

| Task | Effort | Priority |
|---|---|---|
| Design direction + wireframe (see UI/UX section below) | 1 day | P0 |
| Hero section with product framing + visual (screenshot/mock UI in a browser frame) | 1 day | P0 |
| Feature showcase sections (AI suggestions, KB, analytics — 3 sections, each with a visual) | 1.5 days | P0 |
| Social proof / "how it works" section | 0.5 day | P2 |
| Pricing or CTA section (even if fictional — shows you understand SaaS conventions) | 0.5 day | P2 |
| Framer Motion entrance animations (scroll-triggered, subtle) | 1 day | P1 |
| Responsive pass (mobile landing page) | 0.5 day | P0 |

**Estimated total: ~6 days**

### Phase 7: Polish & Portfolio Preparation
**Goal:** The difference between "a student project" and "a product." Do not skip this phase to save time — it has the highest ROI per hour of the entire roadmap.

| Task | Effort | Priority |
|---|---|---|
| Empty states for every list/table (no tickets, no articles, no data yet) | 1 day | P0 |
| Loading states / skeletons throughout | 1 day | P0 |
| Error states + toast notifications, consistent across the app | 0.5 day | P0 |
| Realistic seed data (this matters enormously for demo quality — fake but plausible tickets, customers, KB articles) | 1 day | P0 |
| Keyboard shortcuts / command palette (⌘K) | 1 day | P1 |
| Dark mode (Shadcn makes this cheap — high visual payoff) | 0.5 day | P1 |
| Accessibility pass: focus states, contrast, keyboard nav (no formal WCAG audit, just good practice) | 0.5 day | P1 |
| README with architecture diagram, screenshots, "why I built this," tech decisions explained | 1 day | P0 |
| Deploy (Vercel + managed Postgres) + custom domain | 0.5 day | P0 |
| Record a 60-90 second demo video/GIF for the README and portfolio site | 0.5 day | P0 |

**Estimated total: ~7.5 days**

### Roadmap Summary

| Phase | Estimated Effort |
|---|---|
| 1. Foundation | ~6 days |
| 2. Core Ticket System | ~12.5 days |
| 3. Knowledge Base | ~6 days |
| 4. AI Features | ~8.5 days |
| 5. Analytics | ~4.5 days |
| 6. Landing Page | ~6 days |
| 7. Polish & Portfolio Prep | ~7.5 days |
| **Total** | **~51 days of focused work** |

At a realistic solo pace (3-4 focused hours/day around school), that's roughly **8-10 weeks** — dramatically more achievable than the original PRD's 12-16 week estimate *for an enterprise feature set you'd never finish solo.*

---

## STEP 5 — THREE-PERSPECTIVE REVIEW

### 1. Recruiter Perspective

**What would impress them:**
- A working AI feature they can click and see respond in real time (this beats any amount of written documentation)
- Clean, consistent UI that doesn't scream "default Bootstrap theme"
- A data model you can explain clearly in 2 minutes without notes
- Evidence of *judgment* — a README section that says "I deliberately scoped out X, Y, Z because [reason]" reads as senior thinking, not laziness
- Real use of TypeScript + Zod (type safety end to end, not just "I used TypeScript")

**What would NOT impress them:**
- A feature list a mile long where half the features are stubbed or broken
- Generic dashboard with no visual identity
- AI features that are obviously just "wrap a prompt in an API call" with no context engineering visible

**What makes it look amateur:**
- Inconsistent spacing/typography across pages
- No empty/loading/error states (the #1 tell of a project that was never used beyond the happy path)
- Seed data that's obviously placeholder ("Test Ticket 1", "asdf@asdf.com")
- A README that's just the default `create-next-app` boilerplate

**What makes it look production-grade:**
- Thoughtful empty states, loading skeletons, error handling
- A coherent design system (consistent button styles, spacing scale, color usage)
- Realistic, varied seed data that tells a story when you scroll through it
- Visible engineering tradeoffs explained, not hidden

### 2. Freelance Client Perspective

**What would impress them:**
- A landing page that looks like something they'd pay for — this is often the *only* thing a non-technical client evaluates closely
- The AI reply suggestion feature, because it maps directly to "this could save my support team time" — the easiest ROI story to tell
- Speed: how fast can they see the product "make sense" without explanation

**What would NOT impress them:**
- Anything that requires you to explain the architecture before they understand the value
- A dashboard with no real visual hierarchy (just a wall of numbers)

**What makes it look amateur:**
- Placeholder/lorem ipsum text anywhere visible in the demo path
- A demo that requires you to narrate "imagine this part worked"
- Visually unbalanced layouts (inconsistent paddings, misaligned cards)

**What makes it look production-grade:**
- A landing page indistinguishable in *quality* (not necessarily scale) from Linear/Notion's marketing sites
- Fast perceived performance (skeleton loaders, optimistic UI updates)
- A live, hosted, clickable demo link — not just a GitHub repo

### 3. Senior Full-Stack Developer Perspective

**What would impress them:**
- Correct use of Prisma relations and indexes for the actual query patterns you use (not over-indexed, not under-indexed)
- pgvector used correctly for embedding search — this is still a differentiator most bootcamp/junior portfolios don't have
- Clean separation of server actions / API routes, sensible data-fetching patterns (server components doing the heavy lifting, not everything client-fetched)
- Honest scoping decisions visible in the code/README (e.g., "SLA tracking is a computed badge, not a backend job queue — intentional tradeoff for project scope")

**What would NOT impress them:**
- Prop-drilling everywhere instead of sensible composition
- N+1 queries in ticket lists (a classic tell)
- Client components used everywhere "just in case" instead of defaulting to server components

**What makes it look amateur:**
- Business logic scattered across components instead of isolated in a service layer
- No input validation on the server side (trusting client-side Zod alone)
- Inconsistent or missing error boundaries

**What makes it look production-grade:**
- Zod validation at the API boundary, not just in forms
- A `lib/` or `services/` layer that separates business logic from route handlers
- Database queries that you can explain the index strategy for
- Sensible use of optimistic UI (React Query/Server Actions + `useOptimistic`) for actions like sending a reply

---

## STEP 6 — UI/UX REVIEW

### Target Feel
Linear's precision, Stripe's typographic confidence, Intercom's approachable warmth, Notion's content-first calm. Avoid: generic admin templates, Bootstrap defaults, "student project" tells (default shadows, default border-radius everywhere, no custom color system).

### Homepage Structure

1. **Nav bar** — Logo, minimal links (Features, Pricing, Docs), single CTA button. Sticky, subtle blur-on-scroll background (common in this product tier).
2. **Hero** — Bold headline (specific, not generic — "Resolve tickets 60% faster with AI that actually reads your knowledge base" beats "The future of customer support"), one-line subhead, CTA, and a **real product screenshot** in a styled browser/window frame, not a stock illustration.
3. **Logo bar / social proof strip** — Even fictional ("Trusted by teams at...") if needed for visual rhythm — common in this product category, signals you understand SaaS marketing conventions. (Use placeholder company names, not real logos, to avoid any IP issue.)
4. **Feature section 1: AI Reply Suggestions** — Split layout, copy on one side, animated/static product visual on the other.
5. **Feature section 2: Knowledge Base + Search** — Same pattern, alternate left/right.
6. **Feature section 3: Analytics Dashboard** — Same pattern.
7. **"How it works"** — 3-step horizontal process (Create → AI Assists → Resolve).
8. **CTA section** — Full-width, contrasting background, single strong call to action.
9. **Footer** — Minimal, structured columns.

### Dashboard Structure

- **Left sidebar:** Icon + label nav (Inbox/Tickets, Knowledge Base, Analytics, Settings), collapsible to icon-only.
- **Top bar:** Breadcrumb or page title on the left, search/command-palette trigger + user menu on the right.
- **Main content:** Generous whitespace, max-width constraint on content (don't let tables stretch edge-to-edge on wide monitors — Linear/Notion never do this).
- **Ticket detail (the centerpiece screen):** Two-column — conversation thread (left, ~65%) + right sidebar (~35%) containing customer info, ticket properties, SLA timer, AI suggestions panel, related KB articles. This matches the original PRD's layout instinct — it was correct, keep it.

### Motion Design Strategy

Motion should clarify state changes, not decorate. Three categories only:

1. **Entrance** — Fade + slight upward translate (8-12px) on page/section load. Stagger list items by ~30-50ms. This is the Linear/Notion signature.
2. **State feedback** — Button press scale (0.97), success checkmarks, status badge color transitions. Sub-200ms, always.
3. **Layout transitions** — Shared element transitions when opening a ticket from a list (the row visually "becomes" the detail header) — this single touch reads as extremely premium and is genuinely achievable with Framer Motion's `layoutId`.

**Explicitly avoid:** parallax scrolling, bouncy/springy easing on functional UI (reserve spring physics for one or two delight moments max), animating things that don't need to move just because Framer Motion is installed.

### Framer Motion Usage Guide

- Use `AnimatePresence` for route/modal transitions, not for every component
- Use `layoutId` for the ticket-list-to-ticket-detail transition — this is the single highest-impact use of Framer Motion in the whole app
- Use simple `whileHover`/`whileTap` for interactive elements, consistent across the app (don't hand-tune each button differently)
- Stagger children in dashboards/lists using `staggerChildren` in a parent variant — cheap, reads as polish
- Reduce motion for `prefers-reduced-motion` — small detail, signals senior-level care

### Color Palette Direction

- **Base:** Near-black/near-white neutrals (not pure #000/#FFF — use something like Tailwind's `zinc` or `neutral` scale) for backgrounds and text — this is what makes Linear/Notion feel "expensive" versus generic SaaS blue-on-white.
- **One confident accent color** — not generic Bootstrap blue. Consider an indigo/violet or a deep teal — something distinct enough to be "the PulseDesk color" without it being garish. Use it sparingly: primary CTAs, active nav state, focus rings, the AI-feature accent.
- **Semantic colors** for status (ticket priority/status badges): muted, desaturated versions of red/amber/green/blue rather than saturated primary colors — Linear's status colors are a good reference (soft, not neon).
- **Dark mode as a first-class citizen**, not an afterthought — Shadcn/UI's theming makes this low-cost and it's a strong "this dev sweats details" signal.

### Typography

- One typeface family, used well, beats two used poorly. Inter or a similar grotesque (Geist, since you're on Next.js, is a strong, on-brand choice — and signals you're current with the ecosystem) for UI; optionally a second serif/display face *only* on the landing page hero if you want extra distinctiveness — never in the app itself.
- Tight, deliberate type scale (e.g., 12/14/16/20/24/32/48) rather than ad hoc sizes per component.
- Generous line-height on body text (1.5-1.6), tighter on headings (1.1-1.2).
- Tabular numbers (`font-variant-numeric: tabular-nums`) on all dashboard metrics — small detail, very "this person has built data products before."

### Component Design

- Build a small internal set of composed components on top of Shadcn (e.g., `StatusBadge`, `PriorityBadge`, `MetricCard`, `AIBadge`) rather than reaching for raw Shadcn primitives everywhere — this is what gives the app a distinct identity instead of looking like "default Shadcn."
- Cards: subtle border instead of heavy shadow (shadows are the #1 "generic admin template" tell — Linear/Notion use borders + very soft shadows, not the default Tailwind `shadow-lg`).
- Consistent 8px-based spacing scale throughout.
- Border radius: pick one value (e.g., `rounded-lg`, ~8-10px) and apply it consistently — mixing radii across buttons/cards/inputs is a subtle but very visible "unfinished" tell.

---

## STEP 7 — FINAL BUILD BLUEPRINT SUMMARY

### 1. Final Scope
3 roles (Admin/Agent/Customer). Core ticketing with manual + portal creation (email deferred). 5 polished AI features via Groq + pgvector. Knowledge base with semantic search. Single coherent analytics dashboard. A genuinely good landing page. No SSO, no automation rule engine, no multi-channel, no compliance theater.

### 2. Final Architecture

```
Next.js 16 (App Router)
├── Server Components by default for data fetching
├── Server Actions for mutations (create ticket, send reply, etc.)
├── Route Handlers only where a true API contract is needed (webhooks-ready, future-proofing)
├── Auth.js v5 — credentials provider, middleware-based route protection by role
├── Prisma ORM → PostgreSQL (with pgvector extension enabled)
├── Groq SDK called server-side only (never expose API key client-side)
│   ├── Reply suggestion: streaming response into composer
│   ├── Categorization/summarization/sentiment: structured JSON output
├── Embeddings: generate on KB article publish + on ticket creation (for matching)
│   └── Stored in a `vector` column via pgvector, queried with cosine similarity
├── File storage: S3-compatible (Cloudflare R2 or AWS S3) via presigned URLs
└── Deployment: Vercel (app) + managed Postgres (Neon/Supabase/Railway — pick one with pgvector support)
```

### 3. Final Database Design
See full schema in Step 3 above. Eleven tables total: `organizations`, `users`, `customers`, `tickets`, `messages`, `attachments`, `kb_articles`, `kb_categories`, `csat_responses`, `ai_interactions`. Deliberately excludes: `teams`, `sla_policies`, `automation_rules`, `ticket_events` (audit log), `kb_article_versions` — all real enterprise concepts, none necessary to demonstrate engineering competence at portfolio scale.

### 4. Final Folder Structure

```
pulsedesk/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── app/
│   │   ├── (marketing)/
│   │   │   ├── page.tsx                # landing page
│   │   │   └── layout.tsx
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── signup/page.tsx
│   │   ├── (portal)/                   # customer-facing
│   │   │   ├── portal/page.tsx
│   │   │   └── portal/tickets/[id]/page.tsx
│   │   ├── (workspace)/                # agent/admin
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── tickets/page.tsx
│   │   │   ├── tickets/[id]/page.tsx
│   │   │   ├── kb-admin/page.tsx
│   │   │   ├── analytics/page.tsx
│   │   │   └── settings/page.tsx
│   │   ├── kb/                         # public KB
│   │   │   ├── page.tsx
│   │   │   └── [category]/[slug]/page.tsx
│   │   └── api/
│   │       └── (route handlers only where needed — webhooks, etc.)
│   ├── components/
│   │   ├── ui/                         # shadcn primitives
│   │   ├── shared/                     # StatusBadge, PriorityBadge, MetricCard, AIBadge
│   │   ├── tickets/
│   │   ├── kb/
│   │   └── analytics/
│   ├── lib/
│   │   ├── auth.ts                     # Auth.js config
│   │   ├── db.ts                       # Prisma client singleton
│   │   ├── groq.ts                     # Groq client + prompt builders
│   │   ├── embeddings.ts               # embedding generation + similarity search
│   │   └── validations/                # Zod schemas
│   ├── actions/                        # Server Actions, grouped by domain
│   │   ├── tickets.ts
│   │   ├── kb.ts
│   │   └── ai.ts
│   └── types/
├── public/
└── README.md
```

### 5. Final Development Roadmap
7 phases, ~51 days of focused solo work (≈8-10 weeks part-time). Full breakdown in Step 4 above. Phase order is deliberate: foundation → ticketing (the core product) → KB (second surface) → AI (the differentiator, built on top of working KB + tickets) → analytics (needs real data flowing first) → landing page → polish. Resist the urge to build the landing page first just because it's visually fun — it needs real screenshots of a working product to be credible.

### 6. Final UI/UX Direction
Neutral near-black/near-white base + one confident accent color. Borders over shadows. One type scale, used consistently (Geist or Inter). Framer Motion used for three purposes only: entrance fades, state feedback, and one signature layout transition (ticket list → detail). Dark mode as a first-class feature. A small custom component layer on top of Shadcn so the app has a visual identity, not a default template look.

---

## What Got Removed and Why (Quick Reference)

If anyone — recruiter, client, or your own future self — asks "didn't the original plan have X?", here's the one-line answer for each major cut:

- **SSO/MFA:** Enterprise procurement feature, not an engineering showcase — cut for time, can mention "designed Auth.js so providers are swappable" instead.
- **6-role hierarchy:** 3 roles prove RBAC competence with a tenth of the testing surface.
- **Automation rule engine:** Scoped down to round-robin assignment; a generic rule engine is its own project.
- **Multi-channel (Slack/voice/widget):** Email/portal ingestion proves the omnichannel *concept* without 4x the integration surface.
- **SOC2/compliance/multi-region:** Infra commitments for a funded company with a security team, not a solo portfolio project.
- **AI auto-response/trend detection/gap detection:** Cut to keep AI feature set small and *polished* rather than broad and half-finished.
- **Hybrid search (BM25+embeddings+synonyms):** pgvector semantic search alone is the AI/search story — don't dilute it.
- **Custom report builder/exports:** A great "Phase 2 paid feature" pitch for a real freelance client, not a v1 necessity.
- **Drag-and-drop dashboards:** One well-designed fixed dashboard outperforms a mediocre customizable one, every time, in a 2-minute demo.

This is the difference between a PRD written to raise a Series A and a build plan written to get you hired.
