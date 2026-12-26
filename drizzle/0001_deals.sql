-- Sales pipeline. Additive and safe to run more than once: it creates two
-- tables and gives each existing lead, proposal and active client one deal.
begin;

create table if not exists "contacts" (
  "id" serial primary key not null,
  "client_id" integer not null constraint "contacts_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "name" text not null,
  "role" text,
  "email" text,
  "phone" text,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "deals" (
  "id" serial primary key not null,
  "client_id" integer not null constraint "deals_client_id_clients_id_fk"
    references "clients"("id") on delete cascade,
  "title" text not null,
  "service" text,
  "stage" text default 'new' not null,
  "value" numeric(12, 2),
  "currency" text default 'USD' not null,
  "source" text default 'direct' not null,
  "notes" text,
  "next_step" text,
  "next_follow_up_at" timestamp with time zone,
  "lost_reason" text,
  "stage_changed_at" timestamp with time zone default now() not null,
  "closed_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create index if not exists "deals_client_id_idx" on "deals" using btree ("client_id");
create index if not exists "deals_stage_idx" on "deals" using btree ("stage");

insert into "deals" ("client_id", "title", "service", "stage", "value", "source",
                     "next_follow_up_at", "stage_changed_at", "closed_at", "created_at", "updated_at")
select c."id", coalesce(c."service", 'New project'), c."service",
       case c."status" when 'proposal' then 'proposal' when 'active' then 'won' else 'new' end,
       c."value_usd", c."source", c."next_follow_up_at", c."updated_at",
       case when c."status" = 'active' then c."updated_at" end, c."created_at", c."updated_at"
from "clients" c
where c."status" in ('lead', 'proposal', 'active')
  and not exists (select 1 from "deals" d where d."client_id" = c."id");

commit;
