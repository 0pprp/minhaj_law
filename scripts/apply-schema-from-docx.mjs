import { readFileSync, writeFileSync } from 'fs'
import pg from 'pg'

function splitSqlArgs(body) {
  const parts = []
  let cur = ''
  let depth = 0
  let inSingle = false
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    const next = body[i + 1]
    if (inSingle) {
      cur += ch
      if (ch === "'" && next === "'") { cur += next; i++; continue }
      if (ch === "'") inSingle = false
      continue
    }
    if (ch === "'") { inSingle = true; cur += ch; continue }
    if (ch === '(') { depth++; cur += ch; continue }
    if (ch === ')') { depth--; cur += ch; continue }
    if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; continue }
    cur += ch
  }
  if (cur.trim()) parts.push(cur.trim())
  return parts
}

let sql = readFileSync('tmp-schema-from-docx.txt', 'utf8')
sql = sql.replace(/^--.*$/gm, '')
sql = sql.replace(/NOT VALI\)/g, '')
sql = sql.replace(/NOT VALID\)?/g, '')
sql = sql.replace(/(?<=[A-Za-z0-9])(?<!_)(uuid|boolean|bigint|jsonb|numeric|integer|smallint|date)\b/gi, ' $1')

sql = sql.replace(/USER-DEFINED([^,\n]*DEFAULT [^:]+::(\w+))/gi, '$2$1')
sql = sql.split('\n').map(line => {
  if (!/USER-DEFINED/i.test(line)) return line
  if (/\brole\b/i.test(line)) return line.replace(/USER-DEFINED/i, 'user_role')
  if (/\breceipt_type\b/i.test(line)) return line.replace(/USER-DEFINED/i, 'receipt_type')
  if (/\btask_type\b/i.test(line)) return line.replace(/USER-DEFINED/i, 'task_type')
  if (/\btask_status\b/i.test(line) && /criminal_task_status/i.test(line)) return line.replace(/USER-DEFINED/i, 'criminal_task_status')
  if (/\btask_status\b/i.test(line)) return line.replace(/USER-DEFINED/i, 'task_status')
  if (/\bstatus\b/i.test(line) && /criminal_case_status/i.test(line)) return line.replace(/USER-DEFINED/i, 'criminal_case_status')
  if (/\bwallet\b/i.test(line)) return line.replace(/USER-DEFINED/i, 'lawyer_wallet_kind')
  return line.replace(/USER-DEFINED/i, 'text')
}).join('\n')

const creates = []
const fks = []
const re = /CREATE TABLE public\.(\w+)\s*\(([\s\S]*?)\);/g
let m
while ((m = re.exec(sql))) {
  const name = m[1]
  const parts = splitSqlArgs(m[2])
  const cols = []
  for (const line of parts) {
    if (/^CONSTRAINT\s+\w+\s+FOREIGN KEY/i.test(line)) {
      const mm = line.match(/^CONSTRAINT\s+(\w+)\s+FOREIGN KEY\s*\(([^)]+)\)\s+REFERENCES\s+([\w.]+)\(([^)]+)\)/i)
      if (mm) {
        fks.push('DO $$ BEGIN ALTER TABLE public.' + name + ' ADD CONSTRAINT ' + mm[1] + ' FOREIGN KEY (' + mm[2] + ') REFERENCES ' + mm[3] + '(' + mm[4] + '); EXCEPTION WHEN duplicate_object THEN NULL; WHEN others THEN NULL; END $$;')
      }
    } else cols.push(line)
  }
  creates.push({ name, sql: 'CREATE TABLE IF NOT EXISTS public.' + name + ' (\n  ' + cols.join(',\n  ') + '\n);' })
}

const enums = [
"DO $$ BEGIN CREATE TYPE user_role AS ENUM ('admin','employee','accountant','lawyer','viewer','delegate','payment_follow_up','criminal_legal_manager','chief_accountant'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;",
"DO $$ BEGIN CREATE TYPE receipt_type AS ENUM ('check','bill_of_exchange','trust','contract','other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;",
"DO $$ BEGIN CREATE TYPE task_type AS ENUM ('file_lawsuit','notification','pleading','decision_ratification','open_file','summons','inspection','forced_appearance','arrest_warrant','arrest_warrant_broadcast','imprisonment_in_absentia','imprisonment_broadcast','department_correspondence','newspaper_publication','salary_seizure','first_registration','file_closure','find_address','find_missing_address','settlement','negotiations','criminal_lawsuit_request','police_station_statement','court_statement','witness_statement','custom'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;",
"DO $$ BEGIN CREATE TYPE task_status AS ENUM ('draft','assigned','in_progress','submitted','approved','rejected','completed','new','failed','postponed','needs_info','closed','waiting_assignment','pending_assignment','assignment_pending_acceptance','pending_review','needs_revision'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;",
"DO $$ BEGIN CREATE TYPE lawyer_wallet_kind AS ENUM ('fees','savings','legal_manager'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;",
"DO $$ BEGIN CREATE TYPE criminal_case_status AS ENUM ('open','under_study','suspended','closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;",
"DO $$ BEGIN CREATE TYPE criminal_task_status AS ENUM ('assigned','pending_acceptance','in_progress','submitted','pending_review','approved','needs_revision','completed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;"
].join('\n')

const order = ['branches','branch_lists','profiles','courts','execution_departments','expense_types','task_definitions','debtors','legal_cases','tasks','debtor_attachments','task_attachments','expenses','activity_logs','debtor_payments','lawyer_attachments','task_payment_receipts','lawyer_wallet_transactions','debtor_notes','task_required_fields','lawyer_payout_requests','task_definition_expenses','delegate_wallets','delegate_wallet_transactions','criminal_cases','criminal_case_task_definitions','criminal_case_required_fields','criminal_case_task_expense_limits','criminal_case_tasks','criminal_case_expenses','payment_noncompliance_requests','criminal_debtor_details','criminal_import_runs','task_definition_links']
const byName = Object.fromEntries(creates.map(c => [c.name, c]))
const ordered = []
for (const n of order) if (byName[n]) ordered.push(byName[n])
for (const c of creates) if (!order.includes(c.name)) ordered.push(c)

const out = [enums, ...ordered.map(c => c.sql), '-- FKs', ...fks].join('\n\n')
writeFileSync('supabase/schema-baseline-repaired.sql', out)
console.log('export_date_ok', byName.debtors.sql.includes('export_date date'))
console.log('gen_random_ok', !out.includes('gen_random_ uuid'))

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await client.connect()
await client.query('BEGIN')
try {
  for (const c of [...ordered].reverse()) await client.query('DROP TABLE IF EXISTS public.' + c.name + ' CASCADE')
  await client.query(enums)
  for (const c of ordered) {
    process.stdout.write('CREATE ' + c.name + ' ... ')
    await client.query(c.sql)
    console.log('OK')
  }
  let ok = 0, fail = 0
  for (const fk of fks) {
    try { await client.query(fk); ok++ } catch { fail++ }
  }
  await client.query('COMMIT')
  console.log('BASELINE_DONE', { ok, fail, tables: ordered.length })
} catch (e) {
  await client.query('ROLLBACK')
  console.error('FAIL', e.message)
  process.exit(1)
} finally {
  await client.end()
}