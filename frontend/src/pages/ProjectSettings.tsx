import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import {
  Typography,
  Tabs,
  Card,
  Button,
  Upload,
  Progress,
  Tag,
  Space,
  Modal,
  Form,
  Select,
  Table,
  App,
  Popconfirm,
  Checkbox,
  Input,
  theme,
} from 'antd';
import {
  CloudUploadOutlined,
  DownloadOutlined,
  DeleteOutlined,
  PlusOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
} from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { authStore } from '../store/authStore';
import { useProjectRole } from '../contexts/ProjectContext';
import api from '../api/client';
import { LANGUAGE_OPTIONS } from '../constants/languages';
import type {
  ProjectConfig,
  ProjectMember,
  RoleProject,
  UserListItem,
  Project,
} from '../types/api';

import {
  LABEL_COLORS,
  ProjectRoles,
  ProjectTypes,
  projectTypeColor,
} from '../types/domain';

const ProjectSettings: React.FC = observer(() => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { token: themeToken } = theme.useToken();
  const { isManager: isProjectManager } = useProjectRole();
  const canManage = isProjectManager || authStore.isAdmin;
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  // Members state
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [allUsers, setAllUsers] = useState<UserListItem[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [openAddMember, setOpenAddMember] = useState(false);
  const [addForm] = Form.useForm();

  // General tab state
  const [newLabel, setNewLabel] = useState('');
  const [autoApproveThreshold, setAutoApproveThreshold] = useState<number>(0);

  // Import preview state
  const [importPreview, setImportPreview] = useState<{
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
  } | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  // Fetch project
  const { data: project, refetch: refetchProject } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: () =>
      api.get<Project>(`/projects/${String(projectId)}`).then((r) => r.data),
    enabled: !!projectId,
  });

  const handleFilePreview = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await api.post<{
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
      }>(`/projects/${String(projectId)}/import-preview`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImportPreview(res.data);
      setPendingFile(file);
    } catch (err) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      const detail = errObj.response?.data?.detail;
      message.error(detail ?? 'Failed to preview file');
    }
    return false;
  };

  const handleConfirmImport = async () => {
    if (!pendingFile) return;
    const formData = new FormData();
    formData.append('file', pendingFile);
    setUploading(true);
    try {
      const url = replaceOnImport
        ? `/projects/${String(projectId)}/import?replace=true`
        : `/projects/${String(projectId)}/import`;
      const response = await api.post<{ count: number }>(url, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const count = response.data.count;
      message.success(`Import successful! ${String(count)} tasks imported.`);
      setImportPreview(null);
      setPendingFile(null);
    } catch (err) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      const detail = errObj.response?.data?.detail;
      message.error(detail ?? 'Import failed');
    } finally {
      setUploading(false);
    }
  };

  const handleExport = async (format: 'json' | 'ini') => {
    try {
      const response = await api.get(
        `/projects/${String(projectId)}/export?format=${format}`,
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
    } catch {
      message.error('Export failed');
    }
  };

  const fetchMembers = async () => {
    setMembersLoading(true);
    try {
      const res = await api.get<ProjectMember[]>(
        `/projects/${String(projectId)}/members`
      );
      setMembers(res.data);
    } catch {
      message.error('Failed to load members');
    } finally {
      setMembersLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await api.get<UserListItem[]>('/users');
      setAllUsers(res.data);
    } catch {
      /* only admins */
    }
  };

  const handleAddMember = async (values: {
    user_id: number;
    role: RoleProject;
  }) => {
    try {
      await api.post(`/projects/${String(projectId)}/members`, values);
      setOpenAddMember(false);
      addForm.resetFields();
      void fetchMembers();
    } catch {
      message.error('Failed to add member');
    }
  };

  const handleRemoveMember = async (userId: number) => {
    try {
      await api.delete(
        `/projects/${String(projectId)}/members/${String(userId)}`
      );
      void fetchMembers();
    } catch {
      message.error('Failed to remove member');
    }
  };

  const handleChangeRole = async (userId: number, role: RoleProject) => {
    try {
      await api.patch(
        `/projects/${String(projectId)}/members/${String(userId)}`,
        { role }
      );
      void fetchMembers();
    } catch {
      message.error('Failed to update role');
    }
  };

  const handleDeleteProject = () => {
    modal.confirm({
      title: 'Delete project?',
      content:
        'This will permanently delete the project and all its tasks and annotations.',
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.delete(`/projects/${String(projectId)}`);
          message.success('Project deleted');
          void navigate('/');
        } catch {
          message.error('Failed to delete project');
        }
      },
    });
  };

  // --- General tab: label management ---
  const updateProjectConfig = async (newConfig: ProjectConfig) => {
    try {
      await api.patch(`/projects/${String(projectId)}`, { config: newConfig });
      void refetchProject();
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
    } catch {
      message.error('Failed to update project');
    }
  };

  const handleAddLabel = () => {
    const label = newLabel.trim().toUpperCase();
    if (!label) return;
    const current = project?.config.labels ?? [];
    if (current.includes(label)) {
      message.warning('Label already exists');
      return;
    }
    void updateProjectConfig({
      ...project?.config,
      labels: [...current, label],
    });
    setNewLabel('');
  };

  const handleRemoveLabel = (label: string) => {
    const current = project?.config.labels ?? [];
    void updateProjectConfig({
      ...project?.config,
      labels: current.filter((l: string) => l !== label),
    });
  };

  const handleMoveLabel = (label: string, direction: 'up' | 'down') => {
    const current = [...(project?.config.labels ?? [])];
    const idx = current.indexOf(label);
    if (direction === 'up' && idx > 0) {
      [current[idx - 1], current[idx]] = [current[idx], current[idx - 1]];
    } else if (direction === 'down' && idx < current.length - 1) {
      [current[idx], current[idx + 1]] = [current[idx + 1], current[idx]];
    }
    void updateProjectConfig({ ...project?.config, labels: current });
  };

  const availableUsers = allUsers.filter(
    (u) => !members.some((m) => m.user_id === u.id)
  );

  const tabItems = [
    // --- General ---
    {
      key: 'general',
      label: 'General',
      children: (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Card title="Project Info" style={{ flex: 1, minWidth: 300 }}>
            <div style={{ marginBottom: 16 }}>
              <Typography.Text
                type="secondary"
                style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
              >
                Name
              </Typography.Text>
              <Typography.Text strong>{project?.name}</Typography.Text>
            </div>
            <div style={{ marginBottom: 16 }}>
              <Typography.Text
                type="secondary"
                style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
              >
                Type
              </Typography.Text>
              <Tag color={project ? projectTypeColor(project.type) : 'default'}>
                {project?.type}
              </Tag>
            </div>
            {project?.type === ProjectTypes.TRANSLATION && (
              <>
                <div style={{ marginBottom: 16 }}>
                  <Typography.Text
                    type="secondary"
                    style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
                  >
                    Source Language
                  </Typography.Text>
                  <Select
                    size="small"
                    showSearch
                    disabled={!canManage}
                    value={project.config.source_language ?? 'en'}
                    style={{ width: 200 }}
                    onChange={(val) =>
                      void updateProjectConfig({
                        ...project.config,
                        source_language: val,
                      })
                    }
                    options={LANGUAGE_OPTIONS}
                  />
                </div>
                <div>
                  <Typography.Text
                    type="secondary"
                    style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
                  >
                    Target Languages
                  </Typography.Text>
                  <Select
                    size="small"
                    mode="multiple"
                    showSearch
                    disabled={!canManage}
                    value={project.config.target_languages ?? []}
                    style={{ width: '100%' }}
                    placeholder="Select target languages"
                    onChange={(val) =>
                      void updateProjectConfig({
                        ...project.config,
                        target_languages: val,
                      })
                    }
                    options={LANGUAGE_OPTIONS}
                  />
                </div>
              </>
            )}
          </Card>

          {/* Auto-approve threshold */}
          <Card
            title="Voting & Auto-Approve"
            style={{ flex: 1, minWidth: 300 }}
          >
            <Typography.Text
              type="secondary"
              style={{ display: 'block', marginBottom: 12, fontSize: 12 }}
            >
              Automatically approve annotations when they receive enough
              upvotes. Set to 0 to disable auto-approve.
            </Typography.Text>
            <Space>
              <Input
                type="number"
                min={0}
                max={50}
                disabled={!canManage}
                value={project?.config.auto_approve_threshold ?? 0}
                onChange={(e) =>
                  setAutoApproveThreshold(parseInt(e.target.value) || 0)
                }
                style={{ width: 80 }}
                size="small"
              />
              <Typography.Text style={{ fontSize: 12 }}>
                upvotes to auto-approve
              </Typography.Text>
              <Button
                size="small"
                type="primary"
                disabled={!canManage}
                onClick={() =>
                  void updateProjectConfig({
                    ...project?.config,
                    auto_approve_threshold: autoApproveThreshold,
                  })
                }
              >
                Save
              </Button>
            </Space>
          </Card>

          {/* Label config (NER projects) */}
          {project?.type === ProjectTypes.NER && (
            <Card title="NER Labels" style={{ flex: 1, minWidth: 300 }}>
              {canManage && (
                <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
                  <Input
                    size="small"
                    placeholder="New label..."
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    onPressEnter={handleAddLabel}
                    style={{ width: 160 }}
                  />
                  <Button
                    size="small"
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={handleAddLabel}
                  >
                    Add
                  </Button>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {(project.config.labels ?? []).map(
                  (label: string, idx: number) => (
                    <div
                      key={label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '4px 8px',
                        borderRadius: 6,
                        background: themeToken.colorBgLayout,
                      }}
                    >
                      <Tag color={LABEL_COLORS[label]} style={{ margin: 0 }}>
                        {label}
                      </Tag>
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 11, flex: 1 }}
                      >
                        Hotkey: {idx + 1 <= 9 ? idx + 1 : '-'}
                      </Typography.Text>
                      {canManage && (
                        <>
                          <Button
                            type="text"
                            size="small"
                            icon={<ArrowUpOutlined style={{ fontSize: 10 }} />}
                            onClick={() => handleMoveLabel(label, 'up')}
                            disabled={idx === 0}
                            style={{ width: 24, height: 24, minWidth: 24 }}
                          />
                          <Button
                            type="text"
                            size="small"
                            icon={
                              <ArrowDownOutlined style={{ fontSize: 10 }} />
                            }
                            onClick={() => handleMoveLabel(label, 'down')}
                            disabled={
                              idx === (project.config.labels ?? []).length - 1
                            }
                            style={{ width: 24, height: 24, minWidth: 24 }}
                          />
                          <Popconfirm
                            title={`Remove ${label}?`}
                            onConfirm={() => handleRemoveLabel(label)}
                          >
                            <Button
                              type="text"
                              size="small"
                              danger
                              icon={<DeleteOutlined style={{ fontSize: 10 }} />}
                              style={{ width: 24, height: 24, minWidth: 24 }}
                            />
                          </Popconfirm>
                        </>
                      )}
                    </div>
                  )
                )}
              </div>
              {(project.config.labels ?? []).length === 0 && (
                <Typography.Text type="secondary">
                  No labels configured. Default labels will be used.
                </Typography.Text>
              )}
            </Card>
          )}
        </div>
      ),
    },

    // --- Import/Export (Manager/Admin only) ---
    ...(canManage
      ? [
          {
            key: 'import-export',
            label: 'Import / Export',
            children: (
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <Card title="Import Data" style={{ flex: 1, minWidth: 300 }}>
                  <Typography.Text
                    type="secondary"
                    style={{ display: 'block', marginBottom: 16 }}
                  >
                    Upload INI files for Translation or JSON for NER.
                  </Typography.Text>
                  {isProjectManager && !authStore.isAdmin && (
                    <Typography.Text
                      type="warning"
                      style={{
                        display: 'block',
                        marginBottom: 16,
                        fontSize: 13,
                      }}
                    >
                      Note: As a Manager, your imports will require admin
                      approval before being applied.
                    </Typography.Text>
                  )}
                  <Checkbox
                    checked={replaceOnImport}
                    onChange={(e) => setReplaceOnImport(e.target.checked)}
                    style={{ marginBottom: 12 }}
                  >
                    Replace existing tasks
                  </Checkbox>
                  <Upload.Dragger
                    beforeUpload={handleFilePreview}
                    showUploadList={false}
                    disabled={uploading}
                  >
                    <p className="ant-upload-drag-icon">
                      <CloudUploadOutlined />
                    </p>
                    <p className="ant-upload-text">
                      Click or drag file to upload
                    </p>
                  </Upload.Dragger>
                  {uploading && (
                    <Progress
                      percent={50}
                      status="active"
                      style={{ marginTop: 16 }}
                    />
                  )}

                  {/* Import preview */}
                  <Modal
                    title="Import Preview"
                    open={!!importPreview}
                    onCancel={() => {
                      setImportPreview(null);
                      setPendingFile(null);
                    }}
                    onOk={() => void handleConfirmImport()}
                    okText={`Import ${String(importPreview?.total_tasks ?? 0)} tasks`}
                    confirmLoading={uploading}
                  >
                    {importPreview && (
                      <div>
                        <Typography.Text
                          type="secondary"
                          style={{ display: 'block', marginBottom: 8 }}
                        >
                          File: {importPreview.filename}
                        </Typography.Text>
                        <Space
                          direction="vertical"
                          style={{ width: '100%', marginBottom: 16 }}
                        >
                          <Typography.Text>
                            <strong>{importPreview.total_tasks}</strong> tasks
                            found
                          </Typography.Text>
                          {importPreview.with_entities > 0 && (
                            <Typography.Text>
                              {importPreview.with_entities} tasks with entities
                              ({importPreview.entities_count} total)
                            </Typography.Text>
                          )}
                        </Space>
                        <Typography.Text
                          type="secondary"
                          style={{
                            display: 'block',
                            marginBottom: 4,
                            fontSize: 12,
                          }}
                        >
                          Sample (first{' '}
                          {Math.min(10, importPreview.sample.length)}):
                        </Typography.Text>
                        <div style={{ maxHeight: 200, overflow: 'auto' }}>
                          {importPreview.sample.map((s, i) => (
                            <div
                              key={i}
                              style={{
                                padding: '4px 0',
                                borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
                                fontSize: 12,
                              }}
                            >
                              {s.id && (
                                <Tag
                                  style={{
                                    fontSize: 10,
                                    padding: '0 4px',
                                    margin: '0 4px 0 0',
                                  }}
                                >
                                  {s.id}
                                </Tag>
                              )}
                              {s.key && (
                                <Tag
                                  style={{
                                    fontSize: 10,
                                    padding: '0 4px',
                                    margin: '0 4px 0 0',
                                  }}
                                >
                                  {s.key}
                                </Tag>
                              )}
                              <Typography.Text
                                ellipsis
                                style={{ fontSize: 12 }}
                              >
                                {s.text}
                              </Typography.Text>
                              {(s.entities_count ?? 0) > 0 && (
                                <Tag
                                  color="blue"
                                  style={{ fontSize: 10, marginLeft: 4 }}
                                >
                                  {s.entities_count} entities
                                </Tag>
                              )}
                            </div>
                          ))}
                        </div>
                        <Checkbox
                          checked={replaceOnImport}
                          onChange={(e) => setReplaceOnImport(e.target.checked)}
                          style={{ marginTop: 12 }}
                        >
                          Replace existing tasks
                        </Checkbox>
                      </div>
                    )}
                  </Modal>
                </Card>
                <Card title="Export Data" style={{ flex: 1, minWidth: 300 }}>
                  <Typography.Text
                    type="secondary"
                    style={{ display: 'block', marginBottom: 16 }}
                  >
                    Download approved annotations for VerseBridge training.
                  </Typography.Text>
                  <Space>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => void handleExport('json')}
                    >
                      JSON (NER)
                    </Button>
                    <Button
                      icon={<DownloadOutlined />}
                      onClick={() => void handleExport('ini')}
                    >
                      INI (Trans)
                    </Button>
                  </Space>
                </Card>
              </div>
            ),
          },
        ]
      : []),

    // --- Members (Manager/Admin only) ---
    ...(canManage
      ? [
          {
            key: 'members',
            label: 'Members',
            children: (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    marginBottom: 16,
                  }}
                >
                  <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={() => {
                      void fetchUsers();
                      setOpenAddMember(true);
                    }}
                  >
                    Add Member
                  </Button>
                </div>
                <Table
                  dataSource={members}
                  rowKey="user_id"
                  loading={membersLoading}
                  pagination={false}
                  columns={[
                    {
                      title: 'Name',
                      dataIndex: 'full_name',
                      render: (v: string | null) => v ?? '\u2014',
                    },
                    { title: 'Email', dataIndex: 'email' },
                    {
                      title: 'Role',
                      dataIndex: 'role',
                      render: (_value: RoleProject, record: ProjectMember) => {
                        const isTargetManager =
                          record.role === ProjectRoles.MANAGER;
                        const locked = isTargetManager && !authStore.isAdmin;
                        return (
                          <Select
                            size="small"
                            value={record.role}
                            disabled={locked}
                            onChange={(value: RoleProject) =>
                              void handleChangeRole(record.user_id, value)
                            }
                            style={{ width: 120 }}
                          >
                            {authStore.isAdmin && (
                              <Select.Option value="MANAGER">
                                Manager
                              </Select.Option>
                            )}
                            <Select.Option value="EDITOR">Editor</Select.Option>
                          </Select>
                        );
                      },
                    },
                    {
                      title: '',
                      width: 60,
                      render: (
                        _value: string | undefined,
                        record: ProjectMember
                      ) => {
                        const locked =
                          record.role === ProjectRoles.MANAGER &&
                          !authStore.isAdmin;
                        return (
                          <Popconfirm
                            title="Remove this member?"
                            onConfirm={() =>
                              void handleRemoveMember(record.user_id)
                            }
                            disabled={locked}
                          >
                            <Button
                              type="text"
                              danger
                              disabled={locked}
                              icon={<DeleteOutlined />}
                              size="small"
                            />
                          </Popconfirm>
                        );
                      },
                    },
                  ]}
                />
                <Modal
                  title="Add Project Member"
                  open={openAddMember}
                  onCancel={() => setOpenAddMember(false)}
                  onOk={() => addForm.submit()}
                >
                  <Form
                    form={addForm}
                    layout="vertical"
                    onFinish={(values: {
                      user_id: number;
                      role: RoleProject;
                    }) => void handleAddMember(values)}
                  >
                    <Form.Item
                      name="user_id"
                      label="User"
                      rules={[{ required: true }]}
                    >
                      <Select placeholder="Select user">
                        {availableUsers.map((u) => (
                          <Select.Option key={u.id} value={u.id}>
                            {u.full_name ?? u.email} ({u.email})
                          </Select.Option>
                        ))}
                      </Select>
                    </Form.Item>
                    <Form.Item
                      name="role"
                      label="Role"
                      rules={[{ required: true }]}
                      initialValue="EDITOR"
                    >
                      <Select>
                        {authStore.isAdmin && (
                          <Select.Option value="MANAGER">Manager</Select.Option>
                        )}
                        <Select.Option value="EDITOR">Editor</Select.Option>
                      </Select>
                    </Form.Item>
                  </Form>
                </Modal>
              </>
            ),
          },
        ]
      : []),

    // --- Danger Zone (Admin only) ---
    ...(authStore.isAdmin
      ? [
          {
            key: 'danger',
            label: 'Danger Zone',
            children: (
              <Card>
                <Space direction="vertical">
                  <Typography.Text type="danger">
                    Deleting a project removes all tasks, annotations, and
                    members permanently.
                  </Typography.Text>
                  <Button
                    danger
                    type="primary"
                    icon={<DeleteOutlined />}
                    onClick={handleDeleteProject}
                  >
                    Delete Project
                  </Button>
                </Space>
              </Card>
            ),
          },
        ]
      : []),
  ];

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Project Settings
      </Typography.Title>

      <Tabs
        items={tabItems}
        onChange={(key) => {
          if (key === 'members') void fetchMembers();
        }}
      />
    </div>
  );
});

export default ProjectSettings;
