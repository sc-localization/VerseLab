from datetime import datetime
from pydantic import BaseModel, EmailStr
from typing import Optional
from .models import RoleProject, AnnotationStatus, GlobalRole, ImportStatus


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str


class UserCreateWithToken(BaseModel):
    """Registration via invitation token."""
    email: EmailStr
    password: str
    full_name: str
    invitation_token: str


class SetupCreate(BaseModel):
    """First user (admin) setup — creates user with role=ADMIN."""
    email: EmailStr
    password: str
    full_name: str


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenPairResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class ProjectCreate(BaseModel):
    name: str
    type: str  # "NER" or "TRANSLATION"
    config: Optional[dict] = None


class ProjectResponse(BaseModel):
    id: int
    name: str
    type: str
    config: Optional[dict] = None
    created_by: int
    created_at: datetime

    class Config:
        from_attributes = True


class ProjectListResponse(ProjectResponse):
    """ProjectResponse + caller's role in the project (None for admins without membership)."""
    my_role: Optional[str] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    config: Optional[dict] = None


class TaskCreate(BaseModel):
    data: dict


class TaskResponse(BaseModel):
    id: int
    data: dict
    project_id: int

    class Config:
        from_attributes = True


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: Optional[str]
    role: GlobalRole = GlobalRole.USER

    class Config:
        from_attributes = True


# --- Annotation schemas ---

class AnnotationResponse(BaseModel):
    id: int
    task_id: int
    user_id: int
    result: dict | list
    status: AnnotationStatus
    review_note: Optional[str] = None
    is_final: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class AnnotationSubmit(BaseModel):
    result: dict | list


class AnnotationReview(BaseModel):
    status: AnnotationStatus  # APPROVED or REJECTED
    review_note: Optional[str] = None


# --- Vote schemas ---

class VoteCreate(BaseModel):
    value: int  # +1 or -1


class VoteResponse(BaseModel):
    id: int
    user_id: int
    annotation_id: int
    value: int

    class Config:
        from_attributes = True


# --- Invitation schemas ---

class InvitationCreate(BaseModel):
    email: EmailStr


class InvitationResponse(BaseModel):
    id: int
    email: str
    token: str
    expires_at: datetime
    used_by: Optional[int] = None

    class Config:
        from_attributes = True


# --- Member role update ---

class ProjectMemberAdd(BaseModel):
    user_id: int
    role: RoleProject = RoleProject.EDITOR


class ProjectMemberUpdate(BaseModel):
    role: RoleProject


class ProjectMemberResponse(BaseModel):
    user_id: int
    email: str
    full_name: Optional[str] = None
    role: RoleProject

    class Config:
        from_attributes = True


# --- User update ---

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    password: Optional[str] = None


# --- Task list with stats ---

class TaskListItem(BaseModel):
    id: int
    data: dict
    project_id: int
    annotation_count: int = 0
    has_final: bool = False

    class Config:
        from_attributes = True


class TaskListResponse(BaseModel):
    items: list[TaskListItem]
    total: int


# --- Annotation list item ---

class AnnotationListItem(BaseModel):
    id: int
    task_id: int
    user_id: int
    user_email: str
    user_full_name: Optional[str] = None
    result: dict | list
    status: AnnotationStatus
    review_note: Optional[str] = None
    is_final: bool
    created_at: datetime
    updated_at: datetime
    task_data: Optional[dict] = None

    class Config:
        from_attributes = True


# --- Comment schemas ---

class CommentCreate(BaseModel):
    text: str
    parent_id: Optional[int] = None


class CommentResponse(BaseModel):
    id: int
    annotation_id: int
    user_id: int
    user_email: str
    user_full_name: Optional[str] = None
    text: str
    parent_id: Optional[int] = None
    created_at: datetime

    class Config:
        from_attributes = True


# --- AuditLog schemas ---

class AuditLogResponse(BaseModel):
    id: int
    user_id: Optional[int] = None
    user_email: Optional[str] = None
    action: str
    resource_type: str
    resource_id: Optional[int] = None
    details: Optional[dict] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditLogListResponse(BaseModel):
    items: list[AuditLogResponse]
    total: int


# --- Notification schemas ---

class NotificationResponse(BaseModel):
    id: int
    type: str
    title: str
    message: str
    resource_type: Optional[str] = None
    resource_id: Optional[int] = None
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    total: int
    unread_count: int


# --- Stats schemas ---

class ProjectStatsResponse(BaseModel):
    total_tasks: int
    annotated_tasks: int
    approved_tasks: int
    rejected_tasks: int
    pending_review: int
    progress_percent: float
    avg_annotations_per_task: float


class AnnotatorStatsItem(BaseModel):
    user_id: int
    email: str
    full_name: Optional[str] = None
    total_annotations: int
    approved: int
    rejected: int
    pending: int


class OverviewStatsResponse(BaseModel):
    total_users: int
    total_projects: int
    total_tasks: int
    total_annotations: int


# --- User list for admin ---

class UserProjectAssignment(BaseModel):
    project_id: int
    project_name: str
    role: RoleProject


class UserListItem(BaseModel):
    id: int
    email: str
    full_name: Optional[str] = None
    role: GlobalRole
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class UserListItemWithProjects(UserListItem):
    project_assignments: list[UserProjectAssignment] = []


# --- Glossary schemas ---

class GlossaryTermCreate(BaseModel):
    source_term: str
    translations: dict = {}
    notes: Optional[str] = None


class GlossaryTermUpdate(BaseModel):
    source_term: Optional[str] = None
    translations: Optional[dict] = None
    notes: Optional[str] = None


class GlossaryTermResponse(BaseModel):
    id: int
    project_id: int
    source_term: str
    translations: dict
    notes: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


# --- Global role update ---

class UserRoleUpdate(BaseModel):
    role: GlobalRole


class ProjectRoleResponse(BaseModel):
    role: str


# --- Pending import schemas ---

class PendingImportResponse(BaseModel):
    id: int
    project_id: int
    project_name: Optional[str] = None
    uploaded_by: int
    uploader_email: Optional[str] = None
    filename: str
    replace_existing: bool
    status: ImportStatus
    task_count: int
    review_note: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class PendingImportReview(BaseModel):
    status: ImportStatus
    review_note: Optional[str] = None
