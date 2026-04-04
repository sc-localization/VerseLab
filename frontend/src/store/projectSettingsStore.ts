import { makeAutoObservable } from 'mobx';
import api from '../api/client';
import type { ProjectMember, UserListItem, RoleProject } from '../types/api';

interface ImportPreviewData {
  total_tasks: number;
  with_entities: number;
  entities_count: number;
  sample: {
    text: string;
    id?: string;
    key?: string;
    entities_count?: number;
  }[];
  filename: string;
}

class ProjectSettingsStore {
  members: ProjectMember[] = [];
  allUsers: UserListItem[] = [];
  membersLoading = false;
  importPreview: ImportPreviewData | null = null;
  pendingFile: File | null = null;
  uploading = false;

  constructor() {
    makeAutoObservable(this);
  }

  get availableUsers(): UserListItem[] {
    return this.allUsers.filter(
      (u) => !this.members.some((m) => m.user_id === u.id)
    );
  }

  setMembers(members: ProjectMember[]) {
    this.members = members;
  }

  setMembersLoading(value: boolean) {
    this.membersLoading = value;
  }

  setAllUsers(users: UserListItem[]) {
    this.allUsers = users;
  }

  setImportPreview(
    preview: ImportPreviewData | null,
    file: File | null = null
  ) {
    this.importPreview = preview;
    this.pendingFile = file;
  }

  setUploading(value: boolean) {
    this.uploading = value;
  }

  fetchMembers = async (projectId: string) => {
    this.setMembersLoading(true);
    try {
      const res = await api.get<ProjectMember[]>(
        `/projects/${projectId}/members`
      );
      this.setMembers(res.data);
    } finally {
      this.setMembersLoading(false);
    }
  };

  fetchUsers = async () => {
    try {
      const res = await api.get<UserListItem[]>('/users');
      this.setAllUsers(res.data);
    } catch {
      /* only admins */
    }
  };

  addMember = async (projectId: string, userId: number, role: RoleProject) => {
    await api.post(`/projects/${projectId}/members`, {
      user_id: userId,
      role,
    });
    await this.fetchMembers(projectId);
  };

  removeMember = async (projectId: string, userId: number) => {
    await api.delete(`/projects/${projectId}/members/${String(userId)}`);
    await this.fetchMembers(projectId);
  };

  changeRole = async (projectId: string, userId: number, role: RoleProject) => {
    await api.patch(`/projects/${projectId}/members/${String(userId)}`, {
      role,
    });
    await this.fetchMembers(projectId);
  };

  importPreviewFile = async (projectId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post<ImportPreviewData>(
      `/projects/${projectId}/import-preview`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    this.setImportPreview(res.data, file);
  };

  confirmImport = async (projectId: string, replace: boolean) => {
    if (!this.pendingFile) return 0;
    const formData = new FormData();
    formData.append('file', this.pendingFile);
    this.setUploading(true);
    try {
      const url = replace
        ? `/projects/${projectId}/import?replace=true`
        : `/projects/${projectId}/import`;
      const response = await api.post<{ count: number }>(url, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      this.setImportPreview(null, null);
      return response.data.count;
    } finally {
      this.setUploading(false);
    }
  };

  exportData = async (projectId: string, format: 'json' | 'ini') => {
    const response = await api.get(
      `/projects/${projectId}/export?format=${format}`,
      { responseType: 'blob' }
    );
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      format === 'json' ? 'export.json' : 'export.ini'
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  clearImportPreview = () => {
    this.importPreview = null;
    this.pendingFile = null;
  };

  reset = () => {
    this.members = [];
    this.allUsers = [];
    this.membersLoading = false;
    this.importPreview = null;
    this.pendingFile = null;
    this.uploading = false;
  };
}

export const projectSettingsStore = new ProjectSettingsStore();
