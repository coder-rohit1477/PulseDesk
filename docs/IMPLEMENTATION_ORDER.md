# PulseDesk — IMPLEMENTATION_ORDER.md

---

## Philosophy

The order below is designed around a single rule: **never build on a foundation you'll have to tear out.** Each step's output is a stable, testable surface that the next step depends on. Skip steps at your own expense in refactoring time.

---

## PHASE 1 — Foundation

### Step 1: Project Bootstrap
**Why first:** Everything else depends on this. Doing it wrong (wrong tsconfig, wrong Tailwind setup) creates debt you'll fix later at higher cost.

**Tasks:**
- `npx create-next-app@latest pulsedesk --typescript --tailwind --app`
- Install Shadcn/UI: `npx shadcn@latest init`
- Configure `tsconfig.json`: strict mode on, path aliases (`@/` → `src/`)
- Install core deps: `prisma`, `@prisma/client`, `next-auth@beta`, `bcryptjs`, `zod`, `react-hook-form`, `@hookform/resolvers`
- Configure Tailwind: set content paths, extend theme with PulseDesk color tokens (one accent color, neutral base scale)
- Set up `components.json` for Shadcn
- Install Shadcn primitives needed immediately: button, input, card, badge, dialog, skeleton, toast, select, dropdown-menu, separator, tabs
- Configure `next.config.ts`: set `serverActions: true` (if not default in v16)

**Expected outcome:** `npm run dev` starts, blank page with Tailwind working. All types pass.

---

### Step 2: Database Schema + Migrations
**Why now:** Prisma schema is the source of truth for all data shapes. Defining it before writing any business logic prevents re-migration churn.

**Tasks:**
- Enable pgvector on your Postgres instance (Neon dashboard or `CREATE EXTENSION vector`)
- Write `prisma/schema.prisma` — all 10 tables as defined in DATABASE.md (single-organization app — no `organizations` table; includes the new `activity_logs` table)
- Create the `ticket_number_seq` sequence (`CREATE SEQUENCE ticket_number_seq START 1000;`) via a raw SQL migration
- `npx prisma migrate dev --name init`
- Verify `prisma generate` produces types without errors
- Install `@prisma/extension-accelerate` if using Neon's pooled connection
- Create `src/lib/db.ts` singleton:
  ```typescript
  import { PrismaClient } from '@prisma/client'
  const globalForPrisma = global as unknown as { prisma: PrismaClient }
  export const db = globalForPrisma.prisma ?? new PrismaClient()
  if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
  ```

**Expected outcome:** `npx prisma studio` shows all tables. `db.user.findMany()` runs without error.

---

### Step 3: Auth.js v5 Setup
**Why now:** Every page, action, and component in the entire app depends on session. Build this once, correctly, and never touch it again.

**Tasks:**
- Install: `npm install next-auth@beta`
- Create `src/lib/auth.ts`: credentials provider with email+password
  - `authorize()`: find user by email, bcrypt.compare, return `{ id, email, name, role }`
  - `jwt()` callback: encode role into token
  - `session()` callback: expose role on `session.user`
- Create `src/app/api/auth/[...nextauth]/route.ts`
- Create `src/middleware.ts`: protect routes by role group (see ARCHITECTURE.md §3)
- Extend TypeScript types for Auth.js session: `types/auth.ts`
- Create `src/providers/SessionProvider.tsx` wrapper
- Add SessionProvider to `src/app/layout.tsx`

**Expected outcome:** Visiting `/dashboard` redirects to `/login`. After logging in (seed one test user), session contains role.

---

### Step 4: Seed Script
**Why now:** Every subsequent step needs realistic data to develop against. An empty database means you're developing blind.

**Tasks:**
- Install `@faker-js/faker`
- Write `prisma/seed.ts`:
  - 1 admin user + 2 agent users + 5 customers (with bcrypt-hashed passwords)
  - 20 tickets across various statuses, priorities, categories
  - 3-8 messages per ticket (mix of customer + agent)
  - A few activity_log rows per ticket (created/assigned at minimum)
  - 10 KB categories + 25 KB articles (some published, some draft)
  - 5 CSAT responses
  - Realistic subjects, message bodies (not "test ticket 1")
