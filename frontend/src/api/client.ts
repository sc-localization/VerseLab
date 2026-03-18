import axios, { type AxiosError, type AxiosRequestConfig } from 'axios';
import { authStore } from '../store/authStore';

const API_URL =
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- empty string must fallback to default
  (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1';

interface RefreshTokenResponse {
  access_token: string;
  refresh_token: string;
}

interface OriginalRequestConfig extends AxiosRequestConfig {
  _retry?: boolean;
}

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue: {
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}[] = [];

const processQueue = (error: Error | null, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (token) prom.resolve(token);
    else prom.reject(error ?? new Error('Token refresh failed'));
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError & { config?: OriginalRequestConfig }) => {
    const axiosError = error;
    const originalRequest = axiosError.config;
    const url = originalRequest?.url ?? '';
    const isAuthRoute = url.includes('/auth/');

    if (
      axiosError.response?.status === 401 &&
      !isAuthRoute &&
      originalRequest &&
      !originalRequest._retry
    ) {
      const refreshToken = localStorage.getItem('refreshToken');

      if (!refreshToken) {
        authStore.logout();
        return Promise.reject(
          error instanceof Error ? error : new Error(String(error))
        );
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${String(token)}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post<RefreshTokenResponse>(
          `${API_URL}/auth/refresh`,
          {
            refresh_token: refreshToken,
          }
        );
        const newAccessToken = res.data.access_token;
        const newRefreshToken = res.data.refresh_token;
        localStorage.setItem('authToken', newAccessToken);
        localStorage.setItem('refreshToken', newRefreshToken);
        processQueue(null, newAccessToken);
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return await api(originalRequest);
      } catch (refreshError) {
        const refreshErr =
          refreshError instanceof Error
            ? refreshError
            : new Error(String(refreshError));
        processQueue(refreshErr, null);
        authStore.logout();
        throw refreshErr;
      } finally {
        isRefreshing = false;
      }
    }

    if (axiosError.response?.status === 401 && !isAuthRoute) {
      authStore.logout();
    }

    return Promise.reject(
      error instanceof Error ? error : new Error(String(error))
    );
  }
);

export default api;
