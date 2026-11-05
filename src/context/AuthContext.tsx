import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { apiRequest, getStoredToken, setStoredToken, clearStoredToken } from '../api/client';

export interface RegisterHospitalPayload {
  hospital_name: string;
  address?: string;
  phone?: string;
  admin_name: string;
  admin_email: string;
  admin_password: string;
  initial_staff?: Array<{
    full_name: string;
    role: 'receptionist' | 'doctor';
    department_id?: string;
    department_name?: string;
    password: string;
  }>;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  loginAdmin: (hospitalCodeOrUsername: string, emailOrPassword: string, maybePassword?: string) => Promise<void>;
  loginReceptionist: (hospitalCode: string, password: string) => Promise<void>;
  loginDoctor: (hospitalCode: string, departmentId: string, password: string) => Promise<void>;
  registerHospital: (payload: RegisterHospitalPayload) => Promise<any>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshUser = async () => {
    const currentToken = getStoredToken();
    if (!currentToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{ user: User }>('/api/auth/me');
      setUser(res.user);
    } catch (err) {
      console.warn('Failed to validate session token:', err);
      clearStoredToken();
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const loginAdmin = async (
    hospitalCodeOrUsername: string,
    emailOrPassword: string,
    maybePassword?: string
  ) => {
    let body: any = {};
    if (maybePassword !== undefined) {
      // (hospitalCode, email, password)
      body = {
        hospitalCode: hospitalCodeOrUsername,
        email: emailOrPassword,
        password: maybePassword,
      };
    } else {
      // (username, password) legacy
      body = {
        username: hospitalCodeOrUsername,
        password: emailOrPassword,
      };
    }

    const data = await apiRequest<{ token: string; user: User }>('/api/auth/login-admin', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
  };

  const loginReceptionist = async (hospitalCode: string, password: string) => {
    const data = await apiRequest<{ token: string; user: User }>('/api/auth/login-receptionist', {
      method: 'POST',
      body: JSON.stringify({ hospitalCode, password }),
    });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
  };

  const loginDoctor = async (hospitalCode: string, departmentId: string, password: string) => {
    const data = await apiRequest<{ token: string; user: User }>('/api/auth/login-doctor', {
      method: 'POST',
      body: JSON.stringify({ hospitalCode, departmentId, password }),
    });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
  };

  const registerHospital = async (payload: RegisterHospitalPayload) => {
    const data = await apiRequest<any>('/api/auth/register-hospital', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data;
  };

  const logout = () => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        loginAdmin,
        loginReceptionist,
        loginDoctor,
        registerHospital,
        logout,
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
