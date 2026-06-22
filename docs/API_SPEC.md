# PulseDesk — API_SPEC.md

---

## Design Principles

- **Server Actions first.** Every mutation that originates from a form or button click is a Server Action. No REST endpoint created "just in case."
- **Route Handlers only where needed.** Currently: Auth.js (`/api/auth/[...nextauth]`). Future: webhooks. Nothing else.
- **Validation at the boundary.** Every Server Action validates input with Zod before touching the database. Client-side Zod in forms is UX only — not security.
- **Authorization in every action.** `getServerSession()` is called at the top of every action. Never trust the client.
- **Consistent return shape.** All actions return `{ data, error }` so client components have a uniform pattern to handle.

---

## Standard Response Pattern

```typescript
// types/actions.ts
export type ActionResult<T> =
  | { data: T; error: null }
  | { data: null; error: string }

// Usage in every Server Action:
export async function exampleAction(input: unknown): Promise<ActionResult<SomeType>> {
  try {
    const session = await getServerSession()
    if (!session) return { data: null, error: 'Unauthorized' }

    const parsed = SomeSchema.safeParse(input)
    if (!parsed.success) return { data: null, error: parsed.error.message }

    // ... db operations ...
    return { data: result, error: null }
  } catch (err) {
    console.error('[exampleAction]', err)
    return { data: null, error: 'Something went wrong' }
  }
}
```

---

## Authorization Helper

```typescript
// lib/auth.ts (exported helper)
export async function requireSession(allowedRoles?: string[]) {
  const session = await getServerSession()
  if (!session?.user) throw new Error('UNAUTHORIZED')
  if (allowedRoles && !allowedRoles.includes(session.user.role)) {
    throw new Error('FORBIDDEN')
  }
  return session
}
```
All Server Actions call this at the top. Thrown errors are caught in the try/catch and returned as `{ data: null, error: 'Unauthorized' }`.

---

## Server Actions — `actions/auth.ts`

### `login(formData)`
```
Input:   { email: string, password: string }
Schema:  LoginSchema = z.object({ email: z.string().email(), password: z.string().min(8) })
Auth:    None (pre-auth action)
Process: signIn('credentials', { email, password }) via Auth.js
Output:  ActionResult<void> — redirect handled by Auth.js
```

### `signup(formData)`
```
Input:   { name, email, password }
Schema:  SignupSchema
Auth:    None
Process: Create user with bcrypt hashed password → signIn automatically
Output:  ActionResult<{ userId }>
```

### `logout()`
```
Input:   None
Auth:    Any authenticated user
Process: signOut() via Auth.js → redirect to /login
Output:  void (redirect)
```

---

## Server Actions — `actions/tickets.ts`

### `createTicket(input)`
```
Input:   { subject, body, priority?, customerId? }
         Agent form adds: assigneeId?, category?
         Portal form adds: from session customer
Schema:  CreateTicketSchema
Auth:    role IN ('admin', 'agent') for manual;
         role = 'customer' for portal
Process: 1. Validate + authorize
         2. ticket_number = nextval('ticket_number_seq')
         3. db.ticket.create()
         4. db.message.create() (opening message)
         5. logActivity(ticketId, actorId, actorType, 'created')
         6. [async, non-blocking] generateEmbedding(subject + body)
         7. [async, non-blocking] categorizeTicket(ticketId)
         8. revalidatePath('/tickets')
Output:  ActionResult<{ ticketId, ticketNumber }>
```

### `updateTicket(ticketId, input)`
```
Input:   { status?, priority?, assigneeId?, category?, tags? }
Schema:  UpdateTicketSchema (all fields optional)
Auth:    role IN ('admin', 'agent')
Process: 1. Fetch ticket
         2. db.ticket.update() with provided fields
         3. Set resolved_at / closed_at if status changes to resolved/closed
         4. logActivity(...) — 'status_changed' if status changed,
            'resolved' if status changed to resolved,
            'assigned' if assigneeId changed
         5. revalidatePath('/tickets/[id]')
Output:  ActionResult<Ticket>
```

### `sendReply(ticketId, input)`
```
Input:   { bodyHtml, bodyText, isInternalNote?, aiInteractionId? }
Schema:  SendReplySchema
Auth:    Agents: role IN ('admin', 'agent')
         Customers: role = 'customer' AND ticket.customer_id = session.customerId
Process: 1. Validate + authorize
         2. db.message.create()
         3. If agent and first_response_at IS NULL: update ticket
         4. If customer: update status pending → open
         5. If aiInteractionId provided: update ai_interactions.accepted = true
         6. [async] analyzeSentiment(bodyText) if author_type = 'customer'
         7. revalidatePath('/tickets/[id]')
Output:  ActionResult<Message>
```

### `autoAssign(ticketId)`
```
Input:   ticketId
Auth:    role IN ('admin', 'agent')
Process: SELECT agent with fewest open tickets
         → db.ticket.update({ assigneeId, status: 'open' })
         → logActivity(ticketId, assigneeId, 'system', 'assigned')
Output:  ActionResult<{ assigneeId, assigneeName }>
```

