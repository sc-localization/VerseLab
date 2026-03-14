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
  Tooltip,
  theme,
} from 'antd';
import {
  CloudUploadOutlined,
  DownloadOutlined,
  DeleteOutlined,
  PlusOutlined,
  CheckOutlined,
  CloseOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
} from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { LANGUAGE_OPTIONS } from '../constants/languages';
import type {
  ProjectMember,
  RoleProject,
  AnnotationListItem,
  AnnotationListResponse,
  UserListItem,
  Project,
  NEREntity,
  GlossaryTerm,
} from '../types/api';

const LABEL_COLORS: Record<string, string> = {
  PER: '#3b82f6', ORG: '#8b5cf6', LOC: '#10b981', GPE: '#06b6d4',
  FAC: '#f59e0b', MISC: '#6b7280', PRODUCT: '#ec4899', EVENT: '#f97316',
  SHIP: '#0ea5e9', ARMOR: '#84cc16', WEAPON: '#ef4444',
  QUANTITY: '#14b8a6', DATE: '#a855f7', MONEY: '#eab308',
};

const ProjectSettings: React.FC = observer(() => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const { token: themeToken } = theme.useToken();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  // Members state
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [allUsers, setAllUsers] = useState<UserListItem[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [openAddMember, setOpenAddMember] = useState(false);
  const [addForm] = Form.useForm();

  // Review state
  const [annotations, setAnnotations] = useState<AnnotationListItem[]>([]);
  const [annotationsTotal, setAnnotationsTotal] = useState(0);
  const [annotationsLoading, setAnnotationsLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('SUBMITTED');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectingId, setRejectingId] = useState<number | null>(null);

  // General tab state
  const [newLabel, setNewLabel] = useState('');
  const [autoApproveThreshold, setAutoApproveThreshold] = useState<number>(0);

  // Import preview state
  const [importPreview, setImportPreview] = useState<{
    total_tasks: number;
    with_entities: number;
    entities_count: number;
    sample: Array<{ text: string; id?: string; key?: string; entities_count?: number }>;
    filename: string;
  } | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  // Glossary state
  const [glossaryForm] = Form.useForm();
  const [glossaryModalOpen, setGlossaryModalOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<GlossaryTerm | null>(null);

  // Fetch project
  const { data: project, refetch: refetchProject } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: () => api.get(`/projects/${projectId}`).then((r) => r.data),
    enabled: !!projectId,
  });

  // Fetch glossary
  const { data: glossary = [], refetch: refetchGlossary } = useQuery<GlossaryTerm[]>({
    queryKey: ['glossary', projectId],
    queryFn: () => api.get(`/api/projects/${projectId}/glossary`).then((r) => r.data),
    enabled: !!projectId,
  });

  const handleFilePreview = async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await api.post(`/projects/${projectId}/import-preview`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImportPreview(res.data);
      setPendingFile(file);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      message.error(detail || 'Failed to preview file');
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
        ? `/projects/${projectId}/import?replace=true`
        : `/projects/${projectId}/import`;
      const response = await api.post(url, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const count = response.data?.count ?? 0;
      message.success(`Import successful! ${count} tasks imported.`);
      setImportPreview(null);
      setPendingFile(null);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      message.error(detail || 'Import failed');
    } finally {
      setUploading(false);
    }
  };

  const handleExport = async (format: 'json' | 'ini') => {
    try {
      const response = await api.get(
        `/projects/${projectId}/export?format=${format}`,
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', format === 'json' ? 'export.json' : 'export.ini');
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
      const res = await api.get(`/projects/${projectId}/members`);
      setMembers(res.data);
    } catch {
      message.error('Failed to load members');
    } finally {
      setMembersLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await api.get('/users/');
      setAllUsers(res.data);
    } catch { /* only admins */ }
  };

  const handleAddMember = async (values: { user_id: number; role: RoleProject }) => {
    try {
      await api.post(`/projects/${projectId}/members`, values);
      setOpenAddMember(false);
      addForm.resetFields();
      fetchMembers();
    } catch {
      message.error('Failed to add member');
    }
  };

  const handleRemoveMember = async (userId: number) => {
    try {
      await api.delete(`/projects/${projectId}/members/${userId}`);
      fetchMembers();
    } catch {
      message.error('Failed to remove member');
    }
  };

  const fetchAnnotations = async () => {
    setAnnotationsLoading(true);
    try {
      const params = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get<AnnotationListResponse>(
        `/api/projects/${projectId}/annotations${params}`
      );
      setAnnotations(res.data.items);
      setAnnotationsTotal(res.data.total);
    } catch {
      message.error('Failed to load annotations');
    } finally {
      setAnnotationsLoading(false);
    }
  };

  const handleReview = async (annotationId: number, status: 'APPROVED' | 'REJECTED', reviewNote?: string) => {
    try {
      await api.post(`/api/annotations/${annotationId}/review`, {
        status,
        review_note: reviewNote || null,
      });
      fetchAnnotations();
      setSelectedRowKeys((prev) => prev.filter((k) => k !== annotationId));
    } catch {
      message.error('Failed to review annotation');
    }
  };

  const handleBatchReview = async (status: 'APPROVED' | 'REJECTED') => {
    for (const id of selectedRowKeys) {
      await handleReview(id as number, status);
    }
    setSelectedRowKeys([]);
    message.success(`${selectedRowKeys.length} annotations ${status.toLowerCase()}`);
  };

  const handleRejectWithNote = async () => {
    if (rejectingId) {
      await handleReview(rejectingId, 'REJECTED', rejectNote);
    }
    setRejectModalOpen(false);
    setRejectNote('');
    setRejectingId(null);
  };

  const handleDeleteProject = () => {
    modal.confirm({
      title: 'Delete project?',
      content: 'This will permanently delete the project and all its tasks and annotations.',
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.delete(`/projects/${projectId}`);
          message.success('Project deleted');
          navigate('/');
        } catch {
          message.error('Failed to delete project');
        }
      },
    });
  };

  // --- General tab: label management ---
  const updateProjectConfig = async (newConfig: Record<string, unknown>) => {
    try {
      await api.patch(`/projects/${projectId}`, { config: newConfig });
      refetchProject();
      queryClient.invalidateQueries({ queryKey: ['project', projectId] });
    } catch {
      message.error('Failed to update project');
    }
  };

  const handleAddLabel = () => {
    const label = newLabel.trim().toUpperCase();
    if (!label) return;
    const current = project?.config?.labels || [];
    if (current.includes(label)) {
      message.warning('Label already exists');
      return;
    }
    updateProjectConfig({ ...project?.config, labels: [...current, label] });
    setNewLabel('');
  };

  const handleRemoveLabel = (label: string) => {
    const current = project?.config?.labels || [];
    updateProjectConfig({ ...project?.config, labels: current.filter((l: string) => l !== label) });
  };

  const handleMoveLabel = (label: string, direction: 'up' | 'down') => {
    const current = [...(project?.config?.labels || [])];
    const idx = current.indexOf(label);
    if (direction === 'up' && idx > 0) {
      [current[idx - 1], current[idx]] = [current[idx], current[idx - 1]];
    } else if (direction === 'down' && idx < current.length - 1) {
      [current[idx], current[idx + 1]] = [current[idx + 1], current[idx]];
    }
    updateProjectConfig({ ...project?.config, labels: current });
  };

  // --- Glossary ---
  const handleSaveGlossaryTerm = async (values: { source_term: string; translations: string; notes?: string }) => {
    try {
      const translations: Record<string, string> = {};
      if (values.translations) {
        values.translations.split('\n').forEach((line) => {
          const [lang, ...rest] = line.split(':');
          if (lang && rest.length) translations[lang.trim()] = rest.join(':').trim();
        });
      }
      const payload = { source_term: values.source_term, translations, notes: values.notes || null };
      if (editingTerm) {
        await api.patch(`/api/projects/${projectId}/glossary/${editingTerm.id}`, payload);
      } else {
        await api.post(`/api/projects/${projectId}/glossary`, payload);
      }
      refetchGlossary();
      setGlossaryModalOpen(false);
      glossaryForm.resetFields();
      setEditingTerm(null);
    } catch {
      message.error('Failed to save term');
    }
  };

  const handleDeleteGlossaryTerm = async (id: number) => {
    try {
      await api.delete(`/api/projects/${projectId}/glossary/${id}`);
      refetchGlossary();
    } catch {
      message.error('Failed to delete term');
    }
  };

  // --- Visual render helpers ---
  const renderNERAnnotation = (result: Record<string, unknown>) => {
    const entities = result as unknown as NEREntity[];
    if (!Array.isArray(entities) || entities.length === 0) {
      return <Typography.Text type="secondary" style={{ fontSize: 12 }}>No entities</Typography.Text>;
    }
    return (
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {entities.map((e, i) => (
          <Tag key={i} color={LABEL_COLORS[e.label]} style={{ fontSize: 11, margin: 0 }}>
            {e.text} <sub style={{ fontSize: 9 }}>{e.label}</sub>
          </Tag>
        ))}
      </div>
    );
  };

  const renderTranslationAnnotation = (result: Record<string, unknown>) => {
    return (
      <div>
        {Object.entries(result).map(([lang, text]) => (
          <div key={lang}>
            <Tag style={{ fontSize: 10, padding: '0 4px', margin: '0 4px 0 0' }}>{lang}</Tag>
            <Typography.Text style={{ fontSize: 12 }}>{String(text)}</Typography.Text>
          </div>
        ))}
      </div>
    );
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
              <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Name</Typography.Text>
              <Typography.Text strong>{project?.name}</Typography.Text>
            </div>
            <div style={{ marginBottom: 16 }}>
              <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Type</Typography.Text>
              <Tag color={project?.type === 'NER' ? 'magenta' : 'blue'}>{project?.type}</Tag>
            </div>
            {project?.type === 'TRANSLATION' && (
              <>
                <div style={{ marginBottom: 16 }}>
                  <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Source Language</Typography.Text>
                  <Select
                    size="small"
                    showSearch
                    value={project?.config?.source_language || 'en'}
                    style={{ width: 200 }}
                    onChange={(val) => updateProjectConfig({ ...project?.config, source_language: val })}
                    options={LANGUAGE_OPTIONS}
                  />
                </div>
                <div>
                  <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Target Languages</Typography.Text>
                  <Select
                    size="small"
                    mode="multiple"
                    showSearch
                    value={project?.config?.target_languages || []}
                    style={{ width: '100%' }}
                    placeholder="Select target languages"
                    onChange={(val) => updateProjectConfig({ ...project?.config, target_languages: val })}
                    options={LANGUAGE_OPTIONS}
                  />
                </div>
              </>
            )}
          </Card>

          {/* Auto-approve threshold */}
          <Card title="Voting & Auto-Approve" style={{ flex: 1, minWidth: 300 }}>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 12, fontSize: 12 }}>
              Automatically approve annotations when they receive enough upvotes.
              Set to 0 to disable auto-approve.
            </Typography.Text>
            <Space>
              <Input
                type="number"
                min={0}
                max={50}
                value={project?.config?.auto_approve_threshold ?? 0}
                onChange={(e) => setAutoApproveThreshold(parseInt(e.target.value) || 0)}
                style={{ width: 80 }}
                size="small"
              />
              <Typography.Text style={{ fontSize: 12 }}>upvotes to auto-approve</Typography.Text>
              <Button
                size="small"
                type="primary"
                onClick={() => updateProjectConfig({
                  ...project?.config,
                  auto_approve_threshold: autoApproveThreshold,
                })}
              >
                Save
              </Button>
            </Space>
          </Card>

          {/* Label config (NER projects) */}
          {project?.type === 'NER' && (
            <Card title="NER Labels" style={{ flex: 1, minWidth: 300 }}>
              <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
                <Input
                  size="small"
                  placeholder="New label..."
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onPressEnter={handleAddLabel}
                  style={{ width: 160 }}
                />
                <Button size="small" type="primary" icon={<PlusOutlined />} onClick={handleAddLabel}>
                  Add
                </Button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {(project?.config?.labels || []).map((label: string, idx: number) => (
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
                    <Tag color={LABEL_COLORS[label]} style={{ margin: 0 }}>{label}</Tag>
                    <Typography.Text type="secondary" style={{ fontSize: 11, flex: 1 }}>
                      Hotkey: {idx + 1 <= 9 ? idx + 1 : '-'}
                    </Typography.Text>
                    <Button
                      type="text" size="small" icon={<ArrowUpOutlined style={{ fontSize: 10 }} />}
                      onClick={() => handleMoveLabel(label, 'up')} disabled={idx === 0}
                      style={{ width: 24, height: 24, minWidth: 24 }}
                    />
                    <Button
                      type="text" size="small" icon={<ArrowDownOutlined style={{ fontSize: 10 }} />}
                      onClick={() => handleMoveLabel(label, 'down')}
                      disabled={idx === (project?.config?.labels || []).length - 1}
                      style={{ width: 24, height: 24, minWidth: 24 }}
                    />
                    <Popconfirm title={`Remove ${label}?`} onConfirm={() => handleRemoveLabel(label)}>
                      <Button type="text" size="small" danger icon={<DeleteOutlined style={{ fontSize: 10 }} />}
                        style={{ width: 24, height: 24, minWidth: 24 }}
                      />
                    </Popconfirm>
                  </div>
                ))}
              </div>
              {(project?.config?.labels || []).length === 0 && (
                <Typography.Text type="secondary">No labels configured. Default labels will be used.</Typography.Text>
              )}
            </Card>
          )}
        </div>
      ),
    },

    // --- Import/Export ---
    {
      key: 'import-export',
      label: 'Import / Export',
      children: (
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Card title="Import Data" style={{ flex: 1, minWidth: 300 }}>
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
              Upload INI files for Translation or JSON for NER.
            </Typography.Text>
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
              <p className="ant-upload-drag-icon"><CloudUploadOutlined /></p>
              <p className="ant-upload-text">Click or drag file to upload</p>
            </Upload.Dragger>
            {uploading && <Progress percent={50} status="active" style={{ marginTop: 16 }} />}

            {/* Import preview */}
            <Modal
              title="Import Preview"
              open={!!importPreview}
              onCancel={() => { setImportPreview(null); setPendingFile(null); }}
              onOk={handleConfirmImport}
              okText={`Import ${importPreview?.total_tasks || 0} tasks`}
              confirmLoading={uploading}
            >
              {importPreview && (
                <div>
                  <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                    File: {importPreview.filename}
                  </Typography.Text>
                  <Space direction="vertical" style={{ width: '100%', marginBottom: 16 }}>
                    <Typography.Text><strong>{importPreview.total_tasks}</strong> tasks found</Typography.Text>
                    {importPreview.with_entities > 0 && (
                      <Typography.Text>{importPreview.with_entities} tasks with entities ({importPreview.entities_count} total)</Typography.Text>
                    )}
                  </Space>
                  <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>
                    Sample (first {Math.min(10, importPreview.sample.length)}):
                  </Typography.Text>
                  <div style={{ maxHeight: 200, overflow: 'auto' }}>
                    {importPreview.sample.map((s, i) => (
                      <div key={i} style={{ padding: '4px 0', borderBottom: `1px solid ${themeToken.colorBorderSecondary}`, fontSize: 12 }}>
                        {s.id && <Tag style={{ fontSize: 10, padding: '0 4px', margin: '0 4px 0 0' }}>{s.id}</Tag>}
                        {s.key && <Tag style={{ fontSize: 10, padding: '0 4px', margin: '0 4px 0 0' }}>{s.key}</Tag>}
                        <Typography.Text ellipsis style={{ fontSize: 12 }}>{s.text}</Typography.Text>
                        {(s.entities_count ?? 0) > 0 && (
                          <Tag color="blue" style={{ fontSize: 10, marginLeft: 4 }}>{s.entities_count} entities</Tag>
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
            <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
              Download approved annotations for VerseBridge training.
            </Typography.Text>
            <Space>
              <Button icon={<DownloadOutlined />} onClick={() => handleExport('json')}>JSON (NER)</Button>
              <Button icon={<DownloadOutlined />} onClick={() => handleExport('ini')}>INI (Trans)</Button>
            </Space>
          </Card>
        </div>
      ),
    },

    // --- Members ---
    {
      key: 'members',
      label: 'Members',
      children: (
        <>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => { fetchUsers(); setOpenAddMember(true); }}>
              Add Member
            </Button>
          </div>
          <Table
            dataSource={members}
            rowKey="user_id"
            loading={membersLoading}
            pagination={false}
            columns={[
              { title: 'Name', dataIndex: 'full_name', render: (v: string) => v || '\u2014' },
              { title: 'Email', dataIndex: 'email' },
              {
                title: 'Role', dataIndex: 'role',
                render: (role: string) => <Tag color={role === 'MANAGER' ? 'blue' : 'default'}>{role}</Tag>,
              },
              {
                title: '', width: 60,
                render: (_: unknown, record: ProjectMember) => (
                  <Popconfirm title="Remove this member?" onConfirm={() => handleRemoveMember(record.user_id)}>
                    <Button type="text" danger icon={<DeleteOutlined />} size="small" />
                  </Popconfirm>
                ),
              },
            ]}
          />
          <Modal title="Add Project Member" open={openAddMember} onCancel={() => setOpenAddMember(false)} onOk={() => addForm.submit()}>
            <Form form={addForm} layout="vertical" onFinish={handleAddMember}>
              <Form.Item name="user_id" label="User" rules={[{ required: true }]}>
                <Select placeholder="Select user">
                  {availableUsers.map((u) => (
                    <Select.Option key={u.id} value={u.id}>
                      {u.full_name || u.email} ({u.email})
                    </Select.Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item name="role" label="Role" rules={[{ required: true }]} initialValue="MEMBER">
                <Select>
                  <Select.Option value="MANAGER">Manager</Select.Option>
                  <Select.Option value="MEMBER">Member</Select.Option>
                </Select>
              </Form.Item>
            </Form>
          </Modal>
        </>
      ),
    },

    // --- Review (visual render + batch + rejection) ---
    {
      key: 'review',
      label: 'Review',
      children: (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
            <Space>
              <Select value={statusFilter} onChange={setStatusFilter} style={{ width: 160 }}>
                <Select.Option value="">All</Select.Option>
                <Select.Option value="DRAFT">Draft</Select.Option>
                <Select.Option value="SUBMITTED">Submitted</Select.Option>
                <Select.Option value="APPROVED">Approved</Select.Option>
                <Select.Option value="REJECTED">Rejected</Select.Option>
              </Select>
              <Typography.Text type="secondary">
                {annotationsTotal} annotation{annotationsTotal !== 1 ? 's' : ''}
              </Typography.Text>
            </Space>
            {selectedRowKeys.length > 0 && (
              <Space>
                <Typography.Text strong>{selectedRowKeys.length} selected</Typography.Text>
                <Button
                  type="primary"
                  icon={<CheckOutlined />}
                  onClick={() => handleBatchReview('APPROVED')}
                  style={{ background: themeToken.colorSuccess }}
                >
                  Approve All
                </Button>
                <Button
                  danger
                  icon={<CloseOutlined />}
                  onClick={() => handleBatchReview('REJECTED')}
                >
                  Reject All
                </Button>
              </Space>
            )}
          </div>
          <Table
            dataSource={annotations}
            rowKey="id"
            loading={annotationsLoading}
            pagination={false}
            size="small"
            rowSelection={{
              selectedRowKeys,
              onChange: setSelectedRowKeys,
              getCheckboxProps: (record: AnnotationListItem) => ({
                disabled: record.status !== 'SUBMITTED',
              }),
            }}
            expandable={{
              expandedRowRender: (record: AnnotationListItem) => (
                <div style={{ padding: '8px 0' }}>
                  <Typography.Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>
                    Content:
                  </Typography.Text>
                  {project?.type === 'NER'
                    ? renderNERAnnotation(record.result)
                    : renderTranslationAnnotation(record.result)
                  }
                  {record.task_data && (
                    <div style={{ marginTop: 8 }}>
                      <Typography.Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>
                        Source text:
                      </Typography.Text>
                      <Typography.Text style={{ fontSize: 12 }}>
                        {'text' in record.task_data ? (record.task_data as { text: string }).text
                          : 'source' in record.task_data ? (record.task_data as { source: string }).source
                          : ''}
                      </Typography.Text>
                    </div>
                  )}
                  {record.review_note && (
                    <div style={{ marginTop: 8, padding: '4px 8px', borderRadius: 4, background: themeToken.colorBgTextHover }}>
                      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                        Review note: {record.review_note}
                      </Typography.Text>
                    </div>
                  )}
                </div>
              ),
            }}
            columns={[
              { title: 'ID', dataIndex: 'id', width: 60 },
              { title: 'Task', dataIndex: 'task_id', width: 80, render: (v: number) => `#${v}` },
              {
                title: 'Annotator',
                render: (_: unknown, r: AnnotationListItem) => r.user_full_name || r.user_email,
              },
              {
                title: 'Preview',
                render: (_: unknown, r: AnnotationListItem) => {
                  if (project?.type === 'NER') {
                    const entities = r.result as unknown as NEREntity[];
                    return Array.isArray(entities) ? (
                      <Space size={2}>
                        {entities.slice(0, 3).map((e, i) => (
                          <Tag key={i} color={LABEL_COLORS[e.label]} style={{ fontSize: 10, margin: 0, padding: '0 4px' }}>
                            {e.text}
                          </Tag>
                        ))}
                        {entities.length > 3 && <Typography.Text type="secondary" style={{ fontSize: 10 }}>+{entities.length - 3}</Typography.Text>}
                      </Space>
                    ) : null;
                  }
                  const vals = Object.values(r.result).filter(Boolean);
                  return vals.length > 0 ? (
                    <Typography.Text ellipsis style={{ fontSize: 12, maxWidth: 200 }}>
                      {String(vals[0]).slice(0, 60)}
                    </Typography.Text>
                  ) : null;
                },
              },
              {
                title: 'Status', dataIndex: 'status', width: 120,
                render: (s: string) => (
                  <Tag color={
                    s === 'APPROVED' ? 'success' : s === 'REJECTED' ? 'error' : s === 'SUBMITTED' ? 'warning' : 'default'
                  }>{s}</Tag>
                ),
              },
              { title: 'Updated', dataIndex: 'updated_at', render: (v: string) => new Date(v).toLocaleString() },
              {
                title: 'Actions', width: 120,
                render: (_: unknown, r: AnnotationListItem) =>
                  r.status === 'SUBMITTED' ? (
                    <Space>
                      <Tooltip title="Approve">
                        <Button type="text" icon={<CheckOutlined />}
                          style={{ color: themeToken.colorSuccess }}
                          onClick={() => handleReview(r.id, 'APPROVED')}
                          size="small"
                        />
                      </Tooltip>
                      <Tooltip title="Reject with note">
                        <Button type="text" danger icon={<CloseOutlined />}
                          onClick={() => { setRejectingId(r.id); setRejectModalOpen(true); }}
                          size="small"
                        />
                      </Tooltip>
                    </Space>
                  ) : null,
              },
            ]}
          />
          {/* Rejection reason modal */}
          <Modal
            title="Reject Annotation"
            open={rejectModalOpen}
            onCancel={() => { setRejectModalOpen(false); setRejectNote(''); setRejectingId(null); }}
            onOk={handleRejectWithNote}
          >
            <Input.TextArea
              placeholder="Reason for rejection (optional, visible to annotator)..."
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              rows={3}
            />
          </Modal>
        </>
      ),
    },

    // --- Glossary ---
    {
      key: 'glossary',
      label: 'Glossary',
      children: (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
            <Typography.Text type="secondary">
              {glossary.length} term{glossary.length !== 1 ? 's' : ''}
            </Typography.Text>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditingTerm(null);
                glossaryForm.resetFields();
                setGlossaryModalOpen(true);
              }}
            >
              Add Term
            </Button>
          </div>
          <Table
            dataSource={glossary}
            rowKey="id"
            pagination={false}
            size="small"
            columns={[
              { title: 'Source Term', dataIndex: 'source_term', render: (v: string) => <Typography.Text strong>{v}</Typography.Text> },
              {
                title: 'Translations',
                dataIndex: 'translations',
                render: (t: Record<string, string>) => (
                  <Space size={2} wrap>
                    {Object.entries(t).map(([lang, trans]) => (
                      <span key={lang}>
                        <Tag style={{ fontSize: 10, padding: '0 4px', margin: 0 }}>{lang}</Tag>
                        <Typography.Text style={{ fontSize: 12 }}>{trans}</Typography.Text>
                      </span>
                    ))}
                  </Space>
                ),
              },
              { title: 'Notes', dataIndex: 'notes', render: (v: string | null) => v || '\u2014' },
              {
                title: '', width: 80,
                render: (_: unknown, record: GlossaryTerm) => (
                  <Space>
                    <Button
                      type="text" size="small"
                      onClick={() => {
                        setEditingTerm(record);
                        glossaryForm.setFieldsValue({
                          source_term: record.source_term,
                          translations: Object.entries(record.translations).map(([k, v]) => `${k}: ${v}`).join('\n'),
                          notes: record.notes,
                        });
                        setGlossaryModalOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Popconfirm title="Delete term?" onConfirm={() => handleDeleteGlossaryTerm(record.id)}>
                      <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
          <Modal
            title={editingTerm ? 'Edit Term' : 'Add Term'}
            open={glossaryModalOpen}
            onCancel={() => { setGlossaryModalOpen(false); setEditingTerm(null); }}
            onOk={() => glossaryForm.submit()}
          >
            <Form form={glossaryForm} layout="vertical" onFinish={handleSaveGlossaryTerm}>
              <Form.Item name="source_term" label="Source Term" rules={[{ required: true }]}>
                <Input placeholder="e.g., Hurston Dynamics" />
              </Form.Item>
              <Form.Item name="translations" label="Translations (one per line: lang: text)">
                <Input.TextArea placeholder="ru: Херстон Дайнамикс&#10;de: Hurston Dynamics" rows={3} />
              </Form.Item>
              <Form.Item name="notes" label="Notes">
                <Input placeholder="Context or usage notes" />
              </Form.Item>
            </Form>
          </Modal>
        </>
      ),
    },

    // --- Danger Zone ---
    {
      key: 'danger',
      label: 'Danger Zone',
      children: (
        <Card>
          <Space direction="vertical">
            <Typography.Text type="danger">
              Deleting a project removes all tasks, annotations, and members permanently.
            </Typography.Text>
            <Button danger type="primary" icon={<DeleteOutlined />} onClick={handleDeleteProject}>
              Delete Project
            </Button>
          </Space>
        </Card>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Project Settings
      </Typography.Title>

      <Tabs
        items={tabItems}
        onChange={(key) => {
          if (key === 'members') fetchMembers();
          if (key === 'review') fetchAnnotations();
        }}
      />
    </div>
  );
});

export default ProjectSettings;
