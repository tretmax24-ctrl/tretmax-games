import { isProfilePictureSource } from './profilePicture'

/**
 * Device-local picture overlay. The MVP has no Supabase Storage bucket, so in
 * server mode a picture stays on this browser; the player row is untouched.
 */
const STORAGE_KEY = 'tretmax:avatar:v1'

type AvatarStore = Record<string, string>

function readStore(): AvatarStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as AvatarStore) : {}
  } catch {
    return {}
  }
}

export function getLocalAvatar(playerId: string): string | undefined {
  const source = readStore()[playerId]
  return isProfilePictureSource(source) ? source : undefined
}

/** Pass a validated data URL to store, or an empty string to clear. */
export function setLocalAvatar(playerId: string, source: string): void {
  const store = readStore()
  if (isProfilePictureSource(source)) store[playerId] = source
  else delete store[playerId]
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // The picture still applies in this tab; persistence is best-effort.
  }
}
