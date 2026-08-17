import { readFileSync } from 'fs'
import pg from 'pg'
const env = Object.fromEntries(readFileSync('.env.local','utf8').split(/\r?\n/).filter(l=>l&&!l.trim().startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}))
const c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
const pols = await c.query(`
  select polname, polcmd::text, polroles::text
  from pg_policy p
  join pg_class c on c.oid = p.polrelid
  where c.relname = 'profiles'
`)
console.log('policy_count', pols.rows.length)
console.log(pols.rows)

// Ensure basic self-read + admin read policies exist
await c.query(`
DO $$ BEGIN
  -- authenticated users can read own profile
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    WHERE c.relname = 'profiles' AND p.polname = 'profiles_select_own'
  ) THEN
    CREATE POLICY profiles_select_own ON public.profiles
      FOR SELECT TO authenticated
      USING (id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policy p
    JOIN pg_class c ON c.oid = p.polrelid
    WHERE c.relname = 'profiles' AND p.polname = 'profiles_select_staff'
  ) THEN
    CREATE POLICY profiles_select_staff ON public.profiles
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles me
          WHERE me.id = auth.uid()
            AND me.is_active IS DISTINCT FROM false
            AND me.role IN ('admin','employee','accountant','viewer','criminal_legal_manager','payment_follow_up','chief_accountant')
        )
      );
  END IF;
END $$;
`)
console.log('policies_ensured')

const after = await c.query(`
  select polname from pg_policy p
  join pg_class c on c.oid = p.polrelid
  where c.relname = 'profiles'
`)
console.log('after', after.rows.map(r => r.polname))
await c.end()