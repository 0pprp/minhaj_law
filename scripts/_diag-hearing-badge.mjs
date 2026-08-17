import { readFileSync } from 'fs'
import pg from 'pg'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(readFileSync('.env.local','utf8').split(/\r?\n/).filter(l=>l&&!l.trim().startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}))
const c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await c.connect()
const cols = await c.query(`
  select column_name from information_schema.columns
  where table_schema='public' and table_name='debtors'
    and column_name in ('first_hearing_date','special_status_id','current_task_id','case_type','case_status')
  order by column_name
`)
console.log('debtor_cols', cols.rows.map(r=>r.column_name))

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth:{autoRefreshToken:false,persistSession:false}})
const { data: defs } = await admin.from('task_definitions').select('id').eq('task_type','pleading').eq('is_active',true).limit(3)
console.log('pleading_defs', defs?.length)
const defIds = (defs??[]).map(d=>d.id)
const { count, error } = await admin.from('debtors').select('id, current_task:tasks!current_task_id!inner(id)', { count:'exact', head:true }).not('first_hearing_date','is',null).in('current_task.task_definition_id', defIds.length?defIds:['00000000-0000-0000-0000-000000000000'])
console.log('query_err', error)
console.log('count', count)
await c.end()