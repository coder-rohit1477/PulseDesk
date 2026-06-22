# PulseDesk — COMPONENT_MAP.md

---

## Component Conventions

- **RSC** = React Server Component (default, no `'use client'`)
- **CC** = Client Component (`'use client'` required)
- **Reusability:** High = used 3+ places, Med = 2 places, Low = single-use
- Props typed with TypeScript interfaces in `src/types/`

---

## Shared Components (`components/shared/`)

### `StatusBadge`
```
Purpose:    Color-coded ticket status indicator
Props:      { status: 'new' | 'open' | 'pending' | 'resolved' | 'closed' }
Output:     Shadcn Badge with semantic color (muted red/amber/green/blue/zinc)
Type:       RSC
Reuse:      High — TicketRow, TicketDetail, CustomerTicketDetail
```

### `PriorityBadge`
```
Purpose:    Priority indicator with icon
Props:      { priority: 'urgent' | 'high' | 'medium' | 'low' }
Output:     Badge with icon (🔴 urgent, 🟠 high, 🟡 medium, ⚪ low)
Type:       RSC
Reuse:      High — TicketRow, TicketProperties, CustomerTicketDetail
```

### `SentimentBadge`
```
Purpose:    Customer sentiment indicator derived from AI analysis
Props:      { score: number | null }
Output:     Badge: "😊 Positive" / "😐 Neutral" / "😠 Negative"
            Hidden if score is null
Type:       RSC
Reuse:      Med — TicketRow, TicketSidebar
```

### `AIBadge`
```
Purpose:    "✨ AI Suggested" marker shown on AI-drafted content
Props:      { label?: string }  // defaults to "AI Suggested"
Output:     Small badge with sparkle icon + accent color
Type:       RSC
Reuse:      Med — AIReplyPanel, MessageBubble (when ai_generated=true)
```

### `SLABadge`
```
Purpose:    Live SLA countdown timer that changes color as deadline approaches
Props:      { priority: string, createdAt: Date, firstResponseAt: Date | null }
Output:     Countdown HH:MM / "Breached" badge
            > 50% time: normal — 20-50%: amber — <20%: red
Type:       CC (uses setInterval for live countdown)
Reuse:      Med — TicketRow, TicketSidebar
Dependencies: hooks/useSLACountdown, lib/sla
```

### `MetricCard`
```
Purpose:    Analytics stat card: large number + label + optional trend
Props:      { label: string, value: string | number, trend?: number,
              trendLabel?: string, icon?: ReactNode }
Output:     Card with tabular-nums value, trend arrow + color
Type:       RSC
Reuse:      High — AnalyticsSummary, AgentDashboard, AdminDashboard
```

### `Avatar`
```
Purpose:    User/customer avatar with initials fallback
Props:      { src?: string, name: string, size?: 'sm' | 'md' | 'lg' }
Output:     img or initials-in-circle
Type:       RSC
Reuse:      High — MessageBubble, AgentLeaderboard, TopBar user menu
```

### `EmptyState`
```
Purpose:    Consistent empty list/table state
Props:      { icon: ReactNode, title: string, description?: string,
              action?: { label: string, href?: string, onClick?: () => void } }
Output:     Centered icon + text + optional CTA button
Type:       RSC (action button is a Client island if onClick needed)
Reuse:      High — TicketTable, ArticleList, KBSearchResults, MyQueue
```

### `LoadingSkeleton`
```
Purpose:    Shimmer loading placeholder
Props:      { variant: 'table' | 'card' | 'detail' | 'text', rows?: number }
Output:     Shadcn Skeleton shaped to match target content
Type:       RSC (static shimmer via CSS animation)
Reuse:      High — used in every Suspense boundary
```

### `PageHeader`
```
Purpose:    Consistent page title bar with breadcrumb + action slot
Props:      { title: string, breadcrumb?: { label: string, href: string }[],
              actions?: ReactNode }
Output:     Title + breadcrumb path + right-aligned action buttons
Type:       RSC
Reuse:      High — all workspace pages
```

### `CommandPalette`
```
Purpose:    ⌘K global search and navigation
Props:      None (reads session for current user)
Output:     Modal with search input, results grouped by type
            (Tickets, KB Articles, Pages)
Type:       CC (keyboard listener, modal state)
Dependencies: hooks/useCommandPalette, actions/kb.ts searchArticles
Reuse:      Low — rendered once in workspace layout
```

