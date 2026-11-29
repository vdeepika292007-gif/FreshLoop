import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Leaf, ShieldCheck } from 'lucide-react';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { api } from '../lib/api';
import { useAuth } from '../features/auth/AuthContext';

export default function SignupPage() {
  const { signup } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await api.post<{
        token: string;
        user: any;
        organization: any;
      }>('/v1/auth/signup', {
        name,
        email,
        password,
        organizationName: organizationName || undefined,
      });

      signup(res.token, res.user, res.organization);
    } catch (err: any) {
      setError(err.message || 'Sign up failed. Please check the provided information.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-forest-600 text-white shadow-md mb-4">
          <Leaf className="w-6 h-6 text-emerald-300" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-charcoal-900">
          Get Started with FreshLoop
        </h2>
        <p className="mt-1 text-xs text-charcoal-500">
          Create your account and set up your organization workspace.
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
                label="Full Name"
                id="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Chef Jane Doe"
              />
            </div>

            <div>
              <Input
                label="Organization / Kitchen Name"
                id="orgName"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="e.g. Green Valley Bistro"
                helperText="Leave empty to use your default personal workspace"
              />
            </div>

            <div>
              <Input
                label="Work Email"
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jane@greenvalley.com"
              />
            </div>

            <div>
              <Input
                label="Password"
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            <div className="p-3 rounded-lg bg-forest-50 border border-forest-100 flex items-start gap-2.5 text-xs text-forest-800">
              <ShieldCheck className="w-4 h-4 text-forest-600 flex-shrink-0 mt-0.5" />
              <span>
                By continuing, you acknowledge that FreshLoop operates as an advisory inventory platform and complies with food-handling operator guidelines.
              </span>
            </div>

            <div className="pt-2">
              <Button type="submit" variant="primary" className="w-full" isLoading={isLoading}>
                Create Account & Organization
              </Button>
            </div>
          </form>

          <div className="mt-6 border-t border-gray-100 pt-4 text-center">
            <p className="text-xs text-charcoal-600">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-forest-600 hover:text-forest-700">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
