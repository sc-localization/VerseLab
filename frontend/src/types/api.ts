// --- Backend contract types ---
// Must match backend Pydantic schemas exactly.

import type { AxiosError } from 'axios';
import type {
  GlobalRole,
  RoleProject,
  ProjectType,
  AnnotationStatus,
  ImportStatus,
  VoteValue,
  NotificationType,
  NotificationResourceType,
  AuditAction,
  AuditResourceType,
} from '.';
import { ProjectTypes } from '.';

// Re-export enums for consumers that import from api.ts
export type {
  GlobalRole,
  RoleProject,
  ProjectType,
  AnnotationStatus,
  ImportStatus,
  VoteValue,
};

// --- Auth ---

export interface SetupStatusResponse {
  is_setup: boolean;
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  token_type: string;
}

// --- User ---

export interface UserProfile {
  id: number;
  email: string;
  full_name: string | null;
  role: GlobalRole;
}

// --- Project ---

export interface ProjectConfig {
  source_language?: string;
  target_languages?: string[];
  labels?: string[];
  auto_approve_threshold?: number;
}

export interface Project {
  id: number;
  name: string;
  type: ProjectType;
  created_by: number;
  config: ProjectConfig;
  created_at: string;
  my_role?: RoleProject | null;
}

// --- Task ---

export interface NERTaskData {
  text: string;
  original_id?: string;
}

export interface TranslationTaskData {
  source: string;
  key: string;
}

export type TaskData = NERTaskData | TranslationTaskData;

export interface Task {
  id: number;
  data: TaskData;
  project_id: number;
}

// --- Annotation ---

export interface NEREntity {
  start: number;
  end: number;
  label: string;
  text: string;
}

export type NERAnnotationResult = NEREntity[];
export type TranslationAnnotationResult = Record<string, string>;

// --- Invitation ---

export interface Invitation {
  id: number;
  email: string;
  token: string;
  expires_at: string;
  used_by: number | null;
}

export interface InvitationVerifyResponse {
  email: string;
  is_valid: boolean;
}

// --- Project Member ---

export interface ProjectMember {
  user_id: number;
  email: string;
  full_name: string | null;
  role: RoleProject;
}

// --- Presence ---

export interface PresenceUser {
  id: number;
  name: string;
  task_id: number | null;
}

// --- Project role (from my-role endpoint) ---

export interface ProjectRoleInfo {
  role: RoleProject | GlobalRole;
}

// --- Task list item ---

export interface TaskListItem {
  id: number;
  data: TaskData;
  project_id: number;
  annotation_count: number;
  has_final: boolean;
}

export interface TaskListResponse {
  items: TaskListItem[];
  total: number;
}

// --- Annotation list item ---

export interface AnnotationListItem {
  id: number;
  task_id: number;
  user_id: number;
  user_email: string;
  user_full_name: string | null;
  result: NERAnnotationResult | TranslationAnnotationResult;
  status: AnnotationStatus;
  review_note: string | null;
  is_final: boolean;
  created_at: string;
  updated_at: string;
  task_data: TaskData | null;
}

// Annotation with vote info (from task annotations endpoint)
export interface TaskAnnotation {
  id: number;
  task_id: number;
  user_id: number;
  user_email: string;
  user_full_name: string | null;
  result: NERAnnotationResult | TranslationAnnotationResult;
  status: AnnotationStatus;
  review_note: string | null;
  is_final: boolean;
  created_at: string;
  updated_at: string;
  votes_up: number;
  votes_down: number;
  user_vote: VoteValue | null;
}

export interface AnnotationListResponse {
  items: AnnotationListItem[];
  total: number;
}

// --- Comment ---

export interface Comment {
  id: number;
  annotation_id: number;
  user_id: number;
  user_email: string;
  user_full_name: string | null;
  text: string;
  parent_id: number | null;
  created_at: string;
}

// --- AuditLog ---

