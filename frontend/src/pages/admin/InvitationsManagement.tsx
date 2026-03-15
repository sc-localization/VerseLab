import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Typography,
  Button,
  Tag,
  Modal,
  Form,
  Input,
  message,
  Tooltip,
  Popconfirm,
  Table,
  Space,
  Skeleton,
} from 'antd';
import { PlusOutlined, DeleteOutlined, CopyOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import type { Invitation } from '../../types/api';

const InvitationsManagement: React.FC = observer(() => {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const { data: invitations = [], isLoading } = useQuery<Invitation[]>({
    queryKey: ['invitations'],
    queryFn: () => api.get('/api/invitations').then((r) => r.data),
  });

  const createInvitation = useMutation({
    mutationFn: (values: { email: string }) =>
      api.post('/api/invitations', values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      setModalOpen(false);
      form.resetFields();
      message.success('Invitation created');
    },
    onError: () => message.error('Failed to create invitation'),
  });

  const deleteInvitation = useMutation({
    mutationFn: (id: number) => api.delete(`/api/invitations/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      message.success('Invitation deleted');
    },
    onError: () => message.error('Failed to delete invitation'),
  });

  const copyLink = (inv: Invitation) => {
    const url = `${window.location.origin}/auth?token=${inv.token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId(null), 2000);
    message.success('Invite link copied!');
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

      <Table
        dataSource={invitations}
        rowKey="id"
        pagination={false}
        columns={[
          { title: 'Email', dataIndex: 'email' },
          {
            title: 'Status',
            width: 100,
            render: (_: unknown, inv: Invitation) => {
              if (inv.used_by) return <Tag color="success">Used</Tag>;
              if (new Date(inv.expires_at) < new Date())
                return <Tag color="error">Expired</Tag>;
              return <Tag color="warning">Pending</Tag>;
            },
          },
          {
            title: 'Expires',
            dataIndex: 'expires_at',
            width: 120,
            render: (v: string) => new Date(v).toLocaleDateString(),
          },
          {
            title: '',
            width: 100,
            render: (_: unknown, inv: Invitation) =>
              !inv.used_by ? (
                <Space>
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
              ) : null,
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
          onFinish={(v) => createInvitation.mutate(v)}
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