- `npx prisma db seed`

**Expected outcome:** Prisma Studio shows populated tables. The test admin user can log in.

---

### Step 5: App Shell + Layouts
**Why now:** Route groups and layouts define the structural skeleton. Building feature pages without layouts means wrapping everything in a layout later — unnecessary refactor.

**Tasks:**
- Create route groups: `(marketing)`, `(auth)`, `(portal)`, `(workspace)`
- Implement `(workspace)/layout.tsx`: Sidebar + TopBar wrapper
- Implement `Sidebar.tsx`: nav links, collapsible, role-aware visibility
- Implement `TopBar.tsx`: title slot + user menu + ⌘K placeholder
- Implement `(auth)/layout.tsx`: centered card layout
- Implement `(portal)/layout.tsx`: PortalNav
- Create placeholder pages for every route (just an `<h1>` each) so navigation works end-to-end
- Install and configure `next-themes` for dark mode
- Add `ThemeProvider` + `ToastProvider` to root layout

**Expected outcome:** Full navigation works. Sidebar collapses. Dark mode toggle works. All routes render without 404.

---

## PHASE 2 — Core Ticket System

### Step 6: Ticket Types + Zod Schemas
**Why now:** Types and validation schemas are used by both form components and server actions. Defining them before either prevents mismatched types.

**Tasks:**
- Write `src/types/ticket.ts`: TicketListItem, TicketWithRelations, MessageWithAuthor
- Write `src/lib/validations/ticket.ts`: CreateTicketSchema, UpdateTicketSchema, SendReplySchema
- Write `src/lib/validations/auth.ts`: LoginSchema, SignupSchema
- Write `src/types/index.ts`: re-export everything

**Expected outcome:** All type imports resolve. No `any` needed anywhere in ticket domain.

---

### Step 7: Ticket Server Actions
**Why now:** Actions are the backend. Build them before the UI so the UI has real data to render from day one — not mock data you'll have to rip out.

**Tasks:**
- Create `src/lib/activity.ts`: `logActivity(ticketId, actorId, actorType, action)` — single insert helper
- Write `src/actions/tickets.ts`:
  - `createTicket()`: validate → ticket_number via `nextval('ticket_number_seq')` →
    db.ticket.create + db.message.create → logActivity(..., 'created') → revalidatePath
  - `updateTicket()`: validate + authorize → db.ticket.update →
    logActivity(..., 'status_changed' / 'resolved' / 'assigned' as applicable) → revalidatePath
  - `sendReply()`: validate + authorize → db.message.create → update first_response_at → revalidatePath
  - `updateStatus()`, `updateAssignee()`, `autoAssign()` (autoAssign also calls logActivity(..., 'assigned'))
  - `getUploadUrl()`, `saveAttachment()` (S3 setup can be a stub that logs for now)
  - `getActivityLog(ticketId)`: simple findMany, ordered by createdAt
- Add `requireSession()` helper to `src/lib/auth.ts`

**Expected outcome:** `createTicket()` called from a test Server Action file creates a real DB row plus a matching `activity_logs` row. Actions return correct `ActionResult<T>` shapes.

---

### Step 8: Ticket List Page
**Why now:** The list is the entry point. Getting this right first (real data, real filters, real pagination) means the detail page has a working back button.

**Tasks:**
- `app/(workspace)/tickets/page.tsx` (RSC): query tickets with Prisma, pass to TicketTable
- Build `TicketTable.tsx` (CC): columns, sortable, client-side filter state
- Build `TicketRow.tsx`: StatusBadge, PriorityBadge, Avatar, SLABadge
- Build `TicketFilters.tsx`: status, priority, assignee filters
- Build `StatusBadge`, `PriorityBadge`, `SLABadge` shared components
- Build `EmptyState` and `LoadingSkeleton` (table variant)
- Wrap data fetch in `<Suspense>` with skeleton fallback

**Expected outcome:** `/tickets` shows real tickets from seed data. Filters narrow the list. SLABadge counts down live.

