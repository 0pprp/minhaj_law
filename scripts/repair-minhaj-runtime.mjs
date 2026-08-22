/**
 * إصلاح تشغيل المنهاج الذهبي على السيرفر:
 * - باكتات التخزين
 * - جدول lawyer_attachments إن نقص
 * - ملفات profiles الناقصة لحسابات Auth موجودة
 * - سياسات قراءة الفروع للطاقم
 *
 * التشغيل من مجلد المشروع:
 *   node scripts/repair-minhaj-runtime.mjs
 */
import { readFileSync } from 'fs'
import pg from 'pg'
import { createClient } from '@supabase/supabase-js'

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
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

async function ensureBuckets() {
  const buckets = ['task-files', 'debtor-files', 'lawyer-files']
  const { data: existing, error } = await admin.storage.listBuckets()
  if (error) throw new Error('listBuckets: ' + error.message)
  const have = new Set((existing || []).map(b => b.id || b.name))
  for (const b of buckets) {
    if (have.has(b)) {
      console.log('BUCKET_OK', b)
      continue
    }
    const { error: cErr } = await admin.storage.createBucket(b, {
      public: false,
      fileSizeLimit: 15 * 1024 * 1024,
    })
    if (cErr) console.log('BUCKET_FAIL', b, cErr.message)
    else console.log('BUCKET_CREATED', b)
  }
}

async function ensureSql() {
  if (!env.DATABASE_URL) {
    console.log('SKIP_SQL: no DATABASE_URL')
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

async function backfillMissingProfiles() {
  const { data: listed, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
  if (error) throw new Error('listUsers: ' + error.message)
  let fixed = 0
  for (const u of listed?.users ?? []) {
    const { data: prof } = await admin.from('profiles').select('id').eq('id', u.id).maybeSingle()
    if (prof) continue
    const meta = u.user_metadata || {}
    const email = (u.email || '').toLowerCase()
    const username =
      (typeof meta.username === 'string' && meta.username.trim())
      || (email.includes('@') ? email.split('@')[0] : `user_${u.id.slice(0, 8)}`)
    const payload = {
      id: u.id,
      username: String(username).toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 50) || `u_${u.id.slice(0, 8)}`,
      full_name: meta.full_name || username,
      role: meta.role || 'lawyer',
      is_active: true,
      lawyer_type: 'normal',
      accountant_type: 'branch',
      case_type: 'civil',
      can_access_civil: true,
      can_access_criminal: false,
    }
    const { error: upErr } = await admin.from('profiles').upsert(payload, { onConflict: 'id' })
    if (upErr) console.log('PROFILE_BACKFILL_FAIL', u.id.slice(0, 8), upErr.message)
    else {
      fixed++
      console.log('PROFILE_BACKFILL_OK', payload.username, payload.role)
    }
  }
  console.log('BACKFILL_DONE', fixed)
}

await ensureBuckets()
await ensureSql()
await backfillMissingProfiles()
console.log('REPAIR_COMPLETE')
