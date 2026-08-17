import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'
const env = Object.fromEntries(readFileSync('.env.local','utf8').split(/\r?\n/).filter(l=>l&&!l.trim().startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,'')]}))
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken:false, persistSession:false }})
const { data: b } = await admin.from('branches').select('id,name,is_active').order('name')
console.log('branches', b?.map(x => `${x.name}:${x.is_active}`))
const { count } = await admin.from('task_definitions').select('id', { count: 'exact', head: true })
console.log('defs_count', count)
const { data: sample } = await admin.from('task_definitions').select('task_type,label,fee_amount,case_type').eq('case_type','civil').limit(20)
console.log('civil_sample', sample)