import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'

function loadEnv(path) {
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter(l => l && !l.trim().startsWith('#') && l.includes('='))
      .map(l => {
        const i = l.indexOf('=')
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]
      }),
  )
}

const qalat = loadEnv('C:/GitHub/qalat aldhaman law/.env.local')
const src = createClient(qalat.NEXT_PUBLIC_SUPABASE_URL, qalat.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

// Pick a branch that has many civil defs
const { data: branches } = await src.from('branches').select('id, name').eq('is_active', true)
let best = null
let bestCount = 0
for (const b of branches ?? []) {
  const { count } = await src
    .from('task_definitions')
    .select('id', { count: 'exact', head: true })
    .eq('branch_id', b.id)
    .eq('case_type', 'civil')
    .eq('is_active', true)
  if ((count ?? 0) > bestCount) {
    bestCount = count ?? 0
    best = b
  }
}
console.log('source_branch', best?.name, 'civil_count', bestCount)
if (!best) process.exit(1)

const { data: defs, error } = await src
  .from('task_definitions')
  .select('task_type, label, fee_amount, sort_order, required_fields, allows_expenses, is_hybrid, case_type, is_active, task_required_fields(field_key, field_type, field_label, is_required, sort_order), task_definition_expenses(name, max_amount, sort_order)')
  .eq('branch_id', best.id)
  .eq('case_type', 'civil')
  .eq('is_active', true)
  .order('sort_order')

if (error) {
  console.error(error.message)
  // fallback without embed
  const { data: defs2, error: e2 } = await src
    .from('task_definitions')
    .select('id, task_type, label, fee_amount, sort_order, required_fields, allows_expenses, is_hybrid, case_type, is_active')
    .eq('branch_id', best.id)
    .eq('case_type', 'civil')
    .eq('is_active', true)
    .order('sort_order')
  if (e2) { console.error(e2.message); process.exit(1) }
  for (const d of defs2 ?? []) {
    const { data: fields } = await src.from('task_required_fields').select('field_key, field_type, field_label, is_required, sort_order').eq('task_definition_id', d.id)
    const { data: exps } = await src.from('task_definition_expenses').select('name, max_amount, sort_order').eq('task_definition_id', d.id)
    d.task_required_fields = fields ?? []
    d.task_definition_expenses = exps ?? []
  }
  console.log(JSON.stringify(defs2, null, 2))
  process.exit(0)
}
console.log('defs', defs?.length)
console.log(JSON.stringify(defs?.map(d => ({ t: d.task_type, l: d.label, f: d.fee_amount, fields: d.task_required_fields?.length, exps: d.task_definition_expenses?.length })), null, 2))
// write full dump
import { writeFileSync } from 'fs'
writeFileSync('tmp-civil-defs-from-qalat.json', JSON.stringify(defs, null, 2))
console.log('wrote tmp-civil-defs-from-qalat.json')