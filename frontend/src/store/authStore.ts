import { makeAutoObservable, runInAction } from 'mobx';
import api from '../api/client';
import {
  isTokenResponse,
  isSetupStatusResponse,
  isInvitationVerifyResponse,
  isUserProfile,
  toUserError,
  type UserProfile,
  type SetupStatusResponse,
  type TokenResponse,
  type InvitationVerifyResponse,
} from '../types/api';
import {
  GlobalRoles,
  type AuthFormMode,
  type AuthFormToggleMode,
} from '../types';

export interface VerifyInvitationResult {
  email: string;
}

class AuthStore {
  public isAuthenticated = !!localStorage.getItem('authToken');
  public user: UserProfile | null = null;
  public isLoading = false;
  public isSetup: boolean | null = null;
  public setupError: string | null = null;

  // Form-related state
  public formModeToggle: AuthFormToggleMode = 'login';
  public inviteToken: string | null = null;
  public invitedEmail: string | null = null;
  public tokenError: string | null = null;
  public isValidatingToken = false;

  constructor() {
    makeAutoObservable(this);

    if (this.isAuthenticated) {
      void this.fetchProfile();
    }
  }

  // --- Private Helpers & Setters ---

  private setIsSetup(value: boolean) {
    this.isSetup = value;
  }

  private setAuthenticated(value: boolean) {
    this.isAuthenticated = value;
  }

  private setAuthData(user: UserProfile) {
    this.user = user;
    this.isAuthenticated = true;
  }

  private setLoading(value: boolean) {
    this.isLoading = value;
  }

  private handleTokenResponse(data: TokenResponse) {
    const { access_token, refresh_token } = data;
    localStorage.setItem('authToken', access_token);

    if (refresh_token) {
      localStorage.setItem('refreshToken', refresh_token);
    }

    this.setAuthenticated(true);
  }

  private verifyInvitation = async (
    token: string
  ): Promise<VerifyInvitationResult> => {
    const res = await api.get<InvitationVerifyResponse>(
      `/auth/verify-invitation?token=${token}`
    );

    if (!isInvitationVerifyResponse(res.data)) {
      throw new Error('Invalid invitation response.');
    }

    return { email: res.data.email };
  };

  // --- Public Actions ---

  public checkSetupStatus = async () => {
    this.setupError = null;

    try {
      const res = await api.get<SetupStatusResponse>('/auth/setup-status');

      runInAction(() => {
        if (isSetupStatusResponse(res.data)) {
          this.setIsSetup(res.data.is_setup);
        }
      });
    } catch (error) {
      runInAction(() => {
        this.setupError = toUserError(error);
      });
      console.error('Failed to check setup status', error);
    }
  };

  public fetchProfile = async () => {
    try {
      const res = await api.get<UserProfile>('/users/me');
      runInAction(() => {
        if (isUserProfile(res.data)) {
          this.setAuthData(res.data);
        } else {
          this.logout();
        }
      });
    } catch (e) {
      console.error('Failed to fetch profile', e);
      runInAction(() => {
        this.logout();
      });
    }
  };

  public initializeAuthForm = async (token: string | null) => {
    if (this.inviteToken === token) return;

    this.inviteToken = token;

    if (token) {
      this.formModeToggle = 'register';
      this.isValidatingToken = true;
      this.tokenError = null;

      try {
        const { email } = await this.verifyInvitation(token);
        runInAction(() => {
          this.invitedEmail = email;
        });
      } catch (e) {
        runInAction(() => {
          this.tokenError = toUserError(e);
          this.formModeToggle = 'login';
        });
        throw e;
      } finally {
        runInAction(() => {
          this.isValidatingToken = false;
        });
      }
    }
  };

  public login = async (email: string, password: string): Promise<void> => {
    this.setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('username', email);
      params.append('password', password);

      const res = await api.post<TokenResponse>('/auth/login', params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });

      if (!isTokenResponse(res.data)) {
        throw new Error('Invalid server response.');
      }

      runInAction(() => {
        this.handleTokenResponse(res.data);
      });
      await this.fetchProfile();
    } finally {
      runInAction(() => {
        this.setLoading(false);
      });
    }
  };

  public register = async (
    email: string,
    password: string,
    name: string,
    invitationToken: string
  ): Promise<void> => {
    this.setLoading(true);
    try {
      const res = await api.post<TokenResponse>('/auth/register', {
        email,
        password,
        full_name: name,
        invitation_token: invitationToken,
      });

      if (!isTokenResponse(res.data)) {
        throw new Error('Invalid server response.');
      }

      runInAction(() => {
        this.handleTokenResponse(res.data);
      });
      await this.fetchProfile();
    } finally {
      runInAction(() => {
        this.setLoading(false);
      });
    }
  };

  public setup = async (
    email: string,
    password: string,
    fullName: string
  ): Promise<void> => {
    this.setLoading(true);
    try {
      const res = await api.post<TokenResponse>('/auth/setup', {
        email,
        password,
        full_name: fullName,
      });
      if (!isTokenResponse(res.data)) {
        throw new Error('Invalid server response.');
      }

      runInAction(() => {
        this.handleTokenResponse(res.data);
        this.setIsSetup(true);
      });
      await this.fetchProfile();
    } finally {
      runInAction(() => {
        this.setLoading(false);
      });
    }
  };

  public logout = () => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('refreshToken');

    this.isAuthenticated = false;
    this.user = null;
  };

  public setMode(mode: AuthFormToggleMode) {
    this.formModeToggle = mode;

    if (mode === 'login') {
      this.invitedEmail = null;
      this.tokenError = null;
    }
  }

  // --- Public Computed Getters ---

  public get formMode(): AuthFormMode {
    if (this.isSetup === false) return 'setup';

    if (
      this.inviteToken &&
      this.formModeToggle === 'register' &&
      !this.tokenError
    ) {
      return 'invite';
    }

    return this.formModeToggle;
  }

  public get isAdmin() {
    return this.user?.role === GlobalRoles.ADMIN;
  }
}

export const authStore = new AuthStore();
export type { UserProfile };
