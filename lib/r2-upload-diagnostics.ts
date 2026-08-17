const REQUIRED_STORAGE_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
] as const

/** @deprecated الاسم القديم للتوافق — يتحقق من إعدادات Supabase */
export function missingR2EnvironmentVariables(): string[] {
  return REQUIRED_STORAGE_ENV.filter(name => !process.env[name]?.trim())
}

export function missingStorageEnvironmentVariables(): string[] {
  return missingR2EnvironmentVariables()
}

export function describeR2UploadError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) {
    return { value: typeof error === 'string' ? error : JSON.stringify(error) }
  }
  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
  }
}

export function logR2UploadError(
  label: string,
  error: unknown,
  context: Record<string, unknown>,
): void {
  console.error(`[${label}] Storage upload failed`, {
    ...context,
    missingEnvironmentVariables: missingStorageEnvironmentVariables(),
    error: describeR2UploadError(error),
  })
}

export function r2UploadClientMessage(error: unknown): string {
  const missing = missingStorageEnvironmentVariables()
  if (missing.length) {
    return `إعدادات Supabase ناقصة في الخادم: ${missing.join(', ')}`
  }

  const detail = describeR2UploadError(error)
  const message = String(detail.message ?? '')
  if (/Bucket not found|not found/i.test(message)) {
    return 'باكت التخزين غير موجود في Supabase — أنشئ task-files / debtor-files / lawyer-files'
  }
  if (/row-level security|policy|permission|not allowed|Unauthorized/i.test(message)) {
    return 'رفض التخزين الصلاحية — تحقق من سياسات Storage ومفتاح الخدمة'
  }
  if (/fetch|network|ECONN|ENOTFOUND|ETIMEDOUT/i.test(message)) {
    return 'تعذر الاتصال بـ Supabase Storage من الخادم'
  }
  return `فشل رفع الملف إلى التخزين${message ? ` (${message.slice(0, 120)})` : ''}`
}
