import { sql } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  boolean,
  date,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Schema locked at Phase 1 per docs/crm-plan.md — Phase 2 uses clients +
// interactions, Phase 3 invoices, Phase 4 adds prospect fields to clients.

export const clients = pgTable("clients", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  company: text("company"),
  email: text("email"),
  phone: text("phone"),
  source: text("source").notNull().default("direct"), // direct | referral | clientscout | scout | ...
  status: text("status").notNull().default("lead"), // lead | proposal | active | delivered | archived
  service: text("service"), // from the nine-category catalogue
  projectSummary: text("project_summary"),
  valueUsd: numeric("value_usd", { precision: 12, scale: 2 }),
  nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const interactions = pgTable("interactions", {
  id: serial("id").primaryKey(),
  clientId: integer("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  type: text("type").notNull().default("note"), // call | email | meeting | note
  summary: text("summary").notNull(),
  happenedAt: timestamp("happened_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  clientId: integer("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "restrict" }),
  number: text("number").notNull().unique(), // AV-2026-001
  status: text("status").notNull().default("draft"), // draft | sent | paid | overdue(auto)
  currency: text("currency").notNull().default("USD"),
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
  tax: numeric("tax", { precision: 12, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
  paymentInstructions: text("payment_instructions"),
  shareToken: text("share_token").notNull().unique(), // unguessable client view link
  issuedAt: timestamp("issued_at", { withTimezone: true }),
  dueAt: timestamp("due_at", { withTimezone: true }),
  payUrl: text("pay_url"), // checkout link from any payment provider
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoiceItems = pgTable("invoice_items", {
  id: serial("id").primaryKey(),
  invoiceId: integer("invoice_id")
    .notNull()
    .references(() => invoices.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  description: text("description").notNull(),
  qty: numeric("qty", { precision: 10, scale: 2 }).notNull().default("1"),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull().default("0"),
});

/** First-party pageview log. No cookies, no IPs: path, referrer, device class. */
export const pageviews = pgTable("pageviews", {
  id: serial("id").primaryKey(),
  path: text("path").notNull(),
  referrer: text("referrer").notNull().default(""),
  device: text("device").notNull().default("desktop"),
  // Coarse location from the edge (Vercel geo headers): country code, region,
  // city. Derived from connection routing, never stored with an IP.
  country: text("country").notNull().default(""),
  region: text("region").notNull().default(""),
  city: text("city").notNull().default(""),
  isBot: boolean("is_bot").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Autonomy layer (Phase 5): social autopilot + agent runs.
// Agents write drafts here; only approval moves a post to the scheduler.

export const socialAccounts = pgTable("social_accounts", {
  id: serial("id").primaryKey(),
  platform: text("platform").notNull().unique(), // facebook | instagram | x | linkedin
  handle: text("handle"),
  status: text("status").notNull().default("disconnected"), // disconnected | connected | expired
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  meta: text("meta"), // JSON: platform-specific ids (pageId, igUserId, authorUrn...)
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const posts = pgTable("posts", {
  id: serial("id").primaryKey(),
  platform: text("platform").notNull(), // facebook | instagram | x | linkedin
  content: text("content").notNull(),
  mediaRef: text("media_ref"), // /img/... asset attached at post time
  link: text("link"),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("draft"), // draft | approved | rejected | buffered | posted | failed
  hookVariants: text("hook_variants"), // JSON array: alternative full post versions (different hooks)
  postedUrl: text("posted_url"),
  error: text("error"),
  createdBy: text("created_by").notNull().default("scribe"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const postMetrics = pgTable("post_metrics", {
  id: serial("id").primaryKey(),
  postId: integer("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull().defaultNow(),
  impressions: integer("impressions").notNull().default(0),
  likes: integer("likes").notNull().default(0),
  comments: integer("comments").notNull().default(0),
  shares: integer("shares").notNull().default(0),
});

export const agentRuns = pgTable("agent_runs", {
  id: serial("id").primaryKey(),
  agent: text("agent").notNull(), // scribe | scout | analyst | bookkeeper | concierge
  summary: text("summary").notNull(),
  status: text("status").notNull().default("ok"), // ok | error | skipped
  meta: text("meta"), // JSON string payload for auditing
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const mediaAssets = pgTable("media_assets", {
  id: text("id").primaryKey(), // unguessable token, served at /api/media/<id>
  mime: text("mime").notNull().default("image/png"),
  data: text("data").notNull(), // base64 bytes; served publicly for Buffer/API fetches
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------------------
// Sales pipeline: one client can hold many deals and many contacts. Rolled out
// to an existing database by drizzle/0001_deals.sql (additive, re-runnable).

export const contacts = pgTable("contacts", {
  id: serial("id").primaryKey(),
  clientId: integer("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role"),
  email: text("email"),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const deals = pgTable(
  "deals",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    service: text("service"),
    stage: text("stage").notNull().default("new"), // see lib/studio/deals.ts
    value: numeric("value", { precision: 12, scale: 2 }),
    currency: text("currency").notNull().default("USD"),
    source: text("source").notNull().default("direct"),
    notes: text("notes"),
    nextStep: text("next_step"),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
    lostReason: text("lost_reason"),
    stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("deals_client_id_idx").on(t.clientId), index("deals_stage_idx").on(t.stage)],
);

// ---------------------------------------------------------------------------
// Studio accounts. Rolled out by drizzle/0002_team.sql.

export const teamMembers = pgTable("team_members", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(), // always stored lowercase
  role: text("role").notNull().default("member"), // admin | member
  passwordHash: text("password_hash"), // null until the invite is accepted
  active: boolean("active").notNull().default(true),
  sessionVersion: integer("session_version").notNull().default(1), // +1 signs out everywhere
  inviteHash: text("invite_hash"), // sha256 of the one-time link's token
  inviteExpiresAt: timestamp("invite_expires_at", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

// ---------------------------------------------------------------------------
// Proposals, contracts and bookings. Rolled out by drizzle/0003_sales_tools.sql.

export const proposals = pgTable(
  "proposals",
  {
    id: serial("id").primaryKey(),
    dealId: integer("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    intro: text("intro"),
    terms: text("terms"),
    items: jsonb("items").$type<ProposalItem[]>().notNull().default([]),
    currency: text("currency").notNull().default("USD"),
    depositPct: integer("deposit_pct").notNull().default(50),
    status: text("status").notNull().default("draft"), // draft | sent | accepted | declined
    shareToken: text("share_token").notNull().unique(),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: text("decided_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("proposals_deal_id_idx").on(t.dealId)],
);

export type ProposalItem = { title: string; detail: string; price: number };

export const contracts = pgTable(
  "contracts",
  {
    id: serial("id").primaryKey(),
    // Restrict: a signed agreement must outlive tidying up of deals.
    dealId: integer("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "restrict" }),
    proposalId: integer("proposal_id").references(() => proposals.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    currency: text("currency").notNull().default("USD"),
    total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
    depositPct: integer("deposit_pct").notNull().default(50),
    status: text("status").notNull().default("draft"), // draft | sent | signed
    shareToken: text("share_token").notNull().unique(),
    sentBy: text("sent_by"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    signedName: text("signed_name"),
    signedEmail: text("signed_email"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    signedIp: text("signed_ip"),
    signedAgent: text("signed_agent"),
    signedHash: text("signed_hash"), // sha256 of title + body exactly as signed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("contracts_deal_id_idx").on(t.dealId)],
);

/** One row (id 1): when calls can be booked. No row means booking is closed. */
export const bookingHours = pgTable("booking_hours", {
  id: integer("id").primaryKey(),
  open: boolean("open").notNull().default(false),
  timezone: text("timezone").notNull(),
  days: integer("days").array().notNull(), // 0 Sunday to 6 Saturday
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
  lengthMinutes: integer("length_minutes").notNull(),
  noticeHours: integer("notice_hours").notNull(),
});

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id").references(() => clients.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    topic: text("topic"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    timezone: text("timezone").notNull(), // the visitor's
    status: text("status").notNull().default("booked"), // booked | done | missed | cancelled
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // Two people can never hold the same time, even if they press at once.
  (t) => [uniqueIndex("bookings_slot_idx").on(t.startsAt).where(sql`${t.status} <> 'cancelled'`)],
);

// ---------------------------------------------------------------------------
// Delivery, money and communication. Rolled out by drizzle/0004_agency.sql.

export const projects = pgTable(
  "projects",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    dealId: integer("deal_id").unique().references(() => deals.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    service: text("service"),
    status: text("status").notNull().default("active"), // active | paused | done
    dueOn: date("due_on"),
    budget: numeric("budget", { precision: 12, scale: 2 }),
    currency: text("currency").notNull().default("USD"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("projects_client_id_idx").on(t.clientId)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: serial("id").primaryKey(),
    projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    assigneeId: integer("assignee_id").references(() => teamMembers.id, { onDelete: "set null" }),
    dueOn: date("due_on"),
    status: text("status").notNull().default("todo"), // todo | doing | done
    milestone: boolean("milestone").notNull().default(false), // shown to the client
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tasks_project_id_idx").on(t.projectId)],
);

export const onboardingItems = pgTable(
  "onboarding_items",
  {
    id: serial("id").primaryKey(),
    projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer"),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
  },
  (t) => [index("onboarding_items_project_id_idx").on(t.projectId)],
);

/** One private link per client. Replacing the token closes the old link. */
export const portals = pgTable("portals", {
  clientId: integer("client_id").primaryKey().references(() => clients.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  open: boolean("open").notNull().default(true),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
});

export const files = pgTable(
  "files",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    mime: text("mime"),
    size: integer("size"),
    data: text("data"), // base64, for small uploads
    url: text("url"), // or a link to a bigger file kept elsewhere
    addedBy: text("added_by").notNull(),
    fromClient: boolean("from_client").notNull().default(false),
    shared: boolean("shared").notNull().default(false),
    approval: text("approval").notNull().default("none"), // none | waiting | approved | changes
    feedback: text("feedback"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("files_client_id_idx").on(t.clientId)],
);

export const outreachSteps = pgTable(
  "outreach_steps",
  {
    id: serial("id").primaryKey(),
    dealId: integer("deal_id").notNull().references(() => deals.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    dueOn: date("due_on").notNull(),
    status: text("status").notNull().default("waiting"), // waiting | sent | stopped
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [index("outreach_steps_deal_id_idx").on(t.dealId)],
);

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    paidOn: date("paid_on").notNull(),
    method: text("method"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payments_invoice_id_idx").on(t.invoiceId)],
);

/** A monthly fee. On nextOn a draft invoice is made and the date moves on a month. */
export const retainers = pgTable("retainers", {
  id: serial("id").primaryKey(),
  clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("USD"),
  dayOfMonth: integer("day_of_month").notNull(),
  nextOn: date("next_on").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id, { onDelete: "set null" }),
  what: text("what").notNull(),
  category: text("category").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("USD"),
  spentOn: date("spent_on").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const timeEntries = pgTable(
  "time_entries",
  {
    id: serial("id").primaryKey(),
    projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    memberId: integer("member_id").notNull().references(() => teamMembers.id, { onDelete: "restrict" }),
    minutes: integer("minutes").notNull(),
    workedOn: date("worked_on").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("time_entries_project_id_idx").on(t.projectId)],
);

/** The clock someone has running now: one each. */
export const timers = pgTable("timers", {
  memberId: integer("member_id").primaryKey().references(() => teamMembers.id, { onDelete: "cascade" }),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  note: text("note"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    fromClient: boolean("from_client").notNull(),
    author: text("author").notNull(),
    via: text("via").notNull().default("portal"), // portal | website (website notes never show in a portal)
    body: text("body").notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }), // when our team replied or closed it
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_client_id_idx").on(t.clientId)],
);

export const contentItems = pgTable(
  "content_items",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id").notNull().references(() => clients.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    caption: text("caption").notNull(),
    link: text("link"), // the design or video to look at
    goesOutOn: date("goes_out_on").notNull(),
    status: text("status").notNull().default("draft"), // draft | waiting | approved | changes | posted
    feedback: text("feedback"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("content_items_client_id_idx").on(t.clientId)],
);

// ---------------------------------------------------------------------------
// Lead finder. Rolled out by drizzle/0005_leads.sql. Prospects stay out of
// clients and deals until they answer.

export const leadSearches = pgTable("lead_searches", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(), // key in lib/leads/kinds.ts
  place: text("place").notNull(),
  country: text("country").notNull(), // us | ng
  active: boolean("active").notNull().default(true),
  found: integer("found").notNull().default(0),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const prospects = pgTable(
  "prospects",
  {
    id: serial("id").primaryKey(),
    searchId: integer("search_id").references(() => leadSearches.id, { onDelete: "set null" }),
    sourceKey: text("source_key").notNull().unique(),
    name: text("name").notNull(),
    website: text("website"),
    host: text("host").unique(),
    email: text("email"),
    phone: text("phone"),
    place: text("place"),
    // found | ready | approved | contacted | finished | replied | stopped | call | unchecked | no_fit | skipped
    status: text("status").notNull().default("found"),
    findings: jsonb("findings").$type<string[]>().notNull().default([]),
    score: integer("score").notNull().default(0),
    subject: text("subject"),
    body: text("body"),
    step: integer("step").notNull().default(0), // emails sent so far
    nextOn: date("next_on"),
    token: text("token").notNull().unique(),
    clientId: integer("client_id").references(() => clients.id, { onDelete: "set null" }),
    note: text("note"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("prospects_status_idx").on(t.status), index("prospects_email_idx").on(t.email)],
);

/** One row per step, written before sending, so no email can ever go out twice. */
export const prospectEmails = pgTable(
  "prospect_emails",
  {
    id: serial("id").primaryKey(),
    prospectId: integer("prospect_id").notNull().references(() => prospects.id, { onDelete: "cascade" }),
    step: integer("step").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    status: text("status").notNull().default("sending"), // sending | sent | failed | bounced
    messageId: text("message_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("prospect_emails_step_idx").on(t.prospectId, t.step)],
);

export const doNotEmail = pgTable("do_not_email", {
  email: text("email").primaryKey(), // lowercase
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A single row, id 1. */
export const leadSettings = pgTable("lead_settings", {
  id: integer("id").primaryKey(),
  active: boolean("active").notNull().default(true), // no longer used
  automation: boolean("automation").notNull().default(false), // works by itself all day
  autoSend: boolean("auto_send").notNull().default(false),
  dailyLimit: integer("daily_limit").notNull().default(15),
  senderName: text("sender_name").notNull().default(""),
  postalAddress: text("postal_address").notNull().default(""),
  lastUid: integer("last_uid"),
  uidValidity: text("uid_validity"),
  repliesCheckedAt: timestamp("replies_checked_at", { withTimezone: true }),
  busyUntil: timestamp("busy_until", { withTimezone: true }),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  lastResult: text("last_result"),
});
