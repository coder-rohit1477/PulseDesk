# PulseDesk — ARCHITECTURE.md

---

## 1. High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        BROWSER / CLIENT                         │
│                                                                 │
│   React Server Components  ←→  React Client Components         │
│   (default: RSC)                (islands: composers, charts)   │
└──────────────────┬──────────────────────────┬───────────────────┘
                   │ HTTP / RSC Payload        │ Server Actions
                   ▼                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                     NEXT.JS 16 APP ROUTER                       │
│                                                                 │
│  ┌─────────────────┐   ┌──────────────────┐  ┌──────────────┐  │
│  │  Page / Layout  │   │  Server Actions  │  │Route Handler │  │
│  │  (RSC — fetch   │   │  (mutations)     │  │(webhooks,    │  │
│  │  directly from  │   │                  │  │ future use)  │  │
│  │  DB via Prisma) │   │                  │  │              │  │
│  └────────┬────────┘   └────────┬─────────┘  └──────┬───────┘  │
│           │                     │                    │          │
│  ┌────────▼─────────────────────▼────────────────────▼───────┐  │
│  │                      lib/ layer                           │  │
│  │  auth.ts  │  db.ts  │  groq.ts  │  embeddings.ts  │  s3  │  │
│  └────────┬─────────────────────────────────────────────┬────┘  │
└───────────┼─────────────────────────────────────────────┼───────┘
            │                                             │
            ▼                                             ▼
┌───────────────────────┐                   ┌────────────────────┐
│  PostgreSQL + pgvector│                   │  External Services │
│  (Neon / Supabase /   │                   │                    │
│   Railway)            │                   │  Groq API          │
│                       │                   │  (LLM inference)   │
│  Prisma ORM ──────────┘                   │                    │
│  pgvector extension                       │  S3-compatible     │
│  (embeddings col on                       │  Storage (R2/S3)   │
│   kb_articles +                           │  (file uploads)    │
│   tickets)                                │                    │
└───────────────────────┘                   └────────────────────┘
```

**Key architectural principle:** Server Components perform all data reads directly via Prisma — no separate REST API for internal data fetching. Server Actions handle all mutations. Route Handlers are reserved for webhook ingress and any future third-party callbacks.

---

## 2. Request Flow

### Read (Page Load)

```
Browser requests /tickets/[id]
        │
        ▼
Next.js Middleware
  ├── Checks Auth.js session cookie
  ├── Validates role against route group
  └── Redirects to /login if unauthenticated
        │
        ▼
app/(workspace)/tickets/[id]/page.tsx  (RSC)
  ├── Calls Prisma directly: getTicketWithMessages(id)
  ├── Calls Prisma directly: getRelatedKBArticles(ticketId)
  └── Returns composed RSC tree
        │
        ▼
Client receives RSC payload (not JSON, not a fetch to /api)
  ├── Server Components: rendered HTML + minimal JS
  └── Client Components: hydrated with their props
        │
        ▼
Browser renders page
  └── MessageComposer, AIReplyPanel etc. hydrate as islands
```

### Mutation (Server Action)

```
Agent clicks "Send Reply"
        │
        ▼
MessageComposer (Client Component)
  └── calls sendReply(formData) — Server Action
        │
        ▼
actions/tickets.ts → sendReply()
  ├── Parse + validate input with Zod
  ├── Authorize: session.user role must be agent or admin
  ├── db.message.create(...)
  ├── db.ticket.update({ first_response_at, updated_at })
  ├── [if AI suggestion was used] db.ai_interaction.update({ accepted: true })
  └── revalidatePath('/tickets/[id]')  — triggers RSC re-render
        │
        ▼
Browser receives updated RSC subtree
  └── UI updates without a full page reload
```

---

## 3. Authentication Flow

```
┌──────────────────────────────────────────────────────────┐
│                  Auth.js v5 (next-auth)                  │
│                                                          │
│  Provider: Credentials (email + bcrypt password)         │
│  Session strategy: JWT (edge-compatible)                 │
│  Session data: { id, email, name, role }                 │
└──────────────────────────────────────────────────────────┘

