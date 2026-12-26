-- Lead finder: searches, prospects, their emails, the do-not-email list and settings.
-- Additive and safe to run more than once. Needs 0001 to 0004 first.
begin;

create table if not exists "lead_searches" (
  "id" serial PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "place" text NOT NULL,
  "country" text NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "found" integer DEFAULT 0 NOT NULL,
  "fetched_at" timestamp with time zone,
  "error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

create table if not exists "prospects" (
  "id" serial PRIMARY KEY NOT NULL,
  "search_id" integer constraint "prospects_search_id_lead_searches_id_fk"
    references "lead_searches"("id") on delete set null,
  "source_key" text NOT NULL,
  "name" text NOT NULL,
  "website" text,
  "host" text,
  "email" text,
  "phone" text,
  "place" text,
  "status" text DEFAULT 'found' NOT NULL,
  "findings" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "score" integer DEFAULT 0 NOT NULL,
  "subject" text,
  "body" text,
  "step" integer DEFAULT 0 NOT NULL,
  "next_on" date,
  "token" text NOT NULL,
  "client_id" integer constraint "prospects_client_id_clients_id_fk"
    references "clients"("id") on delete set null,
  "note" text,
  "checked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "prospects_source_key_unique" UNIQUE("source_key"),
  CONSTRAINT "prospects_host_unique" UNIQUE("host"),
  CONSTRAINT "prospects_token_unique" UNIQUE("token")
);
create index if not exists "prospects_status_idx" ON "prospects" USING btree ("status");
create index if not exists "prospects_email_idx" ON "prospects" USING btree ("email");

create table if not exists "prospect_emails" (
  "id" serial PRIMARY KEY NOT NULL,
  "prospect_id" integer NOT NULL constraint "prospect_emails_prospect_id_prospects_id_fk"
    references "prospects"("id") on delete cascade,
  "step" integer NOT NULL,
  "subject" text NOT NULL,
  "body" text NOT NULL,
  "status" text DEFAULT 'sending' NOT NULL,
  "message_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
create unique index if not exists "prospect_emails_step_idx" ON "prospect_emails" USING btree ("prospect_id","step");

create table if not exists "do_not_email" (
  "email" text PRIMARY KEY NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

create table if not exists "lead_settings" (
  "id" integer PRIMARY KEY NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "auto_send" boolean DEFAULT false NOT NULL,
  "daily_limit" integer DEFAULT 15 NOT NULL,
  "sender_name" text DEFAULT '' NOT NULL,
  "postal_address" text DEFAULT '' NOT NULL,
  "last_uid" integer,
  "uid_validity" text,
  "replies_checked_at" timestamp with time zone,
  "busy_until" timestamp with time zone,
  "last_run_at" timestamp with time zone,
  "last_result" text
);
insert into "lead_settings" ("id") values (1) on conflict do nothing;

commit;
