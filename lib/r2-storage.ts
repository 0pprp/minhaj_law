/**
 * تخزين الملفات عبر Supabase Storage (المنهاج الذهبي).
 * Server-only — لا تستورد من Client Components.
 *
 * أسماء الدوال القديمة (R2) محفوظة كتوافق حتى لا نكسر الاستيرادات.
 */
import { createAdminClient } from '@/lib/supabase/admin'
import {
  getStoragePublicUrl,
  parseStorageObjectKey,
  storageObjectKey,
  type StorageBucket,
} from '@/lib/r2-url'

export {
  getStoragePublicUrl as getR2Url,
  getStoragePublicUrlFor as getR2UrlFor,
  storageObjectKey as r2ObjectKey,
  getSupabasePublicBase as getR2PublicBase,
} from '@/lib/r2-url'
export type { StorageBucket as R2LegacyBucket } from '@/lib/r2-url'

function adminStorage() {
  return createAdminClient().storage
}

function requireParsed(key: string): { bucket: StorageBucket; path: string } {
  const parsed = parseStorageObjectKey(key)
  if (!parsed) throw new Error(`مفتاح تخزين غير صالح: ${key}`)
  return parsed
}

async function toBuffer(file: Buffer | Blob | Uint8Array): Promise<Buffer> {
  if (Buffer.isBuffer(file)) return file
  if (file instanceof Uint8Array) return Buffer.from(file)
  return Buffer.from(await file.arrayBuffer())
}

/** يرفع الملف إلى Supabase Storage ويرجع رابطاً عاماً (إن كان الباكت عاماً). */
export async function uploadToR2(
  file: Buffer | Blob | Uint8Array,
  key: string,
  contentType: string,
): Promise<string> {
  const { bucket, path } = requireParsed(key)
  const Body = await toBuffer(file)
  const { error } = await adminStorage().from(bucket).upload(path, Body, {
    contentType: contentType || 'application/octet-stream',
    upsert: false,
  })
  if (error) throw new Error(error.message)
  return getStoragePublicUrl(key)
}

/** رابط رفع موقّع يرفع المتصفح من خلاله مباشرة إلى Supabase. */
export async function createR2PresignedUploadUrl(
  key: string,
  _contentType: string,
  _expiresIn = 15 * 60,
): Promise<string> {
  const { bucket, path } = requireParsed(key)
  const { data, error } = await adminStorage().from(bucket).createSignedUploadUrl(path)
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'تعذر إنشاء رابط الرفع')
  }
  return data.signedUrl
}

export async function getR2ObjectMetadata(
  key: string,
): Promise<{ size: number; contentType: string | null } | null> {
  const { bucket, path } = requireParsed(key)
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
  const name = path.includes('/') ? path.slice(path.lastIndexOf('/') + 1) : path
  const { data, error } = await adminStorage().from(bucket).list(folder || undefined, {
    search: name,
    limit: 20,
  })
  if (!error && data?.length) {
    const row = data.find(f => f.name === name)
    if (row) {
      const size = Number((row.metadata as { size?: number } | null)?.size ?? 0)
      if (size > 0) {
        return {
          size,
          contentType: ((row.metadata as { mimetype?: string } | null)?.mimetype) ?? null,
        }
      }
    }
  }

  // احتياطي: تنزيل الملف لمعرفة الحجم إن لم تُرجع list الحجم
  const { data: blob, error: dlErr } = await adminStorage().from(bucket).download(path)
  if (dlErr || !blob) return null
  const buf = Buffer.from(await blob.arrayBuffer())
  return { size: buf.length, contentType: blob.type || null }
}

export async function isR2PdfObject(key: string): Promise<boolean> {
  const { bucket, path } = requireParsed(key)
  const { data, error } = await adminStorage().from(bucket).download(path)
  if (error || !data) return false
  const bytes = new Uint8Array(await data.arrayBuffer())
  return (
    bytes.length >= 4
    && bytes[0] === 0x25
    && bytes[1] === 0x50
    && bytes[2] === 0x44
    && bytes[3] === 0x46
  )
}

export async function deleteFromR2(key: string): Promise<void> {
  const { bucket, path } = requireParsed(key)
  const { error } = await adminStorage().from(bucket).remove([path])
  if (error) throw new Error(error.message)
}

export async function deleteManyFromR2(keys: string[]): Promise<void> {
  const byBucket = new Map<StorageBucket, string[]>()
  for (const key of keys) {
    const parsed = parseStorageObjectKey(key)
    if (!parsed) continue
    const list = byBucket.get(parsed.bucket) ?? []
    list.push(parsed.path)
    byBucket.set(parsed.bucket, list)
  }
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100)
      const { error } = await adminStorage().from(bucket).remove(chunk)
      if (error) throw new Error(error.message)
    }
  }
}

/** لا حاجة لـ CORS على R2 — الباكتات على Supabase */
export async function applyR2CorsPolicy(): Promise<void> {
  return
}

export { storageObjectKey }