### `ConfirmDialog`
```
Purpose:    Generic "Are you sure?" modal for destructive actions
Props:      { open: boolean, onConfirm: () => void, onCancel: () => void,
              title: string, description: string, confirmLabel?: string }
Output:     Dialog with confirm/cancel buttons
Type:       CC
Reuse:      High — delete article, delete user, close ticket
```

### `RichTextEditor`
```
Purpose:    Tiptap-based rich text editor, shared between composer + KB editor
Props:      { content: string, onChange: (html: string, text: string) => void,
              placeholder?: string, minHeight?: number, extensions?: Extension[] }
Output:     Full Tiptap editor with toolbar (bold, italic, lists, links)
Type:       CC (Tiptap is client-only)
Reuse:      High — MessageComposer, InternalNoteComposer, ArticleEditor
```

---

## Layout Components (`components/layout/`)

### `Sidebar`
```
Purpose:    Left navigation for workspace (agent/admin)
Props:      { role: 'admin' | 'agent' }
Output:     Icon+label nav items, collapsible to icon-only
            Role-aware: hides /analytics, /settings for agents
Type:       CC (collapse state)
Reuse:      Low — workspace layout only
```

### `TopBar`
```
Purpose:    Top navigation bar for workspace
Props:      None (reads session)
Output:     Left: breadcrumb. Right: ⌘K trigger + notification bell + user menu
Type:       CC (user menu dropdown state)
Reuse:      Low — workspace layout only
```

### `PortalNav`
```
Purpose:    Customer portal header
Props:      None
Output:     Logo + "My Tickets" link + "New Ticket" CTA + user menu
Type:       CC (user menu)
Reuse:      Low — portal layout
```

### `MarketingNav`
```
Purpose:    Landing page navigation
Props:      None
Output:     Logo + feature/pricing/docs links + "Get Started" CTA
            Sticky with backdrop-blur on scroll
Type:       CC (scroll position for blur effect)
Reuse:      Low — marketing layout
```

---

## Ticket Components (`components/tickets/`)

### `TicketTable`
```
Purpose:    Main filterable ticket list (agent/admin workspace)
Props:      { tickets: TicketListItem[], totalCount: number }
Output:     Table with columns: #, Subject, Customer, Status, Priority,
            Assignee, SLA, Sentiment, Updated
Type:       CC (filter state via useTicketFilters)
Dependencies: TicketRow, TicketFilters, EmptyState, LoadingSkeleton
Reuse:      Low — /tickets page only
```

### `TicketRow`
```
Purpose:    Single row in TicketTable with Framer Motion layoutId
Props:      { ticket: TicketListItem }
Output:     Table row, clickable → /tickets/[id]
            Framer Motion layoutId for list→detail transition
Type:       CC (Framer Motion)
Reuse:      Low — used in TicketTable
```

### `TicketFilters`
```
Purpose:    Filter bar above ticket table
Props:      { onFilterChange: (filters: TicketFilters) => void }
Output:     Status multi-select, Priority select, Assignee select, Search input
Type:       CC (controlled filter state)
Reuse:      Low — TicketTable
```

### `TicketDetail`
```
Purpose:    Full ticket view — two-column layout container
Props:      { ticket: TicketWithRelations }
Output:     Left 65%: MessageThread + MessageComposer
            Right 35%: TicketSidebar
Type:       RSC (outer container — children can be CC)
Reuse:      Low — /tickets/[id]
```

### `MessageThread`
```
Purpose:    Chronological conversation display
Props:      { messages: MessageWithAuthor[], currentUserRole: string }
Output:     List of MessageBubbles, visually grouped by author
            Internal notes visually distinct (dashed border, different background)
Type:       RSC
Dependencies: MessageBubble, AttachmentList
Reuse:      Low — TicketDetail, CustomerTicketDetail
```

### `MessageBubble`
```
Purpose:    Individual message in the thread
Props:      { message: MessageWithAuthor, isCurrentUser: boolean }
Output:     Author avatar + name + timestamp + rich text body
            If ai_generated=true: AIBadge shown
            Internal notes: distinct background + "Internal Note" label
Type:       RSC
Reuse:      Low — MessageThread
```

