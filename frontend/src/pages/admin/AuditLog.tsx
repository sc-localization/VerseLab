import React, { useState, useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Tag, Table, Select, Space, App } from 'antd';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import type { AuditLogItem, AuditLogListResponse } from '../../types/api';

const ACTION_OPTIONS = [
  'login',
  'register',
  'setup',
  'create',
  'delete',
  'add_member',
  'remove_member',
  'import',
  'export',
  'password_change',
  'toggle_active',
  'regenerate',
];

const RESOURCE_TYPE_OPTIONS = ['user', 'project', 'invitation'];

const AuditLog: React.FC = observer(() => {
  const { notification } = App.useApp();
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState<string | undefined>();
  const [resourceTypeFilter, setResourceTypeFilter] = useState<
    string | undefined
  >();
  const pageSize = 50;

  const { data, isLoading, isError, error } = useQuery<AuditLogListResponse>({
    queryKey: ['audit-log', page, actionFilter, resourceTypeFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('page_size', String(pageSize));
      if (actionFilter) params.set('action', actionFilter);
      if (resourceTypeFilter) params.set('resource_type', resourceTypeFilter);
      const r = await api.get<AuditLogListResponse>(
        `/audit-log?${params.toString()}`
      );
      return r.data;
    },
  });

  useEffect(() => {
    if (isError) {
      notification.error({
        message: 'Failed to load audit log',
        description:
          error instanceof Error ? error.message : 'Unknown error occurred',
      });
    }
  }, [isError, error, notification]);

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Audit Log
      </Typography.Title>

      <Space style={{ marginBottom: 16 }}>
        <Select
          placeholder="Filter by action"
          allowClear
          style={{ width: 180 }}
          value={actionFilter}
          onChange={(v) => {
            setActionFilter(v);
            setPage(1);
          }}
          options={ACTION_OPTIONS.map((a) => ({ value: a, label: a }))}
        />

        <Select
          placeholder="Filter by resource"
          allowClear
          style={{ width: 180 }}
          value={resourceTypeFilter}
          onChange={(v) => {
            setResourceTypeFilter(v);
            setPage(1);
          }}
          options={RESOURCE_TYPE_OPTIONS.map((r) => ({ value: r, label: r }))}
        />
      </Space>

      <Table<AuditLogItem>
        dataSource={data?.items ?? []}
        rowKey="id"
        loading={isLoading}
        pagination={{
          current: page,
          pageSize,
          total: data?.total ?? 0,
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
            render: (v: string | null) => v ?? '\u2014',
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
            render: (_value: string | undefined, record: AuditLogItem) =>
              `${record.resource_type}${record.resource_id !== null ? ` #${String(record.resource_id)}` : ''}`,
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
