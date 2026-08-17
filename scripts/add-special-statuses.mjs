import pg from 'pg'
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
await c.query(`
CREATE TABLE IF NOT EXISTS public.special_statuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid REFERENCES public.branches(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_special_statuses_branch_id ON public.special_statuses(branch_id);
ALTER TABLE public.debtors
  ADD COLUMN IF NOT EXISTS special_status_id uuid REFERENCES public.special_statuses(id) ON DELETE SET NULL;
`)
console.log('special_status_ok')
await c.end()