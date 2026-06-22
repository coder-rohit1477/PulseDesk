import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"
import { faker } from "@faker-js/faker"

const db = new PrismaClient()

const STATUSES = ["new", "open", "pending", "resolved", "closed"] as const
const PRIORITIES = ["urgent", "high", "medium", "low"] as const
const CHANNELS = ["portal", "email", "manual"] as const
const CATEGORIES = ["Billing", "Technical", "Account", "Feature Request", "Bug Report", "How-To", "Integration", "Security"]

const TICKET_SUBJECTS = [
  "Cannot reset my password - getting error 500",
  "Billing discrepancy on last invoice",
  "How do I export my data to CSV?",
  "Integration with Slack not working after update",
  "Feature request: dark mode for dashboard",
  "Account locked after multiple login attempts",
  "API rate limiting seems too aggressive",
  "SSL certificate warning on custom domain",
  "Need to upgrade plan but payment failing",
  "Widget not loading on our website",
  "Two-factor authentication setup issues",
  "Data sync delay between platforms",
  "Custom field validation not working",
  "Email notifications arriving late",
  "Mobile app crashing on Android 14",
  "Permission error when accessing reports",
  "Webhook delivery failures to our endpoint",
  "Need to transfer ownership of workspace",
  "Search returning irrelevant results",
  "Bulk import failing with timeout error",
]

