import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartHandshake, Sparkles, MapPin } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Alert } from '../components/ui/Alert';
import { useAuth } from '../features/auth/AuthContext';
import { api } from '../lib/api';

export default function NgoSignupPage() {
  const { signup, login } = useAuth();
  const navigate = useNavigate();
  const [organizationName, setOrganizationName] = useState('');
  const [organizationType, setOrganizationType] = useState<'ngo' | 'community_org'>('ngo');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [serviceAreas, setServiceAreas] = useState('Indiranagar, Koramangala');
  const [operatingRadiusKm, setOperatingRadiusKm] = useState('15');
  const [collectionCapacityKg, setCollectionCapacityKg] = useState('50');
  const [operatingHours, setOperatingHours] = useState('08:00 - 21:00');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<'ngo' | 'restaurant' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLaunchDemo = async (persona: 'ngo_verified' | 'restaurant_owner', targetRoute: string) => {
    setError(null);
    setDemoLoading(persona === 'ngo_verified' ? 'ngo' : 'restaurant');
    try {
      const res = await api.post<{ user: any; organizations: any[] }>('/v1/auth/demo-login', {
        persona,
      });
      login(res.user, res.organizations);
      navigate(targetRoute);
    } catch (err: any) {
      setError(err.message || 'Unable to launch demo account right now.');
    } finally {
      setDemoLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.post<{ user: any; organization: any }>('/v1/auth/ngo-signup', {
        organizationName,
        organizationType,
        registrationNumber,
        name,
        email,
        password,
        phone,
        address,
        city,
        serviceAreas: serviceAreas.split(',').map((s) => s.trim()).filter(Boolean),
        operatingRadiusKm: Number(operatingRadiusKm || 15),
        collectionCapacityKg: Number(collectionCapacityKg || 50),
        operatingHours,
      });
      signup(res.user, res.organization);
    } catch (err: any) {
      setError(err.message || 'NGO registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-emerald-800 text-white shadow-md mb-4">
          <HeartHandshake className="w-6 h-6 text-emerald-300" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-charcoal-900">Register NGO / Community Organisation</h2>
        <p className="mt-1 text-xs text-gray-500">
          Join FreshLoop Community Connect to discover surplus food from nearby kitchens. Accounts require administrator verification before requesting food.
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-xl">
        <div className="bg-white py-8 px-6 shadow-sm border border-gray-200 rounded-xl sm:px-10">
          {error && <Alert variant="danger" className="mb-4">{error}</Alert>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Organisation Name" required value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} />
              <Select
                label="Organisation Type"
                value={organizationType}
                onChange={(e) => setOrganizationType(e.target.value as any)}
                options={[
                  { value: 'ngo', label: 'Registered NGO / Trust' },
                  { value: 'community_org', label: 'Community Kitchen / Support Group' },
                ]}
              />
              <Input label="Registration / Trust ID (Optional)" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} />
              <Input label="Contact Person Name" required value={name} onChange={(e) => setName(e.target.value)} />
              <Input label="Official Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input label="Password (min 8 chars)" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <Input label="Phone Number" required value={phone} onChange={(e) => setPhone(e.target.value)} />
              <Input label="City" required value={city} onChange={(e) => setCity(e.target.value)} />
              <Input label="Address" required value={address} onChange={(e) => setAddress(e.target.value)} />
              <Input label="Service Areas (comma separated)" value={serviceAreas} onChange={(e) => setServiceAreas(e.target.value)} />
              <Input label="Operating Radius (km)" type="number" value={operatingRadiusKm} onChange={(e) => setOperatingRadiusKm(e.target.value)} />
              <Input label="Collection Capacity (kg)" type="number" value={collectionCapacityKg} onChange={(e) => setCollectionCapacityKg(e.target.value)} />
            </div>
            <Input label="Operating Hours" value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} />

            <Button type="submit" className="w-full" isLoading={loading}>
              Submit NGO Registration
            </Button>
          </form>

          <div className="mt-5 text-center text-xs text-gray-600 space-y-1">
            <p>
              Registering a restaurant or hotel?{' '}
              <Link to="/signup" className="font-semibold text-forest-700 hover:underline">Restaurant Signup</Link>
            </p>
            <p>
              Already registered?{' '}
              <Link to="/login" className="font-semibold text-forest-700 hover:underline">Sign In</Link>
            </p>
          </div>

          {/* Linked Demo Credentials & GPS Testing Shortcut */}
          <div className="mt-6 pt-5 border-t border-gray-200 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-forest-900">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Quick Demo Access &amp; Linked GPS Walkthrough</span>
            </div>

            <div className="p-3 rounded-lg bg-forest-50/70 border border-forest-200 text-xs text-forest-900 space-y-1.5">
              <p>
                <strong>Verified NGO Demo:</strong> Hope Community Kitchen [Sample NGO] (
                <span className="font-mono">ngo.demo@freshloop.io</span>)
              </p>
              <p>
                <strong>Linked Restaurant Demo:</strong> Green Valley Bistro [Sample Kitchen] (
                <span className="font-mono">demo@freshloop.io</span>)
              </p>
              <p className="text-[11px] text-forest-800 flex items-start gap-1.5 pt-1">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Both demo workspaces share active pickups (such as <em>Tandoori Roti &amp; Sabzi Packs</em> and{' '}
                  <em>Paneer Meal Boxes</em>). Open either portal below and click <strong>Live Tracking</strong> /{' '}
                  <strong>Track &amp; Handover</strong> to see the Mapbox route and animated food truck. (Tip: to keep both portals open side-by-side, open one in an Incognito/Private window.)
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="w-full"
                isLoading={demoLoading === 'ngo'}
                disabled={demoLoading !== null}
                onClick={() => handleLaunchDemo('ngo_verified', '/ngo/pickups')}
              >
                Open NGO Demo (Pickups &amp; GPS)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                isLoading={demoLoading === 'restaurant'}
                disabled={demoLoading !== null}
                onClick={() => handleLaunchDemo('restaurant_owner', '/app/community')}
              >
                Open Restaurant Demo (Track)
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
