-- Newsletter signup capture (landing page email form).
-- Kept separate from `listings`/`comparisons` — this is just an email list,
-- no auth relationship required to sign up.

create table if not exists newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);

create index if not exists newsletter_subscribers_email_idx on newsletter_subscribers(email);
