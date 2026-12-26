-- Projects, client portal, files, outreach, payments, monthly plans, expenses, time,
-- messages and client content. Additive and safe to run more than once.
-- Needs 0001_deals.sql, 0002_team.sql and 0003_sales_tools.sql first.
begin;

alter table "invoices" add column if not exists "pay_url" text;
alter table "invoices" add column if not exists "reminded_at" timestamp with time zone;

create table if not exists "projects" (
  "id" serial PRIMARY KEY NOT NULL,
  "client_id" integer NOT NULL constraint "projects_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "deal_id" integer constraint "projects_deal_id_deals_id_fk"
    references "deals"("id") on delete set null,
  "name" text NOT NULL,
  "service" text,
  "status" text DEFAULT 'active' NOT NULL,
  "due_on" date,
  "budget" numeric(12, 2),
  "currency" text DEFAULT 'USD' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "finished_at" timestamp with time zone,
  CONSTRAINT "projects_deal_id_unique" UNIQUE("deal_id")
);
create index if not exists "projects_client_id_idx" ON "projects" USING btree ("client_id");

create table if not exists "tasks" (
  "id" serial PRIMARY KEY NOT NULL,
  "project_id" integer NOT NULL constraint "tasks_project_id_projects_id_fk"
    references "projects"("id") on delete cascade,
  "title" text NOT NULL,
  "assignee_id" integer constraint "tasks_assignee_id_team_members_id_fk"
    references "team_members"("id") on delete set null,
  "due_on" date,
  "status" text DEFAULT 'todo' NOT NULL,
  "milestone" boolean DEFAULT false NOT NULL,
  "done_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
create index if not exists "tasks_project_id_idx" ON "tasks" USING btree ("project_id");

create table if not exists "onboarding_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "project_id" integer NOT NULL constraint "onboarding_items_project_id_projects_id_fk"
    references "projects"("id") on delete cascade,
  "question" text NOT NULL,
  "answer" text,
  "answered_at" timestamp with time zone
);
create index if not exists "onboarding_items_project_id_idx" ON "onboarding_items" USING btree ("project_id");

create table if not exists "portals" (
  "client_id" integer PRIMARY KEY NOT NULL constraint "portals_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "token" text NOT NULL,
  "open" boolean DEFAULT true NOT NULL,
  "last_seen_at" timestamp with time zone,
  CONSTRAINT "portals_token_unique" UNIQUE("token")
);

create table if not exists "files" (
  "id" serial PRIMARY KEY NOT NULL,
  "client_id" integer NOT NULL constraint "files_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "project_id" integer constraint "files_project_id_projects_id_fk"
    references "projects"("id") on delete set null,
  "name" text NOT NULL,
  "mime" text,
  "size" integer,
  "data" text,
  "url" text,
  "added_by" text NOT NULL,
  "from_client" boolean DEFAULT false NOT NULL,
  "shared" boolean DEFAULT false NOT NULL,
  "approval" text DEFAULT 'none' NOT NULL,
  "feedback" text,
  "decided_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
create index if not exists "files_client_id_idx" ON "files" USING btree ("client_id");

create table if not exists "outreach_steps" (
  "id" serial PRIMARY KEY NOT NULL,
  "deal_id" integer NOT NULL constraint "outreach_steps_deal_id_deals_id_fk"
    references "deals"("id") on delete cascade,
  "subject" text NOT NULL,
  "body" text NOT NULL,
  "due_on" date NOT NULL,
  "status" text DEFAULT 'waiting' NOT NULL,
  "sent_at" timestamp with time zone
);
create index if not exists "outreach_steps_deal_id_idx" ON "outreach_steps" USING btree ("deal_id");

create table if not exists "payments" (
  "id" serial PRIMARY KEY NOT NULL,
  "invoice_id" integer NOT NULL constraint "payments_invoice_id_invoices_id_fk"
    references "invoices"("id") on delete cascade,
  "amount" numeric(12, 2) NOT NULL,
  "paid_on" date NOT NULL,
  "method" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
create index if not exists "payments_invoice_id_idx" ON "payments" USING btree ("invoice_id");

create table if not exists "retainers" (
  "id" serial PRIMARY KEY NOT NULL,
  "client_id" integer NOT NULL constraint "retainers_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "title" text NOT NULL,
  "amount" numeric(12, 2) NOT NULL,
  "currency" text DEFAULT 'USD' NOT NULL,
  "day_of_month" integer NOT NULL,
  "next_on" date NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

create table if not exists "expenses" (
  "id" serial PRIMARY KEY NOT NULL,
  "project_id" integer constraint "expenses_project_id_projects_id_fk"
    references "projects"("id") on delete set null,
  "what" text NOT NULL,
  "category" text NOT NULL,
  "amount" numeric(12, 2) NOT NULL,
  "currency" text DEFAULT 'USD' NOT NULL,
  "spent_on" date NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

create table if not exists "time_entries" (
  "id" serial PRIMARY KEY NOT NULL,
  "project_id" integer NOT NULL constraint "time_entries_project_id_projects_id_fk"
    references "projects"("id") on delete cascade,
  "member_id" integer NOT NULL constraint "time_entries_member_id_team_members_id_fk"
    references "team_members"("id") on delete restrict,
  "minutes" integer NOT NULL,
  "worked_on" date NOT NULL,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
create index if not exists "time_entries_project_id_idx" ON "time_entries" USING btree ("project_id");

create table if not exists "timers" (
  "member_id" integer PRIMARY KEY NOT NULL constraint "timers_member_id_team_members_id_fk"
    references "team_members"("id") on delete cascade,
  "project_id" integer NOT NULL constraint "timers_project_id_projects_id_fk"
    references "projects"("id") on delete cascade,
  "note" text,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL
);

create table if not exists "messages" (
  "id" serial PRIMARY KEY NOT NULL,
  "client_id" integer NOT NULL constraint "messages_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "from_client" boolean NOT NULL,
  "author" text NOT NULL,
  "via" text DEFAULT 'portal' NOT NULL,
  "body" text NOT NULL,
  "answered_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
create index if not exists "messages_client_id_idx" ON "messages" USING btree ("client_id");

create table if not exists "content_items" (
  "id" serial PRIMARY KEY NOT NULL,
  "client_id" integer NOT NULL constraint "content_items_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "channel" text NOT NULL,
  "caption" text NOT NULL,
  "link" text,
  "goes_out_on" date NOT NULL,
  "status" text DEFAULT 'draft' NOT NULL,
  "feedback" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
create index if not exists "content_items_client_id_idx" ON "content_items" USING btree ("client_id");

-- Invoices already marked paid get one payment for their total, so the money totals stay right.
insert into "payments" ("invoice_id", "amount", "paid_on", "method")
select i."id", i."total", coalesce(i."due_at", i."issued_at", i."created_at")::date, 'Date is a guess: paid before payments were tracked'
from "invoices" i
where i."status" = 'paid' and i."total" > 0
  and not exists (select 1 from "payments" p where p."invoice_id" = i."id");

commit;
