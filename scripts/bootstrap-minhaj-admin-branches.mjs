/**
 * إعداد المنهاج الذهبي:
 * - مدير aqeel1 / aqeel1
 * - فروع: الرصافة، الكرخ، العمارة، الكوت
 * - نسخ مهام المدني من tmp-civil-defs-from-qalat.json
 */
import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'

const BRANCHES = ['الرصافة', 'الكرخ', 'العمارة', 'الكوت']
const ADMIN_USER = 'aqeel1'
const ADMIN_PASS = 'aqeel1'
const INTERNAL_EMAIL_DOMAIN = 'internal.minhaj.local'
function usernameToInternalEmail(username) {
  return `${username.trim().toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`
}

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

const civilDefs = JSON.parse(readFileSync('tmp-civil-defs-from-qalat.json', 'utf8'))

async function ensureAdmin() {
  const email = usernameToInternalEmail(ADMIN_USER)
  const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 })
  const users = listed?.users ?? []
  let user = users.find(u => (u.email || '').toLowerCase() === email)
    || users.find(u => (u.email || '').toLowerCase().includes('ahmedalsaedi'))
    || users[0]

  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: ADMIN_PASS,
      email_confirm: true,
      user_metadata: { full_name: 'عقيل', username: ADMIN_USER },
    })
    if (error) throw new Error('createUser: ' + error.message)
    user = data.user
    console.log('AUTH_CREATED', user.id)
  } else {
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      email,
      password: ADMIN_PASS,
      email_confirm: true,
      user_metadata: { ...(user.user_metadata || {}), full_name: 'عقيل', username: ADMIN_USER },
    })
    if (error) throw new Error('updateUser: ' + error.message)
    console.log('AUTH_UPDATED', user.id.slice(0, 8))
  }

  const { error: pErr } = await admin.from('profiles').upsert({
    id: user.id,
    full_name: 'عقيل',
    username: ADMIN_USER,
    role: 'admin',
    is_active: true,
    case_type: 'civil',
    can_access_civil: true,
    can_access_criminal: true,
    lawyer_type: 'normal',
    accountant_type: 'branch',
    branch_id: null,
  }, { onConflict: 'id' })
  if (pErr) throw new Error('profile: ' + pErr.message)
  console.log('ADMIN_PROFILE_OK', ADMIN_USER)
  return user.id
}

async function ensureBranches() {
  const { data: existing } = await admin.from('branches').select('id, name, is_active')
  const byName = new Map((existing ?? []).map(b => [b.name.trim(), b]))

  // تعطيل الفروع القديمة غير المطلوبة
  for (const b of existing ?? []) {
    if (!BRANCHES.includes(b.name.trim()) && b.is_active) {
      await admin.from('branches').update({ is_active: false }).eq('id', b.id)
      console.log('DEACTIVATE', b.name)
    }
  }

  const result = []
  for (const name of BRANCHES) {
    const found = byName.get(name)
    if (found) {
      if (!found.is_active) {
        await admin.from('branches').update({ is_active: true }).eq('id', found.id)
      }
      result.push({ id: found.id, name })
      console.log('BRANCH_OK', name)
    } else {
      const { data, error } = await admin
        .from('branches')
        .insert({ name, is_active: true })
        .select('id, name')
        .single()
      if (error) throw new Error('branch ' + name + ': ' + error.message)
      result.push(data)
      console.log('BRANCH_CREATED', name)
    }
  }
  return result
}

async function seedCivilForBranch(branch) {
  let created = 0
  let updated = 0
  for (const def of civilDefs) {
    const { data: existing } = await admin
      .from('task_definitions')
      .select('id')
      .eq('branch_id', branch.id)
      .eq('task_type', def.task_type)
      .maybeSingle()

    let defId = existing?.id
    const payload = {
      branch_id: branch.id,
      task_type: def.task_type,
      label: def.label,
      fee_amount: Number(def.fee_amount) || 0,
      sort_order: Number(def.sort_order) || 0,
      required_fields: def.required_fields ?? [],
      allows_expenses: Boolean(def.allows_expenses),
      is_hybrid: Boolean(def.is_hybrid),
      case_type: 'civil',
      is_active: true,
    }

    if (!defId) {
      const { data: inserted, error } = await admin
        .from('task_definitions')
        .insert(payload)
        .select('id')
        .single()
      if (error) throw new Error(`def ${branch.name}/${def.task_type}: ${error.message}`)
      defId = inserted.id
      created++
    } else {
      const { error } = await admin.from('task_definitions').update(payload).eq('id', defId)
      if (error) throw new Error(`upd ${branch.name}/${def.task_type}: ${error.message}`)
      updated++
    }

    // required fields
    await admin.from('task_required_fields').delete().eq('task_definition_id', defId)
    const fields = def.task_required_fields ?? []
    if (fields.length) {
      const { error } = await admin.from('task_required_fields').insert(
        fields.map(f => ({
          task_definition_id: defId,
          field_key: f.field_key,
          field_type: f.field_type,
          field_label: f.field_label,
          is_required: f.is_required !== false,
          sort_order: f.sort_order ?? 0,
        })),
      )
      if (error) throw new Error(`fields ${def.task_type}: ${error.message}`)
    }

    // expenses
    await admin.from('task_definition_expenses').delete().eq('task_definition_id', defId)
    const exps = def.task_definition_expenses ?? []
    if (exps.length) {
      const { error } = await admin.from('task_definition_expenses').insert(
        exps.map(e => ({
          task_definition_id: defId,
          name: e.name,
          max_amount: Number(e.max_amount) || 0,
          sort_order: e.sort_order ?? 0,
        })),
      )
      if (error) throw new Error(`exps ${def.task_type}: ${error.message}`)
    }
  }
  console.log('CIVIL_SEEDED', branch.name, { created, updated, total: civilDefs.length })
}

async function main() {
  await ensureAdmin()
  const branches = await ensureBranches()
  for (const b of branches) {
    await seedCivilForBranch(b)
  }
  console.log('DONE')
}

main().catch(e => {
  console.error(e)
  process.exit(1)
})
