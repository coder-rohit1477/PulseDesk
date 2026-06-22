# PulseDesk — DATABASE.md

---

## 1. ER Diagram

```
users (role: admin | agent)
    │
    ├──< tickets.assignee_id
    └──< kb_articles.author_id

customers
    │
    ├──< tickets.customer_id
    └──< csat_responses.customer_id

tickets
    │
    ├──< messages
    │       └──< attachments
    │
    ├──< csat_responses
    ├──< ai_interactions
    └──< activity_logs

kb_categories (parent_id self-ref for 2-level nesting)
    └──< kb_articles.category_id

kb_articles
```

**Note:** This is a single-organization application. There is no `organizations` table and no tenant-scoping column anywhere in the schema — all data belongs to one workspace.

---

## 2. Complete Table Definitions

### `users`
**Purpose:** Admin and Agent accounts. Customers are a separate table.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| email | text | NOT NULL, UNIQUE | |
| password_hash | text | NOT NULL | bcrypt |
| name | text | NOT NULL | |
| avatar_url | text | nullable | |
| role | text | NOT NULL, CHECK IN ('admin','agent') | |
| status | text | NOT NULL, default 'active', CHECK IN ('active','invited') | |
| created_at | timestamptz | NOT NULL, default now() | |
| updated_at | timestamptz | NOT NULL, default now() | |

```sql
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  name            TEXT NOT NULL,
  avatar_url      TEXT,
  role            TEXT NOT NULL CHECK (role IN ('admin', 'agent')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### `customers`
**Purpose:** End users who submit tickets. Separate identity space from `users`.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| email | text | NOT NULL, UNIQUE | |
| name | text | NOT NULL | |
| password_hash | text | NOT NULL | Portal login |
| created_at | timestamptz | NOT NULL | |
| updated_at | timestamptz | NOT NULL | |

```sql
CREATE TABLE customers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  password_hash   TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Design note:** Customers authenticate via the same Auth.js credentials provider but are resolved from this table, not `users`. Session role='customer'.

---

### `tickets`
**Purpose:** Core entity. Central to the entire application.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| ticket_number | integer | NOT NULL, UNIQUE | From `ticket_number_seq` sequence |
| subject | text | NOT NULL | |
| status | text | NOT NULL, default 'new' | new/open/pending/resolved/closed |
| priority | text | NOT NULL, default 'medium' | urgent/high/medium/low |
| channel | text | NOT NULL, default 'portal' | manual/portal/email |
| customer_id | uuid | NOT NULL, FK → customers | |
| assignee_id | uuid | nullable, FK → users | |
| category | text | nullable | AI-classified or manual |
| tags | text[] | NOT NULL, default '{}' | Postgres native array |
| sentiment_score | float | nullable | -1.0 to 1.0 |
| ai_confidence | float | nullable | Last AI categorization confidence |
| first_response_at | timestamptz | nullable | Set on first agent message |
| resolved_at | timestamptz | nullable | |
| closed_at | timestamptz | nullable | |
| embedding | vector(1536) | nullable | pgvector — ticket subject+body |
| created_at | timestamptz | NOT NULL | |
| updated_at | timestamptz | NOT NULL | |

```sql
CREATE TABLE tickets (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number      INTEGER NOT NULL UNIQUE,
  subject            TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'new'
                       CHECK (status IN ('new','open','pending','resolved','closed')),
  priority           TEXT NOT NULL DEFAULT 'medium'
                       CHECK (priority IN ('urgent','high','medium','low')),
  channel            TEXT NOT NULL DEFAULT 'portal'
                       CHECK (channel IN ('manual','portal','email')),
  customer_id        UUID NOT NULL REFERENCES customers(id),
  assignee_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  category           TEXT,
  tags               TEXT[] NOT NULL DEFAULT '{}',
  sentiment_score    FLOAT,
  ai_confidence      FLOAT,
  first_response_at  TIMESTAMPTZ,
  resolved_at        TIMESTAMPTZ,
  closed_at          TIMESTAMPTZ,
  embedding          VECTOR(1536),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**ticket_number implementation (revised):** Use a Postgres sequence instead of `MAX(ticket_number) + 1`. This removes the race condition entirely — no transaction, no retry logic needed.
```sql
CREATE SEQUENCE ticket_number_seq START 1000;

