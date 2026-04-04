import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Typography,
  Button,
  Tag,
  Modal,
  Form,
  Input,
  App,
  Tooltip,
  Popconfirm,
  Table,
  Space,
  Skeleton,
  Segmented,
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  CopyOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import type { Invitation } from '../../types/api';

type StatusFilter = 'pending' | 'expired';

const InvitationsManagement: React.FC = observer(() => {
  const { notification } = App.useApp();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');

  const { data: invitations = [], isLoading } = useQuery<Invitation[]>({
    queryKey: ['invitations', statusFilter],
    queryFn: () =>
      api
        .get<Invitation[]>(`/invitations?status=${statusFilter}`)
        .then((r) => r.data),
  });

  const createInvitation = useMutation({
    mutationFn: (values: { email: string }) => api.post('/invitations', values),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invitations'] });
      setModalOpen(false);
      form.resetFields();
      notification.success({ message: 'Invitation created' });
    },
    onError: () =>
      notification.error({ message: 'Failed to create invitation' }),
  });

  const deleteInvitation = useMutation({
    mutationFn: (id: number) => api.delete(`/invitations/${String(id)}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invitations'] });
      notification.success({ message: 'Invitation deleted' });
    },
    onError: () =>
      notification.error({ message: 'Failed to delete invitation' }),
  });

  const regenerateInvitation = useMutation({
    mutationFn: (id: number) =>
      api.post(`/invitations/${String(id)}/regenerate`),
    onSuccess: () => {
      setStatusFilter('pending');
      void queryClient.invalidateQueries({ queryKey: ['invitations'] });
      notification.success({ message: 'Invitation regenerated' });
    },
    onError: () =>
      notification.error({ message: 'Failed to regenerate invitation' }),
  });

  const copyLink = (inv: Invitation) => {
    const url = `${window.location.origin}/auth?token=${inv.token}`;

    void navigator.clipboard.writeText(url);
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId(null), 2000);
    notification.success({ message: 'Invite link copied!' });
  };

  if (isLoading) return <Skeleton active />;

  return (
    <div style={{ padding: 24 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <Typography.Title level={4} style={{ margin: 0 }}>
          Invitations
        </Typography.Title>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
        >
          New Invitation
        </Button>
      </div>

      <Segmented
        value={statusFilter}
        onChange={(val) => setStatusFilter(val as StatusFilter)}
        options={[
          { label: 'Pending', value: 'pending' },
          { label: 'Expired', value: 'expired' },
        ]}
        style={{ marginBottom: 16 }}
      />

      <Table
        dataSource={invitations}
        rowKey="id"
        pagination={false}
        columns={[
          { title: 'Email', dataIndex: 'email' },
          {
            title: 'Status',
            width: 100,
            render: () =>
              statusFilter === 'pending' ? (
                <Tag color="warning">Pending</Tag>
              ) : (
                <Tag color="error">Expired</Tag>
              ),
          },
          {
            title: 'Expires',
            dataIndex: 'expires_at',
            width: 120,
            render: (v: string) => new Date(v).toLocaleDateString(),
          },
          {
            title: '',
            width: 120,
            render: (_value: string | undefined, inv: Invitation) => (
              <Space>
                {statusFilter === 'pending' && (
                  <Tooltip
                    title={copiedId === inv.id ? 'Copied!' : 'Copy link'}
                  >
                    <Button
                      type="text"
                      icon={<CopyOutlined />}
                      onClick={() => copyLink(inv)}
                      size="small"
                    />
                  </Tooltip>
                )}
                {statusFilter === 'expired' && (
                  <Tooltip title="Regenerate">
                    <Button
                      type="text"
                      icon={<ReloadOutlined />}
                      onClick={() => regenerateInvitation.mutate(inv.id)}
                      size="small"
                      loading={regenerateInvitation.isPending}
                    />
                  </Tooltip>
                )}

                <Popconfirm
                  title="Delete this invitation?"
                  onConfirm={() => deleteInvitation.mutate(inv.id)}
                >
                  <Button
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    size="small"
                  />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="New Invitation"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={createInvitation.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(v: { email: string }) => createInvitation.mutate(v)}
        >
          <Form.Item
            name="email"
            label="Email"
            rules={[
              { required: true },
              { type: 'email', message: 'Enter a valid email' },
            ]}
          >
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
});

export default InvitationsManagement;