---

### Step 9: Ticket Detail Page
**Why now:** The most important page in the app. Everything else supports it.

**Tasks:**
- `app/(workspace)/tickets/[id]/page.tsx` (RSC): fetch ticket + messages + assignable agents
- Build `TicketDetail.tsx`: two-column layout container (65/35 split)
- Build `MessageThread.tsx` + `MessageBubble.tsx`: conversation rendering
- Build `TicketSidebar.tsx`: customer info + TicketProperties placeholders
- Build `TicketProperties.tsx` (CC): inline-editable status/priority/assignee
  - Each edit calls `updateTicket()` Server Action with optimistic update
- Add Framer Motion `layoutId` on TicketRow → TicketDetail header transition

**Expected outcome:** Clicking a ticket in the list animates to detail view. Thread renders correctly. Status can be changed inline.

---

### Step 10: Message Composer
**Why now:** Reply functionality completes the ticket workflow loop.

**Tasks:**
- Install Tiptap: `@tiptap/react @tiptap/pm @tiptap/starter-kit @tiptap/extension-link`
- Build `RichTextEditor.tsx`: Tiptap editor with toolbar, expose html + text output
- Build `MessageComposer.tsx` (CC): RichTextEditor + send button + internal note toggle
  - Calls `sendReply()` Server Action
  - `useOptimistic` for instant message appearance while action runs
- Build `InternalNoteComposer.tsx`: same base, amber accent
- Write `src/lib/canned-responses.ts`: array of 5-10 template responses
- Add canned response dropdown to composer toolbar

**Expected outcome:** Agent can type a reply, send it, it appears immediately in the thread. Internal notes visually distinct. Canned responses insertable.

---

### Step 11: Customer Portal
**Why now:** The portal is needed to demonstrate the customer role — the third leg of RBAC. Complete it while ticket logic is fresh.

**Tasks:**
- `app/(portal)/portal/page.tsx` (RSC): customer's own tickets only
- `app/(portal)/portal/tickets/[id]/page.tsx` (RSC): customer-facing ticket view
- Build `CustomerTicketDetail.tsx`: thread (no internal notes) + customer reply form
- `app/(portal)/portal/new/page.tsx`: `CustomerTicketForm` component
- RBAC check: customer can only see their own tickets (filter by `customer_id = session.customerId`)

**Expected outcome:** Customer logs in, sees only their tickets, can reply, cannot see internal notes.

---

### Step 12: File Attachments
**Why now:** Attachments are part of the core ticket system, not AI. Add them now before moving on.

**Tasks:**
- Set up S3/R2 client: `npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`
- Implement `src/lib/s3.ts`: `getUploadUrl()`, `getDownloadUrl()`
- Complete `getUploadUrl()` and `saveAttachment()` actions (were stubs in Step 7)
- Build `AttachmentUploader.tsx` (CC): file input → presign → PUT to S3 → saveAttachment
- Build `AttachmentList.tsx`: show attachments with download links
- Add AttachmentUploader to MessageComposer
- Add .env.local vars: S3/R2 bucket, endpoint, key, secret

**Expected outcome:** Agent can attach a file to a reply. File uploads directly to S3. Download link works.

---

## PHASE 3 — Knowledge Base

### Step 13: KB Data + Actions
**Why now:** KB must exist before AI features — AI uses KB content for context. Build the data layer first.

**Tasks:**
- Write `src/types/kb.ts`: ArticleWithCategory, KbArticleSummary, KbCategoryWithChildren
- Write `src/lib/validations/kb.ts`: ArticleSchema, CategorySchema
- Write `src/actions/kb.ts`: createArticle, updateArticle, publishArticle (embedding stub),
  unpublishArticle, deleteArticle, voteOnArticle, createCategory, searchArticles (stub)

**Expected outcome:** Actions tested with a direct call — article created, published, fetched.

---

### Step 14: KB Admin UI
**Why now:** Admins need to populate articles before the public KB or AI features are useful.

