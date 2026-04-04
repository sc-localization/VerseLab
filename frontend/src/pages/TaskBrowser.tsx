import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useParams } from 'react-router';
import { Typography, Tag, Card, Table } from 'antd';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import type { TaskData, TaskListItem, TaskListResponse } from '../types/api';

const TaskBrowser: React.FC = observer(() => {
  const { projectId } = useParams();
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const { data, isLoading } = useQuery<TaskListResponse>({
    queryKey: ['tasks', projectId, page],
    queryFn: () =>
      api
        .get<TaskListResponse>(
          `/tasks/projects/${String(projectId)}/tasks?page=${String(page)}&page_size=${String(pageSize)}`
        )
        .then((r) => r.data),
  });

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Tasks
      </Typography.Title>

      <Table<TaskListItem>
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
        expandable={{
          expandedRowRender: (record) => (
            <Card size="small" style={{ margin: '8px 0' }}>
              <pre
                style={{
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  fontSize: '0.85rem',
                }}
              >
                {JSON.stringify(record.data, null, 2)}
              </pre>
            </Card>
          ),
        }}
        columns={[
          {
            title: 'ID',
            dataIndex: 'id',
            width: 80,
          },
          {
            title: 'Content',
            dataIndex: 'data',
            ellipsis: true,
            render: (_value: TaskData, record: TaskListItem) => {
              const text =
                'text' in record.data
                  ? (record.data as { text: string }).text
                  : 'source' in record.data
                    ? (record.data as { source: string }).source
                    : JSON.stringify(record.data).slice(0, 100);
              return (
                <Typography.Text
                  ellipsis={{ tooltip: text }}
                  style={{ maxWidth: 400 }}
                >
                  {text}
                </Typography.Text>
              );
            },
          },
          {
            title: 'Annotations',
            dataIndex: 'annotation_count',
            width: 110,
            align: 'center',
          },
          {
            title: 'Status',
            dataIndex: 'has_final',
            width: 120,
            align: 'center',
            render: (_value: boolean, record: TaskListItem) => {
              if (record.has_final) return <Tag color="success">Final</Tag>;
              if (record.annotation_count > 0)
                return <Tag color="warning">In Progress</Tag>;
              return <Tag>Pending</Tag>;
            },
          },
        ]}
      />
    </div>
  );
});

export default TaskBrowser;
