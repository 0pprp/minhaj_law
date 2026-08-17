import { readFileSync } from 'fs'
import pg from 'pg'

const rawLine = readFileSync('.env.local', 'utf8')
  .split(/\r?\n/)
  .find(l => l.startsWith('DATABASE_URL='))
const val = rawLine.slice('DATABASE_URL='.length)
console.log('RAW_STARTS_QUOTE', val.startsWith('"') || val.startsWith("'") ? 'yes' : 'no')
console.log('RAW_ENDS_QUOTE', val.endsWith('"') || val.endsWith("'") ? 'yes' : 'no')
console.log('RAW_HAS_SPACE', /\s/.test(val) ? 'yes' : 'no')
console.log('RAW_LEN', val.length)

const base = process.env.DATABASE_URL
const u = new URL(base)
console.log('USER', u.username)
console.log('HOST', u.hostname)
console.log('PORT', u.port)
console.log('PASS_LEN', u.password.length)

const variants = [
  { name: 'as_is', cs: base },
  { name: 'sslmode', cs: base + (base.includes('?') ? '&' : '?') + 'sslmode=require' },
  { name: 'port6543', cs: base.replace(':5432/', ':6543/') },
  { name: 'port6543_ssl', cs: base.replace(':5432/', ':6543/') + (base.includes('?') ? '&' : '?') + 'sslmode=require' },
]

for (const v of variants) {
  const c = new pg.Client({ connectionString: v.cs, ssl: { rejectUnauthorized: false } })
  try {
    await c.connect()
    const r = await c.query('select current_user')
    console.log('OK', v.name, r.rows[0].current_user)
    await c.end()
    process.exit(0)
  } catch (e) {
    console.log('FAIL', v.name, String(e.message).slice(0, 140))
    try { await c.end() } catch {}
  }
}
process.exit(1)