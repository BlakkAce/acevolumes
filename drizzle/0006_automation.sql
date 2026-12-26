-- Lead finder automation switch. Off until someone turns it on. Safe to run more than once.
alter table "lead_settings" add column if not exists "automation" boolean default false not null;
