import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import { tokenStorage } from '../lib/axios';

const AuthContext = createContext(null);

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (window.location.hash?.includes('session_id=')) {
      setLoading(false);
      return;
    }
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const { data } = await axios.get(`${API}/auth/me`, { withCredentials: true });
      setUser(data);
    } catch (error) {
      setUser(false);
      tokenStorage.clearTokens();
    } finally {
      setLoading(false);
    }
  };

  const storeTokens = (data) => {
    if (data?.access_token) {
      tokenStorage.setTokens(data.access_token, data.refresh_token);
    }
  };

  const login = async (email, password) => {
    const { data } = await axios.post(
      `${API}/auth/login`,
      { email, password },
      { withCredentials: true }
    );
    if (data.requires_otp) {
      return { requires_otp: true, email };
    }
    storeTokens(data);
    setUser(data.user);
    return { requires_otp: false, user: data.user };
  };

  const verifyOtp = async (email, otp) => {
    const { data } = await axios.post(
      `${API}/auth/verify-otp`,
      { email, otp },
      { withCredentials: true }
    );
    storeTokens(data);
    setUser(data);
    return data;
  };

  const resendOtp = async (email) => {
    await axios.post(`${API}/auth/resend-otp`, { email });
  };

  const register = async (email, password, name) => {
    const { data } = await axios.post(
      `${API}/auth/register`,
      { email, password, name },
      { withCredentials: true }
    );
    storeTokens(data);
    setUser(data);
    return data;
  };

  const googleSignIn = (redirectPath = '/dashboard') => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + redirectPath;
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  const exchangeGoogleSession = async (sessionId) => {
    const { data } = await axios.post(
      `${API}/auth/google/session`,
      { session_id: sessionId },
      { withCredentials: true }
    );
    storeTokens(data);
    setUser(data);
    return data;
  };

  const logout = async () => {
    try {
      await axios.post(`${API}/auth/logout`, {}, { withCredentials: true });
    } catch (e) {
      // ignore
    }
    tokenStorage.clearTokens();
    setUser(false);
  };

  const enable2FA = async (password) => {
    const { data } = await axios.post(
      `${API}/auth/2fa/enable`,
      { password },
      { withCredentials: true }
    );
    setUser((prev) => ({ ...prev, two_fa_enabled: true }));
    return data;
  };

  const disable2FA = async (password) => {
    const { data } = await axios.post(
      `${API}/auth/2fa/disable`,
      { password },
      { withCredentials: true }
    );
    setUser((prev) => ({ ...prev, two_fa_enabled: false }));
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        verifyOtp,
        resendOtp,
        register,
        googleSignIn,
        exchangeGoogleSession,
        logout,
        enable2FA,
        disable2FA,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
