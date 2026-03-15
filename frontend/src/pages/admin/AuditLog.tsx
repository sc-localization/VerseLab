import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Tag, Table } from 'antd';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import type { AuditLogItem, AuditLogListResponse } from '../../types/api';

const AuditLog: React.FC = observer(() => {
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const { data, isLoading } = useQuery<AuditLogListResponse>({
    queryKey: ['audit-log', page],
    queryFn: () =>
      api
        .get(`/api/audit-log?page=${page}&page_size=${pageSize}`)
        .then((r) => r.data),
  });

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Audit Log
      </Typography.Title>

      <Table<AuditLogItem>
        dataSource={data?.items || []}
        rowKey="id"
        loading={isLoading}
        pagination={{
          current: page,
          pageSize,
          total: data?.total || 0,
          onChange: setPage,
          showSizeChanger: false,
        }}
        columns={[
          {
            title: 'Time',
            dataIndex: 'created_at',
            width: 160,
            render: (v: string) => new Date(v).toLocaleString(),
          },
          {
            title: 'User',
            dataIndex: 'user_email',
            width: 200,
            render: (v: string | null) => v || '\u2014',
          },
          {
            title: 'Action',
            dataIndex: 'action',
            width: 140,
            render: (v: string) => <Tag>{v}</Tag>,
          },
          {
            title: 'Resource',
            width: 160,
            render: (_: unknown, record: AuditLogItem) =>
              record.resource_type
                ? `${record.resource_type}${record.resource_id ? ` #${record.resource_id}` : ''}`
                : '\u2014',
          },
          {
            title: 'Details',
            dataIndex: 'details',
            ellipsis: true,
            render: (v: Record<string, unknown> | null) =>
              v ? (
                <Typography.Text
                  ellipsis={{ tooltip: JSON.stringify(v) }}
                  style={{ maxWidth: 300, display: 'inline-block' }}
                >
                  {JSON.stringify(v)}
                </Typography.Text>
              ) : (
                '\u2014'
              ),
          },
        ]}
      />
    </div>
  );
});

export default AuditLog;
