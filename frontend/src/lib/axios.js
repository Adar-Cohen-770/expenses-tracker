import axios from 'axios';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// Setup axios defaults - send cookies AND we'll also add Authorization header
axios.defaults.withCredentials = true;

// Token storage helpers
export const tokenStorage = {
  getAccessToken: () => localStorage.getItem('access_token'),
  getRefreshToken: () => localStorage.getItem('refresh_token'),
  setTokens: (accessToken, refreshToken) => {
    if (accessToken) localStorage.setItem('access_token', accessToken);
    if (refreshToken) localStorage.setItem('refresh_token', refreshToken);
  },
  clearTokens: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  },
};

// Request interceptor - add Authorization header from localStorage as fallback for cookies
axios.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error) => {
  failedQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve();
  });
  failedQueue = [];
};

axios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    const isAuthEndpoint =
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/register') ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/verify-otp');

    if (error.response?.status !== 401 || originalRequest._retry || isAuthEndpoint) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      })
        .then(() => axios(originalRequest))
        .catch((err) => Promise.reject(err));
    }

    originalRequest._retry = true;
    isRefreshing = true;

    try {
      // Send refresh_token in Authorization header (fallback for blocked cookies)
      const refreshToken = tokenStorage.getRefreshToken();
      const headers = refreshToken ? { Authorization: `Bearer ${refreshToken}` } : {};
      const { data } = await axios.post(`${API}/auth/refresh`, {}, {
        withCredentials: true,
        headers,
      });
      if (data.access_token) {
        tokenStorage.setTokens(data.access_token, data.refresh_token);
      }
      processQueue(null);
      // Retry original with new token
      if (data.access_token) {
        originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
      }
      return axios(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError);
      tokenStorage.clearTokens();
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  }
);

export default axios;
