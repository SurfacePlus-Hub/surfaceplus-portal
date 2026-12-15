create table if not exists projects (
  id text primary key,
  client_id text not null,
  name text not null,
  job_number text not null default '',
  address text not null default '',
  warranty_name text not null default '',
  warranty_phone text not null default '',
  warranty_email text not null default '',
  drive_link text not null default '',
  created_by text not null,
  created_at timestamptz not null default now()
);

create table if not exists project_stages (
  project_id text not null,
  stage_id text not null,
  applicability text not null default 'undecided',
  status text not null default 'Draft',
  needed_by text not null default '',
  notes text not null default '',
  draft text not null default '{}',
  submission text,
  odoo_quote text not null default '',
  config_version integer not null default 1,
  edited_at timestamptz,
  primary key (project_id, stage_id)
);

create table if not exists stage_history (
  id text primary key,
  project_id text not null,
  stage_id text not null,
  status text not null,
  actor text not null,
  created_at timestamptz not null default now()
);

create table if not exists stage_edits (
  id text primary key,
  project_id text not null,
  stage_id text not null,
  actor text not null,
  field_name text not null,
  old_value text not null,
  new_value text not null,
  created_at timestamptz not null default now()
);

create table if not exists project_messages (
  id text primary key,
  project_id text not null,
  stage_id text,
  sender_role text not null,
  sender_name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists project_files (
  id text primary key,
  project_id text not null,
  stage_id text,
  row_key text not null default '',
  file_name text not null,
  mime text not null,
  size_bytes integer not null,
  content bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists portal_notices (
  id text primary key,
  kind text not null,
  to_email text not null,
  subject text not null,
  body text not null,
  project_id text,
  stage_id text,
  created_at timestamptz not null default now()
);

create index if not exists projects_client_idx on projects (client_id);
create index if not exists notices_project_idx on portal_notices (project_id, kind);

insert into companies (id, name, city) values
  ('imkat', 'IMKAT', 'Sacramento'),
  ('sample-builder-b', 'Sample Builder B', 'Fictional')
on conflict (id) do nothing;

insert into contacts (id, company_id, company_name, name, email, role, status) values
  ('ct_julian', 'imkat', 'IMKAT', 'Julian Example', 'julian@imkat.example', 'customer', 'active'),
  ('ct_sampleb', 'sample-builder-b', 'Sample Builder B', 'Bailey Example', 'buyer@sampleb.example', 'customer', 'active'),
  ('ct_office_demo', null, 'Surface Plus', 'Office Example', 'office@example.test', 'staff', 'active')
on conflict (id) do nothing;
