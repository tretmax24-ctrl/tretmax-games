import { Link } from 'react-router-dom'
import { Database, ShieldCheck } from 'lucide-react'
import { isSupabaseMode } from '@/data'
import { modeNote } from '@/lib/modeCopy'
import { permissionsFor, roleMeta, type RoleCategory } from '@/lib/rbac'
import { AdminPanel } from '@/components/admin/AdminPrimitives'
import { Badge, Button } from '@/components/ui/primitives'

const categories = Object.keys(roleMeta) as RoleCategory[]

/** Explains the active data source and the permissions behind every role. */
export function SettingsScreen() {
  return (
    <div className="space-y-6" data-admin-screen="settings">
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminPanel title="Data source" subtitle="Where command-center actions are written" className="rounded-r5 border-line bg-panel shadow-panel" action={<Database aria-hidden="true" className="h-4 w-4 text-muted" />}>
          <p className="text-sm font-semibold text-text">{isSupabaseMode ? 'Supabase (server enforced)' : 'Local workspace (browser only)'}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {modeNote(
              'Workspace data stays in this browser. Set VITE_DATA_SOURCE to supabase to use server RBAC.',
              'Roles are read from user_roles, staff_assignments and team_members. Write policies and RLS are the authorization boundary.',
            )}
          </p>
        </AdminPanel>
        <AdminPanel title="Money integration" subtitle="Status of the paused payment seam" action={<ShieldCheck aria-hidden="true" className="h-4 w-4 text-muted" />}>
          <p className="text-sm font-semibold text-text">Paused</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Live money integration is paused. The wallet and ledger are browser-local demos only; no provider, real balance, transaction table or payment credential is connected. Finance configuration is read-only.
          </p>
          <Link to="/admin/audit" className="mt-3 inline-block"><Button size="sm" variant="ghost">Open activity log</Button></Link>
        </AdminPanel>
      </div>

      <AdminPanel title="Role permissions" subtitle="Seven role categories, with contextual staff and captain roles">
        <div className="space-y-3">
          {categories.map((category) => (
            <div key={category} className="rounded-r5 border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={roleMeta[category].tone}>{roleMeta[category].label}</Badge>
                <span className="text-[10px] text-muted">{roleMeta[category].accessLevel}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">{roleMeta[category].description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {permissionsFor(category).map((permission) => (
                  <span key={permission} className="chip text-[10px]">{permission}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </AdminPanel>
    </div>
  )
}
