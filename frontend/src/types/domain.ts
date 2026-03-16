// ─── Domain types ───
// Typed unions mirroring backend enums. Single source of truth for the frontend.

// Role & project enums

export type GlobalRole = 'ADMIN' | 'USER';
export type RoleProject = 'MANAGER' | 'EDITOR';
export type ProjectType = 'NER' | 'TRANSLATION';
export type AnnotationStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
export type ImportStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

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
