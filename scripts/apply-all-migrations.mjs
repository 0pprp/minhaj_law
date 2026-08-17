/**
 * يطبّق ملفات supabase/migrations/*.sql بالترتيب على DATABASE_URL
 * الاستخدام: node --env-file=.env.local scripts/apply-all-migrations.mjs
 */
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import pg from 'pg'

const url = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL
if (!url) {
  console.error('DATABASE_URL ناقص في البيئة')
  process.exit(1)
}

const client = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
})

const dir = join(process.cwd(), 'supabase', 'migrations')
const files = readdirSync(dir)
  .filter(f => f.endsWith('.sql'))
  .sort()

await client.connect()
console.log(`connected — ${files.length} migrations`)

await client.query(`
  CREATE TABLE IF NOT EXISTS public._minhaj_schema_migrations (
    id text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  );
`)

const { rows: doneRows } = await client.query(
  'SELECT id FROM public._minhaj_schema_migrations',
)
const done = new Set(doneRows.map(r => r.id))

let applied = 0
let skipped = 0
for (const file of files) {
  if (done.has(file)) {
    skipped++
    continue
  }
  const sql = readFileSync(join(dir, file), 'utf8')
  process.stdout.write(`→ ${file} ... `)
  try {
    await client.query('BEGIN')
    await client.query(sql)
    await client.query(
      'INSERT INTO public._minhaj_schema_migrations (id) VALUES ($1)',
      [file],
    )
    await client.query('COMMIT')
    console.log('OK')
    applied++
  } catch (e) {
    const msg = String(e.message || e)
    if (/already exists|duplicate_object|already a member/i.test(msg)) {
      await client.query('ROLLBACK').catch(() => {})
      await client.query('BEGIN')
      // re-run is unsafe; mark applied and continue
      await client.query('INSERT INTO public._minhaj_schema_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING', [file])
      await client.query('COMMIT')
      console.log('SKIP_EXISTS')
      applied++
      continue
    }
    await client.query('ROLLBACK').catch(() => {})
    console.log('FAIL')
    console.error(msg.slice(0, 500))
    await client.end()
    process.exit(1)
  }
}

console.log(`done — applied=${applied} skipped=${skipped}`)
await client.end()