### `MessageComposer`
```
Purpose:    Agent reply composer (rich text + canned responses + AI + attachments)
Props:      { ticketId: string, onSent: () => void }
Output:     RichTextEditor + toolbar (canned responses, KB insert, attachments)
            + Send button + "Switch to Internal Note" toggle
            + AIReplyPanel appears above when AI suggests
Type:       CC (form state, Tiptap, file uploads)
Dependencies: RichTextEditor, AttachmentUploader, KBLinkPicker,
              CannedResponseMenu, AIReplyPanel
Reuse:      Low — TicketDetail
```

### `TicketSidebar`
```
Purpose:    Right panel: ticket metadata + AI features
Props:      { ticket: TicketWithRelations }
Output:     Stacked sections:
            - Customer info card
            - TicketProperties (editable)
            - SLABadge
            - KBRecommendations
            - AIReplyPanel trigger
            - SummaryPanel
            - ActivityFeed
Type:       RSC (outer) + CC children where needed
Reuse:      Low — TicketDetail
```

### `ActivityFeed`
```
Purpose:    Lightweight timeline of ticket events (created, assigned,
            status_changed, resolved) — not an audit log, just a feed
Props:      { logs: ActivityLog[] }
Output:     Simple vertical timeline: "Agent X assigned this ticket — 2h ago"
Type:       RSC
Dependencies: actions/tickets.ts getActivityLog
Reuse:      Low — TicketSidebar
```

### `TicketProperties`
```
Purpose:    Inline-editable ticket metadata (status, priority, assignee, category, tags)
Props:      { ticket: Ticket, agents: User[] }
Output:     Each field: display value → click → dropdown/select edit
            Server Action called on change (optimistic update)
Type:       CC (edit state, optimistic updates)
Reuse:      Low — TicketSidebar
```

### `InternalNoteComposer`
```
Purpose:    Agent-only internal note (same as MessageComposer but note mode)
Props:      { ticketId: string, onSent: () => void }
Output:     Simplified composer, yellow/amber background accent
Type:       CC
Reuse:      Low — TicketDetail (toggled from MessageComposer)
```

### `AttachmentList`
```
Purpose:    Show file attachments below a message
Props:      { attachments: Attachment[] }
Output:     File icon + name + size + download link (presigned URL)
Type:       RSC
Reuse:      Low — MessageBubble
```

### `AttachmentUploader`
```
Purpose:    File upload UI using presigned URL flow
Props:      { messageId: string, onUploaded: (attachment: Attachment) => void }
Output:     File input + progress bar + preview list
Type:       CC (file state, upload progress)
Reuse:      Low — MessageComposer
```

### `CreateTicketForm`
```
Purpose:    Agent manual ticket creation form
Props:      { agents: User[], customers: Customer[] }
Output:     React Hook Form: subject, customer select, priority, body, assignee
Type:       CC (form)
Reuse:      Low — /tickets page (modal or separate page)
```

### `CustomerTicketForm`
```
Purpose:    Customer portal ticket submission
Props:      None (customer from session)
Output:     Subject + body + priority + submit
Type:       CC (form)
Reuse:      Low — /portal/new
```

### `CustomerTicketDetail`
```
Purpose:    Customer view of their ticket (read + reply, no internal notes)
Props:      { ticket: TicketWithPublicMessages }
Output:     Simplified thread + customer reply form + CSAT form if resolved
Type:       RSC + CC reply form
Reuse:      Low — /portal/tickets/[id]
```

---

## AI Components (`components/ai/`)

### `AIReplyPanel`
```
Purpose:    Streaming AI reply suggestion panel inside composer area
Props:      { ticketId: string, onAccept: (text: string) => void,
              onDiscard: () => void }
Output:     "✨ AI Suggested" header + streaming text + Accept/Edit/Discard buttons
            Confidence indicator (progress bar or label)
Type:       CC (streaming state via useAIStream hook)
Dependencies: hooks/useAIStream, AIBadge, AIStreamingText
Reuse:      Low — MessageComposer
```

### `AIStreamingText`
```
Purpose:    Renders streaming text chunks as they arrive
Props:      { stream: ReadableStream | null, isLoading: boolean }
Output:     Text that appears token-by-token with cursor animation
Type:       CC
Reuse:      Low — AIReplyPanel
```

