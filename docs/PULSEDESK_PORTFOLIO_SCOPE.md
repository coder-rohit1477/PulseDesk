# PulseDesk — Portfolio Scope Document

**Purpose of this document:** Re-scope the original PulseDesk PRD from a venture-backed enterprise SaaS plan into a single-developer portfolio project optimized for recruiter appeal, freelance client appeal, and realistic time-to-completion.

**Audience:** You (the builder). This is the filter that everything else — MVP definition, roadmap, architecture — gets built from.

---

## The ROI Framework

Every feature from the original PRD was scored against three questions:

1. **Recruiter signal** — Does this feature, when demoed or discussed in an interview, prove a skill that matters to hiring managers (full-stack architecture, AI integration, clean data modeling, polished UX)?
2. **Freelance signal** — Does a non-technical client, looking at this project as a sample of your work, understand its value in under 60 seconds?
3. **Implementation effort vs. visibility** — Is the dev time proportional to how much it shows up in a demo, screenshot, or conversation?

A feature is **HIGH ROI** only if it scores well on at least two of these and doesn't fail badly on the third.

---

## HIGH ROI — Build These

| Feature | Recruiter Signal | Freelance Signal | Effort | Verdict |
|---|---|---|---|---|
| Ticket CRUD + lifecycle (New→Open→Pending→Resolved→Closed) | Core data modeling, state machines | "It's a working help desk" — immediately legible | Low–Med | ✅ Build |
| Role-based access (Admin / Agent / Customer) | Proves you understand authz, not just authn | Clients instantly get "agents vs admins" | Low | ✅ Build |
| Rich text composer + canned responses | Shows you can integrate a real editor library | Visibly "professional" UI | Low | ✅ Build |
| AI reply suggestions (Groq) | **Your #1 AI story** — context assembly, prompting, streaming UI | The single most "wow" moment in a live demo | Med | ✅ Build |
| AI auto-categorization + confidence score | Demonstrates structured AI output, not just chat | Clients love "it organizes itself" | Med | ✅ Build |
| AI KB article recommendation via embeddings (pgvector) | **Your strongest technical AI story** — real vector search, not just an API call | Sounds advanced, demos beautifully (relevant articles appearing live) | Med | ✅ Build |
| AI thread summarization | Cheap to build, high visual payoff | "It reads the whole conversation for you" sells itself | Low | ✅ Build |
| Knowledge base (CRUD, 2-level categories, public portal, search) | CMS data modeling + public-facing UX | Directly reusable pitch: "I can build your docs site too" | Med | ✅ Build |
| Core analytics dashboard (volume, response/resolution time, CSAT, AI acceptance rate) | Recharts + real aggregation queries = data engineering signal | Dashboards are the #1 thing clients picture when they hear "SaaS" | Med | ✅ Build |
| Landing page (marketing site for PulseDesk itself) | Tests your design taste outside of "admin UI" | **This is often the first thing a recruiter or client actually looks at** | Med | ✅ Build |
| Command palette (⌘K search/nav) | Small but instantly signals "this dev cares about UX details" | Feels premium, costs little | Low | ✅ Build |
| Basic SLA timer (single countdown per priority) | Shows you can model time-based business logic | Visual urgency cue clients understand instantly | Low | ✅ Build |
| Simple sentiment badge on tickets | Cheap AI call, strong visual signal | "It tells you who's upset" is an easy story | Low | ✅ Build |

---

## LOW ROI — Cut These

| Feature | Why It Fails the Framework |
|---|---|
| SSO (Google/Microsoft/Okta) + MFA | High complexity, zero demo visibility, enterprise procurement feature — not an engineering showcase |
| 6-tier role hierarchy | Permission matrix complexity scales with roles; 3 well-implemented roles show RBAC competence just as well as 6 |
| Ticket merge / split / collision detection (WebSocket presence) | Genuinely hard engineering, but invisible in screenshots and rarely tested by a demo viewer — bad effort-to-visibility ratio |
| Generic automation rule builder (trigger/condition/action engine) | A mini-product on its own; high risk of becoming an unmaintainable JSON-DSL you can't finish |
| Business hours / holiday-aware SLA pausing | Notorious time sink (timezones, DST) for an invisible feature |
| Slack/Teams/widget/voice/video channels | Each is its own integration surface; email alone proves omnichannel ingestion competence |
| CRM sync, Zapier/Make, webhook marketplace | Building for other platforms' ecosystems before you have a product — no portfolio value |
| SOC 2 / audit logging / data residency / multi-region failover | Compliance and SRE deliverables for funded companies with security teams — pure vanity claims you can't substantiate |
| 99.9% uptime SLA, RTO/RPO targets | Unverifiable claims; inviting a "how did you test that?" question you can't answer well |
| AI auto-response (AI replies and closes tickets autonomously) | High liability feel in a demo (false positives look bad), and it's stacked on top of 3 other AI systems you'd need first |
| AI trend detection (hourly clustering job) | A standalone ML systems project; six AI features done shallowly beat two done well |
| AI article gap detection (weekly batch job) | Same issue — competes for dev time against your core AI features |
| Translation feature | Another paid API dependency + language-detection edge cases for low demo value |
| Custom fields engine | Admin-tooling complexity (mini form-builder) with no visual payoff |
| KB version diffing + review workflow + 100-version pagination | CMS-grade editorial workflow; draft/published is sufficient |
| KB SEO metadata + embeddable widget | Inert without real traffic; a second distributable artifact for marginal gain |
| Hybrid search (BM25 + embeddings + synonyms + typo correction) | Over-engineered; pgvector semantic search alone **is** your AI/search story |
| Custom report builder + scheduled exports + reporting API | A BI-tool-grade feature; 2+ weeks for something with low visual payoff in a 2-minute walkthrough |
| Drag-and-drop dashboard customization + TV wall mode | Fiddly grid-layout engineering for less polish than one well-designed fixed dashboard |
| Bulk import (10,000+ tickets) | Solves a migration problem that will never occur in your project's lifetime |
| GDPR deletion workflow with grace periods | Compliance theater — mention privacy-by-design in your README instead |
| Load-balanced / skill-based / hybrid assignment strategies | Round-robin + manual prove the concept; three more strategies add no visible differentiation |
| Followers/watchers | No standalone visual payoff |
| Browser push notifications | Service worker + permission UX overhead for marginal gain over in-app + email |

---

## The Core Insight

The original PRD is **18 sections and ~1,470 lines describing a Series-A startup's 12-month roadmap.** That is not a flaw in the PRD's quality — it's a genuinely good enterprise SaaS spec. It is the **wrong document for your situation.**

Your unfair advantage as a solo builder isn't breadth — it's **depth and polish on a tight, coherent feature set.** A recruiter scrolling through 40 portfolio projects in an afternoon is not impressed by a permission matrix with 6 roles. They're impressed by:

- An AI feature that visibly works in 10 seconds of clicking around
- A UI that doesn't look like a Bootstrap admin template
- A data model that's clean enough to explain in 2 minutes in an interview
- A landing page that looks like a real product, not a class assignment

Cut everything that doesn't serve those four things. Everything else is the next section.
