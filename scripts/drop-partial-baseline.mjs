import pg from 'pg'
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await client.connect()
const tables = ['branch_lists','branches','profiles']
for (const t of tables) {
  await client.query(`DROP TABLE IF EXISTS public.${t} CASCADE`)
  console.log('dropped', t)
}
await client.end()