import { makeAutoObservable } from 'mobx';
import api from '../api/client';
import {
  toUserError,
  isTokenResponse,
  isSetupStatusResponse,
  isInvitationVerifyResponse,
  isUserProfile,
  type UserProfile,
  type SetupStatusResponse,
  type TokenResponse,
  type InvitationVerifyResponse,
} from '../types/api';
import { GlobalRoles } from '../types/domain';

export type AuthActionResult =
  | { status: 'success'; message?: string }
  | { status: 'error'; message: string };

export type VerifyInvitationResult =
  | { status: 'success'; email: string }
  | { status: 'error'; message: string };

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

  setLoading(value: boolean) {
    this.isLoading = value;
  }

  setIsSetup(value: boolean) {
    this.isSetup = value;
  }

  setAuthenticated(value: boolean) {
    this.isAuthenticated = value;
  }

  setAuthData(user: UserProfile) {
    this.user = user;
    this.isAuthenticated = true;
  }

  logout = () => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('refreshToken');
    this.isAuthenticated = false;
    this.user = null;
  };

  checkSetupStatus = async () => {
    try {
      const res = await api.get<SetupStatusResponse>('/auth/setup-status');
      if (isSetupStatusResponse(res.data)) {
        this.setIsSetup(res.data.is_setup);
      }
    } catch (e) {
      console.error('Failed to check setup status', e);
    }
  };

  private handleTokenResponse(data: TokenResponse) {
    const { access_token, refresh_token } = data;
    localStorage.setItem('authToken', access_token);
    if (refresh_token) {
      localStorage.setItem('refreshToken', refresh_token);
    }
    this.setAuthenticated(true);
  }

  setup = async (
    email: string,
    password: string,
    fullName: string
  ): Promise<AuthActionResult> => {
    this.setLoading(true);
    try {
      const res = await api.post<TokenResponse>('/auth/setup', {
        email,
        password,
        full_name: fullName,
      });
      if (!isTokenResponse(res.data)) {
        return { status: 'error', message: 'Invalid server response.' };
      }

      this.handleTokenResponse(res.data);
      this.setIsSetup(true);

      await this.fetchProfile();
      return { status: 'success' };
    } catch (e) {
      return { status: 'error', message: toUserError(e) };
    } finally {
      this.setLoading(false);
    }
  };

  login = async (
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    this.setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('username', email);
      params.append('password', password);

      const res = await api.post<TokenResponse>('/auth/login', params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (!isTokenResponse(res.data)) {
        return { status: 'error', message: 'Invalid server response.' };
      }

      this.handleTokenResponse(res.data);
      await this.fetchProfile();
      return { status: 'success' };
    } catch (e) {
      return { status: 'error', message: toUserError(e) };
    } finally {
      this.setLoading(false);
    }
  };

  verifyInvitation = async (token: string): Promise<VerifyInvitationResult> => {
    try {
      const res = await api.get<InvitationVerifyResponse>(
        `/auth/verify-invitation?token=${token}`
      );

      if (!isInvitationVerifyResponse(res.data)) {
        throw new Error('Invalid invitation response.');
      }

      if (isInvitationVerifyResponse(res.data)) {
        return { status: 'success', email: res.data.email };
      }
      return { status: 'error', message: 'Invalid invitation response.' };
    } catch (e) {
      return { status: 'error', message: toUserError(e) };
    }
  };

  register = async (
    email: string,
    password: string,
    name: string,
    invitationToken: string
  ): Promise<AuthActionResult> => {
    this.setLoading(true);
    try {
      const res = await api.post<TokenResponse>('/auth/register', {
        email,
        password,
        full_name: name,
        invitation_token: invitationToken,
      });

      if (!isTokenResponse(res.data)) {
        return { status: 'error', message: 'Invalid server response.' };
      }

      this.handleTokenResponse(res.data);
      await this.fetchProfile();
      return { status: 'success' };
    } catch (e) {
      return { status: 'error', message: toUserError(e) };
    } finally {
      this.setLoading(false);
    }
  };

  fetchProfile = async () => {
    try {
      const res = await api.get<UserProfile>('/users/me');
      if (isUserProfile(res.data)) {
        this.setAuthData(res.data);
      } else {
        this.logout();
      }
    } catch (e) {
      console.error('Failed to fetch profile', e);
      this.logout();
    }
  };

  get isAdmin() {
    return this.user?.role === GlobalRoles.ADMIN;
  }
}

export const authStore = new AuthStore();
export type { UserProfile };
