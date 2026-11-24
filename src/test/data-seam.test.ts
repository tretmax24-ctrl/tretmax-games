import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(fullPath)
    return /\.(ts|tsx)$/.test(entry.name) ? [fullPath] : []
  })
}

describe('repository seam', () => {
  it('routes all UI data access through the selected repository', () => {
    const offenders = sourceFiles(srcRoot)
      .filter((file) => !file.includes(`${path.sep}test${path.sep}`))
      .filter((file) => !file.endsWith(`${path.sep}mockRepository.ts`))
      .filter((file) => readFileSync(file, 'utf8').includes("from '@/data/mockRepository'"))
      .map((file) => path.relative(srcRoot, file))

    expect(offenders).toEqual([])
  })

  it('removes role-bypass controls from product UI', () => {
    const files = [
      'src/app/RequireAdmin.tsx',
      'src/pages/AuthPage.tsx',
      'src/components/layout/AppShell.tsx',
      'src/pages/admin/StaffScreen.tsx',
    ]

    for (const relativePath of files) {
      const source = readFileSync(path.resolve(srcRoot, '..', relativePath), 'utf8')
      for (const forbidden of ['signInAsDemoAdmin', 'switchRole', 'setDemoRole', 'Enable demo admin role', 'Preview role']) {
        expect(source, `${relativePath} must not contain ${forbidden}`).not.toContain(forbidden)
      }
    }
  })

  it('defines the room, receipt and reminder seam in both repositories', () => {
    const contract = readFileSync(path.join(srcRoot, 'data/repository.ts'), 'utf8')
    const mock = readFileSync(path.join(srcRoot, 'data/mockRepository.ts'), 'utf8')
    const supabase = readFileSync(path.join(srcRoot, 'data/supabaseRepository.ts'), 'utf8')
    const methods = [
      'getRoomAssignments',
      'setRoomAssignment',
      'bulkAssignRooms',
      'getJoinDetails',
      'getCheckInReceipt',
      'getReminderPreferences',
      'setReminderPreference',
      'scheduleReminders',
      'getDueReminders',
      'markReminderSent',
    ]

    for (const method of methods) {
      expect(contract, `${method} must be on Repository`).toContain(`${method}(`)
      expect(mock, `${method} must be implemented locally`).toContain(`async ${method}(`)
      expect(supabase, `${method} must be implemented remotely`).toContain(`async ${method}(`)
    }
    expect(contract).toContain('createNotification(input:')
    expect(supabase).not.toContain("from('check_in_receipts').insert")
    expect(supabase).not.toContain('supabase.auth.admin')
    expect(supabase).toContain("client.rpc<Row[] | null>('schedule_tournament_reminders'")
    expect(supabase).toContain("client.rpc<Row | null>('mark_scheduled_reminder_sent'")
  })

  it('defines the event-operations seam in both repositories', () => {
    const contract = readFileSync(path.join(srcRoot, 'data/repository.ts'), 'utf8')
    const mock = readFileSync(path.join(srcRoot, 'data/mockRepository.ts'), 'utf8')
    const supabase = readFileSync(path.join(srcRoot, 'data/supabaseRepository.ts'), 'utf8')
    const methods = [
      'updateTournamentAsAdmin',
      'getRegistrations',
      'adminAddRegistration',
      'adminRemoveRegistration',
      'promoteRegistration',
      'bulkCheckIn',
      'exportRegistrationsCsv',
      'findSchedulingConflicts',
      'findMatchConflicts',
      'scheduleMatch',
      'publishStandings',
      'getStandingSnapshot',
      'getStandingSnapshots',
      'exportStandingsCsv',
    ]

    for (const method of methods) {
      expect(contract, `${method} must be on Repository`).toContain(`${method}(`)
      expect(mock, `${method} must be implemented locally`).toContain(`async ${method}(`)
      expect(supabase, `${method} must be implemented remotely`).toContain(`async ${method}(`)
    }

    for (const mapper of ['mapRegistrationRecord', 'mapSchedulingConflict', 'mapStandingSnapshot']) {
      expect(supabase, `${mapper} must be exported`).toContain(`export const ${mapper}`)
    }

    expect(supabase).toContain("client.rpc<string>('publish_standings_snapshot'")
    expect(supabase).not.toContain('service_role')
    expect(supabase).not.toContain('auth.admin')
    const client = readFileSync(path.join(srcRoot, 'lib/supabase.ts'), 'utf8')
    expect(client).toContain('VITE_SUPABASE_PUBLISHABLE_KEY')
    expect(client).not.toMatch(/SERVICE_ROLE|serviceRole/i)
  })

  it('defines the account settings seam in both repositories', () => {
    const contract = readFileSync(path.join(srcRoot, 'data/repository.ts'), 'utf8')
    const mock = readFileSync(path.join(srcRoot, 'data/mockRepository.ts'), 'utf8')
    const supabase = readFileSync(path.join(srcRoot, 'data/supabaseRepository.ts'), 'utf8')
    const methods = [
      'isHandleAvailable',
      'getVerificationRequests',
      'submitVerificationRequest',
      'reviewVerificationRequest',
      'exportOwnData',
      'requestAccountDeletion',
      'getOnboardingProgress',
      'setOnboardingStep',
    ]

    for (const method of methods) {
      expect(contract, `${method} must be on Repository`).toContain(`${method}(`)
      expect(mock, `${method} must be implemented locally`).toContain(`async ${method}(`)
      expect(supabase, `${method} must be implemented remotely`).toContain(`async ${method}(`)
    }
    for (const mapper of ['mapVerificationRequest', 'mapOnboardingProgress']) {
      expect(supabase, `${mapper} must be exported`).toContain(`export const ${mapper}`)
    }
    expect(supabase).not.toContain('service_role')
    expect(supabase).not.toContain('auth.admin')
    expect(supabase).not.toContain('avatar_url')
  })

  it('defines the governance seam in both repositories', () => {
    const contract = readFileSync(path.join(srcRoot, 'data/repository.ts'), 'utf8')
    const mock = readFileSync(path.join(srcRoot, 'data/mockRepository.ts'), 'utf8')
    const supabase = readFileSync(path.join(srcRoot, 'data/supabaseRepository.ts'), 'utf8')
    const methods = [
      'getAuditExport',
      'getApprovalRequests',
      'createApprovalRequest',
      'decideApprovalRequest',
      'deleteTournamentAsOwner',
      'revokeExpiredStaffAssignments',
      'findRefereeConflicts',
    ]

    for (const method of methods) {
      expect(contract, `${method} must be on Repository`).toContain(`${method}(`)
      expect(mock, `${method} must be implemented locally`).toContain(`async ${method}(`)
      expect(supabase, `${method} must be implemented remotely`).toContain(`async ${method}(`)
    }
    for (const mapper of ['mapApprovalRequest', 'mapRefereeConflict']) {
      expect(supabase, `${mapper} must be exported`).toContain(`export const ${mapper}`)
    }
    expect(supabase).toContain("client.rpc<Row[] | null>('revoke_expired_staff_assignments'")
    expect(supabase).not.toContain('client.rpc<Row[] | null>(\'revoke_expired_staff\'')
    expect(supabase).not.toContain("from('audit_entries').insert")
  })
})
