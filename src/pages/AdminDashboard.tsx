import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Server,
  Users,
} from 'lucide-react'
import { DashboardLayout, type NavItem } from '../components/DashboardLayout'
import { useAuth } from '../contexts/AuthContext'
import { supabase, testSupabaseConnection } from '../lib/supabase'
import type { Profile, UserRole } from '../types/database'

const ADMIN_NAV: NavItem[] = [
  { id: 'users', label: 'Users & Roles', icon: <Users className="h-4 w-4" /> },
  { id: 'audit', label: 'Audit Log', icon: <Activity className="h-4 w-4" /> },
  { id: 'status', label: 'System Status', icon: <Server className="h-4 w-4" /> },
]

interface AuditLogRow {
  id: string
  actor_id: string | null
  action: string
  entity_type: string
  entity_id: string | null
  created_at: string
}

export function AdminDashboard() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('users')
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([])
  const [healthMessage, setHealthMessage] = useState<string>('')
  const [healthOk, setHealthOk] = useState<boolean>(false)
  const [loading, setLoading] = useState(true)
  const [savingUserId, setSavingUserId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  )

  const loadAdminData = useCallback(async (withSpinner = false) => {
    if (!supabase || !user) return
    if (withSpinner) setLoading(true)

    const [profilesRes, logsRes, health] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      supabase
        .from('audit_logs')
        .select('id, actor_id, action, entity_type, entity_id, created_at')
        .order('created_at', { ascending: false })
        .limit(25),
      testSupabaseConnection(),
    ])

    if (profilesRes.error) {
      setFeedback({ type: 'err', text: profilesRes.error.message })
    } else {
      setProfiles((profilesRes.data as Profile[]) ?? [])
    }

    if (!logsRes.error) {
      setAuditLogs((logsRes.data as AuditLogRow[]) ?? [])
    }

    setHealthOk(health.ok)
    setHealthMessage(health.message)
    setLoading(false)
  }, [user])

  useEffect(() => {
    void loadAdminData()
  }, [loadAdminData])

  async function handleRoleChange(targetProfile: Profile, newRole: UserRole) {
    if (!supabase || !user || targetProfile.role === newRole) return
    setSavingUserId(targetProfile.id)
    setFeedback(null)

    const { error } = await supabase
      .from('profiles')
      .update({ role: newRole })
      .eq('id', targetProfile.id)

    if (error) {
      setFeedback({ type: 'err', text: `Role update failed: ${error.message}` })
      setSavingUserId(null)
      return
    }

    await supabase.from('audit_logs').insert({
      actor_id: user.id,
      action: 'profile.role_updated',
      entity_type: 'profiles',
      entity_id: targetProfile.id,
      metadata: { previous_role: targetProfile.role, new_role: newRole },
    })

    setFeedback({
      type: 'ok',
      text: `Updated role for ${targetProfile.full_name || targetProfile.id.slice(0, 8)} to ${newRole}.`,
    })
    setSavingUserId(null)
    await loadAdminData()
  }

  return (
    <DashboardLayout
      title="Administrator Console"
      subtitle="Manage database-enforced user roles, inspect audit logs, and check system health."
      navItems={ADMIN_NAV}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {feedback && (
        <div
          role="status"
          className={`mb-6 flex items-start gap-2.5 rounded-lg border p-4 text-sm ${
            feedback.type === 'ok'
              ? 'border-india-green-700/20 bg-india-green-50 text-india-green-700'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-navy-900" aria-hidden="true" />
          Loading administrator console...
        </div>
      ) : (
        <>
          {activeTab === 'users' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-navy-900">
                    Registered User Profiles ({profiles.length})
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Create new login accounts in Supabase Auth → Users; assign their role
                    here.
                  </p>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3 pr-4">Name / ID</th>
                      <th className="py-3 pr-4">Department</th>
                      <th className="py-3 pr-4">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {profiles.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-navy-900">
                            {p.full_name || 'Unnamed User'}
                          </p>
                          <p className="font-mono text-xs text-slate-400">{p.id}</p>
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {p.department || '—'}
                        </td>
                        <td className="py-3 pr-4">
                          <select
                            aria-label={`Role for ${p.full_name || p.id}`}
                            value={p.role}
                            disabled={savingUserId === p.id}
                            onChange={(e) =>
                              void handleRoleChange(p, e.target.value as UserRole)
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-navy-900 focus:border-navy-700 focus:outline-none"
                          >
                            <option value="analyst">analyst</option>
                            <option value="reviewer">reviewer</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-navy-900">
                Recent Audit Logs
              </h2>
              {auditLogs.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No audit events recorded yet.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-200 text-sm">
                  {auditLogs.map((log) => (
                    <li key={log.id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-medium text-navy-900">{log.action}</p>
                        <p className="text-xs text-slate-500">
                          {log.entity_type} • {log.entity_id ?? '—'}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeTab === 'status' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-semibold text-navy-900">
                System Configuration Status
              </h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
                  <span className="font-medium text-slate-700">
                    Supabase Auth &amp; Database
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      healthOk
                        ? 'bg-india-green-50 text-india-green-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {healthMessage}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
                  <span className="font-medium text-slate-700">
                    Server-Side AI Analysis Pipeline
                  </span>
                  <span className="rounded-full bg-saffron-50 px-3 py-1 text-xs font-semibold text-saffron-600">
                    Scheduled for Phase 6
                  </span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  )
}