### `AICategoryChip`
```
Purpose:    "AI suggests: Billing / High — Accept?" confirmation chip
Props:      { interactionId: string, category: string, priority: string,
              confidence: number, onAccept: () => void, onDismiss: () => void }
Output:     Chip with category + priority + confidence % + accept/dismiss buttons
            Only shown when confidence < 0.8
Type:       CC (dismiss state)
Reuse:      Low — TicketDetail (appears in TicketProperties on ticket open)
```

### `KBRecommendations`
```
Purpose:    Top 3 relevant KB articles in ticket sidebar
Props:      { articles: { id, title, slug }[] }
Output:     Article list with title + "Insert into reply" button per article
Type:       RSC (data passed from RSC parent)
Reuse:      Low — TicketSidebar
```

### `SummaryPanel`
```
Purpose:    Collapsible thread summary panel
Props:      { ticketId: string }
Output:     "Summarize Thread" button → loading → 2-3 sentence summary + sentiment
Type:       CC (trigger + loading + result state)
Reuse:      Low — TicketSidebar
```

---

## Knowledge Base Components (`components/kb/`)

### `ArticleEditor`
```
Purpose:    Full-featured KB article editor for admin/agent
Props:      { article?: KbArticle, categories: KbCategory[], onSave: () => void }
Output:     Title input + category select + RichTextEditor + Save/Publish buttons
Type:       CC (form + editor)
Dependencies: RichTextEditor, actions/kb.ts
Reuse:      Low — /kb-admin/new, /kb-admin/[id]/edit
```

### `ArticleCard`
```
Purpose:    Article preview card for public KB browse/search
Props:      { article: KbArticleSummary }
Output:     Title + category badge + excerpt + helpful count + view count
Type:       RSC
Reuse:      High — CategoryBrowser, KBSearchResults, KBHomePage
```

### `CategoryBrowser`
```
Purpose:    2-level category tree navigation for public KB
Props:      { categories: KbCategoryWithChildren[], currentSlug?: string }
Output:     Expandable category list with article counts
Type:       CC (expand/collapse state for subcategories)
Reuse:      Low — /kb page
```

### `ArticleDetail`
```
Purpose:    Full article view for public KB
Props:      { article: KbArticle }
Output:     Title + breadcrumb + body (rendered HTML) + HelpfulnessVote
            + related articles sidebar
Type:       RSC
Reuse:      Low — /kb/[category]/[slug]
```

### `HelpfulnessVote`
```
Purpose:    Helpful / Not Helpful voting buttons
Props:      { articleId: string, helpfulCount: number, notHelpfulCount: number }
Output:     Two buttons + current counts, disabled after vote
Type:       CC (voted state, optimistic update)
Reuse:      Low — ArticleDetail
```

### `KBSearch`
```
Purpose:    Search input for public KB
Props:      { initialQuery?: string }
Output:     Input that navigates to /kb/search?q=... on submit
Type:       CC (controlled input, router.push on submit)
Reuse:      Med — /kb header, /kb/search page
```

### `KBSearchResults`
```
Purpose:    Search results list for public KB
Props:      { results: KbArticleSummary[], query: string }
Output:     Results list with EmptyState if no results
Type:       RSC
Reuse:      Low — /kb/search
```

### `ArticleList`
```
Purpose:    Admin KB article management list
Props:      { articles: KbArticle[] }
Output:     Table with title, status, category, author, updated date
            + edit/publish/delete actions per row
Type:       RSC (table) + CC (delete confirm dialog)
Reuse:      Low — /kb-admin
```

### `KBLinkPicker`
```
Purpose:    Modal to search and insert KB article link into composer
Props:      { onSelect: (article: { title, url }) => void, onClose: () => void }
Output:     Search input → article results → click to insert link in editor
Type:       CC (modal + search state)
Reuse:      Low — MessageComposer
```

---

## Analytics Components (`components/analytics/`)

### `AnalyticsSummary`
```
Purpose:    Row of top-level KPI MetricCards
Props:      { data: AnalyticsData }
Output:     4 MetricCards: Total Tickets / Avg Response / Avg Resolution / CSAT
Type:       RSC
Reuse:      Low — /analytics
```

