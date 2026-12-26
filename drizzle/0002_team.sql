-- Studio accounts with admin and team member roles. Additive and safe to run
-- more than once. Run it before deploying the email and password sign-in.
begin;

create table if not exists "team_members" (
  "id" serial primary key not null,
  "name" text not null,
  "email" text not null constraint "team_members_email_unique" unique,
  "role" text default 'member' not null,
  "password_hash" text,
  "active" boolean default true not null,
  "session_version" integer default 1 not null,
  "invite_hash" text,
  "invite_expires_at" timestamp with time zone,
  "last_login_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists "login_attempts" (
  "key" text primary key not null,
  "count" integer not null,
  "reset_at" timestamp with time zone not null
);

commit;
