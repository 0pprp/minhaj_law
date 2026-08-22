/**
 * إصلاح تشغيل المنهاج الذهبي على السيرفر (بدون supabase realtime / WebSocket).
 * يعمل على Node 20 عبر fetch + pg فقط.
 *
 *   node scripts/repair-minhaj-runtime.mjs
 */
import { readFileSync } from 'fs'
import pg from 'pg'

function loadEnv() {
  return Object.fromEntries(
    readFileSync('.env.local', 'utf8')
      .split(/\r?\n/)
      .filter(l => l && !l.trim().startsWith('#') && l.includes('='))
      .map(l => {
        const i = l.indexOf('=')
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]
      }),
  )
}

const env = loadEnv()
const base = String(env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
if (!base || !serviceKey) {
  console.error('FAIL: missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const headers = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`,
  'Content-Type': 'application/json',
}

async function api(path, init = {}) {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers || {}) },
  })
  const text = await res.text()
  let json = null
  try { json = text ? JSON.parse(text) : null } catch { json = text }
  if (!res.ok) {
    const msg = typeof json === 'object' && json?.message ? json.message : text
    throw new Error(`${res.status} ${path}: ${msg}`)
  }
  return json
}

async function ensureBuckets() {
  const buckets = ['task-files', 'debtor-files', 'lawyer-files']
  const existing = await api('/storage/v1/bucket')
  const have = new Set((existing || []).map(b => b.id || b.name))
  for (const b of buckets) {
    if (have.has(b)) {
      console.log('BUCKET_OK', b)
      continue
    }
    try {
      await api('/storage/v1/bucket', {
        method: 'POST',
        body: JSON.stringify({
          id: b,
          name: b,
          public: false,
          file_size_limit: 15 * 1024 * 1024,
        }),
      })
      console.log('BUCKET_CREATED', b)
    } catch (e) {
      console.log('BUCKET_FAIL', b, e.message)
    }
  }
}

async function ensureSql() {
  if (!env.DATABASE_URL) {
    console.log('SKIP_SQL: no DATABASE_URL in .env.local')
    return
  }
  const c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await c.connect()
  await c.query(`
CREATE TABLE IF NOT EXISTS public.lawyer_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lawyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_size bigint,
  mime_type text,
  description text,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lawyer_attachments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lawyer_attachments_staff_all ON public.lawyer_attachments;
CREATE POLICY lawyer_attachments_staff_all ON public.lawyer_attachments
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (true);

ALTER TABLE public.branch_lists
  ADD COLUMN IF NOT EXISTS court_name text,
  ADD COLUMN IF NOT EXISTS execution_office text;

ALTER TABLE public.criminal_case_task_definitions
  ADD COLUMN IF NOT EXISTS actual_fee_amount numeric NOT NULL DEFAULT 0;

DROP POLICY IF EXISTS staff_branches_select ON public.branches;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'staff_can_read_branch'
  ) THEN
    EXECUTE $p$
      CREATE POLICY staff_branches_select ON public.branches
        FOR SELECT TO authenticated
        USING (public.staff_can_read_branch(id))
    $p$;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
`)
  console.log('SQL_OK')
  await c.end()
}

async function listAuthUsers() {
  const users = []
  for (let page = 1; page <= 10; page++) {
    const data = await api(`/auth/v1/admin/users?page=${page}&per_page=200`)
    const batch = data?.users || data || []
    if (!Array.isArray(batch) || batch.length === 0) break
    users.push(...batch)
    if (batch.length < 200) break
  }
  return users
}

async function backfillMissingProfiles() {
  if (!env.DATABASE_URL) {
    console.log('SKIP_BACKFILL: need DATABASE_URL')
    return
  }
  const c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await c.connect()
  const users = await listAuthUsers()
  let fixed = 0
  for (const u of users) {
    const { rows } = await c.query('SELECT id FROM public.profiles WHERE id = $1', [u.id])
    if (rows.length) continue
    const meta = u.user_metadata || {}
    const email = String(u.email || '').toLowerCase()
    let username =
      (typeof meta.username === 'string' && meta.username.trim())
      || (email.includes('@') ? email.split('@')[0] : `user_${String(u.id).slice(0, 8)}`)
    username = String(username).toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 50) || `u_${String(u.id).slice(0, 8)}`
    const role = meta.role || 'lawyer'
    try {
      await c.query(
        `INSERT INTO public.profiles (
           id, username, full_name, role, is_active,
           lawyer_type, accountant_type, case_type,
           can_access_civil, can_access_criminal
         ) VALUES ($1,$2,$3,$4,true,'normal','branch','civil',true,false)
         ON CONFLICT (id) DO NOTHING`,
        [u.id, username, meta.full_name || username, role],
      )
      fixed++
      console.log('PROFILE_BACKFILL_OK', username, role)
    } catch (e) {
      console.log('PROFILE_BACKFILL_FAIL', username, e.message)
    }
  }
  console.log('BACKFILL_DONE', fixed)
  await c.end()
}

try {
  await ensureBuckets()
  await ensureSql()
  await backfillMissingProfiles()
  console.log('REPAIR_COMPLETE')
} catch (e) {
  console.error('REPAIR_FAILED', e.message || e)
  process.exit(1)
}
