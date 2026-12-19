import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Alert } from '../../components/ui/Alert';
import { api } from '../../lib/api';

export default function NgoProfilePage() {
  const [profile, setProfile] = useState<any | null>(null);
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [serviceAreas, setServiceAreas] = useState('');
  const [capacityKg, setCapacityKg] = useState('50');
  const [operatingHours, setOperatingHours] = useState('');
  const [phone, setPhone] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [pickupAvailability, setPickupAvailability] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ data: any }>('/v1/community/ngo/profile')
      .then((res) => {
        setProfile(res.data);
        setAddress(res.data.location?.address || '');
        setCity(res.data.location?.city || '');
        setServiceAreas((res.data.location?.serviceAreas || []).join(', '));
        setCapacityKg(String(res.data.ngoProfile?.collectionCapacityKg || 50));
        setOperatingHours(res.data.ngoProfile?.operatingHours || '');
        setPhone(res.data.ngoProfile?.phone || '');
        setContactPerson(res.data.ngoProfile?.contactPerson || '');
        setPickupAvailability(res.data.ngoProfile?.pickupAvailability || '');
      })
      .catch((err) => setError(err.message || 'Failed to load profile'));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const parsedCapacity = Math.max(1, Number(capacityKg) || 1);
      await api.patch('/v1/community/ngo/profile', {
        location: {
          address,
          city,
          serviceAreas: serviceAreas.split(',').map((s) => s.trim()).filter(Boolean),
        },
        ngoProfile: {
          collectionCapacityKg: parsedCapacity,
          operatingHours,
          phone,
          contactPerson,
          pickupAvailability,
        },
      });
      setCapacityKg(String(parsedCapacity));
      setSuccess('Organisation profile updated.');
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-charcoal-900">Organisation Profile</h1>
          <p className="text-xs text-gray-500 mt-0.5">Manage your service areas, collection capacity, and contact details.</p>
        </div>
        {profile && (
          <Badge variant={profile.verificationStatus === 'verified' ? 'success' : 'warning'}>
            {profile.verificationStatus.replace(/_/g, ' ').toUpperCase()}
          </Badge>
        )}
      </div>

      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card>
        <CardHeader><CardTitle>{profile?.name || 'NGO Details'}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
              <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
              <Input label="Service Areas (comma separated)" value={serviceAreas} onChange={(e) => setServiceAreas(e.target.value)} />
              <Input label="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
              <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <Input label="Collection Capacity (kg)" type="number" min="1" required value={capacityKg} onChange={(e) => setCapacityKg(e.target.value)} />
              <Input label="Operating Hours" value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} />
              <Input label="Pickup Availability" value={pickupAvailability} onChange={(e) => setPickupAvailability(e.target.value)} placeholder="e.g. Daily 2 PM - 9 PM" />
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" isLoading={saving} disabled={saving}>Save Profile</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
