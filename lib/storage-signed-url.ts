import { createAdminClient } from '@/lib/supabase/admin'
import { relativeStoredPath, type R2LegacyBucket } from '@/lib/stored-file-url'

/** رابط موقّع للقراءة — للمنهاج الذهبي (Supabase Storage) */
export async function createStoredSignedUrl(
  bucket: R2LegacyBucket,
  storedPath: string | null | undefined,
  expiresIn = 3600,
): Promise<string | null> {
  const rel = relativeStoredPath(bucket, storedPath)
  if (!rel) return null
  const admin = createAdminClient()
  const { data, error } = await admin.storage.from(bucket).createSignedUrl(rel, expiresIn)
  if (error || !data?.signedUrl) return null
  return data.signedUrl
}
