-- Proposals, contracts and bookings. Additive and safe to run more than once.
-- Needs 0001_deals.sql first.
begin;

create table if not exists "proposals" (
  "id" serial primary key not null,
  "deal_id" integer not null constraint "proposals_deal_id_deals_id_fk"
    references "deals"("id") on delete cascade,
  "title" text not null,
  "intro" text,
  "terms" text,
  "items" jsonb default '[]'::jsonb not null,
  "currency" text default 'USD' not null,
  "deposit_pct" integer default 50 not null,
  "status" text default 'draft' not null,
  "share_token" text not null constraint "proposals_share_token_unique" unique,
  "valid_until" timestamp with time zone,
  "sent_at" timestamp with time zone,
  "viewed_at" timestamp with time zone,
  "decided_at" timestamp with time zone,
  "decided_by" text,
  "created_at" timestamp with time zone default now() not null
);
create index if not exists "proposals_deal_id_idx" on "proposals" using btree ("deal_id");

create table if not exists "contracts" (
  "id" serial primary key not null,
  "deal_id" integer not null constraint "contracts_deal_id_deals_id_fk"
    references "deals"("id") on delete restrict,
  "proposal_id" integer constraint "contracts_proposal_id_proposals_id_fk"
    references "proposals"("id") on delete set null,
  "title" text not null,
  "body" text not null,
  "currency" text default 'USD' not null,
  "total" numeric(12, 2) default '0' not null,
  "deposit_pct" integer default 50 not null,
  "status" text default 'draft' not null,
  "share_token" text not null constraint "contracts_share_token_unique" unique,
  "sent_by" text,
  "sent_at" timestamp with time zone,
  "viewed_at" timestamp with time zone,
  "signed_name" text,
  "signed_email" text,
  "signed_at" timestamp with time zone,
  "signed_ip" text,
  "signed_agent" text,
  "signed_hash" text,
  "created_at" timestamp with time zone default now() not null
);
create index if not exists "contracts_deal_id_idx" on "contracts" using btree ("deal_id");

create table if not exists "booking_hours" (
  "id" integer primary key not null,
  "open" boolean default false not null,
  "timezone" text not null,
  "days" integer[] not null,
  "start_minute" integer not null,
  "end_minute" integer not null,
  "length_minutes" integer not null,
  "notice_hours" integer not null
);

create table if not exists "bookings" (
  "id" serial primary key not null,
  "client_id" integer constraint "bookings_client_id_clients_id_fk"
    references "clients"("id") on delete set null,
  "name" text not null,
  "email" text not null,
  "phone" text,
  "topic" text,
  "starts_at" timestamp with time zone not null,
  "ends_at" timestamp with time zone not null,
  "timezone" text not null,
  "status" text default 'booked' not null,
  "created_at" timestamp with time zone default now() not null
);
create unique index if not exists "bookings_slot_idx" on "bookings" using btree ("starts_at")
  where "bookings"."status" <> 'cancelled';

commit;
