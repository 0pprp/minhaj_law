/**
 * روابط ملفات التخزين — آمنة للاستيراد من Client و Server.
 * باكتات Supabase: task-files | debtor-files | lawyer-files
 */
export type StorageBucket = 'task-files' | 'debtor-files' | 'lawyer-files'

/** توافق مع الاستيرادات القديمة */
export type R2LegacyBucket = StorageBucket

const BUCKETS = new Set<StorageBucket>(['task-files', 'debtor-files', 'lawyer-files'])

export function getSupabasePublicBase(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
}

/** @deprecated استخدم getSupabasePublicBase — محفوظ للتوافق */
export function getR2PublicBase(): string {
  return getSupabasePublicBase()
}

/** مفتاح منطقي `{bucket}/{relativePath}` — للمرور بين الطبقات */
export function storageObjectKey(bucket: StorageBucket, path: string): string {
  const clean = String(path ?? '').replace(/^\/+/, '')
  return `${bucket}/${clean}`
}

/** @deprecated استخدم storageObjectKey */
export function r2ObjectKey(bucket: StorageBucket, path: string): string {
  return storageObjectKey(bucket, path)
}

export function parseStorageObjectKey(
  key: string,
): { bucket: StorageBucket; path: string } | null {
  const clean = String(key ?? '').replace(/^\/+/, '')
  const slash = clean.indexOf('/')
  if (slash <= 0) return null
  const bucket = clean.slice(0, slash) as StorageBucket
  const path = clean.slice(slash + 1)
  if (!BUCKETS.has(bucket) || !path || path.includes('..')) return null
  return { bucket, path }
}

/** رابط عام لملف في باكت عام (إن وُجد) */
export function getStoragePublicUrl(key: string): string {
  const base = getSupabasePublicBase()
  const parsed = parseStorageObjectKey(key)
  if (!parsed) {
    const clean = String(key ?? '').replace(/^\/+/, '')
    return clean
  }
  if (!base) return `${parsed.bucket}/${parsed.path}`
  return `${base}/storage/v1/object/public/${parsed.bucket}/${parsed.path}`
}

/** @deprecated استخدم getStoragePublicUrl */
export function getR2Url(key: string): string {
  return getStoragePublicUrl(key)
}

export function getStoragePublicUrlFor(bucket: StorageBucket, path: string): string {
  return getStoragePublicUrl(storageObjectKey(bucket, path))
}

/** @deprecated استخدم getStoragePublicUrlFor */
export function getR2UrlFor(bucket: StorageBucket, path: string): string {
  return getStoragePublicUrlFor(bucket, path)
}
