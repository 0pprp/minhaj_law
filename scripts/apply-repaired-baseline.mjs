import { readFileSync } from 'fs'
import pg from 'pg'
const full = readFileSync('supabase/schema-baseline-repaired.sql', 'utf8')
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await client.connect()

// Drop leftovers from failed attempt (empty-ish)
await client.query('BEGIN')
try {
  // Create enums section is DO blocks before first CREATE TABLE
  const firstCreate = full.indexOf('CREATE TABLE')
  const enums = full.slice(0, firstCreate)
  const rest = full.slice(firstCreate)
  await client.query(enums)

  const parts = rest.split(/\n(?=CREATE TABLE IF NOT EXISTS|\n-- FKs)/)
  let mode = 'tables'
  for (const part of parts) {
    const sql = part.trim()
    if (!sql) continue
    if (sql.startsWith('-- FKs')) { mode = 'fks'; continue }
    if (mode === 'tables' && sql.startsWith('CREATE TABLE')) {
      const name = sql.match(/public\.(\w+)/)?.[1]
      process.stdout.write('CREATE ' + name + ' ... ')
      await client.query(sql)
      console.log('OK')
    } else if (mode === 'fks') {
      for (const stmt of sql.split(';').map(x => x.trim()).filter(Boolean)) {
        try { await client.query(stmt); console.log('FK_OK') } catch (e) { console.log('FK_SKIP', e.message.slice(0,90)) }
      }
    }
  }
  await client.query('COMMIT')
  console.log('DONE')
} catch (e) {
  await client.query('ROLLBACK')
  console.error('FAIL', e.message)
  process.exit(1)
} finally {
  await client.end()
}