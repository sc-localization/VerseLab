import React from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Tag, Skeleton, Table } from 'antd';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import type { UserListItem } from '../../types/api';

const MembersManagement: React.FC = observer(() => {
  const { data: users = [], isLoading } = useQuery<UserListItem[]>({
    queryKey: ['users'],
    queryFn: () => api.get('/users/').then((r) => r.data),
  });

  if (isLoading) return <Skeleton active />;

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Members
      </Typography.Title>

      <Table<UserListItem>
        dataSource={users}
        rowKey="id"
        pagination={false}
        columns={[
          {
            title: 'Name',
            dataIndex: 'full_name',
            render: (v: string | null) => v || '\u2014',
          },
          { title: 'Email', dataIndex: 'email' },
          {
            title: 'Role',
            dataIndex: 'is_admin',
            width: 100,
            render: (_: unknown, record: UserListItem) => (
              <Tag color={record.is_admin ? 'blue' : 'default'}>
                {record.is_admin ? 'Admin' : 'User'}
              </Tag>
            ),
          },
          {
            title: 'Status',
            dataIndex: 'is_active',
            width: 100,
            render: (_: unknown, record: UserListItem) => (
              <Tag color={record.is_active ? 'success' : 'default'}>
                {record.is_active ? 'Active' : 'Inactive'}
              </Tag>
            ),
          },
          {
            title: 'Joined',
            dataIndex: 'created_at',
            width: 140,
            render: (v: string) => new Date(v).toLocaleDateString(),
          },
        ]}
      />
    </div>
  );
});

export default MembersManagement;
