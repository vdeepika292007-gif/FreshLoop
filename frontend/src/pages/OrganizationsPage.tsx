import React, { useState, useEffect } from 'react';
import { Building2, Plus, Users, Mail, Shield, Check, Pencil, Power, Download, XCircle } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../features/auth/AuthContext';
import { api, downloadAuthorizedFile } from '../lib/api';

export default function OrganizationsPage() {
  const { activeOrg, user, refreshUser } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [pendingInvites, setPendingInvites] = useState<any[]>([]);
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
  const [editingBranch, setEditingBranch] = useState<any | null>(null);
  const [editBranchName, setEditBranchName] = useState('');
  const [editBranchAddress, setEditBranchAddress] = useState('');
  const [editBranchPhone, setEditBranchPhone] = useState('');
  const [savingBranch, setSavingBranch] = useState(false);

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('all');
  const [auditStartDate, setAuditStartDate] = useState('');
  const [auditEndDate, setAuditEndDate] = useState('');

  const fetchMembers = async () => {
    if (!activeOrg) return;
    setLoadingMembers(true);
    try {
      const [memRes, invRes] = await Promise.all([
        api.get<any>(`/v1/organizations/${activeOrg.id}/members`),
        api.get<any>(`/v1/organizations/${activeOrg.id}/invites`).catch(() => ({ data: [] })),
      ]);
      setMembers(memRes.data || []);
      setPendingInvites(invRes.data || []);
    } catch (err: any) {
      console.error('Failed to load members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  const fetchBranches = async () => {
    if (!activeOrg) return;
    try {
      const r = await api.get<any>('/v1/branches');
      setBranches(r.data || []);
    } catch {
      // Non-blocking
    }
  };

  const buildAuditQueryString = () => {
    const params = new URLSearchParams({ limit: '40' });
    if (auditSearch.trim()) params.set('search', auditSearch.trim());
    if (auditEntityFilter !== 'all') params.set('entityType', auditEntityFilter);
    if (auditStartDate) params.set('startDate', auditStartDate);
    if (auditEndDate) params.set('endDate', auditEndDate);
    return params.toString();
  };

  const fetchAuditLogs = async () => {
    if (!activeOrg) return;
    try {
      const r = await api.get<any>(`/v1/audit?${buildAuditQueryString()}`);
      setAuditLogs(r.data || []);
    } catch {
      // Non-blocking for roles without audit access
    }
  };

  useEffect(() => {
    fetchMembers();
    fetchBranches();
    fetchAuditLogs();
  }, [activeOrg?.id]);

  useEffect(() => {
    fetchAuditLogs();
  }, [auditSearch, auditEntityFilter, auditStartDate, auditEndDate]);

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
              <h4 className="text-lg font-bold text-charcoal-800">
                {members.filter((m) => m.status === 'active').length} Active
                {pendingInvites.length > 0 ? ` • ${pendingInvites.length} Pending` : ''}
              </h4>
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

      {/* Pending Invitations */}
      {pendingInvites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending Team Invitations ({pendingInvites.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs"
              >
                <div>
                  <span className="font-semibold text-charcoal-900">{inv.email}</span>
                  <Badge variant="warning" size="sm" className="ml-2">
                    {inv.role.toUpperCase()}
                  </Badge>
                  <Badge variant="neutral" size="sm" className="ml-1.5">
                    {inv.status.toUpperCase()}
                  </Badge>
                  <span className="text-charcoal-500 ml-2">
                    Invited by {inv.invitedByName} &bull; Expires {new Date(inv.expiresAt).toLocaleDateString()}
                  </span>
                </div>
                {canManageMembers && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (!activeOrg) return;
                      if (!window.confirm(`Cancel pending invitation for ${inv.email}?`)) return;
                      try {
                        await api.delete(`/v1/organizations/${activeOrg.id}/invites/${inv.id}`);
                        setInviteSuccess(`Cancelled invitation for ${inv.email}.`);
                        await fetchMembers();
                      } catch (err: any) {
                        setError(err.message || 'Failed to cancel invitation');
                      }
                    }}
                  >
                    <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" />
                    Cancel Invite
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Branch Management */}
      <Card>
        <CardHeader>
          <CardTitle>Restaurant Branches ({branches.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {branches.map((b) => (
              <div
                key={b.id}
                className={`p-3.5 rounded-lg border border-gray-200 bg-gray-50/70 space-y-2 ${
                  b.isActive === false ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-charcoal-900">{b.name}</span>
                  <div className="flex items-center gap-1">
                    <Badge variant={b.isDefault ? 'success' : 'neutral'} size="sm">{b.code}</Badge>
                    {b.isActive === false && <Badge variant="danger" size="sm">Inactive</Badge>}
                  </div>
                </div>
                {b.address && <p className="text-xs text-charcoal-500">{b.address}</p>}
                {b.phone && <p className="text-[11px] text-charcoal-500">{b.phone}</p>}
                {(activeOrg?.role === 'owner' || activeOrg?.role === 'admin' || activeOrg?.role === 'manager') && (
                  <div className="flex items-center gap-1 pt-1 border-t border-gray-200/70">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingBranch(b);
                        setEditBranchName(b.name || '');
                        setEditBranchAddress(b.address || '');
                        setEditBranchPhone(b.phone || '');
                      }}
                    >
                      <Pencil className="w-3 h-3 mr-1" /> Edit
                    </Button>
                    {!b.isDefault && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          const nextActive = b.isActive === false;
                          if (!window.confirm(`${nextActive ? 'Reactivate' : 'Deactivate'} branch "${b.name}"?`)) return;
                          setError(null);
                          try {
                            await api.patch(`/v1/branches/${b.id}`, { isActive: nextActive });
                            await fetchBranches();
                          } catch (err: any) {
                            setError(err.message || 'Failed to update branch status');
                          }
                        }}
                      >
                        <Power className="w-3 h-3 mr-1" /> {b.isActive === false ? 'Activate' : 'Deactivate'}
                      </Button>
                    )}
                  </div>
                )}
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

      {/* Edit Branch Modal */}
      <Modal
        isOpen={Boolean(editingBranch)}
        onClose={() => setEditingBranch(null)}
        title={`Edit Branch: ${editingBranch?.name || ''}`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editingBranch || savingBranch) return;
            setSavingBranch(true);
            setError(null);
            try {
              await api.patch(`/v1/branches/${editingBranch.id}`, {
                name: editBranchName.trim(),
                address: editBranchAddress.trim(),
                phone: editBranchPhone.trim(),
              });
              setEditingBranch(null);
              await fetchBranches();
            } catch (err: any) {
              setError(err.message || 'Failed to update branch');
            } finally {
              setSavingBranch(false);
            }
          }}
          className="space-y-3"
        >
          <Input label="Branch Name *" required minLength={2} value={editBranchName} onChange={(e) => setEditBranchName(e.target.value)} />
          <Input label="Address" value={editBranchAddress} onChange={(e) => setEditBranchAddress(e.target.value)} />
          <Input label="Phone" value={editBranchPhone} onChange={(e) => setEditBranchPhone(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setEditingBranch(null)}>Cancel</Button>
            <Button type="submit" isLoading={savingBranch} disabled={savingBranch}>Save Branch</Button>
          </div>
        </form>
      </Modal>

      {/* Audit Log Viewer */}
      {(activeOrg?.role === 'owner' || activeOrg?.role === 'admin' || activeOrg?.role === 'manager') && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <CardTitle>Security &amp; Operational Audit Trail (Read-Only)</CardTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadAuthorizedFile(`/v1/audit/export.csv?${buildAuditQueryString()}`, 'freshloop_audit_trail.csv')
              }
            >
              <Download className="w-3.5 h-3.5 mr-1.5" /> Export CSV
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <Input
                label="Search Action / Entity"
                placeholder="e.g. SUPPLIER, INVITE..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
              />
              <div>
                <label className="block text-xs font-semibold text-charcoal-700 mb-1">Entity Type</label>
                <select
                  value={auditEntityFilter}
                  onChange={(e) => setAuditEntityFilter(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-gray-300 rounded-md"
                >
                  <option value="all">All Entities</option>
                  <option value="InventoryBatch">InventoryBatch</option>
                  <option value="StockMovement">StockMovement</option>
                  <option value="Supplier">Supplier</option>
                  <option value="Branch">Branch</option>
                  <option value="Invitation">Invitation</option>
                  <option value="PrepPlan">PrepPlan</option>
                </select>
              </div>
              <Input label="From Date" type="date" value={auditStartDate} onChange={(e) => setAuditStartDate(e.target.value)} />
              <Input label="To Date" type="date" value={auditEndDate} onChange={(e) => setAuditEndDate(e.target.value)} />
            </div>

            {auditLogs.length === 0 ? (
              <p className="text-xs text-gray-500 py-4 text-center">No audit events match the current filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-charcoal-700">
                  <thead className="uppercase text-[11px] text-charcoal-500 bg-gray-50 border-b border-gray-100">
                    <tr>
                      <th className="py-2 px-3">Timestamp</th>
                      <th className="py-2 px-3">Action</th>
                      <th className="py-2 px-3">Entity</th>
                      <th className="py-2 px-3">Actor</th>
                      <th className="py-2 px-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 px-3 font-mono text-charcoal-500 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 font-semibold text-charcoal-900">{log.action}</td>
                        <td className="py-2 px-3">{log.entityType}</td>
                        <td className="py-2 px-3">{log.actorName}</td>
                        <td className="py-2 px-3 text-[11px] text-charcoal-500 max-w-xs truncate">
                          {log.metadata ? JSON.stringify(log.metadata) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
