-- Approbation d'une connexion d'ordinateur depuis le téléphone (fonction zmfalink) — appliqué le 2026-12-02
create table if not exists public.z_mfa_links (
  id uuid primary key default gen_random_uuid(), uid text not null, code text not null,
  status text not null default 'pending' check (status in ('pending','approved','used','denied','cancelled','expired')),
  attempts int not null default 0, code_ok boolean not null default false, challenge text, device text, place text,
  created_at timestamptz not null default now(), expires_at timestamptz not null, approved_at timestamptz);
create index if not exists z_mfa_links_uid_idx on public.z_mfa_links(uid, created_at desc);
alter table public.z_mfa_links enable row level security;
revoke all on public.z_mfa_links from anon, authenticated;
