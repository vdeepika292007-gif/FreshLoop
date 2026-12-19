import React, { useState, useEffect } from 'react';
import { Settings, ShieldCheck, Bell, Database } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';

export default function SettingsPage() {
  const { activeOrg, user, refreshUser } = useAuth();
  const [reminderLeadDays, setReminderLeadDays] = useState(
    activeOrg?.settings?.reminderLeadDays || 3
  );
  const [orgName, setOrgName] = useState(activeOrg?.name || '');
  const [timezone, setTimezone] = useState(activeOrg?.timezone || 'UTC');

  useEffect(() => {
    if (activeOrg) {
      setReminderLeadDays(activeOrg.settings?.reminderLeadDays || 3);
      setOrgName(activeOrg.name || '');
      setTimezone(activeOrg.timezone || 'UTC');
    }
  }, [activeOrg?.id]);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'danger'; text: string } | null>(null);

  const canEditSettings = activeOrg?.role === 'owner' || activeOrg?.role === 'admin';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !canEditSettings) return;
    setIsSaving(true);
    setStatusMessage(null);

    try {
      await api.patch(`/v1/organizations/${activeOrg.id}`, {
        name: orgName,
        timezone,
        settings: {
          reminderLeadDays: Number(reminderLeadDays),
        },
      });

      setStatusMessage({ type: 'success', text: 'Organization settings updated successfully' });
      await refreshUser();
    } catch (err: any) {
      setStatusMessage({ type: 'danger', text: err.message || 'Failed to update settings' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">
          Settings & Operational Safeguards
        </h1>
        <p className="text-xs text-charcoal-500 mt-0.5">
          Configure organization review thresholds, timezone, and operational boundaries.
        </p>
      </div>

      {statusMessage && (
        <Alert variant={statusMessage.type}>{statusMessage.text}</Alert>
      )}

      {/* Mandatory Food Safety Policy Banner */}
      <Card className="bg-forest-50/70 border-forest-200">
        <div className="flex gap-3">
          <ShieldCheck className="w-6 h-6 text-forest-700 flex-shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs text-forest-900">
            <h4 className="font-semibold text-sm">Mandatory Food-Safety Boundaries</h4>
            <p className="leading-relaxed">
              FreshLoop strictly enforces operator accountability:
            </p>
            <ul className="list-disc pl-4 space-y-1 text-forest-800">
              <li>AI systems never determine or declare food as safe or unsafe.</li>
              <li>Recorded use-by and best-before dates remain unaltered and operator-confirmed.</li>
              <li>Review reminders are automated prompts to inspect records and apply organization procedures.</li>
              <li>No automated stock purchase, discard, donation, or transfer orders.</li>
            </ul>
          </div>
        </div>
      </Card>

      {/* Organization Settings Form */}
      <Card>
        <CardHeader>
          <CardTitle>Organization Preferences</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Organization Name"
                disabled={!canEditSettings}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
              />

              <div>
                <label className="block text-xs font-semibold text-charcoal-700 mb-1">Timezone</label>
                <select
                  disabled={!canEditSettings}
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-forest-500 disabled:bg-gray-100"
                >
                  <option value="UTC">UTC (Coordinated Universal Time)</option>
                  <option value="America/New_York">Eastern Time (US & Canada)</option>
                  <option value="America/Chicago">Central Time (US & Canada)</option>
                  <option value="America/Los_Angeles">Pacific Time (US & Canada)</option>
                  <option value="Europe/London">London (GMT/BST)</option>
                  <option value="Asia/Kolkata">India Standard Time (IST)</option>
                  <option value="Asia/Tokyo">Tokyo (JST)</option>
                </select>
              </div>
            </div>

            <div className="border-t border-gray-100 pt-4">
              <h4 className="text-sm font-semibold text-charcoal-800 mb-2 flex items-center gap-2">
                <Bell className="w-4 h-4 text-forest-600" />
                Date Review Reminders
              </h4>
              <p className="text-xs text-charcoal-500 mb-3">
                Items appear on the review queue when their operator-recorded date falls within this reminder window.
              </p>
              <div className="max-w-xs">
                <Input
                  label="Reminder Window (Lead Days Before Recorded Date)"
                  type="number"
                  min="1"
                  max="30"
                  disabled={!canEditSettings}
                  value={reminderLeadDays}
                  onChange={(e) => setReminderLeadDays(Number(e.target.value))}
                  helperText="Default: 3 days. Maximum: 30 days."
                />
              </div>
            </div>

            {canEditSettings ? (
              <div className="pt-2">
                <Button type="submit" variant="primary" size="md" isLoading={isSaving}>
                  Save Settings
                </Button>
              </div>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded border border-amber-200">
                You have Viewer or Staff permissions in this workspace. Contact an Organization Admin or Owner to modify operational settings.
              </p>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