-- In Server Action, before INSERT:
ticket_number = nextval('ticket_number_seq')
```

---

### `messages`
**Purpose:** The conversation thread within a ticket. Includes internal notes.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| ticket_id | uuid | NOT NULL, FK → tickets | |
| author_type | text | NOT NULL | customer/agent/ai |
| author_id | uuid | NOT NULL | References users.id or customers.id (polymorphic) |
| body_html | text | NOT NULL | Tiptap HTML output |
| body_text | text | NOT NULL | Stripped plaintext (for AI context, search) |
| is_internal_note | boolean | NOT NULL, default false | Agent-only visibility |
| ai_generated | boolean | NOT NULL, default false | Was this drafted by AI? |
| created_at | timestamptz | NOT NULL | |
| updated_at | timestamptz | NOT NULL | |

```sql
CREATE TABLE messages (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id        UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_type      TEXT NOT NULL CHECK (author_type IN ('customer','agent','ai')),
  author_id        UUID NOT NULL,
  body_html        TEXT NOT NULL,
  body_text        TEXT NOT NULL,
  is_internal_note BOOLEAN NOT NULL DEFAULT FALSE,
  ai_generated     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Polymorphic author_id note:** author_type disambiguates whether author_id references `users` or `customers`. No FK constraint on author_id — enforce integrity in the application layer (Server Action). This is an accepted tradeoff for portfolio scale; at production scale you'd use a union type table or separate columns.

---

### `attachments`
**Purpose:** File metadata. Actual files live in S3/R2.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| message_id | uuid | NOT NULL, FK → messages | |
| filename | text | NOT NULL | Original filename |
| content_type | text | NOT NULL | MIME type |
| size_bytes | integer | NOT NULL | |
| storage_key | text | NOT NULL | S3 object key |
| created_at | timestamptz | NOT NULL | |

```sql
CREATE TABLE attachments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id   UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  filename     TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes   INTEGER NOT NULL,
  storage_key  TEXT NOT NULL UNIQUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### `kb_categories`
**Purpose:** Two-level category tree for the knowledge base.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| parent_id | uuid | nullable, FK → kb_categories | null = top-level |
| name | text | NOT NULL | |
| slug | text | NOT NULL, UNIQUE | |
| sort_order | integer | NOT NULL, default 0 | |

```sql
CREATE TABLE kb_categories (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id       UUID REFERENCES kb_categories(id) ON DELETE SET NULL,
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  sort_order      INTEGER NOT NULL DEFAULT 0
);
```

**Max depth enforcement:** Application-layer check in Server Action — if parent_id already has a parent, reject the create. No recursive query needed.

---

### `kb_articles`
**Purpose:** Knowledge base content with vector embeddings for semantic search.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| category_id | uuid | nullable, FK → kb_categories | |
| author_id | uuid | NOT NULL, FK → users | |
| title | text | NOT NULL | |
| slug | text | NOT NULL, UNIQUE | |
| body_html | text | NOT NULL | |
| body_text | text | NOT NULL | Stripped, for embedding |
| status | text | NOT NULL, default 'draft' | draft/published |
| embedding | vector(1536) | nullable | Generated on publish |
| view_count | integer | NOT NULL, default 0 | |
| helpful_count | integer | NOT NULL, default 0 | |
| not_helpful_count | integer | NOT NULL, default 0 | |
| published_at | timestamptz | nullable | |
| created_at | timestamptz | NOT NULL | |
| updated_at | timestamptz | NOT NULL | |

```sql
CREATE TABLE kb_articles (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id        UUID REFERENCES kb_categories(id) ON DELETE SET NULL,
  author_id          UUID NOT NULL REFERENCES users(id),
  title              TEXT NOT NULL,
  slug               TEXT NOT NULL UNIQUE,
  body_html          TEXT NOT NULL,
  body_text          TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft','published')),
  embedding          VECTOR(1536),
  view_count         INTEGER NOT NULL DEFAULT 0,
  helpful_count      INTEGER NOT NULL DEFAULT 0,
  not_helpful_count  INTEGER NOT NULL DEFAULT 0,
  published_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Embedding dimension:** Fixed at `vector(1536)` for the life of this project (single embedding model, no provider-switching planned). Not made configurable — there's no realistic scenario here that would need it, and a config layer around it would be pure overhead for a portfolio app.

---

### `csat_responses`
**Purpose:** Customer satisfaction ratings collected after ticket resolution.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| ticket_id | uuid | NOT NULL, FK → tickets, UNIQUE | One per ticket |
| customer_id | uuid | NOT NULL, FK → customers | |
| rating | integer | NOT NULL, CHECK 1-5 | |
| comment | text | nullable | |
| created_at | timestamptz | NOT NULL | |

```sql
CREATE TABLE csat_responses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id   UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id),
  rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ticket_id)
);
```

**CSAT collection:** For MVP, agent manually marks resolved → CSAT link included in resolved-state UI for customer to click. No email sending required. Customer navigates to /portal/tickets/[id] and sees the CSAT form if status=resolved and no response yet.

---

### `ai_interactions`
**Purpose:** Log of all AI calls. Powers the AI acceptance rate metric.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| ticket_id | uuid | NOT NULL, FK → tickets | |
| interaction_type | text | NOT NULL | suggestion/categorization/summary/sentiment |
| input_context | jsonb | NOT NULL | What was sent to AI (for debugging) |
| output | jsonb | NOT NULL | What AI returned |
| confidence_score | float | nullable | Where applicable |
| accepted | boolean | nullable | null=pending, true=accepted, false=rejected |
| created_at | timestamptz | NOT NULL | |

```sql
CREATE TABLE ai_interactions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id        UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  interaction_type TEXT NOT NULL
                     CHECK (interaction_type IN ('suggestion','categorization','summary','sentiment')),
  input_context    JSONB NOT NULL DEFAULT '{}',
  output           JSONB NOT NULL DEFAULT '{}',
  confidence_score FLOAT,
  accepted         BOOLEAN,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### `activity_logs` (new)
**Purpose:** Lightweight, per-ticket activity feed. NOT an audit/compliance system — just four event types, for UI display only.

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| id | uuid | PK | |
| ticket_id | uuid | NOT NULL, FK → tickets | |
| actor_id | uuid | nullable | Null for system-generated events (e.g. AI auto-assign) |
| actor_type | text | NOT NULL, CHECK IN ('agent','admin','customer','system') | |
| action | text | NOT NULL, CHECK IN ('created','assigned','status_changed','resolved') | |
| created_at | timestamptz | NOT NULL, default now() | |

```sql
CREATE TABLE activity_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id  UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  actor_id   UUID,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('agent','admin','customer','system')),
  action     TEXT NOT NULL CHECK (action IN ('created','assigned','status_changed','resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Write pattern:** Inserted inline (not async/fire-and-forget — ordering matters for a feed) from `createTicket`, `autoAssign`, and `updateTicket` (on status or assignee change), via a single `lib/activity.ts → logActivity(ticketId, actorId, actorType, action)` helper. No history/versioning, no diff tracking — just "what happened, when."

---

## 3. Index Strategy

```sql
-- users
-- (email already has UNIQUE index)

-- customers
-- (email already has UNIQUE index)

-- tickets (most query-intensive table)
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_assignee ON tickets(assignee_id);
CREATE INDEX idx_tickets_customer ON tickets(customer_id);
CREATE INDEX idx_tickets_created ON tickets(created_at DESC);
CREATE INDEX idx_tickets_tags ON tickets USING GIN(tags);
-- pgvector index (for embedding similarity on tickets):
CREATE INDEX idx_tickets_embedding ON tickets
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);

-- messages
CREATE INDEX idx_messages_ticket ON messages(ticket_id, created_at ASC);
-- Partial index for customer-visible messages:
CREATE INDEX idx_messages_ticket_public ON messages(ticket_id)
  WHERE is_internal_note = FALSE;

-- attachments
CREATE INDEX idx_attachments_message ON attachments(message_id);

-- kb_articles
CREATE INDEX idx_kb_articles_status ON kb_articles(status);
CREATE INDEX idx_kb_articles_category ON kb_articles(category_id);
-- pgvector index (primary use: semantic search):
CREATE INDEX idx_kb_articles_embedding ON kb_articles
  USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- kb_categories
CREATE INDEX idx_kb_categories_parent ON kb_categories(parent_id);

-- csat_responses
CREATE INDEX idx_csat_ticket ON csat_responses(ticket_id);

-- ai_interactions
CREATE INDEX idx_ai_ticket ON ai_interactions(ticket_id);
CREATE INDEX idx_ai_type ON ai_interactions(interaction_type, accepted);
-- For acceptance rate query:
CREATE INDEX idx_ai_type_accepted ON ai_interactions(interaction_type)
  WHERE accepted IS NOT NULL;

-- activity_logs
CREATE INDEX idx_activity_ticket ON activity_logs(ticket_id, created_at ASC);
```

**ivfflat lists tuning:** `lists = sqrt(row_count)` is the standard heuristic. Use 50 for tickets (lower volume), 100 for kb_articles (higher query frequency). Rebuild index after bulk inserts with `REINDEX`.

---

## 4. Query Optimization Notes

**Ticket list (the most common query):**
```sql
SELECT t.*, u.name as assignee_name, c.name as customer_name
FROM tickets t
LEFT JOIN users u ON u.id = t.assignee_id
LEFT JOIN customers c ON c.id = t.customer_id
WHERE t.status = ANY($statuses)      -- use ANY() not IN() for arrays
ORDER BY t.created_at DESC
LIMIT 50 OFFSET $offset;
```
Avoid N+1: always join users and customers in the list query, never fetch them separately per ticket.

**Message thread:**
```sql
SELECT m.*, 
  CASE m.author_type 
    WHEN 'agent' THEN u.name 
    WHEN 'customer' THEN c.name 
  END as author_name
FROM messages m
LEFT JOIN users u ON u.id = m.author_id AND m.author_type = 'agent'
LEFT JOIN customers c ON c.id = m.author_id AND m.author_type = 'customer'
WHERE m.ticket_id = $ticketId
ORDER BY m.created_at ASC;
```

**pgvector similarity:**
```sql
SELECT id, title, slug
FROM kb_articles
WHERE status = 'published'
ORDER BY embedding <=> $vec
LIMIT 3;
```

**Ticket activity feed:**
```sql
SELECT * FROM activity_logs
WHERE ticket_id = $ticketId
ORDER BY created_at ASC;
```

---

## 5. Prisma Schema

```prisma
// prisma/schema.prisma

generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [pgvector(map: "vector")]
}

model User {
  id             String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  email          String   @unique
  passwordHash   String   @map("password_hash")
  name           String
  avatarUrl      String?  @map("avatar_url")
  role           String   // "admin" | "agent"
  status         String   @default("active") // "active" | "invited"
  createdAt      DateTime @default(now()) @map("created_at")
  updatedAt      DateTime @updatedAt @map("updated_at")

  assignedTickets Ticket[]  @relation("AssignedTickets")
  authoredArticles KbArticle[]

  @@map("users")
}

model Customer {
  id             String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  email          String   @unique
  name           String
  passwordHash   String   @map("password_hash")
  createdAt      DateTime @default(now()) @map("created_at")
  updatedAt      DateTime @updatedAt @map("updated_at")

  tickets        Ticket[]
  csatResponses  CsatResponse[]

  @@map("customers")
}

model Ticket {
  id              String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  ticketNumber    Int      @unique @map("ticket_number")
  subject         String
  status          String   @default("new")
  priority        String   @default("medium")
  channel         String   @default("portal")
  customerId      String   @map("customer_id") @db.Uuid
  assigneeId      String?  @map("assignee_id") @db.Uuid
  category        String?
  tags            String[] @default([])
  sentimentScore  Float?   @map("sentiment_score")
  aiConfidence    Float?   @map("ai_confidence")
  firstResponseAt DateTime? @map("first_response_at")
  resolvedAt      DateTime? @map("resolved_at")
  closedAt        DateTime? @map("closed_at")
  // embedding: use Prisma Unsupported for pgvector
  embedding       Unsupported("vector(1536)")?
  createdAt       DateTime @default(now()) @map("created_at")
  updatedAt       DateTime @updatedAt @map("updated_at")

  customer      Customer     @relation(fields: [customerId], references: [id])
  assignee      User?        @relation("AssignedTickets", fields: [assigneeId], references: [id], onDelete: SetNull)
  messages      Message[]
  csatResponse  CsatResponse?
  aiInteractions AiInteraction[]
  activityLogs  ActivityLog[]

  @@index([status])
  @@index([assigneeId])
  @@map("tickets")
}

model Message {
  id             String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  ticketId       String   @map("ticket_id") @db.Uuid
  authorType     String   @map("author_type")
  authorId       String   @map("author_id") @db.Uuid
  bodyHtml       String   @map("body_html")
  bodyText       String   @map("body_text")
  isInternalNote Boolean  @default(false) @map("is_internal_note")
  aiGenerated    Boolean  @default(false) @map("ai_generated")
  createdAt      DateTime @default(now()) @map("created_at")
  updatedAt      DateTime @updatedAt @map("updated_at")

  ticket      Ticket       @relation(fields: [ticketId], references: [id], onDelete: Cascade)
  attachments Attachment[]

  @@index([ticketId])
  @@map("messages")
}

model Attachment {
  id          String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  messageId   String   @map("message_id") @db.Uuid
  filename    String
  contentType String   @map("content_type")
  sizeBytes   Int      @map("size_bytes")
  storageKey  String   @unique @map("storage_key")
  createdAt   DateTime @default(now()) @map("created_at")

  message Message @relation(fields: [messageId], references: [id], onDelete: Cascade)

  @@index([messageId])
  @@map("attachments")
}

model KbCategory {
  id             String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  parentId       String?  @map("parent_id") @db.Uuid
  name           String
  slug           String   @unique
  sortOrder      Int      @default(0) @map("sort_order")

  parent       KbCategory?  @relation("CategoryTree", fields: [parentId], references: [id], onDelete: SetNull)
  children     KbCategory[] @relation("CategoryTree")
  articles     KbArticle[]

  @@map("kb_categories")
}

model KbArticle {
  id               String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  categoryId       String?  @map("category_id") @db.Uuid
  authorId         String   @map("author_id") @db.Uuid
  title            String
  slug             String   @unique
  bodyHtml         String   @map("body_html")
  bodyText         String   @map("body_text")
  status           String   @default("draft")
  embedding        Unsupported("vector(1536)")?
  viewCount        Int      @default(0) @map("view_count")
  helpfulCount     Int      @default(0) @map("helpful_count")
  notHelpfulCount  Int      @default(0) @map("not_helpful_count")
  publishedAt      DateTime? @map("published_at")
  createdAt        DateTime @default(now()) @map("created_at")
  updatedAt        DateTime @updatedAt @map("updated_at")

  category     KbCategory?  @relation(fields: [categoryId], references: [id], onDelete: SetNull)
  author       User         @relation(fields: [authorId], references: [id])

  @@index([status])
  @@map("kb_articles")
}

model CsatResponse {
  id         String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  ticketId   String   @unique @map("ticket_id") @db.Uuid
  customerId String   @map("customer_id") @db.Uuid
  rating     Int
  comment    String?
  createdAt  DateTime @default(now()) @map("created_at")

  ticket   Ticket   @relation(fields: [ticketId], references: [id], onDelete: Cascade)
  customer Customer @relation(fields: [customerId], references: [id])

  @@map("csat_responses")
}

model AiInteraction {
  id              String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  ticketId        String   @map("ticket_id") @db.Uuid
  interactionType String   @map("interaction_type")
  inputContext    Json     @default("{}") @map("input_context")
  output          Json     @default("{}")
  confidenceScore Float?   @map("confidence_score")
  accepted        Boolean?
  createdAt       DateTime @default(now()) @map("created_at")

  ticket Ticket @relation(fields: [ticketId], references: [id], onDelete: Cascade)

  @@index([ticketId])
  @@index([interactionType])
  @@map("ai_interactions")
}

model ActivityLog {
  id        String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  ticketId  String   @map("ticket_id") @db.Uuid
  actorId   String?  @map("actor_id") @db.Uuid
  actorType String   @map("actor_type") // "agent" | "admin" | "customer" | "system"
  action    String   // "created" | "assigned" | "status_changed" | "resolved"
  createdAt DateTime @default(now()) @map("created_at")

  ticket Ticket @relation(fields: [ticketId], references: [id], onDelete: Cascade)

  @@index([ticketId])
  @@map("activity_logs")
}
```

---

## 6. pgvector Implementation Notes

**Enable extension:**
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```
On Neon/Supabase this is enabled via their dashboard or included by default.

**Prisma limitation:** Prisma does not natively support `vector` type. Use `Unsupported("vector(1536)")`. For queries involving the `<=>` operator, use `db.$queryRaw` or `db.$executeRaw`.

**Embedding insertion via Prisma:**
```typescript
// lib/embeddings.ts
import { db } from '@/lib/db'

export async function updateArticleEmbedding(articleId: string, embedding: number[]) {
  const vectorLiteral = `[${embedding.join(',')}]`
  await db.$executeRaw`
    UPDATE kb_articles
    SET embedding = ${vectorLiteral}::vector
    WHERE id = ${articleId}
  `
}
```

**Similarity query:**
```typescript
export async function findSimilarArticles(
  queryEmbedding: number[],
  limit = 3
) {
  const vectorLiteral = `[${queryEmbedding.join(',')}]`
  const results = await db.$queryRaw<Array<{id: string; title: string; slug: string}>>`
    SELECT id, title, slug
    FROM kb_articles
    WHERE status = 'published'
      AND embedding IS NOT NULL
    ORDER BY embedding <=> ${vectorLiteral}::vector
    LIMIT ${limit}
  `
  return results
}
```