**Tasks:**
- `app/(workspace)/kb-admin/page.tsx` (RSC): article list
- Build `ArticleList.tsx`: table with status badges + action buttons
- `app/(workspace)/kb-admin/new/page.tsx` and `[id]/edit/page.tsx`
- Build `ArticleEditor.tsx` (CC): title + category select + RichTextEditor + Save/Publish buttons
- Build `CategoryBrowser.tsx` for category management

**Expected outcome:** Admin can create, edit, and publish KB articles via the admin UI.

---

### Step 15: Public KB Portal
**Why now:** Public KB is a distinct surface area — finishing it now means pgvector search will just work when we wire it up in the AI phase.

**Tasks:**
- `app/kb/page.tsx` (RSC): category listing
- `app/kb/[category]/[slug]/page.tsx` (RSC): article detail
- `app/kb/search/page.tsx`: search results (search action stubbed for now — will complete in AI phase)
- Build `ArticleCard.tsx`, `ArticleDetail.tsx`, `HelpfulnessVote.tsx`
- Build `KBSearch.tsx` + `KBSearchResults.tsx`
- `KBLinkPicker.tsx`: modal for inserting article links in composer (search = stub for now)

**Expected outcome:** Public KB navigable. Articles render correctly. Helpful/Not Helpful voting works.

---

## PHASE 4 — AI Features

### Step 16: pgvector + Embedding Pipeline
**Why now:** All 5 AI features depend on embeddings. Build the infrastructure once — all features share it.

**Tasks:**
- Choose embedding provider (recommendation: OpenAI `text-embedding-3-small`)
- Install SDK: `npm install openai` (for embeddings only — Groq for LLM)
- Implement `src/lib/embeddings.ts`:
  - `generateEmbedding(text: string): Promise<number[]>`
  - `updateArticleEmbedding(articleId, embedding)`
  - `updateTicketEmbedding(ticketId, embedding)`
  - `findSimilarArticles(queryVector, limit): Promise<Article[]>`
- Wire into `publishArticle()` action: generate embedding on publish
- Wire into `createTicket()` action: generate embedding on creation
- Create pgvector indexes (ivfflat) with `prisma db execute --file ...`
- Backfill embeddings for seed data articles via a one-off script

**Expected outcome:** Publishing an article generates and stores a vector. Raw SQL similarity query returns relevant articles.

---

### Step 17: AI Reply Suggestion (Streaming)
**Why now:** This is the highest-impact AI feature and the one that needs the most iteration. Do it first while you have the most energy.

**Tasks:**
- Install Groq SDK: `npm install groq-sdk`
- Create `src/lib/groq.ts`: Groq client + `buildReplyPrompt(ticket, messages, kbArticles)`
- Implement `generateReplySuggestion()` in `actions/ai.ts`:
  - Fetch last 10 messages
  - Call `findSimilarArticles(ticketEmbedding)` → top 3 articles
  - Build prompt with ticket + messages + article excerpts
  - `groq.chat.completions.create({ stream: true })` → return ReadableStream
  - Log to `ai_interactions`
- Build `useAIStream` hook: consumes ReadableStream, exposes `{ text, isStreaming, error }`
- Build `AIStreamingText.tsx`: token-by-token rendering with cursor
- Build `AIReplyPanel.tsx`: full panel with Accept/Edit/Discard buttons
- Implement `recordAIFeedback()` action
- Wire AIReplyPanel into MessageComposer

**Expected outcome:** Agent clicks "Generate Reply" → text streams in → "Accept" inserts into composer → accepted = true in ai_interactions.

---

### Step 18: AI Auto-Categorization
**Why now:** Triggered at ticket creation — easy to add now that Groq is set up.

**Tasks:**
- Implement `categorizeTicket()` in `actions/ai.ts`:
  - Groq structured output: `{ category, priority, confidence }`
  - Auto-apply if confidence >= 0.8
  - Store suggestion if confidence < 0.8
- Build `AICategoryChip.tsx`: suggestion chip with Accept/Dismiss
- Wire into `createTicket()` action (async, non-blocking)
- Show chip in TicketProperties when an unaccepted suggestion exists
- Implement `acceptAISuggestion()` action