async function main() {
  console.log("🌱 Seeding database...")

  // Clean existing data
  await db.activityLog.deleteMany()
  await db.aiInteraction.deleteMany()
  await db.csatResponse.deleteMany()
  await db.attachment.deleteMany()
  await db.message.deleteMany()
  await db.ticket.deleteMany()
  await db.kbArticle.deleteMany()
  await db.kbCategory.deleteMany()
  await db.customer.deleteMany()
  await db.user.deleteMany()

  const hash = await bcrypt.hash("password123", 10)

  // Create users
  const admin = await db.user.create({
    data: { email: "admin@pulsedesk.io", passwordHash: hash, name: "Alex Rivera", role: "admin" },
  })
  const agent1 = await db.user.create({
    data: { email: "sarah@pulsedesk.io", passwordHash: hash, name: "Sarah Chen", role: "agent" },
  })
  const agent2 = await db.user.create({
    data: { email: "marcus@pulsedesk.io", passwordHash: hash, name: "Marcus Johnson", role: "agent" },
  })
  console.log("✅ Users created")

  // Create customers
  const customers = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      db.customer.create({
        data: {
          email: faker.internet.email({ firstName: faker.person.firstName(), lastName: faker.person.lastName() }).toLowerCase(),
          name: faker.person.fullName(),
          passwordHash: hash,
        },
      })
    )
  )
  console.log("✅ Customers created")

  // Create tickets
  const agents = [admin, agent1, agent2]
  const tickets = []

  for (let i = 0; i < 20; i++) {
    const status = STATUSES[Math.floor(Math.random() * STATUSES.length)]
    const priority = PRIORITIES[Math.floor(Math.random() * PRIORITIES.length)]
    const customer = customers[Math.floor(Math.random() * customers.length)]
    const assignee = Math.random() > 0.2 ? agents[Math.floor(Math.random() * agents.length)] : null
    const createdAt = faker.date.recent({ days: 30 })

    const ticket = await db.ticket.create({
      data: {
        ticketNumber: 1000 + i,
        subject: TICKET_SUBJECTS[i],
        status,
        priority,
        channel: CHANNELS[Math.floor(Math.random() * CHANNELS.length)],
        customerId: customer.id,
        assigneeId: assignee?.id ?? null,
        category: CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)],
        tags: faker.helpers.arrayElements(["urgent", "vip", "follow-up", "escalated", "first-contact"], { min: 0, max: 2 }),
        firstResponseAt: status !== "new" ? new Date(createdAt.getTime() + Math.random() * 3600000) : null,
        resolvedAt: status === "resolved" || status === "closed" ? new Date(createdAt.getTime() + Math.random() * 86400000) : null,
        closedAt: status === "closed" ? new Date(createdAt.getTime() + Math.random() * 172800000) : null,
        createdAt,
      },
    })
    tickets.push(ticket)

    // Create messages (3-8 per ticket)
    const msgCount = 3 + Math.floor(Math.random() * 6)
    for (let j = 0; j < msgCount; j++) {
      const isCustomer = j % 2 === 0
      const isNote = !isCustomer && Math.random() > 0.8
      const msgBody = isCustomer
        ? faker.lorem.paragraph(2)
        : isNote
          ? `Internal note: ${faker.lorem.sentence()}`
          : faker.lorem.paragraph(3)

      await db.message.create({
        data: {
          ticketId: ticket.id,
          authorType: isCustomer ? "customer" : "agent",
          authorId: isCustomer ? customer.id : (assignee?.id ?? admin.id),
          bodyHtml: `<p>${msgBody}</p>`,
          bodyText: msgBody,
          isInternalNote: isNote,
          createdAt: new Date(createdAt.getTime() + j * 1800000),
        },
      })
    }

    // Activity logs
    await db.activityLog.create({
      data: { ticketId: ticket.id, actorId: customer.id, actorType: "customer", action: "created", createdAt },
    })
    if (assignee) {
      await db.activityLog.create({
        data: { ticketId: ticket.id, actorId: admin.id, actorType: "admin", action: "assigned", createdAt: new Date(createdAt.getTime() + 60000) },
      })
    }
    if (status === "resolved" || status === "closed") {
      await db.activityLog.create({
        data: { ticketId: ticket.id, actorId: assignee?.id ?? admin.id, actorType: "agent", action: "resolved", createdAt: new Date(createdAt.getTime() + 7200000) },
      })
    }
  }
  console.log("✅ Tickets + messages + activity logs created")

  // KB Categories
  const parentCategories = await Promise.all(
    [
      { name: "Getting Started", slug: "getting-started", sortOrder: 0 },
      { name: "Account & Billing", slug: "account-billing", sortOrder: 1 },
      { name: "Integrations", slug: "integrations", sortOrder: 2 },
      { name: "Troubleshooting", slug: "troubleshooting", sortOrder: 3 },
      { name: "API Reference", slug: "api-reference", sortOrder: 4 },
    ].map((c) => db.kbCategory.create({ data: c }))
  )

  const childCategories = await Promise.all(
    [
      { name: "Quick Start Guide", slug: "quick-start", sortOrder: 0, parentId: parentCategories[0].id },
      { name: "Workspace Setup", slug: "workspace-setup", sortOrder: 1, parentId: parentCategories[0].id },
      { name: "Plans & Pricing", slug: "plans-pricing", sortOrder: 0, parentId: parentCategories[1].id },
      { name: "Payment Methods", slug: "payment-methods", sortOrder: 1, parentId: parentCategories[1].id },
      { name: "Slack Integration", slug: "slack-integration", sortOrder: 0, parentId: parentCategories[2].id },
    ].map((c) => db.kbCategory.create({ data: c }))
  )
  console.log("✅ KB categories created")

  // KB Articles
  const allCategories = [...parentCategories, ...childCategories]
  const articleTitles = [
    "How to create your first ticket",
    "Setting up email forwarding",
    "Understanding SLA policies",
    "Configuring team assignments",
    "Using canned responses effectively",
    "Customizing your workspace",
    "Managing user roles and permissions",
    "Setting up Slack notifications",
    "API authentication guide",
    "Webhook configuration",
    "Troubleshooting login issues",
    "Exporting ticket data",
    "Billing cycle explained",
    "Upgrading your plan",
    "Two-factor authentication setup",
    "Custom domain configuration",
    "Email template customization",
    "Keyboard shortcuts reference",
    "Mobile app setup guide",
    "Data retention policies",
    "GDPR compliance features",
    "Bulk ticket operations",
    "Customer portal customization",
    "Automation rules guide",
    "Knowledge base best practices",
  ]

  for (let i = 0; i < articleTitles.length; i++) {
    const title = articleTitles[i]
    const cat = allCategories[Math.floor(Math.random() * allCategories.length)]
    const isPublished = Math.random() > 0.3
    const body = faker.lorem.paragraphs(4)

    await db.kbArticle.create({
      data: {
        title,
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
        categoryId: cat.id,
        authorId: admin.id,
        bodyHtml: `<h1>${title}</h1>${body.split("\n").map((p) => `<p>${p}</p>`).join("")}`,
        bodyText: body,
        status: isPublished ? "published" : "draft",
        publishedAt: isPublished ? faker.date.recent({ days: 60 }) : null,
        viewCount: isPublished ? Math.floor(Math.random() * 500) : 0,
        helpfulCount: isPublished ? Math.floor(Math.random() * 50) : 0,
        notHelpfulCount: isPublished ? Math.floor(Math.random() * 10) : 0,
      },
    })
  }
  console.log("✅ KB articles created")

  // CSAT Responses
  const resolvedTickets = tickets.filter((t) => t.status === "resolved" || t.status === "closed")
  for (let i = 0; i < Math.min(5, resolvedTickets.length); i++) {
    const ticket = resolvedTickets[i]
    await db.csatResponse.create({
      data: {
        ticketId: ticket.id,
        customerId: ticket.customerId,
        rating: faker.helpers.arrayElement([3, 4, 4, 5, 5]),
        comment: Math.random() > 0.5 ? faker.lorem.sentence() : null,
      },
    })
  }
  console.log("✅ CSAT responses created")

  console.log("\n🎉 Seed complete!")
  console.log("\n📋 Login credentials:")
  console.log("  Admin:    admin@pulsedesk.io / password123")
  console.log("  Agent 1:  sarah@pulsedesk.io / password123")
  console.log("  Agent 2:  marcus@pulsedesk.io / password123")
  console.log("  Customer: (check DB for email) / password123")
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
