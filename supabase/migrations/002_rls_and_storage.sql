-- =============================================================================
-- PolicyBridge AI — 002_rls_and_storage.sql
-- Enables Row Level Security (RLS) on all tables and sets up private Storage.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Private helper function to read the current authenticated user's role
-- safely without triggering recursive RLS on public.profiles.
-- Kept in non-exposed `private` schema and explicitly checks auth.uid().
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;

create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and auth.uid() is not null
  limit 1;
$$;

revoke all on function private.current_user_role() from public;
grant execute on function private.current_user_role() to authenticated;

-- -----------------------------------------------------------------------------
-- Enable RLS on every public table
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_pages enable row level security;
alter table public.datasets enable row level security;
alter table public.analyses enable row level security;
alter table public.findings enable row level security;
alter table public.evidence_items enable row level security;
alter table public.recommendations enable row level security;
alter table public.reviews enable row level security;
alter table public.audit_logs enable row level security;

-- =============================================================================
-- 1. profiles policies
-- =============================================================================
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
  );

drop policy if exists "profiles_update_own_non_role" on public.profiles;
create policy "profiles_update_own_non_role"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and role = (select private.current_user_role())
  );

drop policy if exists "profiles_admin_update_all" on public.profiles;
create policy "profiles_admin_update_all"
  on public.profiles for update
  to authenticated
  using ((select private.current_user_role()) = 'admin')
  with check ((select private.current_user_role()) = 'admin');

-- =============================================================================
-- 2. documents policies
-- =============================================================================
drop policy if exists "documents_select_authorized" on public.documents;
create policy "documents_select_authorized"
  on public.documents for select
  to authenticated
  using (
    uploaded_by = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
    or (
      (select private.current_user_role()) = 'reviewer'
      and exists (
        select 1 from public.analyses a
        where a.document_id = documents.id
          and a.status in ('submitted', 'changes_requested', 'approved', 'rejected')
      )
    )
  );

drop policy if exists "documents_insert_analyst_or_admin" on public.documents;
create policy "documents_insert_analyst_or_admin"
  on public.documents for insert
  to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (select private.current_user_role()) in ('analyst', 'admin')
  );

drop policy if exists "documents_update_owner_or_admin" on public.documents;
create policy "documents_update_owner_or_admin"
  on public.documents for update
  to authenticated
  using (
    uploaded_by = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
  )
  with check (
    uploaded_by = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
  );

-- =============================================================================
-- 3. document_pages policies
-- =============================================================================
drop policy if exists "document_pages_select_authorized" on public.document_pages;
create policy "document_pages_select_authorized"
  on public.document_pages for select
  to authenticated
  using (
    exists (
      select 1 from public.documents d
      where d.id = document_pages.document_id
        and (
          d.uploaded_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
          or (
            (select private.current_user_role()) = 'reviewer'
            and exists (
              select 1 from public.analyses a
              where a.document_id = d.id
                and a.status in ('submitted', 'changes_requested', 'approved', 'rejected')
            )
          )
        )
    )
  );

drop policy if exists "document_pages_insert_owner_or_admin" on public.document_pages;
create policy "document_pages_insert_owner_or_admin"
  on public.document_pages for insert
  to authenticated
  with check (
    exists (
      select 1 from public.documents d
      where d.id = document_pages.document_id
        and (
          d.uploaded_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
        )
    )
  );

-- =============================================================================
-- 4. datasets policies
-- =============================================================================
drop policy if exists "datasets_select_authorized" on public.datasets;
create policy "datasets_select_authorized"
  on public.datasets for select
  to authenticated
  using (
    uploaded_by = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
    or (
      (select private.current_user_role()) = 'reviewer'
      and exists (
        select 1 from public.analyses a
        where a.dataset_id = datasets.id
          and a.status in ('submitted', 'changes_requested', 'approved', 'rejected')
      )
    )
  );

drop policy if exists "datasets_insert_analyst_or_admin" on public.datasets;
create policy "datasets_insert_analyst_or_admin"
  on public.datasets for insert
  to authenticated
  with check (
    uploaded_by = (select auth.uid())
    and (select private.current_user_role()) in ('analyst', 'admin')
  );

drop policy if exists "datasets_update_owner_or_admin" on public.datasets;
create policy "datasets_update_owner_or_admin"
  on public.datasets for update
  to authenticated
  using (
    uploaded_by = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
  )
  with check (
    uploaded_by = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
  );

-- =============================================================================
-- 5. analyses policies
-- =============================================================================
drop policy if exists "analyses_select_authorized" on public.analyses;
create policy "analyses_select_authorized"
  on public.analyses for select
  to authenticated
  using (
    created_by = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
    or (
      (select private.current_user_role()) = 'reviewer'
      and status in ('submitted', 'changes_requested', 'approved', 'rejected')
    )
  );

drop policy if exists "analyses_insert_analyst_or_admin" on public.analyses;
create policy "analyses_insert_analyst_or_admin"
  on public.analyses for insert
  to authenticated
  with check (
    created_by = (select auth.uid())
    and (select private.current_user_role()) in ('analyst', 'admin')
  );

-- Analysts can update their own non-approved/non-rejected analyses (cannot self-approve)
drop policy if exists "analyses_update_analyst_own" on public.analyses;
create policy "analyses_update_analyst_own"
  on public.analyses for update
  to authenticated
  using (
    created_by = (select auth.uid())
    and (select private.current_user_role()) = 'analyst'
    and status in ('draft', 'processing', 'ready', 'changes_requested', 'failed')
  )
  with check (
    created_by = (select auth.uid())
    and status in ('draft', 'processing', 'ready', 'submitted', 'failed')
  );