**Expected outcome:** New ticket created → AI suggests category/priority within a few seconds → chip appears → agent can accept.

---

### Step 19: AI KB Recommendations
**Why now:** Pure read — no new infrastructure needed. Embedding pipeline is live, similarity query already written.

**Tasks:**
- Add `findSimilarArticles()` call in `/tickets/[id]` page RSC
- Pass results to `KBRecommendations.tsx` in sidebar
- "Insert into reply" button in KBRecommendations calls the Tiptap insert API
- Complete `KBLinkPicker.tsx` to use real search (now that embeddings work)
- Complete `searchArticles()` action in `actions/kb.ts`
- Wire search into `/kb/search` page

**Expected outcome:** Ticket detail sidebar shows 3 relevant articles. Click "Insert" → link appears in composer. Public KB search returns semantically relevant results.

---

### Step 20: AI Thread Summarization
**Why now:** Simplest AI call — one Groq prompt, no streaming, straightforward UI.

**Tasks:**
- Implement `summarizeThread()` in `actions/ai.ts`
- Build `SummaryPanel.tsx`: "Summarize Thread" button → loading → summary text + sentiment
- Wire into TicketSidebar

**Expected outcome:** Click "Summarize Thread" on a ticket with 5+ messages → 2-3 sentence summary appears. Sentiment label matches conversation tone.

---

### Step 21: Sentiment Badge
**Why now:** Last AI feature. Cheapest to add — a single classification call per customer message.

**Tasks:**
- Implement `analyzeSentiment()` in `actions/ai.ts`
- Wire into `sendReply()` action (fire-and-forget for customer messages)
- Build `SentimentBadge.tsx`
- Show in TicketRow (list) and TicketSidebar (detail)

**Expected outcome:** After a customer sends an angry-sounding reply, the ticket shows "😠 Negative" badge within seconds.

---

## PHASE 5 — Analytics

### Step 22: Analytics Queries + Actions
**Why now:** The queries depend only on the tickets/messages/csat data that's been building up. Write them against real seed data.

**Tasks:**
- Write `src/actions/analytics.ts`: `fetchAnalytics()` with all aggregation queries
- Write `src/types/analytics.ts`: AnalyticsData, AgentStat, etc.
- Write `src/lib/validations/settings.ts`: AnalyticsFilterSchema (date range)
- Test each query directly via `npx prisma studio` or a test file

**Expected outcome:** `fetchAnalytics({ from, to })` returns correctly shaped data object.

---

### Step 23: Analytics Dashboard UI
**Why now:** Data layer is ready. Recharts components are straightforward once data is shaped correctly.

**Tasks:**
- Install Recharts: `npm install recharts`
- `app/(workspace)/analytics/page.tsx` (RSC, admin-only guard)
- Build `AnalyticsSummary.tsx`: row of MetricCards
- Build `VolumeChart.tsx`, `CategoryChart.tsx`, `CSATChart.tsx` (Recharts, CC)
- Build `AIAcceptanceRate.tsx`, `AgentLeaderboard.tsx`
- Build `DateRangeFilter.tsx` (CC) with 7d/30d/90d presets
- Apply tabular-nums font variant on all numeric displays

**Expected outcome:** `/analytics` shows charts with real seed data. Date range filter updates all charts.

---

### Step 24: Dashboard Pages
**Why now:** Dashboard data queries are simpler subsets of analytics queries already written.

**Tasks:**
- Write `fetchDashboardData()` in `analytics.ts`
- Build `AdminDashboard.tsx` + `AgentDashboard.tsx` + `MyQueue.tsx`
- `app/(workspace)/dashboard/page.tsx` (RSC): role-switch between the two

**Expected outcome:** Admin sees workspace overview. Agent sees their queue sorted by SLA urgency.

---

## PHASE 6 — Settings + Admin

### Step 25: Settings Pages
**Why now:** Settings are low-complexity, good to ship before the final stretch.

**Tasks:**
- Write `src/actions/settings.ts`: updateSettings, inviteUser, updateUser, deleteUser
- `app/(workspace)/settings/page.tsx`: workspace settings form
- `app/(workspace)/settings/users/page.tsx`: user management table + invite form
- `app/(workspace)/settings/ai/page.tsx`: AI tone configuration
- Build ConfirmDialog (used for user deletion)

