import React, { useState, useEffect } from 'react';
import { Building2, Plus, Users, Mail, Shield, Check } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';

export default function OrganizationsPage() {
  const { activeOrg, user, refreshUser } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'manager' | 'staff' | 'viewer'>('staff');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New org modal / form state
  const [showNewOrg, setShowNewOrg] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [isCreatingOrg, setIsCreatingOrg] = useState(false);

  // Branches & Audit logs state
  const [branches, setBranches] = useState<any[]>([]);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [addingBranch, setAddingBranch] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const fetchMembers = async () => {
    if (!activeOrg) return;
    setLoadingMembers(true);
    try {
      const res = await api.get<any>(`/v1/organizations/${activeOrg.id}/members`);
      setMembers(res.data || []);
    } catch (err: any) {
      console.error('Failed to load members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    fetchMembers();
    if (activeOrg) {
      api.get<any>('/v1/branches').then((r) => setBranches(r.data || [])).catch(() => {});
      api.get<any>('/v1/audit?limit=15').then((r) => setAuditLogs(r.data || [])).catch(() => {});
    }
  }, [activeOrg?.id]);

  const handleToggleMemberStatus = async (member: any) => {
    if (!activeOrg) return;
    const nextStatus = member.status === 'active' ? 'disabled' : 'active';
    try {
      await api.patch(`/v1/organizations/${activeOrg.id}/members/${member.id}/status`, { status: nextStatus });
      fetchMembers();
    } catch (err: any) {
      setError(err.message || 'Failed to update member status');
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchName.trim()) return;
    setAddingBranch(true);
    try {
      await api.post('/v1/branches', { name: newBranchName.trim(), address: newBranchAddress.trim() });
      setNewBranchName('');
      setNewBranchAddress('');
      const r = await api.get<any>('/v1/branches');
      setBranches(r.data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to create branch');
    } finally {
      setAddingBranch(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    setError(null);
    setInviteSuccess(null);
    setIsInviting(true);

    try {
      const res = await api.post<any>(`/v1/organizations/${activeOrg.id}/invites`, {
        email: inviteEmail,
        role: inviteRole,
      });
      setInviteSuccess(res.message || `Invitation sent to ${inviteEmail}`);
      setInviteEmail('');
      fetchMembers();
    } catch (err: any) {
      setError(err.message || 'Failed to send invitation');
    } finally {
      setIsInviting(false);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setIsCreatingOrg(true);
    setError(null);

    try {
      await api.post('/v1/organizations', { name: newOrgName.trim() });
      setNewOrgName('');
      setShowNewOrg(false);
      await refreshUser();
    } catch (err: any) {
      setError(err.message || 'Failed to create organization');
    } finally {
      setIsCreatingOrg(false);
    }
  };

  const canManageMembers = activeOrg?.role === 'owner' || activeOrg?.role === 'admin';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
            Organization & Team
          </h1>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Manage organization details, team permissions, and workspace access.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowNewOrg(!showNewOrg)}>
          <Plus className="w-4 h-4 mr-1.5" />
          New Organization
        </Button>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {inviteSuccess && <Alert variant="success">{inviteSuccess}</Alert>}

      {/* New Organization Form Modal/Card */}
      {showNewOrg && (
        <Card className="border-forest-200 bg-forest-50/40">
          <CardHeader>
            <CardTitle>Create New Organization</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateOrg} className="space-y-4 max-w-md">
              <Input
                label="Organization / Facility Name"
                placeholder="e.g. Central Kitchen / Campus Canteen"
                required
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
              />
              <div className="flex items-center gap-2">
                <Button type="submit" variant="primary" size="sm" isLoading={isCreatingOrg}>
                  Create Workspace
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowNewOrg(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Current Organization Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card>
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-forest-100 text-forest-700">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-charcoal-500 uppercase">Active Workspace</span>
              <h4 className="text-lg font-bold text-charcoal-800">{activeOrg?.name}</h4>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-sage-100 text-forest-800">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-charcoal-500 uppercase">Your Role</span>
              <div className="mt-0.5">
                <Badge variant="default">{activeOrg?.role?.toUpperCase()}</Badge>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-lg bg-amber-50 text-amber-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-charcoal-500 uppercase">Active Members</span>
              <h4 className="text-lg font-bold text-charcoal-800">{members.length} Members</h4>
            </div>
          </div>
        </Card>
      </div>

      {/* Invite Member Section (Owner / Admin only) */}
      {canManageMembers && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Invite Team Member</CardTitle>
              <p className="text-xs text-charcoal-500 mt-0.5">
                Grant staff or managers access to record inventory movements and waste events.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleInvite} className="flex flex-col sm:flex-row items-end gap-3 max-w-2xl">
              <div className="flex-1 w-full">
                <Input
                  label="Colleague's Email"
                  type="email"
                  required
                  placeholder="cook@kitchen.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-40 space-y-1">
                <label className="block text-xs font-semibold text-charcoal-700">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as any)}
                  className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                >
                  <option value="admin">Admin</option>
                  <option value="manager">Manager</option>
                  <option value="staff">Staff</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
              <Button type="submit" variant="primary" size="md" isLoading={isInviting}>
                <Mail className="w-4 h-4 mr-1.5" />
                Send Invite
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Members Table */}
      <Card>
        <CardHeader>
          <CardTitle>Team Directory</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-charcoal-700">
              <thead className="text-xs text-charcoal-500 uppercase bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loadingMembers ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-charcoal-400">
                      Loading team members...
                    </td>
                  </tr>
                ) : members.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-charcoal-400">
                      No members found.
                    </td>
                  </tr>
                ) : (
                  members.map((m) => (
                    <tr key={m.id} className="hover:bg-gray-50/50">
                      <td className="py-3 px-4 font-semibold text-charcoal-900">
                        {m.name} {m.userId === user?.id && <span className="text-xs font-normal text-forest-600">(You)</span>}
                      </td>
                      <td className="py-3 px-4 text-xs text-charcoal-600">{m.email}</td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            m.role === 'owner'
                              ? 'default'
                              : m.role === 'admin'
                              ? 'info'
                              : m.role === 'manager'
                              ? 'warning'
                              : 'neutral'
                          }
                          size="sm"
                        >
                          {m.role.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Badge variant={m.status === 'active' ? 'success' : 'neutral'} size="sm">
                            {m.status}
                          </Badge>
                          {m.role !== 'owner' && (activeOrg?.role === 'owner' || activeOrg?.role === 'admin') && (
                            <button
                              type="button"
                              onClick={() => handleToggleMemberStatus(m)}
                              className="text-[11px] font-medium text-forest-700 hover:underline"
                            >
                              {m.status === 'active' ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-charcoal-500">
                        {new Date(m.joinedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Branch Management */}
      <Card>
        <CardHeader>
          <CardTitle>Restaurant Branches ({branches.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {branches.map((b) => (
              <div key={b.id} className="p-3.5 rounded-lg border border-gray-200 bg-gray-50/70">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-charcoal-900">{b.name}</span>
                  <Badge variant={b.isDefault ? 'success' : 'neutral'} size="sm">{b.code}</Badge>
                </div>
                {b.address && <p className="text-xs text-charcoal-500 mt-1">{b.address}</p>}
              </div>
            ))}
          </div>

          {(activeOrg?.role === 'owner' || activeOrg?.role === 'admin' || activeOrg?.role === 'manager') && (
            <form onSubmit={handleCreateBranch} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end pt-2 border-t border-gray-100">
              <Input
                label="New Branch Name"
                placeholder="e.g. Downtown Café"
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
              />
              <Input
                label="Address (Optional)"
                placeholder="123 Main St"
                value={newBranchAddress}
                onChange={(e) => setNewBranchAddress(e.target.value)}
              />
              <Button type="submit" variant="outline" size="md" isLoading={addingBranch}>
                <Plus className="w-4 h-4 mr-1.5" />
                Add Branch
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Audit Log Viewer */}
      {auditLogs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Security & Operational Audit Trail</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-charcoal-700">
                <thead className="uppercase text-[11px] text-charcoal-500 bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="py-2 px-3">Timestamp</th>
                    <th className="py-2 px-3">Action</th>
                    <th className="py-2 px-3">Entity</th>
                    <th className="py-2 px-3">Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 px-3 font-mono text-charcoal-500">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2 px-3 font-semibold text-charcoal-900">{log.action}</td>
                      <td className="py-2 px-3">{log.entityType}</td>
                      <td className="py-2 px-3">{log.actorName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
