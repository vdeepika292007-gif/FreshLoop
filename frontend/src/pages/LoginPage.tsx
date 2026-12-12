import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Leaf, Lock, Mail, Sparkles } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { api } from '../lib/api';
import { useAuth } from '../features/auth/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [demoPersona, setDemoPersona] = useState('restaurant_owner');
  const [isDemoLoading, setIsDemoLoading] = useState(false);
  const [isNgoDemoLoading, setIsNgoDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDemoLogin = async (personaOverride?: string) => {
    setError(null);
    setIsDemoLoading(true);
    try {
      const res = await api.post<{
        user: any;
        organizations: any[];
      }>('/v1/auth/demo-login', { persona: personaOverride || demoPersona });
      login(res.user, res.organizations);
    } catch (err: any) {
      setError(err.message || 'Unable to launch demo right now.');
    } finally {
      setIsDemoLoading(false);
    }
  };

  const handleDemoNgoLogin = async () => {
    setError(null);
    setIsNgoDemoLoading(true);
    try {
      const res = await api.post<{
        user: any;
        organizations: any[];
      }>('/v1/auth/demo-ngo-login', {});
      login(res.user, res.organizations);
    } catch (err: any) {
      setError(err.message || 'Unable to launch demo NGO portal right now.');
    } finally {
      setIsNgoDemoLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await api.post<{
        user: any;
        organizations: any[];
      }>('/v1/auth/login', { email, password });

      login(res.user, res.organizations);
    } catch (err: any) {
      setError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-forest-600 text-white shadow-md mb-4">
          <Leaf className="w-6 h-6 text-emerald-300" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-charcoal-900">
          Sign in to FreshLoop
        </h2>
        <p className="mt-1 text-xs text-charcoal-500">
          Smarter stock. Less waste. Food intelligence for professional kitchens.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-sm border border-gray-200 rounded-xl sm:px-10">
          {error && (
            <Alert variant="danger" className="mb-5">
              {error}
            </Alert>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <Input
                label="Work Email"
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="chef@kitchen.com"
              />
            </div>

            <div>
              <Input
                label="Password"
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <div className="pt-2">
              <Button type="submit" variant="primary" className="w-full" isLoading={isLoading}>
                Sign In
              </Button>
            </div>
          </form>

          <div className="mt-6 border-t border-gray-100 pt-5 space-y-4">
            <div className="p-4 rounded-xl bg-forest-50/70 border border-forest-200 text-left space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-forest-900">Explore Linked Demo Ecosystem</span>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  Sample Data
                </span>
              </div>
              <p className="text-xs text-forest-800 leading-relaxed">
                Switch between Restaurant, Hotel, Cafe, Verified NGO, and Pending NGO workspaces sharing live Community Connect transactions.
              </p>
              <div>
                <label htmlFor="demo-persona" className="block text-[11px] font-semibold text-forest-900 mb-1">
                  Choose Demo Account
                </label>
                <select
                  id="demo-persona"
                  value={demoPersona}
                  onChange={(e) => setDemoPersona(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-forest-300 rounded-lg text-charcoal-800 focus:outline-none focus:ring-2 focus:ring-forest-500"
                >
                  <option value="restaurant_owner">Green Valley Bistro [Sample Kitchen] — Owner</option>
                  <option value="restaurant_staff">Green Valley Bistro [Sample Kitchen] — Kitchen Staff</option>
                  <option value="hotel_manager">Royal Orchid Heritage Hotel [Sample Hotel] — Manager</option>
                  <option value="cafe_owner">Filter Kaapi &amp; Bakehouse [Sample Cafe] — Owner</option>
                  <option value="ngo_verified">Hope Community Kitchen [Sample NGO] — Verified NGO</option>
                  <option value="ngo_pending">Neighbourhood Food Support [Sample NGO] — Pending Verification</option>
                </select>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full bg-white border-forest-300 text-forest-900 hover:bg-forest-100"
                onClick={() => handleDemoLogin()}
                isLoading={isDemoLoading}
              >
                <Sparkles className="w-4 h-4 mr-1.5 text-amber-500" />
                Launch Selected Demo Account
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full bg-white border-emerald-300 text-emerald-900 hover:bg-emerald-50"
                onClick={handleDemoNgoLogin}
                isLoading={isNgoDemoLoading}
              >
                Quick Launch Verified NGO Demo
              </Button>
            </div>

            <div className="text-xs text-charcoal-600 text-center space-y-1">
              <p>
                New restaurant / hotel?{' '}
                <Link to="/signup" className="font-semibold text-forest-600 hover:text-forest-700">
                  Create restaurant workspace
                </Link>
              </p>
              <p>
                NGO or community kitchen?{' '}
                <Link to="/ngo-signup" className="font-semibold text-emerald-700 hover:text-emerald-800">
                  Register NGO / Community Org
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
