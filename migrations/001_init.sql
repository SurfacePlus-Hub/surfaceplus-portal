create table companies (
  id text primary key,
  name text not null,
  city text not null default ''
);

create table contacts (
  id text primary key,
  company_id text,
  company_name text not null default '',
  name text not null,
  email text not null unique,
  role text not null,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

create table jobs (
  id text primary key,
  company_id text not null,
  name text not null,
  address text not null,
  city text not null default ''
);

create table products (
  id text primary key,
  sku text,
  name text not null,
  unit text not null
);

create table orders (
  id text primary key,
  company_id text not null,
  job_id text,
  number text not null,
  stage text not null,
  method text,
  expected_on date,
  delivered_on date,
  invoice text not null,
  open_balance_cents integer not null,
  total_cents integer not null,
  has_photos boolean not null default false,
  placed_on date,
  stage_note text
);

create table order_lines (
  id text primary key,
  order_id text not null,
  product_id text,
  description text not null,
  qty double precision not null,
  unit text not null,
  unit_price_cents integer not null
);

create table usual_lists (
  id text primary key,
  company_id text not null,
  name text not null,
  created_at timestamptz not null default now()
);

create table usual_list_lines (
  id text primary key,
  list_id text not null,
  product_id text,
  sku text,
  description text not null,
  qty double precision not null,
  unit text not null
);

create table order_requests (
  id text primary key,
  company_id text not null,
  company_name text not null,
  contact_id text not null,
  contact_name text not null,
  contact_email text not null,
  job_label text not null,
  requested_date text,
  method text not null,
  notes text not null default '',
  status text not null default 'pending_review',
  notification_status text not null default 'pending',
  staff_note text not null default '',
  source_order_number text,
  sample boolean not null default false,
  odoo_draft_name text,
  created_at timestamptz not null default now()
);

create table order_request_lines (
  id text primary key,
  request_id text not null,
  product_id text,
  sku text,
  description text not null,
  qty double precision not null,
  unit text not null,
  last_unit_price_cents integer
);

create table reorder_drafts (
  id text primary key,
  company_id text not null,
  contact_id text not null,
  source_label text not null,
  payload text not null,
  created_at timestamptz not null default now()
);

create table handoffs (
  id text primary key,
  company_id text,
  contact_id text not null,
  contact_name text not null,
  company_name text not null,
  question text not null,
  status text not null default 'open',
  sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table chat_messages (
  id text primary key,
  contact_id text not null,
  company_id text,
  role text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,
  contact_id text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table login_codes (
  id text primary key,
  contact_id text not null,
  code_hash text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table auth_attempts (
  id text primary key,
  email text not null,
  kind text not null,
  created_at timestamptz not null default now()
);

create index contacts_company_idx on contacts (company_id);
create index orders_company_idx on orders (company_id);
create index order_lines_order_idx on order_lines (order_id);
create index requests_status_idx on order_requests (status, created_at desc);
create index sessions_contact_idx on sessions (contact_id);
create index login_codes_contact_idx on login_codes (contact_id, created_at desc);
create index auth_attempts_email_idx on auth_attempts (email, created_at desc);

insert into companies (id, name, city) values
  ('co_oakridge', 'Oakridge Builders', 'El Dorado Hills'),
  ('co_sierra', 'Sierra Ridge Homes', 'Roseville'),
  ('co_capital', 'Capital City Remodel', 'Sacramento');

insert into contacts (id, company_id, company_name, name, email, role, status) values
  ('ct_maria', 'co_oakridge', 'Oakridge Builders', 'Maria Chen', 'maria@oakridge.example', 'customer', 'active'),
  ('ct_james', 'co_oakridge', 'Oakridge Builders', 'James Alvarez', 'james@oakridge.example', 'customer', 'active'),
  ('ct_dan', 'co_sierra', 'Sierra Ridge Homes', 'Dan Okonkwo', 'dan@sierraridge.example', 'customer', 'active'),
  ('ct_alex', 'co_capital', 'Capital City Remodel', 'Alex Nguyen', 'alex@capitalcity.example', 'customer', 'active'),
  ('ct_andrew', null, 'Surface Plus', 'Andrew', 'andrew@surfaceplus.net', 'staff', 'active');

insert into jobs (id, company_id, name, address, city) values
  ('job_oak_lot12', 'co_oakridge', 'Lot 12', '1840 Oakridge Dr', 'El Dorado Hills'),
  ('job_oak_canyon', 'co_oakridge', 'Canyon View', '920 Canyon View Ct', 'Folsom'),
  ('job_sierra', 'co_sierra', 'Sierra Ridge model', '55 Sierra Ridge Way', 'Roseville'),
  ('job_capital', 'co_capital', 'J Street remodel', '2100 J St', 'Sacramento');

insert into products (id, sku, name, unit) values
  ('p_wall36', 'CAB-W36', 'Maple shaker wall cabinet, 36 in', 'ea'),
  ('p_base24', 'CAB-B24', 'Maple shaker base cabinet, 24 in', 'ea'),
  ('p_drawer', 'DR-SC', 'Soft-close drawer kit', 'set'),
  ('p_crown', 'CR-MAP', 'Cabinet crown, maple', 'lf'),
  ('p_door26', 'DR-26', 'Prehung interior door, 2/6 x 6/8', 'ea'),
  ('p_entry', 'DR-EXT', 'Exterior fiberglass door unit', 'ea'),
  ('p_hdw', 'HDW-PASS', 'Passage lever set', 'ea'),
  ('p_oak', 'FL-WO6', 'White oak engineered flooring, 6 in', 'sq ft'),
  ('p_under', 'FL-UL', 'Flooring underlayment', 'sq ft'),
  ('p_win3050', 'WIN-3050', 'Vinyl window, 3/0 x 5/0', 'ea'),
  ('p_win3040', 'WIN-3040', 'Vinyl window, 3/0 x 4/0', 'ea'),
  ('p_side', 'SL-12', 'Door sidelight', 'ea'),
  ('p_wall30', 'CAB-W30', 'Shaker wall cabinet, 30 in', 'ea'),
  ('p_base36', 'CAB-B36', 'Shaker base cabinet, 36 in', 'ea'),
  ('p_pantry', 'CAB-P84', 'Pantry cabinet, 84 in', 'ea');

insert into orders (id, company_id, job_id, number, stage, method, expected_on, delivered_on, invoice, open_balance_cents, total_cents, has_photos, placed_on, stage_note) values
  ('ord_6167', 'co_oakridge', 'job_oak_lot12', 'S06167', 'in_shop', 'delivery', '2026-12-18', null, 'due', 184000, 398400, true, '2026-12-02', null),
  ('ord_6190', 'co_oakridge', 'job_oak_canyon', 'S06190', 'quote_sent', null, null, null, 'none', 0, 360000, false, '2026-12-12', null),
  ('ord_6002', 'co_oakridge', 'job_oak_lot12', 'S06002', 'delivered', 'delivery', null, '2026-12-04', 'paid', 0, 639400, true, '2026-11-20', null),
  ('ord_6140', 'co_sierra', 'job_sierra', 'S06140', 'at_warehouse', 'delivery', '2026-12-22', null, 'none', 0, 675500, false, '2026-12-08', null),
  ('ord_5988', 'co_sierra', 'job_sierra', 'S05988', 'delivered', 'delivery', null, '2026-12-09', 'due', 240000, 240000, true, '2026-11-15', null),
  ('ord_6155', 'co_capital', 'job_capital', 'S06155', 'delivery_scheduled', 'delivery', '2026-12-19', null, 'due', 423500, 423500, false, '2026-12-05', null);

insert into order_lines (id, order_id, product_id, description, qty, unit, unit_price_cents) values
  ('ol1', 'ord_6167', 'p_wall36', 'Maple shaker wall cabinet, 36 in', 4, 'ea', 28500),
  ('ol2', 'ord_6167', 'p_base24', 'Maple shaker base cabinet, 24 in', 6, 'ea', 34000),
  ('ol3', 'ord_6167', 'p_drawer', 'Soft-close drawer kit', 6, 'set', 6400),
  ('ol4', 'ord_6167', 'p_crown', 'Cabinet crown, maple', 48, 'lf', 875),
  ('ol5', 'ord_6190', 'p_door26', 'Prehung interior door, 2/6 x 6/8', 8, 'ea', 24800),
  ('ol6', 'ord_6190', 'p_entry', 'Exterior fiberglass door unit', 1, 'ea', 128000),
  ('ol7', 'ord_6190', 'p_hdw', 'Passage lever set', 8, 'ea', 4200),
  ('ol8', 'ord_6002', 'p_oak', 'White oak engineered flooring, 6 in', 920, 'sq ft', 640),
  ('ol9', 'ord_6002', 'p_under', 'Flooring underlayment', 920, 'sq ft', 55),
  ('ol10', 'ord_6140', 'p_win3050', 'Vinyl window, 3/0 x 5/0', 11, 'ea', 46500),
  ('ol11', 'ord_6140', 'p_win3040', 'Vinyl window, 3/0 x 4/0', 4, 'ea', 41000),
  ('ol12', 'ord_5988', 'p_entry', 'Exterior fiberglass door unit', 2, 'ea', 89000),
  ('ol13', 'ord_5988', 'p_side', 'Door sidelight', 2, 'ea', 31000),
  ('ol14', 'ord_6155', 'p_wall30', 'Shaker wall cabinet, 30 in', 5, 'ea', 26000),
  ('ol15', 'ord_6155', 'p_base36', 'Shaker base cabinet, 36 in', 4, 'ea', 41000),
  ('ol16', 'ord_6155', 'p_pantry', 'Pantry cabinet, 84 in', 1, 'ea', 98000),
  ('ol17', 'ord_6155', 'p_crown', 'Cabinet crown, maple', 36, 'lf', 875);

insert into usual_lists (id, company_id, name) values
  ('list_oak_floor', 'co_oakridge', 'Lot package — flooring'),
  ('list_cap_kitchen', 'co_capital', 'Kitchen cabinet set');

insert into usual_list_lines (id, list_id, product_id, sku, description, qty, unit) values
  ('ull1', 'list_oak_floor', 'p_oak', 'FL-WO6', 'White oak engineered flooring, 6 in', 900, 'sq ft'),
  ('ull2', 'list_oak_floor', 'p_under', 'FL-UL', 'Flooring underlayment', 900, 'sq ft'),
  ('ull3', 'list_cap_kitchen', 'p_wall30', 'CAB-W30', 'Shaker wall cabinet, 30 in', 5, 'ea'),
  ('ull4', 'list_cap_kitchen', 'p_base36', 'CAB-B36', 'Shaker base cabinet, 36 in', 4, 'ea'),
  ('ull5', 'list_cap_kitchen', 'p_pantry', 'CAB-P84', 'Pantry cabinet, 84 in', 1, 'ea');

insert into order_requests (
  id, company_id, company_name, contact_id, contact_name, contact_email,
  job_label, requested_date, method, notes, status, notification_status, source_order_number, sample
) values (
  'req_seed_capital',
  'co_capital',
  'Capital City Remodel',
  'ct_alex',
  'Alex Nguyen',
  'alex@capitalcity.example',
  'J Street remodel, 2100 J St, Sacramento',
  '2026-12-22',
  'delivery',
  'Please add two extra 30 inch wall cabinets to the usual kitchen set.',
  'pending_review',
  'skipped',
  'S06155',
  true
);

insert into order_request_lines (id, request_id, product_id, sku, description, qty, unit, last_unit_price_cents) values
  ('rl1', 'req_seed_capital', 'p_wall30', 'CAB-W30', 'Shaker wall cabinet, 30 in', 7, 'ea', 26000),
  ('rl2', 'req_seed_capital', 'p_base36', 'CAB-B36', 'Shaker base cabinet, 36 in', 4, 'ea', 41000);
