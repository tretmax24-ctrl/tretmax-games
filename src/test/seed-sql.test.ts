import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const seedSql = readFileSync(
  path.join(repoRoot, 'supabase/migrations/0003_seed_sample_data.sql'),
  'utf8',
)

const teamMembersInsert = seedSql.match(
  /insert into public\.team_members \(([^)]*)\) values\r?\n([\s\S]*?);/,
)

// Captains are inserted automatically by trg_ensure_team_captain when each
// team row is inserted. The seed must not insert them a second time.
const captainMemberships: Array<[teamId: string, playerId: string]> = [
  ['t_phantom', 'p_you'],
  ['t_vortex', 'p_10'],
  ['t_royals', 'p_3'],
  ['t_nova', 'p_2'],
  ['t_knights', 'p_4'],
  ['t_strikers', 'p_8'],
]

describe('generated seed SQL', () => {
  it('does not insert captain memberships that the captain trigger already creates', () => {
    expect(teamMembersInsert, 'team_members insert statement exists').not.toBeNull()

    const values = teamMembersInsert![2]
    for (const [teamId, playerId] of captainMemberships) {
      expect(values).not.toContain(`('${teamId}', '${playerId}')`)
    }
  })

  it('suspends enrollment triggers only around historical registrations and check-ins', () => {
    const registrationInsert = seedSql.indexOf('insert into public.tournament_registrations')
    const checkInInsert = seedSql.indexOf('insert into public.tournament_check_ins')
    const bracketInsert = seedSql.indexOf('insert into public.bracket_matches')

    expect(registrationInsert).toBeGreaterThan(-1)
    expect(checkInInsert).toBeGreaterThan(registrationInsert)
    expect(bracketInsert).toBeGreaterThan(checkInInsert)

    const disableRegistration = 'alter table public.tournament_registrations disable trigger trg_enforce_registration;'
    const disableCheckIn = 'alter table public.tournament_check_ins disable trigger trg_enforce_check_in;'
    const enableRegistration = 'alter table public.tournament_registrations enable trigger trg_enforce_registration;'
    const enableCheckIn = 'alter table public.tournament_check_ins enable trigger trg_enforce_check_in;'

    expect(seedSql, disableRegistration).toContain(disableRegistration)
    expect(seedSql, disableCheckIn).toContain(disableCheckIn)
    expect(seedSql, enableRegistration).toContain(enableRegistration)
    expect(seedSql, enableCheckIn).toContain(enableCheckIn)

    expect(seedSql.indexOf(disableRegistration)).toBeLessThan(registrationInsert)
    expect(seedSql.indexOf(disableCheckIn)).toBeLessThan(checkInInsert)
    expect(seedSql.indexOf(enableRegistration)).toBeGreaterThan(checkInInsert)
    expect(seedSql.indexOf(enableCheckIn)).toBeGreaterThan(checkInInsert)
    expect(seedSql.indexOf(enableRegistration)).toBeLessThan(bracketInsert)
    expect(seedSql.indexOf(enableCheckIn)).toBeLessThan(bracketInsert)
  })
})
