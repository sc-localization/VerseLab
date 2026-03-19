import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Typography,
  Tag,
  Skeleton,
  Table,
  Button,
  Modal,
  Form,
  Select,
  App,
  Space,
  Input,
  Switch,
  Tooltip,
  Popconfirm,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import type {
  UserListItemWithProjects,
  UserProjectAssignment,
  Project,
  RoleProject,
  GlobalRole,
} from '../../types/api';
import { GlobalRoles } from '../../types/domain';

const ROLE_COLOR: Record<GlobalRole, string> = {
  ADMIN: 'blue',
  USER: 'default',
};

const MembersManagement: React.FC = observer(() => {
  const { notification } = App.useApp();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] =
    useState<UserListItemWithProjects | null>(null);
  const [searchText, setSearchText] = useState('');
  const [form] = Form.useForm();

  const { data: users = [], isLoading } = useQuery<UserListItemWithProjects[]>({
    queryKey: ['users'],
    queryFn: () =>
      api.get<UserListItemWithProjects[]>('/users').then((r) => r.data),
  });

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: () => api.get<Project[]>('/projects').then((r) => r.data),
    enabled: modalOpen,
  });

  const addToProject = useMutation({
    mutationFn: (values: { project_id: number; role: RoleProject }) =>
      api.post(`/projects/${String(values.project_id)}/members`, {
        user_id: selectedUser?.id,
        role: values.role,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      setModalOpen(false);
      setSelectedUser(null);
      form.resetFields();
      notification.success({ message: 'User added to project' });
    },
    onError: () =>
      notification.error({ message: 'Failed to add user to project' }),
  });

  const removeFromProject = useMutation({
    mutationFn: (vars: { projectId: number; userId: number }) =>
      api.delete(
        `/projects/${String(vars.projectId)}/members/${String(vars.userId)}`
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      notification.success({ message: 'User removed from project' });
    },
    onError: () =>
      notification.error({ message: 'Failed to remove user from project' }),
  });

  const updateRole = useMutation({
    mutationFn: (vars: {
      projectId: number;
      userId: number;
      role: RoleProject;
    }) =>
      api.patch(
        `/projects/${String(vars.projectId)}/members/${String(vars.userId)}`,
        {
          role: vars.role,
        }
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      notification.success({ message: 'Role updated' });
    },
    onError: () => notification.error({ message: 'Failed to update role' }),
  });

  const toggleActive = useMutation({
    mutationFn: (userId: number) =>
      api.patch(`/users/${String(userId)}/toggle-active`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      notification.success({ message: 'User status updated' });
    },
    onError: () =>
      notification.error({ message: 'Failed to update user status' }),
  });

  const changeGlobalRole = useMutation({
    mutationFn: (vars: { userId: number; role: GlobalRole }) =>
      api.patch(`/users/${String(vars.userId)}/role`, { role: vars.role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      notification.success({ message: 'Global role updated' });
    },
    onError: () =>
      notification.error({ message: 'Failed to update global role' }),
  });

  const openAddToProject = (user: UserListItemWithProjects) => {
    setSelectedUser(user);
    setModalOpen(true);
  };

  const filteredUsers = users.filter((u) => {
    if (!searchText) return true;
    const q = searchText.toLowerCase();
    return (
      u.email.toLowerCase().includes(q) ||
      u.full_name?.toLowerCase().includes(q)
    );
  });

  if (isLoading) return <Skeleton active />;

  const expandedRowRender = (record: UserListItemWithProjects) => {
    if (record.role === GlobalRoles.ADMIN) {
      return (
        <Typography.Text type="secondary">
          Admins have full access to all projects.
        </Typography.Text>
      );
    }
    if (record.project_assignments.length === 0) {
      return (
        <Typography.Text type="secondary">
          Not assigned to any projects.
        </Typography.Text>
      );
    }
    return (
      <Table<UserProjectAssignment>
        dataSource={record.project_assignments}
        rowKey="project_id"
        pagination={false}
        size="small"
        columns={[
          { title: 'Project', dataIndex: 'project_name' },
          {
            title: 'Role',
            dataIndex: 'role',
            width: 140,
            render: (_value: string | undefined, pa: UserProjectAssignment) => (
              <Select
                size="small"
                value={pa.role}
                onChange={(value: RoleProject) =>
                  updateRole.mutate({
                    projectId: pa.project_id,
                    userId: record.id,
                    role: value,
                  })
                }
                style={{ width: 120 }}
                options={[
                  { value: 'MANAGER', label: 'Manager' },
                  { value: 'EDITOR', label: 'Editor' },
                ]}
              />
            ),
          },
          {
            title: '',
            width: 80,
            render: (_value: string | undefined, pa: UserProjectAssignment) => (
              <Popconfirm
                title="Remove from project?"
                onConfirm={() =>
                  removeFromProject.mutate({
                    projectId: pa.project_id,
                    userId: record.id,
                  })
                }
              >
                <Button
                  type="text"
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                />
              </Popconfirm>
            ),
          },
        ]}
      />
    );
  };

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Members
      </Typography.Title>

      <Input
        placeholder="Search by name or email"
        prefix={<SearchOutlined />}
        value={searchText}
        onChange={(e) => setSearchText(e.target.value)}
        allowClear
        style={{ marginBottom: 16, maxWidth: 360 }}
      />

      <Table<UserListItemWithProjects>
        dataSource={filteredUsers}
        rowKey="id"
        pagination={false}
        expandable={{ expandedRowRender }}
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
            width: 160,
            render: (_value: GlobalRole, record: UserListItemWithProjects) =>
              record.role === GlobalRoles.ADMIN ? (
                <Tag color={ROLE_COLOR[record.role]}>{record.role}</Tag>
              ) : (
                <Select
                  size="small"
                  value={record.role}
                  onChange={(value: GlobalRole) =>
                    changeGlobalRole.mutate({
                      userId: record.id,
                      role: value,
                    })
                  }
                  style={{ width: 130 }}
                  options={[
                    {
                      value: 'ADMIN',
                      label: (
                        <Tag color="blue" style={{ margin: 0 }}>
                          ADMIN
                        </Tag>
                      ),
                    },
                    {
                      value: 'USER',
                      label: <Tag style={{ margin: 0 }}>USER</Tag>,
                    },
                  ]}
                />
              ),
          },
          {
            title: 'Projects',
            width: 120,
            render: (
              _value: string | undefined,
              record: UserListItemWithProjects
            ) =>
              record.role === GlobalRoles.ADMIN ? (
                <Tag color="blue">Full access</Tag>
              ) : (
                `${String(record.project_assignments.length)} project${record.project_assignments.length !== 1 ? 's' : ''}`
              ),
          },
          {
            title: 'Status',
            dataIndex: 'is_active',
            width: 100,
            render: (_value: boolean, record: UserListItemWithProjects) => (
              <Switch
                checked={record.is_active}
                checkedChildren="Active"
                unCheckedChildren="Inactive"
                onChange={() => toggleActive.mutate(record.id)}
                disabled={record.role === GlobalRoles.ADMIN}
              />
            ),
          },
          {
            title: 'Joined',
            dataIndex: 'created_at',
            width: 140,
            render: (v: string) => new Date(v).toLocaleDateString(),
          },
          {
            title: '',
            width: 160,
            render: (
              _value: string | undefined,
              record: UserListItemWithProjects
            ) =>
              record.role === GlobalRoles.ADMIN ? (
                <Tooltip title="Admins have full access to all projects">
                  <Button type="link" size="small" disabled>
                    Add to Project
                  </Button>
                </Tooltip>
              ) : (
                <Space>
                  <Button
                    type="link"
                    size="small"
                    icon={<PlusOutlined />}
                    onClick={() => openAddToProject(record)}
                  >
                    Add to Project
                  </Button>
                </Space>
              ),
          },
        ]}
      />

      <Modal
        title={`Add ${selectedUser?.full_name ?? selectedUser?.email ?? ''} to Project`}
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          setSelectedUser(null);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        confirmLoading={addToProject.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(v: { project_id: number; role: RoleProject }) =>
            addToProject.mutate(v)
          }
        >
          <Form.Item
            name="project_id"
            label="Project"
            rules={[{ required: true, message: 'Select a project' }]}
          >
            <Select
              placeholder="Select project"
              options={projects.map((p) => ({
                key: p.id,
                value: p.id,
                label: `${p.name} (${p.type})`,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="role"
            label="Role"
            rules={[{ required: true }]}
            initialValue="EDITOR"
          >
            <Select
              options={[
                { value: 'MANAGER', label: 'Manager' },
                { value: 'EDITOR', label: 'Editor' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
});

export default MembersManagement;
