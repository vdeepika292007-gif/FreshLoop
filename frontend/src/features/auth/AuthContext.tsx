import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Organization } from '../../lib/types';
import { api, setActiveOrganizationId, getActiveOrganizationId } from '../../lib/api';

interface AuthContextType {
  user: User | null;
  activeOrg: Organization | null;
  organizations: Organization[];
  isLoading: boolean;
  login: (user: User, orgs: Organization[]) => void;
  signup: (user: User, defaultOrg: Organization) => void;
  logout: () => void;
  switchOrganization: (orgId: string) => void;
  refreshUser: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeOrg, setActiveOrg] = useState<Organization | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const activeOrgIdRef = useRef<string | null>(null);
  activeOrgIdRef.current = activeOrg?.id || null;
  const navigate = useNavigate();

  const loadCurrentSession = async () => {
    try {
      const res = await api.get<{ user: User; organizations: Organization[] }>('/v1/auth/me');
      setUser(res.user);
      setOrganizations(res.organizations || []);

      const savedOrgId = getActiveOrganizationId();
      const matchedOrg = res.organizations?.find((o) => o.id === savedOrgId) || res.organizations?.[0] || null;

      if (matchedOrg) {
        setActiveOrg(matchedOrg);
        setActiveOrganizationId(matchedOrg.id);
      }
    } catch {
      setActiveOrganizationId(null);
      setUser(null);
      setActiveOrg(null);
      setOrganizations([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    localStorage.removeItem('freshloop_token');
    loadCurrentSession();

    const handleStorageOrFocus = () => {
      const latestOrgId = localStorage.getItem('freshloop_org_id');
      if (latestOrgId && activeOrgIdRef.current && latestOrgId !== activeOrgIdRef.current) {
        loadCurrentSession();
      }
    };
    window.addEventListener('storage', handleStorageOrFocus);
    window.addEventListener('focus', handleStorageOrFocus);
    return () => {
      window.removeEventListener('storage', handleStorageOrFocus);
      window.removeEventListener('focus', handleStorageOrFocus);
    };
  }, []);

  const isNgoOrg = (org?: Organization | null) =>
    org?.organizationType === 'ngo' || org?.organizationType === 'community_org';

  const login = (userData: User, orgs: Organization[]) => {
    setUser(userData);
    setOrganizations(orgs);
    if (orgs.length > 0) {
      setActiveOrg(orgs[0]);
      setActiveOrganizationId(orgs[0].id);
      navigate(isNgoOrg(orgs[0]) ? '/ngo/dashboard' : '/app/dashboard');
    } else {
      navigate('/app/dashboard');
    }
  };

  const signup = (userData: User, defaultOrg: Organization) => {
    setUser(userData);
    setOrganizations([defaultOrg]);
    setActiveOrg(defaultOrg);
    setActiveOrganizationId(defaultOrg.id);
    navigate(isNgoOrg(defaultOrg) ? '/ngo/dashboard' : '/app/dashboard');
  };

  const logout = async () => {
    try {
      await api.post('/v1/auth/logout');
    } catch {
      // Ignore network errors on logout
    }
    setActiveOrganizationId(null);
    setUser(null);
    setActiveOrg(null);
    setOrganizations([]);
    navigate('/', { replace: true });
  };

  const switchOrganization = (orgId: string) => {
    const found = organizations.find((o) => o.id === orgId);
    if (found) {
      setActiveOrg(found);
      setActiveOrganizationId(found.id);
      window.location.reload();
    }
  };

  const refreshUser = async () => {
    await loadCurrentSession();
  };

  const hasPermission = (permission: string): boolean => {
    if (!activeOrg) return false;
    if (activeOrg.role === 'owner' || activeOrg.role === 'admin') return true;
    return (activeOrg.permissions || []).includes(permission);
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
        hasPermission,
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