### `getUploadUrl(input)`
```
Input:   { filename, contentType, sizeBytes, ticketId, messageId }
Schema:  UploadUrlSchema (sizeBytes max 10_485_760 = 10MB,
         contentType in allowed list)
Auth:    role IN ('admin', 'agent', 'customer')
         + ticket membership check
Process: Generate presigned S3 PUT URL (15-min expiry)
         storage_key = `${ticketId}/${messageId}/${nanoid()}-${filename}`
Output:  ActionResult<{ uploadUrl: string, storageKey: string }>
```

### `saveAttachment(input)`
```
Input:   { messageId, storageKey, filename, contentType, sizeBytes }
Schema:  SaveAttachmentSchema
Auth:    Same as getUploadUrl
Process: db.attachment.create()
Output:  ActionResult<Attachment>
```

### `getActivityLog(ticketId)`
```
Input:   ticketId
Auth:    role IN ('admin', 'agent') or (role = 'customer' AND ticket.customer_id = session.customerId)
Process: db.activityLog.findMany({ where: { ticketId }, orderBy: { createdAt: 'asc' } })
Output:  ActionResult<ActivityLog[]>
Note:    Lightweight feed only — not an audit trail. Records exactly 4
         event types: created, assigned, status_changed, resolved.
```

---

## Server Actions — `actions/ai.ts`

### `generateReplySuggestion(ticketId)` — streaming
```
Input:   ticketId
Auth:    role IN ('admin', 'agent')
Process: 1. Fetch last 10 messages + ticket subject
         2. findSimilarArticles(ticketEmbedding, limit=3)
         3. Build prompt with context
         4. groq.chat.completions.create({ stream: true })
         5. db.ai_interaction.create({ type: 'suggestion', accepted: null })
         6. Return { stream: ReadableStream, interactionId: string }
Output:  { stream: ReadableStream, interactionId }
         (not ActionResult<> — streaming is different pattern)
Note:    Client reads stream via useAIStream hook, passes interactionId
         back when agent accepts/discards
```

### `recordAIFeedback(interactionId, accepted)`
```
Input:   { interactionId: string, accepted: boolean }
Auth:    role IN ('admin', 'agent')
Process: db.ai_interaction.update({ accepted })
Output:  ActionResult<void>
```

### `categorizeTicket(ticketId)` — internal, called from createTicket
```
Input:   ticketId (internal use, not exposed to client directly)
Auth:    Called server-side only
Process: Groq structured output:
         { category: string, priority: 'urgent'|'high'|'medium'|'low',
           confidence: number }
         confidence >= 0.8 → auto-apply to ticket
         confidence < 0.8  → store in ai_interactions, don't auto-apply
Output:  ActionResult<{ category, priority, confidence, autoApplied }>
```

### `acceptAISuggestion(ticketId, interactionId)`
```
Input:   { ticketId, interactionId }
Auth:    role IN ('admin', 'agent')
Process: Fetch interaction output (category + priority)
         → db.ticket.update({ category, priority })
         → db.ai_interaction.update({ accepted: true })
Output:  ActionResult<void>
```

### `summarizeThread(ticketId)`
```
Input:   ticketId
Auth:    role IN ('admin', 'agent')
Process: Fetch all non-internal messages
         Groq prompt → { summary: string, sentiment: string }
         db.ai_interaction.create({ type: 'summary' })
Output:  ActionResult<{ summary: string, sentiment: string }>
```

### `analyzeSentiment(ticketId, messageText)` — internal
```
Input:   ticketId, messageText (called from sendReply internally)
Auth:    Called server-side only
Process: Groq prompt → { sentiment: 'positive'|'neutral'|'negative',
                          score: number }
         db.ticket.update({ sentiment_score: score })
Output:  void (fire-and-forget, errors logged but not surfaced)
```

---

## Server Actions — `actions/kb.ts`

### `createArticle(input)`
```
Input:   { title, bodyHtml, bodyText, categoryId? }
Schema:  ArticleSchema
Auth:    role IN ('admin', 'agent')
Process: generateSlug(title) → db.kb_article.create({ status: 'draft' })
Output:  ActionResult<{ articleId }>
```

### `updateArticle(articleId, input)`
```
Input:   { title?, bodyHtml?, bodyText?, categoryId? }
Auth:    role IN ('admin', 'agent')
Process: db.kb_article.update()
         If article was published: regenerate embedding
Output:  ActionResult<KbArticle>
```

### `publishArticle(articleId)`
```
Input:   articleId
Auth:    role IN ('admin', 'agent')
Process: 1. db.kb_article.update({ status: 'published', published_at: now() })
         2. generateEmbedding(bodyText) → updateArticleEmbedding()
         3. revalidatePath('/kb')
Output:  ActionResult<void>
```

### `unpublishArticle(articleId)`
```
Input:   articleId
Auth:    role IN ('admin', 'agent')
Process: db.kb_article.update({ status: 'draft' })
Output:  ActionResult<void>
```