**Expected outcome:** Admin can invite users, change roles, update workspace settings.

---

## PHASE 7 — Landing Page

### Step 26: Landing Page
**Why now:** Build it after the app is done so you have real screenshots to show. The landing page must not be a mockup — it should show the actual product.

**Tasks:**
- Take high-quality screenshots of: ticket detail with AI panel, analytics dashboard, KB portal
- Export screenshots as optimized images (sharp, browser-framed)
- `app/(marketing)/page.tsx`
- Build all marketing components: HeroSection, FeatureSection, HowItWorks, CTASection, PricingSection, LogoBar, Footer
- Add Framer Motion scroll-triggered entrance animations (use `whileInView`)
- Responsive pass: ensure landing page works on mobile

**Expected outcome:** Landing page indistinguishable in quality from a real product's marketing site. Real product screenshots visible.

---

## PHASE 8 — Polish

### Step 27: Command Palette
**Tasks:**
- Install `cmdk`: `npm install cmdk`
- Build `CommandPalette.tsx` with ⌘K trigger
- Register keyboard shortcut globally in workspace layout
- Commands: navigate to tickets, search articles, navigate to pages

---

### Step 28: Empty States + Loading Skeletons
**Tasks:**
- Add EmptyState to every list/table (TicketTable, ArticleList, MyQueue, KBSearchResults)
- Add Skeleton wrappers in every Suspense boundary
- Audit: every list that can be empty has a designed empty state

---

### Step 29: Error Handling + Toast Notifications
**Tasks:**
- Install Sonner: `npm install sonner`
- Add `<Toaster />` to root layout
- Audit every Server Action call site: ensure error state shows toast
- Add error boundaries to ticket detail and analytics pages
- Handle Groq errors gracefully in all AI components

---

### Step 30: Reduced Motion + Accessibility
**Tasks:**
- Audit Framer Motion usage: wrap all animations in `useReducedMotion()` check
- Audit focus states: every interactive element has visible focus ring
- Check color contrast on badges and buttons (aim for WCAG AA)
- Ensure keyboard navigation works on TicketTable and composer

---

### Step 31: Realistic Seed Data Pass
**Tasks:**
- Update seed script: 50+ tickets, varied and realistic subjects/bodies
- Add more AI interactions (with mix of accepted=true, accepted=false, accepted=null)
- Add CSAT responses with varied ratings + comments
- Ensure analytics charts have meaningful shapes (not flat lines)

---

### Step 32: README + Deployment
**Tasks:**
- Write `README.md`:
  - Architecture diagram (text/Mermaid)
  - Screenshots
  - "Why I built this" + technology choices with rationale
  - "What I deliberately left out and why" section
  - Local development setup
- Deploy to Vercel: connect GitHub repo, set environment variables
- Configure Neon as Postgres provider (ensure pgvector enabled)
- Set up Cloudflare R2 bucket (or AWS S3)
- Add custom domain
- Record 60-90 second demo video: start on landing page, log in as agent, open ticket, trigger AI reply suggestion, show KB recommendations, show analytics

---

## Step Dependency Map

```
1 → 2 → 3 → 4 → 5      # Foundation (must be sequential)
         5 → 6 → 7 → 8 → 9 → 10 → 11 → 12   # Ticket system
12 → 13 → 14 → 15       # Knowledge base
15 → 16 → 17 → 18 → 19 → 20 → 21  # AI (16 is the gate)
21 → 22 → 23 → 24       # Analytics
24 → 25                  # Settings
25 → 26                  # Landing page (needs real screenshots)
26 → 27 → 28 → 29 → 30 → 31 → 32  # Polish (all parallel except 32)
```

**Critical paths:**
- Auth (Step 3) blocks everything
- Ticket detail (Step 9) is the most complex single step — budget extra time
- AI reply suggestion (Step 17) is the most complex AI step — do not rush
- Landing page (Step 26) must come after real screenshots exist
