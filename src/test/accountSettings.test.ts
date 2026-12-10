import { beforeEach, describe, expect, it, vi } from 'vitest'
import { validateSocialLinks } from '@/lib/accountSettings'
import { changeEmail, changePassword, signOutOtherDevices, type AuthClient } from '@/lib/authAdapter'
import { mockRepository } from '@/data/mockRepository'
import { useAuth } from '@/store/useAuth'

const STATE_KEY = 'tretmax:demo-state:v1'
const AUTH_KEY = 'tretmax:auth:v1'

const resetWorkspace = () => {
  localStorage.clear()
  localStorage.setItem(AUTH_KEY, JSON.stringify({ playerId: 'p_you', role: 'player' }))
}

const patchState = (value: Record<string, unknown>) =>
  localStorage.setItem(STATE_KEY, JSON.stringify(value))

describe('account settings data rules', () => {
  beforeEach(resetWorkspace)

  it('treats handles case-insensitively and excludes the signed-in player', async () => {
    expect(await mockRepository.isHandleAvailable('KAMPALAKID')).toBe(true)
    expect(await mockRepository.isHandleAvailable('thecuemaster')).toBe(false)
  })

  it('rejects short, whitespace and non-allowed handle characters', async () => {
    for (const handle of ['ab', 'has space', 'bad!', 'import@here', '']) {
      expect(await mockRepository.isHandleAvailable(handle), handle).toBe(false)
    }
    expect(await mockRepository.isHandleAvailable('New_Player.1')).toBe(true)
  })

  it('keeps handles of deleted players unavailable', async () => {
    patchState({
      playerPatches: { p_7: { handle: 'DELETED-p7' } },
      deletedPlayerIds: ['p_7'],
    })

    expect(await mockRepository.isHandleAvailable('deleted-p7')).toBe(false)
  })

  it('round-trips privacy settings through the player seam', async () => {
    const privacy = { profileVisibility: 'private' as const, hideStats: true, hideFromSearch: true }

    const updated = await mockRepository.updatePlayer('p_you', { privacy })

    expect(updated.privacy).toEqual(privacy)
    expect((await mockRepository.getPlayer('p_you'))?.privacy).toEqual(privacy)
  })

  it('validates social link labels and http(s) URLs', () => {
    const links = [{ label: 'Stream', url: 'https://example.com/player' }]
    expect(validateSocialLinks(links)).toEqual(links)

    expect(() => validateSocialLinks([{ label: '', url: 'https://example.com' }]))
      .toThrow('Add a label for each social link')
    expect(() => validateSocialLinks([{ label: 'Site', url: 'javascript:alert(1)' }]))
      .toThrow('Enter a valid http(s) URL for each social link')
  })

  it('refuses social links with invalid URLs through updatePlayer', async () => {
    await expect(mockRepository.updatePlayer('p_you', {
      socialLinks: [{ label: 'Site', url: 'not-a-url' }],
    })).rejects.toThrow('Enter a valid http(s) URL for each social link')
  })

  it('refuses an invalid avatar URL through updatePlayer without persisting it', async () => {
    await expect(mockRepository.updatePlayer('p_you', {
      avatarUrl: 'https://evil.example/avatar.png',
    })).rejects.toThrow('Choose a valid profile picture.')

    const state = JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}')
    expect(state.playerPatches?.p_you?.avatarUrl).toBeUndefined()
  })

  it('stores a valid profile picture data URL through updatePlayer', async () => {
    const avatarUrl = 'data:image/png;base64,AAAA'

    const updated = await mockRepository.updatePlayer('p_you', { avatarUrl })

    expect(updated.avatarUrl).toBe(avatarUrl)
    expect((await mockRepository.getPlayer('p_you'))?.avatarUrl).toBe(avatarUrl)
  })

  it('clears the profile picture through updatePlayer with an empty avatarUrl', async () => {
    await mockRepository.updatePlayer('p_you', { avatarUrl: 'data:image/png;base64,AAAA' })

    const updated = await mockRepository.updatePlayer('p_you', { avatarUrl: '' })

    expect(updated.avatarUrl).toBe('')
    expect((await mockRepository.getPlayer('p_you'))?.avatarUrl).toBe('')
  })
})

describe('Supabase credential actions', () => {
  const fakeAuth = () => ({
    updateUser: vi.fn(async (_input?: { email?: string; password?: string }) => ({
      error: null as { message: string } | null,
    })),
    signOut: vi.fn(async () => ({ error: null })),
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    getUser: vi.fn(),
    onAuthStateChange: vi.fn(),
  })

  it('changes email through auth.updateUser without logging the value', async () => {
    const auth = fakeAuth()
    const errorSpy = vi.spyOn(console, 'log')

    await changeEmail({ auth } as unknown as AuthClient, 'new@tretmax.local')

    expect(auth.updateUser).toHaveBeenCalledWith({ email: 'new@tretmax.local' })
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('changes password through auth.updateUser', async () => {
    const auth = fakeAuth()

    await changePassword({ auth } as unknown as AuthClient, 'NewPass123!')

    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'NewPass123!' })
  })

  it('signs out other devices with the others scope', async () => {
    const auth = fakeAuth()

    await signOutOtherDevices({ auth } as unknown as AuthClient)

    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' })
  })

  it('surfaces credential errors from the auth client', async () => {
    const auth = fakeAuth()
    auth.updateUser.mockResolvedValueOnce({ error: { message: 'Email already in use' } })

    await expect(changeEmail({ auth } as unknown as AuthClient, 'dup@tretmax.local'))
      .rejects.toThrow('Email already in use')
  })
})

describe('auth store email updates', () => {
  beforeEach(() => {
    resetWorkspace()
    useAuth.setState({ playerId: 'p_you', email: 'old@tretmax.local', role: 'player', handle: 'KampalaKid' })
  })

  it('persists the new email in the local workspace without storing a password', () => {
    useAuth.getState().setEmail('fresh@tretmax.local')

    expect(useAuth.getState().email).toBe('fresh@tretmax.local')
    const persisted = localStorage.getItem(AUTH_KEY) ?? ''
    expect(JSON.parse(persisted).email).toBe('fresh@tretmax.local')
    expect(persisted).not.toContain('password')
  })

  it('updates the in-memory profile when signed in through Supabase', () => {
    useAuth.setState({ email: 'before@tretmax.local' })

    useAuth.getState().setEmail('after@tretmax.local')

    expect(useAuth.getState().email).toBe('after@tretmax.local')
  })
})
