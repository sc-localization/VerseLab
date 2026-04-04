// ─── Domain types ───
// Typed unions mirroring backend enums. Single source of truth for the frontend.

// Role & project enums

export type GlobalRole = 'ADMIN' | 'USER';
export type RoleProject = 'MANAGER' | 'EDITOR';
export type ProjectType = 'NER' | 'TRANSLATION';
export type AnnotationStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export type ImportStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

// Vote value (up / down / no vote)

export type VoteValue = 1 | -1;

// Enum-like constants for type-safe comparisons (avoids string literals in code)

export const GlobalRoles = {
  ADMIN: 'ADMIN',
  USER: 'USER',
} as const satisfies Record<GlobalRole, GlobalRole>;

export const ProjectRoles = {
  MANAGER: 'MANAGER',
  EDITOR: 'EDITOR',
} as const satisfies Record<RoleProject, RoleProject>;

export const ProjectTypes = {
  NER: 'NER',
  TRANSLATION: 'TRANSLATION',
} as const satisfies Record<ProjectType, ProjectType>;

export const AnnotationStatuses = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const satisfies Record<AnnotationStatus, AnnotationStatus>;

export const ImportStatuses = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const satisfies Record<ImportStatus, ImportStatus>;

// Status → Ant Design color mapping (eliminates repeated ternary chains)

const ANNOTATION_STATUS_COLOR: Record<AnnotationStatus, string> = {
  APPROVED: 'success',
  REJECTED: 'error',
  SUBMITTED: 'warning',
  DRAFT: 'default',
};

export function annotationStatusColor(status: AnnotationStatus): string {
  return ANNOTATION_STATUS_COLOR[status];
}

const PROJECT_TYPE_TAG_COLOR: Record<ProjectType, string> = {
  NER: 'magenta',
  TRANSLATION: 'blue',
};

export function projectTypeColor(type: ProjectType): string {
  return PROJECT_TYPE_TAG_COLOR[type];
}

// Role checks (replaces scattered string comparisons)

export function isAdmin(
  role: GlobalRole | RoleProject | null | undefined
): boolean {
  return role === GlobalRoles.ADMIN;
}

export function isManagerOrAdmin(
  role: GlobalRole | RoleProject | null | undefined
): boolean {
  return role === GlobalRoles.ADMIN || role === ProjectRoles.MANAGER;
}

// Workspace task status (discriminated union replaces derived booleans)

export type TaskStatus =
  | { kind: 'pending'; label: 'Pending'; color: 'default' }
  | { kind: 'in_progress'; label: 'In Progress'; color: 'processing' }
  | { kind: 'approved'; label: 'Approved'; color: 'success' };

export function taskStatus(
  annotationCount: number,
  hasFinal: boolean
): TaskStatus {
  if (hasFinal)
    return { kind: 'approved', label: 'Approved', color: 'success' };
  if (annotationCount > 0)
    return { kind: 'in_progress', label: 'In Progress', color: 'processing' };
  return { kind: 'pending', label: 'Pending', color: 'default' };
}

export type TaskStatusFilter = '' | 'pending' | 'in_progress' | 'final';

//Notification typed strings

export type NotificationType = 'review' | 'comment';
export type NotificationResourceType = 'annotation';

// Audit log typed strings

export type AuditAction =
  | 'setup'
  | 'register'
  | 'login'
  | 'password_change'
  | 'create'
  | 'delete'
  | 'add_member'
  | 'update_member_role'
  | 'remove_member'
  | 'import_pending'
  | 'import'
  | 'import_approved'
  | 'import_rejected'
  | 'export'
  | 'toggle_active'
  | 'change_role'
  | 'regenerate';

export type AuditResourceType = 'user' | 'invitation' | 'project';

// Auth form mode (replaces boolean flags)

export type AuthFormToggleMode = 'login' | 'register';
export type AuthFormMode = 'setup' | 'login' | 'register' | 'invite';

// NER label colors

export const LABEL_COLORS: Readonly<Record<string, string>> = {
  PER: '#3b82f6',
  ORG: '#8b5cf6',
  LOC: '#10b981',
  GPE: '#06b6d4',
  FAC: '#f59e0b',
  MISC: '#6b7280',
  PRODUCT: '#ec4899',
  EVENT: '#f97316',
  SHIP: '#0ea5e9',
  ARMOR: '#84cc16',
  WEAPON: '#ef4444',
  QUANTITY: '#14b8a6',
  DATE: '#a855f7',
  MONEY: '#eab308',
} as const;

// Language codes

export type LanguageCode =
  | 'en'
  | 'ru'
  | 'de'
  | 'fr'
  | 'es'
  | 'pt'
  | 'it'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'pl'
  | 'nl'
  | 'tr'
  | 'cs'
  | 'uk'
  | 'ar'
  | 'sv'
  | 'da'
  | 'fi'
  | 'hu'
  | 'no'
  | 'ro';
