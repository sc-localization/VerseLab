import React, { useState } from 'react';
import { Button, Table, Modal, Form, Select, Popconfirm, App } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import { authStore } from '../../store/authStore';
import { projectSettingsStore } from '../../store/projectSettingsStore';
import type { ProjectMember, RoleProject } from '../../types/api';
import { ProjectRoles } from '../../types';

interface Props {
  projectId: string;
}

const MembersTab: React.FC<Props> = observer(({ projectId }) => {
  const { notification } = App.useApp();
  const [openAddMember, setOpenAddMember] = useState(false);
  const [addForm] = Form.useForm();

  const handleAddMember = async (values: {
    user_id: number;
    role: RoleProject;
  }) => {
    try {
      await projectSettingsStore.addMember(
        projectId,
        values.user_id,
        values.role
      );
      setOpenAddMember(false);
      addForm.resetFields();
    } catch {
      notification.error({ message: 'Failed to add member' });
    }
  };

  const handleRemoveMember = async (userId: number) => {
    try {
      await projectSettingsStore.removeMember(projectId, userId);
    } catch {
      notification.error({ message: 'Failed to remove member' });
    }
  };

  const handleChangeRole = async (userId: number, role: RoleProject) => {
    try {
      await projectSettingsStore.changeRole(projectId, userId, role);
    } catch {
      notification.error({ message: 'Failed to update role' });
    }
  };

  return (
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
            void projectSettingsStore.fetchUsers();
            setOpenAddMember(true);
          }}
        >
          Add Member
        </Button>
      </div>
      <Table
        dataSource={projectSettingsStore.members}
        rowKey="user_id"
        loading={projectSettingsStore.membersLoading}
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
              const isTargetManager = record.role === ProjectRoles.MANAGER;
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
                  options={[
                    ...(authStore.isAdmin
                      ? [{ value: 'MANAGER', label: 'Manager' }]
                      : []),
                    { value: 'EDITOR', label: 'Editor' },
                  ]}
                />
              );
            },
          },
          {
            title: '',
            width: 60,
            render: (_value: string | undefined, record: ProjectMember) => {
              const locked =
                record.role === ProjectRoles.MANAGER && !authStore.isAdmin;
              return (
                <Popconfirm
                  title="Remove this member?"
                  onConfirm={() => void handleRemoveMember(record.user_id)}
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
          onFinish={(values: { user_id: number; role: RoleProject }) =>
            void handleAddMember(values)
          }
        >
          <Form.Item name="user_id" label="User" rules={[{ required: true }]}>
            <Select
              placeholder="Select user"
              options={projectSettingsStore.availableUsers.map((u) => ({
                key: u.id,
                value: u.id,
                label: `${u.full_name ?? u.email} (${u.email})`,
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
                ...(authStore.isAdmin
                  ? [{ value: 'MANAGER', label: 'Manager' }]
                  : []),
                { value: 'EDITOR', label: 'Editor' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
});

export default MembersTab;