-- Reviewers can update submitted analyses to record review status (cannot review own)
drop policy if exists "analyses_update_reviewer" on public.analyses;
create policy "analyses_update_reviewer"
  on public.analyses for update
  to authenticated
  using (
    (select private.current_user_role()) in ('reviewer', 'admin')
    and created_by <> (select auth.uid())
    and status in ('submitted', 'changes_requested')
  )
  with check (
    (select private.current_user_role()) in ('reviewer', 'admin')
    and status in ('approved', 'rejected', 'changes_requested')
  );

-- =============================================================================
-- 6. findings, evidence_items, recommendations policies (follow parent analysis)
-- =============================================================================
drop policy if exists "findings_select_authorized" on public.findings;
create policy "findings_select_authorized"
  on public.findings for select
  to authenticated
  using (
    exists (
      select 1 from public.analyses a
      where a.id = findings.analysis_id
        and (
          a.created_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
          or (
            (select private.current_user_role()) = 'reviewer'
            and a.status in ('submitted', 'changes_requested', 'approved', 'rejected')
          )
        )
    )
  );

drop policy if exists "findings_insert_owner_or_admin" on public.findings;
create policy "findings_insert_owner_or_admin"
  on public.findings for insert
  to authenticated
  with check (
    exists (
      select 1 from public.analyses a
      where a.id = findings.analysis_id
        and (
          a.created_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
        )
    )
  );

drop policy if exists "evidence_items_select_authorized" on public.evidence_items;
create policy "evidence_items_select_authorized"
  on public.evidence_items for select
  to authenticated
  using (
    exists (
      select 1 from public.findings f
      join public.analyses a on a.id = f.analysis_id
      where f.id = evidence_items.finding_id
        and (
          a.created_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
          or (
            (select private.current_user_role()) = 'reviewer'
            and a.status in ('submitted', 'changes_requested', 'approved', 'rejected')
          )
        )
    )
  );

drop policy if exists "evidence_items_insert_owner_or_admin" on public.evidence_items;
create policy "evidence_items_insert_owner_or_admin"
  on public.evidence_items for insert
  to authenticated
  with check (
    exists (
      select 1 from public.findings f
      join public.analyses a on a.id = f.analysis_id
      where f.id = evidence_items.finding_id
        and (
          a.created_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
        )
    )
  );

drop policy if exists "recommendations_select_authorized" on public.recommendations;
create policy "recommendations_select_authorized"
  on public.recommendations for select
  to authenticated
  using (
    exists (
      select 1 from public.findings f
      join public.analyses a on a.id = f.analysis_id
      where f.id = recommendations.finding_id
        and (
          a.created_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
          or (
            (select private.current_user_role()) = 'reviewer'
            and a.status in ('submitted', 'changes_requested', 'approved', 'rejected')
          )
        )
    )
  );

drop policy if exists "recommendations_insert_owner_or_admin" on public.recommendations;
create policy "recommendations_insert_owner_or_admin"
  on public.recommendations for insert
  to authenticated
  with check (
    exists (
      select 1 from public.findings f
      join public.analyses a on a.id = f.analysis_id
      where f.id = recommendations.finding_id
        and (
          a.created_by = (select auth.uid())
          or (select private.current_user_role()) = 'admin'
        )
    )
  );

-- =============================================================================
-- 7. reviews policies (ONLY reviewers/admins, and never on own analysis)
-- =============================================================================
drop policy if exists "reviews_select_authorized" on public.reviews;
create policy "reviews_select_authorized"
  on public.reviews for select
  to authenticated
  using (
    reviewer_id = (select auth.uid())
    or (select private.current_user_role()) = 'admin'
    or exists (
      select 1 from public.analyses a
      where a.id = reviews.analysis_id
        and a.created_by = (select auth.uid())
    )
  );

drop policy if exists "reviews_insert_reviewer_or_admin" on public.reviews;
create policy "reviews_insert_reviewer_or_admin"
  on public.reviews for insert
  to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and (select private.current_user_role()) in ('reviewer', 'admin')
    and exists (
      select 1 from public.analyses a
      where a.id = reviews.analysis_id
        and a.created_by <> (select auth.uid())
        and a.status in ('submitted', 'changes_requested')
    )
  );

-- =============================================================================
-- 8. audit_logs policies
-- =============================================================================
drop policy if exists "audit_logs_select_admin" on public.audit_logs;
create policy "audit_logs_select_admin"
  on public.audit_logs for select
  to authenticated
  using ((select private.current_user_role()) = 'admin');

drop policy if exists "audit_logs_insert_authenticated_actor" on public.audit_logs;
create policy "audit_logs_insert_authenticated_actor"
  on public.audit_logs for insert
  to authenticated
  with check (actor_id = (select auth.uid()));

-- =============================================================================
-- 9. Private Storage bucket (`policy-files`)
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('policy-files', 'policy-files', false)
on conflict (id) do nothing;

-- Users store files under `<user_id>/<filename>`
drop policy if exists "policy_files_select_authorized" on storage.objects;
create policy "policy_files_select_authorized"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'policy-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.current_user_role()) in ('admin', 'reviewer')
    )
  );

drop policy if exists "policy_files_insert_own" on storage.objects;
create policy "policy_files_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'policy-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.current_user_role()) in ('analyst', 'admin')
  );

drop policy if exists "policy_files_update_own" on storage.objects;
create policy "policy_files_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'policy-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'policy-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "policy_files_delete_own_or_admin" on storage.objects;
create policy "policy_files_delete_own_or_admin"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'policy-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select private.current_user_role()) = 'admin'
    )
  );
