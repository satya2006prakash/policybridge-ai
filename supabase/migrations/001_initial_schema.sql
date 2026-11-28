-- =============================================================================
-- PolicyBridge AI — 001_initial_schema.sql
-- Safe, additive migration: creates tables, constraints, indexes, and triggers.
-- Does NOT drop or reset any existing tables.
-- =============================================================================

-- Enable pgcrypto if not already enabled (for gen_random_uuid)
create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. profiles (extends auth.users; role is enforced by DB, never browser)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'analyst'
    constraint profiles_role_check check (role in ('admin', 'analyst', 'reviewer')),
  department text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles (role);

-- -----------------------------------------------------------------------------
-- 2. documents (uploaded public policy PDFs)
-- -----------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  title text not null,
  source_name text,
  source_url text,
  storage_path text not null,
  mime_type text not null,
  file_size bigint not null constraint documents_file_size_positive check (file_size > 0),
  status text not null default 'uploaded'
    constraint documents_status_check check (status in ('uploaded', 'processing', 'ready', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_documents_uploaded_by on public.documents (uploaded_by);
create index if not exists idx_documents_status on public.documents (status);

-- -----------------------------------------------------------------------------
-- 3. document_pages (page-by-page extracted PDF text for exact citations)
-- -----------------------------------------------------------------------------
create table if not exists public.document_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  page_number integer not null constraint document_pages_num_positive check (page_number >= 1),
  page_text text not null default '',
  constraint document_pages_unique_doc_page unique (document_id, page_number)
);

create index if not exists idx_document_pages_document_id on public.document_pages (document_id);

-- -----------------------------------------------------------------------------
-- 4. datasets (uploaded CSV datasets / evaluation reports)
-- -----------------------------------------------------------------------------
create table if not exists public.datasets (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  title text not null,
  storage_path text not null,
  file_type text not null default 'text/csv',
  row_count integer constraint datasets_row_count_nonneg check (row_count is null or row_count >= 0),
  column_metadata jsonb,
  status text not null default 'uploaded'
    constraint datasets_status_check check (status in ('uploaded', 'processing', 'ready', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_datasets_uploaded_by on public.datasets (uploaded_by);
create index if not exists idx_datasets_status on public.datasets (status);

-- -----------------------------------------------------------------------------
-- 5. analyses (links policy document + optional dataset + review lifecycle)
-- -----------------------------------------------------------------------------
create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete restrict,
  document_id uuid not null references public.documents (id) on delete restrict,
  dataset_id uuid references public.datasets (id) on delete set null,
  status text not null default 'draft'
    constraint analyses_status_check check (
      status in (
        'draft',
        'processing',
        'ready',
        'submitted',
        'changes_requested',
        'approved',
        'rejected',
        'failed'
      )
    ),
  model_name text,
  policy_summary text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_analyses_created_by on public.analyses (created_by);
create index if not exists idx_analyses_document_id on public.analyses (document_id);
create index if not exists idx_analyses_dataset_id on public.analyses (dataset_id);
create index if not exists idx_analyses_status on public.analyses (status);

-- -----------------------------------------------------------------------------
-- 6. findings (AI-generated, backend-validated candidate findings)
-- -----------------------------------------------------------------------------
create table if not exists public.findings (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  title text not null,
  description text not null,
  finding_type text not null default 'general',
  confidence text not null default 'medium'
    constraint findings_confidence_check check (confidence in ('low', 'medium', 'high')),
  limitations text not null default '',
  status text not null default 'draft',
  created_at timestamptz not null default now()
);

create index if not exists idx_findings_analysis_id on public.findings (analysis_id);

-- -----------------------------------------------------------------------------
-- 7. evidence_items (traceable source/page/quote or dataset references)
-- -----------------------------------------------------------------------------
create table if not exists public.evidence_items (
  id uuid primary key default gen_random_uuid(),
  finding_id uuid not null references public.findings (id) on delete cascade,
  document_id uuid references public.documents (id) on delete set null,
  page_number integer constraint evidence_page_num_positive check (page_number is null or page_number >= 1),
  dataset_id uuid references public.datasets (id) on delete set null,
  evidence_description text not null default '',
  quoted_text text,
  created_at timestamptz not null default now()
);

create index if not exists idx_evidence_items_finding_id on public.evidence_items (finding_id);
create index if not exists idx_evidence_items_document_id on public.evidence_items (document_id);

-- -----------------------------------------------------------------------------
-- 8. recommendations (practical next steps tied to a finding)
-- -----------------------------------------------------------------------------
create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  finding_id uuid not null references public.findings (id) on delete cascade,
  recommendation_text text not null,
  expected_benefit text,
  limitations text,
  created_at timestamptz not null default now()
);

create index if not exists idx_recommendations_finding_id on public.recommendations (finding_id);

-- -----------------------------------------------------------------------------
-- 9. reviews (human expert verification decisions)
-- -----------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete restrict,
  decision text not null
    constraint reviews_decision_check check (decision in ('approved', 'rejected', 'changes_requested')),
  comments text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_reviews_analysis_id on public.reviews (analysis_id);
create index if not exists idx_reviews_reviewer_id on public.reviews (reviewer_id);

-- -----------------------------------------------------------------------------
-- 10. audit_logs (important actions without secrets)
-- -----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_actor_id on public.audit_logs (actor_id);
create index if not exists idx_audit_logs_entity on public.audit_logs (entity_type, entity_id);
create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);

-- -----------------------------------------------------------------------------
-- Helper trigger: automatically keep updated_at current
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_analyses_updated_at on public.analyses;
create trigger trg_analyses_updated_at
  before update on public.analyses
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Auto-create a default 'analyst' profile when a new auth user is created.
-- Note: Admins can later promote a user's role in public.profiles.
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'analyst'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
