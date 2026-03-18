import { makeAutoObservable } from 'mobx';
import api from '../api/client';
import {
  toUserError,
  isTokenResponse,
  isSetupStatusResponse,
  isUserProfile,
  type UserProfile,
} from '../types/api';
import { GlobalRoles } from '../types/domain';

class AuthStore {
  isAuthenticated = !!localStorage.getItem('authToken');
  user: UserProfile | null = null;
  isLoading = false;
  isSetup: boolean | null = null;

  constructor() {
    makeAutoObservable(this);
    void this.checkSetupStatus();
    if (this.isAuthenticated) {
      void this.fetchProfile();
    }
  }

  private setLoading(v: boolean) {
    this.isLoading = v;
  }

  private setAuthenticated(token: string, refreshToken?: string) {
    localStorage.setItem('authToken', token);
    if (refreshToken) {
      localStorage.setItem('refreshToken', refreshToken);
    }
    this.isAuthenticated = true;
  }

  private setUser(user: UserProfile | null) {
    this.user = user;
  }

  private setSetup(v: boolean) {
    this.isSetup = v;
  }

  logout() {
    localStorage.removeItem('authToken');
    localStorage.removeItem('refreshToken');
    this.isAuthenticated = false;
    this.user = null;
  }

  async checkSetupStatus() {
    try {
      const res = await api.get('/auth/setup-status');
      if (!isSetupStatusResponse(res.data)) return;
      this.setSetup(res.data.is_setup);
    } catch (e) {
      console.error('Failed to check setup status', e);
    }
  }

  async setup(
    email: string,
    password: string,
    fullName: string
  ): Promise<string | null> {
    this.setLoading(true);
    try {
      const res = await api.post('/auth/setup', {
        email,
        password,
        full_name: fullName,
      });
      if (!isTokenResponse(res.data)) return 'Invalid server response.';
      this.setAuthenticated(res.data.access_token, res.data.refresh_token);
      this.setSetup(true);
      await this.fetchProfile();
      return null;
    } catch (e) {
      return toUserError(e);
    } finally {
      this.setLoading(false);
    }
  }

  async login(email: string, password: string): Promise<string | null> {
    this.setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('username', email);
      params.append('password', password);

      const res = await api.post('/auth/login', params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (!isTokenResponse(res.data)) return 'Invalid server response.';
      this.setAuthenticated(res.data.access_token, res.data.refresh_token);
      await this.fetchProfile();
      return null;
    } catch (e) {
      return toUserError(e);
    } finally {
      this.setLoading(false);
    }
  }

  async register(
    email: string,
    password: string,
    name: string,
    invitationToken: string
  ): Promise<string | null> {
    this.setLoading(true);
    try {
      const res = await api.post('/auth/register', {
        email,
        password,
        full_name: name,
        invitation_token: invitationToken,
      });

      if (!isTokenResponse(res.data)) return 'Invalid server response.';
      this.setAuthenticated(res.data.access_token, res.data.refresh_token);
      await this.fetchProfile();
      return null;
    } catch (e) {
      return toUserError(e);
    } finally {
      this.setLoading(false);
    }
  }

  async fetchProfile() {
    try {
      const res = await api.get('/users/me');
      if (!isUserProfile(res.data)) {
        this.logout();
        return;
      }
      this.setUser(res.data);
    } catch (e) {
      console.error('Failed to fetch profile', e);
      this.logout();
    }
  }

  get isAdmin() {
    return this.user?.role === GlobalRoles.ADMIN;
  }
}

export const authStore = new AuthStore();
export type { UserProfile };