export interface AuditLogItem {
  id: number;
  user_id: number | null;
  user_email: string | null;
  action: AuditAction;
  resource_type: AuditResourceType;
  resource_id: number | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface AuditLogListResponse {
  items: AuditLogItem[];
  total: number;
}

// --- Notification ---

export interface Notification {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  resource_type: NotificationResourceType | null;
  resource_id: number | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListResponse {
  items: Notification[];
  total: number;
  unread_count: number;
}

// --- Stats ---

export interface ProjectStats {
  total_tasks: number;
  annotated_tasks: number;
  approved_tasks: number;
  rejected_tasks: number;
  pending_review: number;
  progress_percent: number;
  avg_annotations_per_task: number;
}

export interface AnnotatorStats {
  user_id: number;
  email: string;
  full_name: string | null;
  total_annotations: number;
  approved: number;
  rejected: number;
  pending: number;
}

export interface OverviewStats {
  total_users: number;
  total_projects: number;
  total_tasks: number;
  total_annotations: number;
}

// --- User list (admin) ---

export interface UserProjectAssignment {
  project_id: number;
  project_name: string;
  role: RoleProject;
}

export interface UserListItem {
  id: number;
  email: string;
  full_name: string | null;
  role: GlobalRole;
  is_active: boolean;
  created_at: string;
}

export interface PendingImport {
  id: number;
  project_id: number;
  project_name: string | null;
  uploaded_by: number;
  uploader_email: string | null;
  filename: string;
  replace_existing: boolean;
  status: ImportStatus;
  task_count: number;
  review_note: string | null;
  created_at: string;
}

export interface UserListItemWithProjects extends UserListItem {
  project_assignments: UserProjectAssignment[];
}

// --- Glossary ---

export interface GlossaryTerm {
  id: number;
  project_id: number;
  source_term: string;
  translations: Record<string, string>;
  notes: string | null;
  created_at: string;
}

// --- Error handling ---

export interface ApiErrorDetail {
  detail: string;
}

export function isAxiosError(e: unknown): e is AxiosError<ApiErrorDetail> {
  return (
    typeof e === 'object' &&
    e !== null &&
    'isAxiosError' in e &&
    (e as AxiosError).isAxiosError
  );
}

// --- TaskData type guards ---

export function isNERTaskData(data: TaskData): data is NERTaskData {
  return 'text' in data;
}

export function isTranslationTaskData(
  data: TaskData
): data is TranslationTaskData {
  return 'source' in data;
}

export function getTaskText(data: TaskData): string {
  if (isNERTaskData(data)) return data.text;
  if (isTranslationTaskData(data)) return data.source;
  return '';
}

// --- Type guards ---

export function isTokenResponse(data: unknown): data is TokenResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'access_token' in data &&
    typeof (data as TokenResponse).access_token === 'string'
  );
}

export function isSetupStatusResponse(
  data: unknown
): data is SetupStatusResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'is_setup' in data &&
    typeof (data as SetupStatusResponse).is_setup === 'boolean'
  );
}

export function isInvitationVerifyResponse(
  data: unknown
): data is InvitationVerifyResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'email' in data &&
    'is_valid' in data &&
    typeof (data as InvitationVerifyResponse).email === 'string' &&
    typeof (data as InvitationVerifyResponse).is_valid === 'boolean'
  );
}

export function isUserProfile(data: unknown): data is UserProfile {
  if (typeof data !== 'object' || data === null) return false;
  const d = data as Record<string, unknown>;
  return typeof d.id === 'number' && typeof d.email === 'string';
}

export function isProject(data: unknown): data is Project {
  if (typeof data !== 'object' || data === null) return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.id === 'number' &&
    typeof d.type === 'string' &&
    (d.type === ProjectTypes.NER || d.type === ProjectTypes.TRANSLATION)
  );
}

// --- User-facing error mapper ---

export function toUserError(e: unknown): string {
  if (!isAxiosError(e)) {
    if (e instanceof Error) return e.message;
    return 'Connection error. Check if the server is running.';
  }

  const status = e.response?.status;
  const rawDetail = (e.response?.data as Record<string, unknown> | undefined)
    ?.detail;

  if (!status) return 'Connection error. Check if the server is running.';

  if (status >= 500) return 'Server error. Please try again later.';

  if (rawDetail && typeof rawDetail === 'string') return rawDetail;

  if (status === 401) return 'Invalid credentials.';

  if (status === 403) return 'Access denied.';

  if (status === 400) return 'Invalid request.';

  return 'Something went wrong. Please try again.';
}
