import { createContext, useContext, useState, useEffect } from 'react';
import { get, post } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    ensureSession();
  }, []);

  const applyAuth = (data) => {
    if (data?.token) localStorage.setItem('token', data.token);
    if (data?.user) setUser(data.user);
    return data?.user || null;
  };

  const ensureSession = async () => {
    setError(null);
    try {
      const token = localStorage.getItem('token');
      if (token) {
        try {
          const data = await get('/auth/me');
          if (data?.user) {
            setUser(data.user);
            return data.user;
          }
        } catch {
          localStorage.removeItem('token');
        }
      }
      const data = await post('/auth/session', {});
      return applyAuth(data);
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await post('/auth/logout');
    } catch {}
    localStorage.removeItem('token');
    setUser(null);
    setLoading(true);
    await ensureSession();
  };

  const setUserFromApi = (nextUser) => {
    if (nextUser) setUser((prev) => ({ ...(prev || {}), ...nextUser }));
  };

  return (
    <AuthContext.Provider value={{ user, loading, error, setError, ensureSession, logout, setUserFromApi }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
