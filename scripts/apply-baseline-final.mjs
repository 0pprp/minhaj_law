import { readFileSync, writeFileSync } from 'fs'
import pg from 'pg'

let s = readFileSync('supabase/schema-baseline-repaired.sql', 'utf8')
s = s.replace(/\s+NOT VALID\b/g, '')
writeFileSync('supabase/schema-baseline-repaired.sql', s)

const fkAt = s.indexOf('-- FKs')
const head = s.slice(0, fkAt)
const fksPart = s.slice(fkAt + 6)
const names = [...head.matchAll(/CREATE TABLE IF NOT EXISTS public\.(\w+)/g)].map(m => m[1])

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await client.connect()
await client.query('BEGIN')
try {
  for (const n of [...names].reverse()) {
    await client.query(`DROP TABLE IF EXISTS public.${n} CASCADE`)
  }

  let i = 0
  while (i < head.length) {
    while (i < head.length && /\s/.test(head[i])) i++
    if (i >= head.length) break
    let end
    if (head.startsWith('DO $$', i)) {
      end = head.indexOf('END $$;', i)
      if (end < 0) throw new Error('bad do block at ' + i)
      end += 'END $$;'.length
      await client.query(head.slice(i, end))
    } else if (head.startsWith('CREATE TABLE', i)) {
      end = head.indexOf(');', i)
      if (end < 0) throw new Error('bad create at ' + i)
      end += 2
      const stmt = head.slice(i, end)
      const n = stmt.match(/public\.(\w+)/)[1]
      process.stdout.write('CREATE ' + n + ' ... ')
      await client.query(stmt)
      console.log('OK')
    } else {
      throw new Error('unexpected at ' + i + ': ' + JSON.stringify(head.slice(i, i + 60)))
    }
    i = end
  }

  const fkStmts = [...fksPart.matchAll(/DO \$\$[\s\S]*?END \$\$;/g)].map(m => m[0])
  let ok = 0
  let fail = 0
  for (const fk of fkStmts) {
    try {
      await client.query(fk)
      ok++
    } catch (e) {
      fail++
      console.log('FK_SKIP', String(e.message).slice(0, 100))
    }
  }
  await client.query('COMMIT')
  console.log('BASELINE_DONE', { ok, fail, tables: names.length })
} catch (e) {
  await client.query('ROLLBACK')
  console.error('FAIL', e.message)
  process.exit(1)
} finally {
  await client.end()
}