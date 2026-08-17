DO $$ BEGIN CREATE TYPE user_role AS ENUM ('admin','employee','accountant','lawyer','viewer','delegate','payment_follow_up','criminal_legal_manager','chief_accountant'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE receipt_type AS ENUM ('check','bill_of_exchange','trust','contract','other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE task_type AS ENUM ('file_lawsuit','notification','pleading','decision_ratification','open_file','summons','inspection','forced_appearance','arrest_warrant','arrest_warrant_broadcast','imprisonment_in_absentia','imprisonment_broadcast','department_correspondence','newspaper_publication','salary_seizure','first_registration','file_closure','find_address','find_missing_address','settlement','negotiations','criminal_lawsuit_request','police_station_statement','court_statement','witness_statement','custom'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE task_status AS ENUM ('draft','assigned','in_progress','submitted','approved','rejected','completed','new','failed','postponed','needs_info','closed','waiting_assignment','pending_assignment','assignment_pending_acceptance','pending_review','needs_revision'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE lawyer_wallet_kind AS ENUM ('fees','savings','legal_manager'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE criminal_case_status AS ENUM ('open','under_study','suspended','closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE criminal_task_status AS ENUM ('assigned','pending_acceptance','in_progress','submitted','pending_review','approved','needs_revision','completed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.branches (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text,
  address text,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT branches_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.branch_lists (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  name text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  normalized_name text,
  CONSTRAINT branch_lists_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid NOT NULL,
  full_name text NOT NULL,
  role user_role NOT NULL DEFAULT 'employee'::user_role,
  phone text,
  governorate text,
  identity_type text,
  identity_number text,
  identity_category text,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  username text CHECK (username ~ '^[a-z0-9._]{3,50}$'::text),
  branch_id uuid,
  lawyer_type text NOT NULL DEFAULT 'normal'::text CHECK (lawyer_type = ANY (ARRAY['normal'::text, 'general'::text])),
  accountant_type text NOT NULL DEFAULT 'branch'::text CHECK (accountant_type = ANY (ARRAY['branch'::text, 'general'::text])),
  branch_list_id uuid,
  case_type text NOT NULL DEFAULT 'civil'::text CHECK (case_type = ANY (ARRAY['civil'::text, 'criminal'::text])),
  CONSTRAINT profiles_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.courts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  branch_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT courts_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.execution_departments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  court_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  branch_id uuid,
  CONSTRAINT execution_departments_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.expense_types (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  default_amount numeric DEFAULT 0,
  requires_approval boolean DEFAULT true,
  requires_receipt boolean DEFAULT false,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  branch_id uuid,
  requires_attachment boolean DEFAULT false,
  requires_note boolean DEFAULT false,
  requires_gps boolean DEFAULT false,
  CONSTRAINT expense_types_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.task_definitions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  task_type task_type,
  label text NOT NULL,
  fee_amount numeric NOT NULL DEFAULT 0,
  required_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  branch_id uuid,
  allows_expenses boolean NOT NULL DEFAULT false,
  case_type text NOT NULL DEFAULT 'civil'::text CHECK (case_type = ANY (ARRAY['civil'::text, 'criminal'::text])),
  is_hybrid boolean NOT NULL DEFAULT false,
  CONSTRAINT task_definitions_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.debtors (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  phone text,
  governorate text,
  address text,
  employer text,
  id_number text,
  export_date date NOT NULL DEFAULT CURRENT_DATE,
  receipt_type receipt_type DEFAULT 'other'::receipt_type,
  receipt_number text,
  receipt_amount numeric DEFAULT 0,
  remaining_amount numeric DEFAULT 0,
  total_expenses numeric DEFAULT 0,
  lawyer_fees numeric NOT NULL DEFAULT 0,
  penalty_amount numeric DEFAULT 0,
  has_contract boolean DEFAULT false,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  total_payments numeric NOT NULL DEFAULT 0,
  branch_id uuid,
  latitude numeric,
  longitude numeric,
  location_captured_at timestamp with time zone,
  current_task_id uuid,
  case_status text DEFAULT 'active'::text,
  closed_at timestamp with time zone,
  closed_reason text,
  last_task_id uuid,
  receipt_signed_legal_costs boolean NOT NULL DEFAULT false,
  legal_manager_fees numeric NOT NULL DEFAULT 0,
  required_amount numeric DEFAULT 0,
  branch_list_id uuid,
  case_type text NOT NULL DEFAULT 'civil'::text CHECK (case_type = ANY (ARRAY['civil'::text, 'criminal'::text])),
  assignment_note text,
  payment_type text CHECK (payment_type IS NULL OR (payment_type = ANY (ARRAY['daily'::text, 'weekly'::text, 'monthly'::text]))),
  payment_location text CHECK (payment_location IS NULL OR (payment_location = ANY (ARRAY['company'::text, 'execution'::text]))),
  duplicate_flagged_at timestamp with time zone,
  duplicate_flagged_by uuid,
  CONSTRAINT debtors_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.legal_cases (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  debtor_id uuid NOT NULL,
  case_number text,
  file_number text,
  court_name text,
  judge_name text,
  case_stage text,
  case_status text,
  filing_date date,
  first_session_date date,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT legal_cases_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  debtor_id uuid NOT NULL,
  case_id uuid,
  assigned_to uuid,
  task_type task_type,
  task_status task_status NOT NULL DEFAULT 'new'::task_status,
  governorate text,
  court_name text,
  due_date date,
  admin_notes text,
  lawyer_notes text,
  legal_result text,
  completed_at timestamp with time zone,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  fee_status text DEFAULT 'pending'::text CHECK (fee_status IS NULL OR (fee_status = ANY (ARRAY['pending'::text, 'approved_pending_next'::text, 'payable'::text]))),
  completion_data jsonb DEFAULT '{}'::jsonb,
  priority text DEFAULT 'normal'::text CHECK (priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text])),
  acceptance_deadline date,
  completion_deadline date,
  given_up_at timestamp with time zone,
  give_up_reason text,
  accepted_at timestamp with time zone,
  reward_amount numeric DEFAULT 0,
  court_id uuid,
  execution_dept_id uuid,
  task_definition_id uuid,
  branch_id uuid,
  assigned_at timestamp with time zone,
  assignment_expires_at timestamp with time zone,
  acceptance_method text,
  assignment_rejected_by uuid,
  debtor_notified text NOT NULL DEFAULT 'unset'::text CHECK (debtor_notified = ANY (ARRAY['unset'::text, 'yes'::text, 'no'::text])),
  delegate_fee_status text NOT NULL DEFAULT 'none'::text CHECK (delegate_fee_status = ANY (ARRAY['none'::text, 'pending'::text, 'available'::text, 'withdrawn'::text])),
  hybrid_parent_task_id uuid,
  CONSTRAINT tasks_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.debtor_attachments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  debtor_id uuid NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  description text,
  uploaded_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT debtor_attachments_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.task_attachments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  description text,
  uploaded_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT task_attachments_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  debtor_id uuid NOT NULL,
  case_id uuid,
  task_id uuid,
  expense_type text,
  amount numeric NOT NULL DEFAULT 0,
  description text,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  branch_id uuid,
  status text DEFAULT 'pending_approval'::text,
  rejection_reason text,
  expense_type_id uuid,
  attachment_path text,
  gps_coords text,
  approved_at timestamp with time zone,
  approved_by uuid,
  wallet_credited_at timestamp with time zone,
  max_allowed_amount numeric,
  task_definition_expense_id uuid,
  wallet_deducted_at timestamp with time zone,
  lawyer_id uuid,
  CONSTRAINT expenses_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid DEFAULT auth.uid(),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  branch_id uuid,
  CONSTRAINT activity_logs_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.debtor_payments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  debtor_id uuid NOT NULL,
  lawyer_id uuid,
  task_id uuid,
  amount numeric NOT NULL,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  payment_method text,
  receipt_number text,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  branch_id uuid,
  client_request_id uuid,
  CONSTRAINT debtor_payments_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.lawyer_attachments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lawyer_id uuid NOT NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  description text,
  uploaded_by uuid DEFAULT auth.uid(),
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT lawyer_attachments_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.task_payment_receipts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL,
  lawyer_id uuid NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  notes text,
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  branch_id uuid,
  CONSTRAINT task_payment_receipts_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.lawyer_wallet_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lawyer_id uuid NOT NULL,
  type text NOT NULL CHECK (type = ANY (ARRAY['accountant_transfer'::text, 'approved_task_payment'::text, 'manual_adjustment'::text, 'fee_payout'::text, 'transfer_from_savings'::text, 'savings_withdrawal'::text, 'task_expense_deduction'::text, 'lawyer_expense_wallet_deduction'::text, 'task_fee'::text, 'legal_manager_task_bonus'::text, 'legal_manager_percentage_fee'::text, 'legal_manager_withdrawal'::text, 'legal_manager_manual_deposit'::text, 'legal_manager_manual_withdrawal'::text])),
  amount numeric NOT NULL,
  notes text,
  reference_id uuid,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  branch_id uuid,
  wallet lawyer_wallet_kind NOT NULL DEFAULT 'fees'::lawyer_wallet_kind,
  debtor_id uuid,
  task_definition_id uuid,
  source text,
  CONSTRAINT lawyer_wallet_transactions_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.debtor_notes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  debtor_id uuid NOT NULL,
  user_id uuid NOT NULL,
  message text,
  attachment_url text,
  attachment_name text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT debtor_notes_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.task_required_fields (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  task_definition_id uuid NOT NULL,
  field_key text NOT NULL,
  field_type text NOT NULL CHECK (field_type = ANY (ARRAY['note'::text, 'image'::text, 'pdf'::text, 'decision_number'::text, 'case_number'::text, 'date'::text, 'gps'::text, 'receipt'::text, 'legal_result'::text, 'text'::text, 'number'::text])),
  field_label text,
  is_required boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT task_required_fields_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.lawyer_payout_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  lawyer_id uuid NOT NULL,
  branch_id uuid,
  title text NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0::numeric),
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  notes text,
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  wallet_kind text NOT NULL DEFAULT 'fees'::text CHECK (wallet_kind = ANY (ARRAY['fees'::text, 'savings'::text])),
  CONSTRAINT lawyer_payout_requests_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.task_definition_expenses (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  task_definition_id uuid NOT NULL,
  name text NOT NULL,
  max_amount numeric NOT NULL DEFAULT 0 CHECK (max_amount > 0::numeric),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT task_definition_expenses_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.delegate_wallets (
  delegate_id uuid NOT NULL,
  pending_balance numeric NOT NULL DEFAULT 0,
  available_balance numeric NOT NULL DEFAULT 0,
  total_withdrawn numeric NOT NULL DEFAULT 0,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT delegate_wallets_pkey PRIMARY KEY (delegate_id)
);

CREATE TABLE IF NOT EXISTS public.delegate_wallet_transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL,
  type text NOT NULL CHECK (type = ANY (ARRAY['delegate_address_fee_pending'::text, 'delegate_fee_released'::text, 'delegate_fee_rehold'::text, 'delegate_wallet_withdrawal'::text])),
  amount numeric NOT NULL,
  task_id uuid,
  notes text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT delegate_wallet_transactions_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.criminal_cases (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  case_number text,
  case_year smallint,
  court text,
  crime_type text,
  client_name text NOT NULL,
  client_side text NOT NULL CHECK (client_side = ANY (ARRAY['plaintiff'::text, 'defendant'::text])),
  opposing_party text,
  governorate text,
  branch_id uuid NOT NULL,
  assigned_lawyer_id uuid,
  status criminal_case_status NOT NULL DEFAULT 'open'::criminal_case_status,
  opened_at date,
  closed_at timestamp with time zone,
  notes text,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_cases_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.criminal_case_task_definitions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  label text NOT NULL,
  fee_amount numeric NOT NULL DEFAULT 0 CHECK (fee_amount >= 0::numeric),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_case_task_definitions_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.criminal_case_required_fields (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  task_definition_id uuid NOT NULL,
  field_key text NOT NULL,
  field_type text NOT NULL DEFAULT 'text'::text,
  field_label text,
  is_required boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_case_required_fields_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.criminal_case_task_expense_limits (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  task_definition_id uuid NOT NULL,
  name text NOT NULL,
  max_amount numeric NOT NULL CHECK (max_amount > 0::numeric),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_case_task_expense_limits_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.criminal_case_tasks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  criminal_case_id uuid NOT NULL,
  task_definition_id uuid,
  task_status criminal_task_status NOT NULL DEFAULT 'assigned'::criminal_task_status,
  assigned_to uuid,
  branch_id uuid NOT NULL,
  priority text NOT NULL DEFAULT 'normal'::text CHECK (priority = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text])),
  due_date date,
  assignment_expires_at timestamp with time zone,
  accepted_at timestamp with time zone,
  assigned_at timestamp with time zone,
  admin_notes text,
  lawyer_notes text,
  legal_result text,
  completion_data jsonb,
  completed_at timestamp with time zone,
  reward_amount numeric NOT NULL DEFAULT 0 CHECK (reward_amount >= 0::numeric),
  fee_status text NOT NULL DEFAULT 'pending'::text CHECK (fee_status = ANY (ARRAY['pending'::text, 'released'::text])),
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_case_tasks_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.criminal_case_expenses (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  criminal_case_id uuid NOT NULL,
  criminal_case_task_id uuid,
  task_expense_limit_id uuid,
  amount numeric NOT NULL CHECK (amount > 0::numeric),
  description text,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'pending_approval'::text CHECK (status = ANY (ARRAY['pending_approval'::text, 'approved'::text, 'rejected'::text])),
  max_allowed_amount numeric,
  lawyer_id uuid,
  wallet_deducted_at timestamp with time zone,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_case_expenses_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.payment_noncompliance_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  debtor_id uuid NOT NULL,
  branch_id uuid,
  source_task_id uuid,
  requested_by uuid NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  rejection_reason text,
  created_task_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT payment_noncompliance_requests_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.criminal_debtor_details (
  debtor_id uuid NOT NULL,
  job_title text,
  current_address text,
  incident_date date,
  charge_type text,
  contract_guarantor_status text CHECK (contract_guarantor_status = ANY (ARRAY['yes'::text, 'no'::text, 'contract_only'::text])),
  first_witness_name text,
  second_witness_name text,
  documents_contract_file_path text,
  petition_file_path text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_debtor_details_pkey PRIMARY KEY (debtor_id)
);

CREATE TABLE IF NOT EXISTS public.criminal_import_runs (
  id uuid NOT NULL,
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'completed'::text,
  result jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT criminal_import_runs_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.task_definition_links (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  parent_definition_id uuid NOT NULL,
  linked_definition_id uuid NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_optional boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT task_definition_links_pkey PRIMARY KEY (id)
);

-- FKs

DO $$ BEGIN ALTER TABLE public.profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.profiles ADD CONSTRAINT profiles_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.profiles ADD CONSTRAINT profiles_branch_list_id_fkey FOREIGN KEY (branch_list_id) REFERENCES public.branch_lists(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtors ADD CONSTRAINT debtors_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtors ADD CONSTRAINT debtors_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtors ADD CONSTRAINT debtors_current_task_id_fkey FOREIGN KEY (current_task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtors ADD CONSTRAINT debtors_last_task_id_fkey FOREIGN KEY (last_task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtors ADD CONSTRAINT debtors_branch_list_id_fkey FOREIGN KEY (branch_list_id) REFERENCES public.branch_lists(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtors ADD CONSTRAINT debtors_duplicate_flagged_by_fkey FOREIGN KEY (duplicate_flagged_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.legal_cases ADD CONSTRAINT legal_cases_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.legal_cases ADD CONSTRAINT legal_cases_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.legal_cases(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_court_id_fkey FOREIGN KEY (court_id) REFERENCES public.courts(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_execution_dept_id_fkey FOREIGN KEY (execution_dept_id) REFERENCES public.execution_departments(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_assignment_rejected_by_fkey FOREIGN KEY (assignment_rejected_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.tasks ADD CONSTRAINT tasks_hybrid_parent_task_id_fkey FOREIGN KEY (hybrid_parent_task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_attachments ADD CONSTRAINT debtor_attachments_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_attachments ADD CONSTRAINT debtor_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_attachments ADD CONSTRAINT task_attachments_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_attachments ADD CONSTRAINT task_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.legal_cases(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_expense_type_id_fkey FOREIGN KEY (expense_type_id) REFERENCES public.expense_types(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES auth.users(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expenses ADD CONSTRAINT expenses_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.activity_logs ADD CONSTRAINT activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.activity_logs ADD CONSTRAINT activity_logs_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_payments ADD CONSTRAINT debtor_payments_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_payments ADD CONSTRAINT debtor_payments_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_payments ADD CONSTRAINT debtor_payments_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_payments ADD CONSTRAINT debtor_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_payments ADD CONSTRAINT debtor_payments_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_attachments ADD CONSTRAINT lawyer_attachments_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_attachments ADD CONSTRAINT lawyer_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_definitions ADD CONSTRAINT task_definitions_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_payment_receipts ADD CONSTRAINT task_payment_receipts_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_payment_receipts ADD CONSTRAINT task_payment_receipts_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_payment_receipts ADD CONSTRAINT task_payment_receipts_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_payment_receipts ADD CONSTRAINT task_payment_receipts_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_wallet_transactions ADD CONSTRAINT lawyer_wallet_transactions_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_wallet_transactions ADD CONSTRAINT lawyer_wallet_transactions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_wallet_transactions ADD CONSTRAINT lawyer_wallet_transactions_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_wallet_transactions ADD CONSTRAINT lawyer_wallet_transactions_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_wallet_transactions ADD CONSTRAINT lawyer_wallet_transactions_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_notes ADD CONSTRAINT debtor_notes_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.debtor_notes ADD CONSTRAINT debtor_notes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.courts ADD CONSTRAINT courts_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.execution_departments ADD CONSTRAINT execution_departments_court_id_fkey FOREIGN KEY (court_id) REFERENCES public.courts(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.execution_departments ADD CONSTRAINT execution_departments_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_required_fields ADD CONSTRAINT task_required_fields_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.expense_types ADD CONSTRAINT expense_types_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_payout_requests ADD CONSTRAINT lawyer_payout_requests_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_payout_requests ADD CONSTRAINT lawyer_payout_requests_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.lawyer_payout_requests ADD CONSTRAINT lawyer_payout_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_definition_expenses ADD CONSTRAINT task_definition_expenses_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.branch_lists ADD CONSTRAINT branch_lists_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.delegate_wallets ADD CONSTRAINT delegate_wallets_delegate_id_fkey FOREIGN KEY (delegate_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.delegate_wallet_transactions ADD CONSTRAINT delegate_wallet_transactions_delegate_id_fkey FOREIGN KEY (delegate_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.delegate_wallet_transactions ADD CONSTRAINT delegate_wallet_transactions_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.delegate_wallet_transactions ADD CONSTRAINT delegate_wallet_transactions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_cases ADD CONSTRAINT criminal_cases_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_cases ADD CONSTRAINT criminal_cases_assigned_lawyer_id_fkey FOREIGN KEY (assigned_lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_cases ADD CONSTRAINT criminal_cases_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_task_definitions ADD CONSTRAINT criminal_case_task_definitions_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_required_fields ADD CONSTRAINT criminal_case_required_fields_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.criminal_case_task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_task_expense_limits ADD CONSTRAINT criminal_case_task_expense_limits_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.criminal_case_task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_tasks ADD CONSTRAINT criminal_case_tasks_criminal_case_id_fkey FOREIGN KEY (criminal_case_id) REFERENCES public.criminal_cases(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_tasks ADD CONSTRAINT criminal_case_tasks_task_definition_id_fkey FOREIGN KEY (task_definition_id) REFERENCES public.criminal_case_task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_tasks ADD CONSTRAINT criminal_case_tasks_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_tasks ADD CONSTRAINT criminal_case_tasks_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_tasks ADD CONSTRAINT criminal_case_tasks_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_expenses ADD CONSTRAINT criminal_case_expenses_criminal_case_id_fkey FOREIGN KEY (criminal_case_id) REFERENCES public.criminal_cases(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_expenses ADD CONSTRAINT criminal_case_expenses_criminal_case_task_id_fkey FOREIGN KEY (criminal_case_task_id) REFERENCES public.criminal_case_tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_expenses ADD CONSTRAINT criminal_case_expenses_task_expense_limit_id_fkey FOREIGN KEY (task_expense_limit_id) REFERENCES public.criminal_case_task_expense_limits(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_expenses ADD CONSTRAINT criminal_case_expenses_lawyer_id_fkey FOREIGN KEY (lawyer_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_case_expenses ADD CONSTRAINT criminal_case_expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.payment_noncompliance_requests ADD CONSTRAINT payment_noncompliance_requests_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.payment_noncompliance_requests ADD CONSTRAINT payment_noncompliance_requests_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.payment_noncompliance_requests ADD CONSTRAINT payment_noncompliance_requests_source_task_id_fkey FOREIGN KEY (source_task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.payment_noncompliance_requests ADD CONSTRAINT payment_noncompliance_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.payment_noncompliance_requests ADD CONSTRAINT payment_noncompliance_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.payment_noncompliance_requests ADD CONSTRAINT payment_noncompliance_requests_created_task_id_fkey FOREIGN KEY (created_task_id) REFERENCES public.tasks(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_debtor_details ADD CONSTRAINT criminal_debtor_details_debtor_id_fkey FOREIGN KEY (debtor_id) REFERENCES public.debtors(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.criminal_import_runs ADD CONSTRAINT criminal_import_runs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_definition_links ADD CONSTRAINT task_definition_links_parent_definition_id_fkey FOREIGN KEY (parent_definition_id) REFERENCES public.task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;

DO $$ BEGIN ALTER TABLE public.task_definition_links ADD CONSTRAINT task_definition_links_linked_definition_id_fkey FOREIGN KEY (linked_definition_id) REFERENCES public.task_definitions(id); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;