### `VolumeChart`
```
Purpose:    Line chart: tickets created vs resolved over time
Props:      { data: VolumeByDay[] }
Output:     Recharts LineChart with two lines, date x-axis
Type:       CC (Recharts is client-only)
Reuse:      Low — /analytics
```

### `CategoryChart`
```
Purpose:    Bar chart of top ticket categories
Props:      { data: CategoryCount[] }
Output:     Recharts BarChart, horizontal bars
Type:       CC
Reuse:      Low — /analytics
```

### `CSATChart`
```
Purpose:    CSAT average over time
Props:      { data: CSATByDay[], average: number }
Output:     Recharts LineChart (1-5 scale) + average line
Type:       CC
Reuse:      Low — /analytics
```

### `AIAcceptanceRate`
```
Purpose:    AI suggestion acceptance rate MetricCard + mini visualization
Props:      { rate: number, totalSuggestions: number }
Output:     Percentage + progress bar + "X of Y accepted" label
Type:       RSC
Reuse:      Low — /analytics
```

### `AgentLeaderboard`
```
Purpose:    Per-agent stats table
Props:      { agents: AgentStat[] }
Output:     Table: Agent name | Tickets Resolved | Avg CSAT
Type:       RSC
Reuse:      Low — /analytics
```

### `DateRangeFilter`
```
Purpose:    Date range picker that triggers analytics data refetch
Props:      { from: Date, to: Date, onChange: (from: Date, to: Date) => void }
Output:     Two date inputs with preset buttons (7d, 30d, 90d)
Type:       CC
Reuse:      Low — /analytics
```

---

## Dashboard Components (`components/dashboard/`)

### `AdminDashboard`
```
Purpose:    Admin home view — workspace-wide overview
Props:      { data: AdminDashboardData }
Output:     MetricCards row + mini VolumeChart + top categories + agent leaderboard
Type:       RSC (outer) + CC chart children
Reuse:      Low — /dashboard (role=admin)
```

### `AgentDashboard`
```
Purpose:    Agent home view — personal queue
Props:      { data: AgentDashboardData }
Output:     Today's stats row + MyQueue table
Type:       RSC
Reuse:      Low — /dashboard (role=agent)
```

### `MyQueue`
```
Purpose:    Agent's assigned open tickets, sorted by SLA urgency
Props:      { tickets: TicketListItem[] }
Output:     Compact ticket list with SLABadge prominently shown
Type:       RSC
Reuse:      Low — AgentDashboard
```

---

## Marketing Components (`components/marketing/`)

### `HeroSection`
```
Purpose:    Landing page hero
Props:      None
Output:     Headline + subhead + CTA + product screenshot in browser frame
Type:       CC (Framer Motion entrance animation)
Reuse:      Low
```

### `FeatureSection`
```
Purpose:    Alternating copy + visual feature showcase
Props:      { eyebrow: string, headline: string, body: string,
              visual: ReactNode, reverse?: boolean }
Output:     Split layout, copy left / visual right (or reversed)
            Framer Motion scroll-triggered entrance
Type:       CC (Framer Motion)
Reuse:      High — rendered 3 times on landing page
```

### `HowItWorks`
```
Purpose:    3-step horizontal process section
Props:      None
Output:     3 cards: Create → AI Assists → Resolve
Type:       RSC
Reuse:      Low
```

### `CTASection`
```
Purpose:    Full-width bottom CTA
Props:      None
Output:     Contrasting background + headline + "Get Started" button
Type:       RSC
Reuse:      Low
```

### `PricingSection`
```
Purpose:    Fictional pricing tiers (shows SaaS conventions)
Props:      None
Output:     3 pricing cards (Starter / Pro / Enterprise) with feature lists
Type:       RSC
Reuse:      Low
```

### `LogoBar`
```
Purpose:    Social proof strip — fictional "trusted by" logos
Props:      None
Output:     Horizontal strip of company name wordmarks (text-based, no real logos)
Type:       RSC
Reuse:      Low
```

### `Footer`
```
Purpose:    Site footer
Props:      None
Output:     Logo + 3-4 link columns + copyright
Type:       RSC
Reuse:      Low (shared between marketing and public KB layout)
```
