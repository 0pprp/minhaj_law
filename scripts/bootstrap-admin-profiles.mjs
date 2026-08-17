import { readFileSync } from 'fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .filter(l => l && !l.trim().startsWith('#') && l.includes('='))
    .map(l => {
      const i = l.indexOf('=')
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]
    }),
)

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const { data: listed, error: listErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 50 })
if (listErr) {
  console.error('LIST_FAIL', listErr.message)
  process.exit(1)
}

const users = listed?.users ?? []
console.log('auth_users', users.length)

const { data: profiles, error: pErr } = await admin.from('profiles').select('id, role, full_name, username')
if (pErr) {
  console.error('PROFILES_FAIL', pErr.message)
  process.exit(1)
}
console.log('profiles', (profiles ?? []).length)

const profileIds = new Set((profiles ?? []).map(p => p.id))
const missing = users.filter(u => !profileIds.has(u.id))
console.log('missing_profiles', missing.length)

for (const u of missing) {
  const email = u.email || ''
  const username = email.includes('@') ? email.split('@')[0] : `admin${u.id.slice(0, 6)}`
  const { error } = await admin.from('profiles').upsert({
    id: u.id,
    full_name: u.user_metadata?.full_name || username || 'مدير النظام',
    username: username.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 50) || 'admin',
    role: 'admin',
    is_active: true,
    case_type: 'civil',
    can_access_civil: true,
    can_access_criminal: true,
    lawyer_type: 'normal',
    accountant_type: 'branch',
  }, { onConflict: 'id' })
  if (error) console.error('UPSERT_FAIL', u.id, error.message)
  else console.log('ADMIN_PROFILE_OK', username, u.id.slice(0, 8))
}

// ensure at least one branch exists
const { data: branches } = await admin.from('branches').select('id, name').limit(5)
console.log('branches', (branches ?? []).map(b => b.name))
if (!(branches ?? []).length) {
  const { error } = await admin.from('branches').insert({ name: 'الفرع الرئيسي', is_active: true })
  console.log(error ? 'BRANCH_FAIL ' + error.message : 'BRANCH_CREATED')
}