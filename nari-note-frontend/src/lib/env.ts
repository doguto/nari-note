import { getCloudflareContext } from '@opennextjs/cloudflare';

export const getEnv = (key: string): string | undefined => {
  try {
    const cfContext = getCloudflareContext()
    const value = (cfContext?.env as Record<string, unknown> | undefined)?.[key]
    if (typeof value === 'string' && value) {
      return value
    }
  } catch {
    // npm run dev など Cloudflare のコンテキストが無い環境では例外になる
  }
  return process.env[key]
}