### `deleteArticle(articleId)`
```
Input:   articleId
Auth:    role = 'admin' only
Process: db.kb_article.delete() — ON DELETE CASCADE handles nothing (no dependents)
Output:  ActionResult<void>
```

### `voteOnArticle(articleId, isHelpful)`
```
Input:   { articleId: string, isHelpful: boolean }
Auth:    None (anonymous — checked via cookie to prevent double-vote)
Process: Check cookie `voted_${articleId}` → if exists, return already-voted error
         db.kb_article.update({ helpful_count++ | not_helpful_count++ })
         Set cookie `voted_${articleId}=1` (1 year expiry)
Output:  ActionResult<{ helpful_count, not_helpful_count }>
```

### `searchArticles(query)`
```
Input:   { query: string }
Auth:    None (public search)
Process: generateEmbedding(query) → findSimilarArticles(vector, limit=10)
Output:  ActionResult<KbArticle[]>
```

### `createCategory(input)`
```
Input:   { name, parentId? }
Auth:    role IN ('admin', 'agent')
Process: Validate: if parentId, check parent has no parent (depth limit = 2)
         generateSlug(name)
         db.kb_category.create()
Output:  ActionResult<KbCategory>
```

---

## Server Actions — `actions/analytics.ts`

### `fetchAnalytics(input)`
```
Input:   { from: Date, to: Date, agentId?: string }
Schema:  AnalyticsFilterSchema
Auth:    role = 'admin'
Process: Run aggregation queries (see ARCHITECTURE.md §8)
         Returns pre-shaped data object — charts receive it directly
Output:  ActionResult<AnalyticsData>
         where AnalyticsData = {
           volumeByDay: { day: string, created: number, resolved: number }[]
           avgResponseMinutes: number
           avgResolutionHours: number
           csatAverage: number
           csatTrend: { day: string, avg: number }[]
           aiAcceptanceRate: number
           topCategories: { category: string, count: number }[]
           agentStats: AgentStat[]
         }
```

### `fetchDashboardData()` — agent
```
Input:   None (uses session.userId)
Auth:    role IN ('admin', 'agent')
Process: My assigned tickets (open + pending, sorted by SLA urgency)
         Today: resolved count, avg response time
Output:  ActionResult<AgentDashboardData>
```

---

## Server Actions — `actions/settings.ts`

### `updateSettings(input)`
```
Input:   { settings: Partial<AppSettings> } (AI tone, etc.)
Auth:    role = 'admin'
Process: db.appSettings.update({ settings: merge(existing, input.settings) })
         (single settings row — no org scoping; one workspace, one config)
Output:  ActionResult<AppSettings>
```

### `inviteUser(input)`
```
Input:   { email, name, role: 'admin' | 'agent' }
Auth:    role = 'admin'
Process: Create user with status='invited', random temp password
         (Email sending deferred — show invite link in UI for portfolio scope)
Output:  ActionResult<{ userId, inviteToken }>
```

### `updateUser(userId, input)`
```
Input:   { name?, role?, status? }
Auth:    role = 'admin'
         Cannot demote/remove themselves
Process: db.user.update()
Output:  ActionResult<User>
```

### `deleteUser(userId)`
```
Input:   userId
Auth:    role = 'admin', cannot delete self
Process: db.user.delete() — tickets.assignee_id SET NULL via FK
Output:  ActionResult<void>
```

---

## Route Handlers — `app/api/`

### `GET|POST /api/auth/[...nextauth]`
```
Purpose: Auth.js required handler
Implementation: Standard Auth.js export
Auth:    N/A (Auth.js manages this)
```

No other Route Handlers exist in MVP. If a webhook receiver is needed later (e.g. inbound email), it would live at `/api/webhooks/[provider]/route.ts`.

---

## Error Handling Strategy

**Server Actions:**
- All wrapped in try/catch
- Caught errors logged with `console.error('[actionName]', err)`
- Never leak stack traces or db errors to client
- Return `{ data: null, error: 'Human-readable message' }`

**Client-side handling (uniform pattern):**
```typescript
const result = await createTicket(input)
if (result.error) {
  toast.error(result.error)
  return
}
// proceed with result.data
```

**Zod parse errors:**
- `safeParse` used (not `parse`) — never throws, returns error object
- Field-level errors passed back to React Hook Form via `setError()`

**AI errors (Groq):**
- Groq failures return graceful fallback (empty suggestion, badge hidden)
- Never block the ticket workflow on an AI call failure
- AI feature failure = show "AI unavailable" state in the panel

**DB errors:**
- Prisma `PrismaClientKnownRequestError` for constraint violations
- ticket_number now comes from `nextval('ticket_number_seq')` — no race
  condition, no retry logic needed (this replaces the old MAX+1 approach)

**Streaming errors (AI reply):**
- Stream wrapped in try/catch on the server
- If Groq stream fails mid-stream, send `{error: true}` sentinel chunk
- Client detects sentinel and shows error state in panel
