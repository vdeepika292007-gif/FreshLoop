import React from 'react';
import { useAuth } from '../../features/auth/AuthContext';

interface PermissionGateProps {
  permission: string | string[];
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export const PermissionGate: React.FC<PermissionGateProps> = ({
  permission,
  fallback = null,
  children,
}) => {
  const { hasPermission } = useAuth();
  const list = Array.isArray(permission) ? permission : [permission];
  const allowed = list.some((p) => hasPermission(p));
  return <>{allowed ? children : fallback}</>;
};
