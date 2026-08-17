/**
 * تحويل قيمة `file_path` المخزّنة إلى رابط عرض.
 * للمنهاج الذهبي: روابط Supabase Storage العامة، مع دعم المسارات النسبية.
 */
import {
  getSupabasePublicBase,
  type StorageBucket,
} from '@/lib/r2-url'

export type { StorageBucket as R2LegacyBucket }

const LEGACY_BUCKETS = new Set<StorageBucket>(['task-files', 'debtor-files', 'lawyer-files'])

function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value)
}

function isSupabaseStorageUrl(value: string): boolean {
  return /\/storage\/v1\/object\/(?:public|sign|authenticated)\//i.test(value)
}

/**
 * يستخرج `{bucket}/{relativePath}` من مسار نسبي أو رابط مطلق.
 */
export function resolveR2ObjectKey(
  bucket: StorageBucket,
  storedPath: string | null | undefined,
): string | null {
  const raw = String(storedPath ?? '').trim()
  if (!raw) return null

  if (isAbsoluteUrl(raw)) {
    const supabase = raw.match(
      /\/storage\/v1\/object\/(?:public|sign|authenticated)\/(task-files|debtor-files|lawyer-files)\/([^?#]+)/i,
    )
    if (supabase) {
      const b = supabase[1].toLowerCase() as StorageBucket
      const rel = decodeURIComponent(supabase[2]).replace(/^\/+/, '')
      if (!rel || rel.includes('..')) return null
      return `${b}/${rel}`
    }

    try {
      const u = new URL(raw)
      const path = decodeURIComponent(u.pathname.replace(/^\/+/, ''))
      if (!path || path.includes('..')) return null
      const first = path.split('/')[0]
      if (LEGACY_BUCKETS.has(first as StorageBucket)) return path
      return `${bucket}/${path}`
    } catch {
      return null
    }
  }

  const clean = raw.replace(/^\/+/, '')
  if (!clean || clean.includes('..') || clean.includes('\\') || clean.includes('\0')) return null
  if (clean.startsWith(`${bucket}/`)) return clean
  const first = clean.split('/')[0]
  if (LEGACY_BUCKETS.has(first as StorageBucket)) return clean
  return `${bucket}/${clean}`
}

export function relativeStoredPath(
  bucket: StorageBucket,
  storedPath: string | null | undefined,
): string | null {
  const key = resolveR2ObjectKey(bucket, storedPath)
  if (!key) return null
  const prefix = `${bucket}/`
  return key.startsWith(prefix) ? key.slice(prefix.length) : key
}

export function canResolveStoredFilePath(
  bucket: StorageBucket,
  storedPath: string | null | undefined,
): boolean {
  return Boolean(resolveR2ObjectKey(bucket, storedPath))
}

/** رابط عام — يعمل إذا كان الباكت public؛ وإلا استخدم createSignedUrl من الخادم/الجلسة. */
export function storedFileUrl(bucket: StorageBucket, storedPath: string | null | undefined): string {
  const raw = String(storedPath ?? '').trim()
  if (!raw) return ''

  if (isAbsoluteUrl(raw) && isSupabaseStorageUrl(raw)) return raw

  const rel = relativeStoredPath(bucket, raw)
  if (!rel) return ''

  const base = getSupabasePublicBase()
  if (!base) return `${bucket}/${rel}`
  return `${base}/storage/v1/object/public/${bucket}/${rel}`
}
