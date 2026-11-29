import React, { createContext, useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Organization } from '../../lib/types';
import { api, setAuthToken, setActiveOrganizationId, getActiveOrganizationId } from '../../lib/api';

interface AuthContextType {
  user: User | null;
  activeOrg: Organization | null;
  organizations: Organization[];
  isLoading: boolean;
  login: (token: string, user: User, orgs: Organization[]) => void;
  signup: (token: string, user: User, defaultOrg: Organization) => void;
  logout: () => void;
  switchOrganization: (orgId: string) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrg, setActiveOrg] = useState<Organization | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  const loadCurrentSession = async () => {
    try {
      const token = localStorage.getItem('freshloop_token');
      if (!token) {
        setIsLoading(false);
        return;
      }

      const res = await api.get<{ user: User; organizations: Organization[] }>('/v1/auth/me');
      setUser(res.user);
      setOrganizations(res.organizations || []);

      const savedOrgId = getActiveOrganizationId();
      const matchedOrg = res.organizations?.find((o) => o.id === savedOrgId) || res.organizations?.[0] || null;

      if (matchedOrg) {
        setActiveOrg(matchedOrg);
        setActiveOrganizationId(matchedOrg.id);
      }
    } catch (err) {
      console.warn('Session verification failed, clearing auth state');
      setAuthToken(null);
      setActiveOrganizationId(null);
      setUser(null);
      setActiveOrg(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCurrentSession();
  }, []);

  const login = (token: string, userData: User, orgs: Organization[]) => {
    setAuthToken(token);
    setUser(userData);
    setOrganizations(orgs);
    if (orgs.length > 0) {
      setActiveOrg(orgs[0]);
      setActiveOrganizationId(orgs[0].id);
    }
    navigate('/app/dashboard');
  };

  const signup = (token: string, userData: User, defaultOrg: Organization) => {
    setAuthToken(token);
    setUser(userData);
    setOrganizations([defaultOrg]);
    setActiveOrg(defaultOrg);
    setActiveOrganizationId(defaultOrg.id);
    navigate('/app/dashboard');
  };

  const logout = async () => {
    try {
      await api.post('/v1/auth/logout');
    } catch (err) {
      // Ignore network errors on logout
    }
    setAuthToken(null);
    setActiveOrganizationId(null);
    setUser(null);
    setActiveOrg(null);
    setOrganizations([]);
    navigate('/login');
  };

  const switchOrganization = (orgId: string) => {
    const found = organizations.find((o) => o.id === orgId);
    if (found) {
      setActiveOrg(found);
      setActiveOrganizationId(found.id);
      // Reload page state or query cache
      window.location.reload();
    }
  };

  const refreshUser = async () => {
    await loadCurrentSession();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        activeOrg,
        organizations,
        isLoading,
        login,
        signup,
        logout,
        switchOrganization,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
