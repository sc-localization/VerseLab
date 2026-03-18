import { makeAutoObservable } from 'mobx';
import type { RoleProject, GlobalRole } from '../types/domain';
import { isAdmin, isManagerOrAdmin, ProjectRoles } from '../types/domain';
import { authStore } from './authStore';

class ProjectRoleStore {
  role: RoleProject | GlobalRole | null = null;
  isLoading = false;

  constructor() {
    makeAutoObservable(this);
  }

  setRole = (role: RoleProject | GlobalRole) => {
    this.role = role;
  };

  setLoading = (v: boolean) => {
    this.isLoading = v;
  };

  clear = () => {
    this.role = null;
    this.isLoading = false;
  };

  get isManager(): boolean {
    return isManagerOrAdmin(this.role);
  }

  get isEditor(): boolean {
    return this.role === ProjectRoles.EDITOR;
  }

  get isAdmin(): boolean {
    return isAdmin(this.role);
  }

  get canManageProject(): boolean {
    return this.isManager || authStore.isAdmin;
  }
}

export const projectRoleStore = new ProjectRoleStore();