Login Flow:
──────────
1. POST /login → Server Action → authorize() callback
2. Prisma: find user by email, bcrypt.compare(password, hash)
3. Auth.js returns JWT with { id, role } encoded
4. Cookie set (httpOnly, secure, sameSite=lax)
5. Redirect by role:
   ├── admin/agent  → /dashboard
   └── customer     → /portal

Route Protection (Middleware):
──────────────────────────────
src/middleware.ts intercepts every request:

  matcher: ['/dashboard/:path*', '/tickets/:path*',
            '/kb-admin/:path*', '/analytics/:path*',
            '/settings/:path*', '/portal/:path*']

  ┌───────────────────────────────────────────────────┐
  │  getToken() from request cookies                  │
  │     ├── No token        → redirect /login         │
  │     ├── role=customer   → only /portal/* allowed  │
  │     ├── role=agent      → /dashboard, /tickets,   │
  │     │                     /kb-admin (no /settings) │
  │     └── role=admin      → all routes              │
  └───────────────────────────────────────────────────┘

Server Action Authorization (defense-in-depth):
────────────────────────────────────────────────
Every server action calls getServerSession() and checks role.
Middleware alone is not sufficient — server actions must
re-verify because they are callable directly via fetch.

Customer Auth:
──────────────
Customers are a separate entity (customers table, not users).
They authenticate via the same credentials provider but their
session.role = 'customer'. Ticket ownership is checked directly
via ticket.customer_id = session.customerId.
They can only read/reply to their own tickets.
```

---

## 4. AI Workflow Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                     AI WORKFLOW OVERVIEW                         │
│                                                                  │
│  All Groq calls are server-side only.                            │
│  API key never exposed to client.                                │
│  All AI calls logged to ai_interactions table.                   │
└──────────────────────────────────────────────────────────────────┘

Feature 1: AI Reply Suggestion (streaming)
──────────────────────────────────────────
Agent opens /tickets/[id]
    │
    ▼
AIReplyPanel (Client Component) — "Generate Reply" button
    │
    ▼
actions/ai.ts → generateReplySuggestion(ticketId)   [Server Action]
    ├── Fetch ticket + last 10 messages from DB
    ├── Fetch top 3 KB articles via pgvector similarity
    │   └── SELECT ... ORDER BY embedding <=> ticket_embedding LIMIT 3
    ├── Assemble context prompt:
    │   ┌──────────────────────────────────────────┐
    │   │ SYSTEM: You are a support agent...       │
    │   │ CONTEXT: [KB article excerpts]           │
    │   │ CONVERSATION: [last N messages]          │
    │   │ TASK: Draft a reply to the customer.     │
    │   └──────────────────────────────────────────┘
    ├── groq.chat.completions.create({ stream: true })
    ├── Return ReadableStream to client
    ├── Log ai_interactions row (type=suggestion, accepted=null)
    └── On agent accept/edit/discard → update accepted bool

Feature 2: AI Auto-Categorization (structured output)
──────────────────────────────────────────────────────
New ticket submitted (customer portal or agent manual)
    │
    ▼
actions/tickets.ts → createTicket()
    └── [async, non-blocking] actions/ai.ts → categorizeTicket()
            ├── Groq call with structured JSON mode:
            │   { category: string, priority: "urgent"|"high"|"medium"|"low",
            │     confidence: 0.0-1.0 }
            ├── confidence >= 0.8 → auto-apply silently
            ├── confidence < 0.8  → store as suggestion chip
            │   (agent sees "AI suggests: Billing / High — Accept?")
            └── Log to ai_interactions (type=categorization)

Feature 3: AI KB Recommendation (semantic sidebar)
───────────────────────────────────────────────────
Ticket detail page load (RSC)
    │
    ▼
lib/embeddings.ts → findSimilarArticles(ticketEmbedding, limit=3)
    └── SELECT id, title, slug FROM kb_articles
        WHERE status = 'published'
        ORDER BY embedding <=> $1
        LIMIT 3
  Rendered as KBRecommendationSidebar (RSC — no client JS needed)
  Agent clicks article → one-click insert link into Tiptap composer

Feature 4: AI Thread Summarization
────────────────────────────────────
Agent clicks "Summarize Thread"
    │
    ▼
actions/ai.ts → summarizeThread(ticketId)   [Server Action]
    ├── Fetch all non-internal-note messages
    ├── Groq prompt → JSON: { summary: string, sentiment: string }
    ├── Return to client, displayed in collapsible SummaryPanel
    └── Log to ai_interactions (type=summary)

Feature 5: Sentiment Badge
───────────────────────────
Computed when:
  - New customer message arrives (in sendReply server action)
  - Ticket created via portal
    │
    ▼
actions/ai.ts → analyzeSentiment(messageText)
    ├── Groq prompt → { sentiment: "positive"|"neutral"|"negative",
    │                   score: -1.0 to 1.0 }
    ├── db.ticket.update({ sentiment_score })
    └── SentimentBadge reads from ticket.sentiment_score — no client call
```

---

## 5. Semantic Search Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                  EMBEDDING PIPELINE                             │
│                                                                 │
│  Single embedding model used throughout.                        │
│  Recommendation: text-embedding-3-small (OpenAI) or            │
│  a Groq-accessible equivalent. 1536-dim or 768-dim vectors.    │
│  Store in pgvector vector(1536) column.                         │
│  Dimension is fixed at 1536 for the life of this project —     │
│  not made configurable (single model, no migration path needed)│
└─────────────────────────────────────────────────────────────────┘

Embedding Generation:
──────────────────────
KB Article published/updated:
    actions/kb.ts → publishArticle()
        └── lib/embeddings.ts → generateEmbedding(article.body_text)
                └── db.kb_article.update({ embedding: vector })

Ticket created:
    actions/tickets.ts → createTicket()
        └── lib/embeddings.ts → generateEmbedding(ticket.subject + body)
                └── db.ticket.update({ embedding: vector })
                    (tickets table needs an embedding col too)

Similarity Search (pgvector):
──────────────────────────────
lib/embeddings.ts → findSimilarArticles(queryVector, limit)

  Raw SQL via Prisma $queryRaw:
  ┌────────────────────────────────────────────────────┐
  │  SELECT id, title, slug, body_text                 │
  │  FROM kb_articles                                  │
  │  WHERE status = 'published'                        │
  │  ORDER BY embedding <=> $queryVector               │
  │  LIMIT $limit                                      │
  └────────────────────────────────────────────────────┘

  <=> operator = cosine distance (pgvector)
  For cosine similarity, also ensure:
  CREATE INDEX ON kb_articles
    USING ivfflat (embedding vector_cosine_ops)
    WITH (lists = 100);

Public KB Search (/kb/search):
────────────────────────────────
User types query → Server Action generateEmbedding(query)
    → findSimilarArticles(vector, limit=10)
    → Rendered as search results page (RSC)

This is the "one embedding pipeline powers everything" story:
  KB search    ─┐
  AI reply RAG ─┤── same lib/embeddings.ts ── same pgvector table
  KB sidebar   ─┘
```

---

## 6. Ticket Workflow Architecture

```
Ticket Lifecycle States:
  new → open → pending → resolved → closed

  new:      Created, unassigned or just assigned
  open:     Assigned, being worked on
  pending:  Waiting on customer response
  resolved: Agent marked resolved (CSAT trigger)
  closed:   Final state (after CSAT or timeout)

State Transitions (enforced in Server Actions):
  ┌──────────┬──────────────────────────────────────────────┐
  │ Trigger  │ Transition                                   │
  ├──────────┼──────────────────────────────────────────────┤
  │ Created  │ → new                                        │
  │ Assigned │ new → open                                   │
  │ Agent    │ open → pending (waiting on customer)         │
  │ replies  │                                              │
  │ Customer │ pending → open                               │
  │ replies  │                                              │
  │ Agent    │ open/pending → resolved                      │
  │ resolves │ (triggers CSAT email — deferred, log only)  │
  │ Closed   │ resolved → closed (manual or 7-day timeout) │
  └──────────┴──────────────────────────────────────────────┘

Assignment:
  - Manual: agent selects assignee from user list
  - Auto-assign: Server Action selects agent with fewest
    open tickets (simple round-robin approximation)
    SELECT id FROM users WHERE role='agent'
    ORDER BY (SELECT COUNT(*) FROM tickets WHERE assignee_id=users.id
              AND status IN ('new','open','pending'))
    LIMIT 1

SLA Timer:
  - Not a background job. Computed client-side:
    deadline = ticket.created_at + SLA_MINUTES[priority]
    SLA_MINUTES = { urgent: 60, high: 240, medium: 1440, low: 4320 }
  - SLABadge component: shows countdown, turns red when < 20% time left
  - first_response_at field set on first agent message — SLA "stopped"
    for response SLA purposes

Canned Responses:
  - Static config object in lib/canned-responses.ts
  - No DB table — overkill for portfolio scope
  - Inserted via Tiptap command in composer

Tags:
  - tickets.tags is a text[] column (Postgres native array)
  - No separate tags table needed
  - Filter by tag: WHERE $tag = ANY(tags)

Activity Log:
  - activity_logs table records 4 event types only:
    created, assigned, status_changed, resolved
  - Written inline (not async) at the end of createTicket,
    autoAssign, and updateTicket (when status/assignee changes)
  - lib/activity.ts → logActivity(ticketId, actorId, actorType, action)
  - Rendered as a simple timeline in the ticket detail view —
    not an audit/compliance system, just a lightweight feed
```

---

## 7. Knowledge Base Workflow

```
Content Lifecycle:
  draft → published
  (no review/in-review state — intentionally simple)

Internal Admin (/kb-admin):
  ┌────────────────────────────────────────────────────────┐
  │  Admin / Agent creates article                         │
  │  ├── Tiptap rich text editor (same component as        │
  │  │   ticket composer — reuse it)                       │
  │  ├── Assign to category (2-level select)               │
  │  ├── Save as draft (no embedding generated yet)        │
  │  └── Publish → generateEmbedding() → store vector     │
  └────────────────────────────────────────────────────────┘

Public Portal (/kb):
  ┌────────────────────────────────────────────────────────┐
  │  /kb                → KBHomePage (RSC)                 │
  │    └── Lists parent categories + article count         │
  │                                                        │
  │  /kb/[category]/[slug]  → KBArticlePage (RSC)         │
  │    ├── Article body rendered from body_html            │
  │    ├── HelpfulnessVote (Client Component)              │
  │    └── RelatedArticles sidebar (pgvector similarity)  │
  │                                                        │
  │  /kb/search         → KBSearchPage                    │
  │    ├── SearchInput (Client Component — controlled)     │
  │    └── On submit: Server Action → embed + search       │
  └────────────────────────────────────────────────────────┘

Helpfulness Voting:
  Server Action → voteOnArticle(articleId, isHelpful)
    ├── Upsert: one vote per session (use cookie as anonymous ID)
    └── db.kb_article.update({ helpful_count++ | not_helpful_count++ })

Article Linking in Composer:
  Agent types /kb in Tiptap → command suggestion opens
    └── Modal: search articles → inserts [Article Title](url) node
```

---

## 8. Analytics Data Flow

```
Data Sources (all read directly from existing tables):
  tickets table    → volume, status, resolution times
  messages table   → response times (first agent message per ticket)
  csat_responses   → CSAT scores
  ai_interactions  → acceptance rate

No separate analytics/events table.
No materialized views for MVP (query performance is fine at portfolio scale).
Queries run on demand — no caching layer needed initially.

Page: /analytics (RSC, admin only)
  ├── Date range state managed client-side (useState)
  ├── On date change: Server Action fetchAnalytics(from, to)
  │   returns pre-aggregated data object
  └── Recharts components render from returned data

Analytics Queries:
──────────────────
Volume over time (30 days):
  SELECT DATE(created_at) as day, COUNT(*) as created,
         COUNT(*) FILTER (WHERE status='resolved') as resolved
  FROM tickets
  WHERE created_at BETWEEN $from AND $to
  GROUP BY day ORDER BY day

Avg response time:
  SELECT AVG(EXTRACT(EPOCH FROM (first_response_at - created_at))/60)
  FROM tickets
  WHERE first_response_at IS NOT NULL
    AND created_at BETWEEN $from AND $to

Avg resolution time:
  SELECT AVG(EXTRACT(EPOCH FROM (resolved_at - created_at))/3600)
  FROM tickets WHERE resolved_at IS NOT NULL ...

CSAT average:
  SELECT AVG(rating), COUNT(*) FROM csat_responses
  WHERE ticket_id IN (SELECT id FROM tickets WHERE created_at BETWEEN $from AND $to)

AI acceptance rate:
  SELECT
    COUNT(*) FILTER (WHERE accepted=true)::float / COUNT(*) as rate
  FROM ai_interactions
  WHERE interaction_type='suggestion'

Top categories:
  SELECT category, COUNT(*) as count
  FROM tickets
  GROUP BY category ORDER BY count DESC LIMIT 10

Per-agent leaderboard:
  SELECT u.name,
    COUNT(t.id) as resolved,
    AVG(c.rating) as avg_csat
  FROM users u
  LEFT JOIN tickets t ON t.assignee_id=u.id AND t.status='resolved'
  LEFT JOIN csat_responses c ON c.ticket_id=t.id
  WHERE u.role IN ('agent','admin')
  GROUP BY u.id, u.name
```

---

## 9. File Upload Architecture

```
Upload Flow (presigned URL pattern):
─────────────────────────────────────
Client side:
  1. User selects file in AttachmentUploader component
  2. Client calls Server Action: getUploadUrl(filename, contentType, size)

Server Action (actions/tickets.ts):
  3. Validate: size < 10MB, allowed mime types
  4. Generate S3 presigned PUT URL (15-min expiry)
     lib/s3.ts → s3Client.getSignedUrl('putObject', {...})
  5. Return { uploadUrl, storageKey } to client

Client side (after receiving URL):
  6. PUT file directly to S3 presigned URL (browser → S3, bypasses server)
  7. On success: call Server Action saveAttachment(messageId, storageKey, meta)

Server Action:
  8. db.attachment.create({ messageId, storageKey, filename, size, contentType })

Download / View:
  - Attachments served via presigned GET URLs (generated at read time)
  - Never store public S3 URLs — always presign on demand
  - lib/s3.ts → getDownloadUrl(storageKey, expiresIn=3600)

Storage Config:
  - Cloudflare R2 recommended (S3-compatible, no egress fees)
  - AWS S3 also works — same SDK (@aws-sdk/client-s3)
  - Bucket: private, no public access
  - Key pattern: ticketId/messageId/filename
```

---

## 10. Deployment Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                         VERCEL                               │
│                                                              │
│  Next.js App (App Router)                                    │
│  ├── Edge Middleware (Auth.js session check)                 │
│  ├── Serverless Functions (Server Actions, Route Handlers)  │
│  └── Static assets via CDN                                  │
│                                                              │
│  Environment variables:                                      │
│  ├── DATABASE_URL          (Postgres connection string)      │
│  ├── AUTH_SECRET           (Auth.js JWT secret)              │
│  ├── GROQ_API_KEY                                            │
│  ├── EMBEDDING_API_KEY     (if separate from Groq)           │
│  ├── S3_BUCKET / R2_BUCKET                                   │
│  ├── S3_ACCESS_KEY / S3_SECRET_KEY                           │
│  └── S3_ENDPOINT           (R2 endpoint if using Cloudflare) │
└──────────────────────────────────────────────────────────────┘
         │                              │
         ▼                              ▼
┌─────────────────────┐    ┌────────────────────────────┐
│  Managed PostgreSQL │    │  Cloudflare R2 (or AWS S3) │
│                     │    │                            │
│  Neon (recommended) │    │  Private bucket            │
│  ├── pgvector ext.  │    │  Presigned URLs            │
│  ├── Connection     │    │  No egress fees (R2)       │
│  │   pooling via    │    └────────────────────────────┘
│  │   Neon's proxy   │
│  └── Auto-scaling   │
└─────────────────────┘

Database Provider Recommendation:
  Neon — pgvector supported, free tier, Vercel integration,
  connection pooling built-in (critical for serverless).
  Prisma connection string: postgresql://...?pgbouncer=true&connection_limit=1

Branch Strategy:
  main → production (auto-deploy on push)
  feature/* → Vercel preview deployments (automatic)
  Each preview gets its own env vars via Vercel's environment overrides

No Docker, no Kubernetes, no separate background job runner.
Groq calls and embedding generation happen inline in Server Actions.
This is the correct tradeoff for portfolio scale.
```
