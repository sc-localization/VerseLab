import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router';
import {
  Typography,
  Card,
  Button,
  Table,
  Space,
  Select,
  Modal,
  Input,
  Tag,
  Tooltip,
  App,
  theme,
} from 'antd';
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import type {
  AnnotationListItem,
  AnnotationListResponse,
  NEREntity,
  Project,
} from '../types/api';

const LABEL_COLORS: Record<string, string> = {
  PER: '#3b82f6',
  ORG: '#8b5cf6',
  LOC: '#10b981',
  GPE: '#06b6d4',
  FAC: '#f59e0b',
  MISC: '#6b7280',
  PRODUCT: '#ec4899',
  EVENT: '#f97316',
  SHIP: '#0ea5e9',
  ARMOR: '#84cc16',
  WEAPON: '#ef4444',
  QUANTITY: '#14b8a6',
  DATE: '#a855f7',
  MONEY: '#eab308',
};

const ProjectReview: React.FC = observer(() => {
  const { projectId } = useParams();
  const { message } = App.useApp();
  const { token: themeToken } = theme.useToken();

  const [annotations, setAnnotations] = useState<AnnotationListItem[]>([]);
  const [annotationsTotal, setAnnotationsTotal] = useState(0);
  const [annotationsLoading, setAnnotationsLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('SUBMITTED');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectingId, setRejectingId] = useState<number | null>(null);

  const { data: project } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: () => api.get(`/projects/${projectId}`).then((r) => r.data),
    enabled: !!projectId,
  });

  const fetchAnnotations = useCallback(async () => {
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
  }, [projectId, statusFilter, message]);

  useEffect(() => {
    fetchAnnotations();
  }, [fetchAnnotations]);

  const handleReview = async (
    annotationId: number,
    status: 'APPROVED' | 'REJECTED',
    reviewNote?: string
  ) => {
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
    message.success(
      `${selectedRowKeys.length} annotations ${status.toLowerCase()}`
    );
  };

  const handleRejectWithNote = async () => {
    if (rejectingId) {
      await handleReview(rejectingId, 'REJECTED', rejectNote);
    }
    setRejectModalOpen(false);
    setRejectNote('');
    setRejectingId(null);
  };

  const renderNERAnnotation = (result: Record<string, unknown>) => {
    const entities = result as unknown as NEREntity[];
    if (!Array.isArray(entities) || entities.length === 0) {
      return (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          No entities
        </Typography.Text>
      );
    }
    return (
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {entities.map((e, i) => (
          <Tag
            key={i}
            color={LABEL_COLORS[e.label]}
            style={{ fontSize: 11, margin: 0 }}
          >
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
            <Tag
              style={{ fontSize: 10, padding: '0 4px', margin: '0 4px 0 0' }}
            >
              {lang}
            </Tag>
            <Typography.Text style={{ fontSize: 12 }}>
              {String(text)}
            </Typography.Text>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Review
      </Typography.Title>

      <Card>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <Space>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 160 }}
            >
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
              <Typography.Text strong>
                {selectedRowKeys.length} selected
              </Typography.Text>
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
                <Typography.Text
                  type="secondary"
                  style={{ fontSize: 11, display: 'block', marginBottom: 4 }}
                >
                  Content:
                </Typography.Text>
                {project?.type === 'NER'
                  ? renderNERAnnotation(record.result)
                  : renderTranslationAnnotation(record.result)}
                {record.task_data && (
                  <div style={{ marginTop: 8 }}>
                    <Typography.Text
                      type="secondary"
                      style={{
                        fontSize: 11,
                        display: 'block',
                        marginBottom: 4,
                      }}
                    >
                      Source text:
                    </Typography.Text>
                    <Typography.Text style={{ fontSize: 12 }}>
                      {'text' in record.task_data
                        ? (record.task_data as { text: string }).text
                        : 'source' in record.task_data
                          ? (record.task_data as { source: string }).source
                          : ''}
                    </Typography.Text>
                  </div>
                )}
                {record.review_note && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: '4px 8px',
                      borderRadius: 4,
                      background: themeToken.colorBgTextHover,
                    }}
                  >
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
            {
              title: 'Task',
              dataIndex: 'task_id',
              width: 80,
              render: (v: number) => `#${v}`,
            },
            {
              title: 'Annotator',
              render: (_: unknown, r: AnnotationListItem) =>
                r.user_full_name || r.user_email,
            },
            {
              title: 'Preview',
              render: (_: unknown, r: AnnotationListItem) => {
                if (project?.type === 'NER') {
                  const entities = r.result as unknown as NEREntity[];
                  return Array.isArray(entities) ? (
                    <Space size={2}>
                      {entities.slice(0, 3).map((e, i) => (
                        <Tag
                          key={i}
                          color={LABEL_COLORS[e.label]}
                          style={{ fontSize: 10, margin: 0, padding: '0 4px' }}
                        >
                          {e.text}
                        </Tag>
                      ))}
                      {entities.length > 3 && (
                        <Typography.Text
                          type="secondary"
                          style={{ fontSize: 10 }}
                        >
                          +{entities.length - 3}
                        </Typography.Text>
                      )}
                    </Space>
                  ) : null;
                }
                const vals = Object.values(r.result).filter(Boolean);
                return vals.length > 0 ? (
                  <Typography.Text
                    ellipsis
                    style={{ fontSize: 12, maxWidth: 200 }}
                  >
                    {String(vals[0]).slice(0, 60)}
                  </Typography.Text>
                ) : null;
              },
            },
            {
              title: 'Status',
              dataIndex: 'status',
              width: 120,
              render: (s: string) => (
                <Tag
                  color={
                    s === 'APPROVED'
                      ? 'success'
                      : s === 'REJECTED'
                        ? 'error'
                        : s === 'SUBMITTED'
                          ? 'warning'
                          : 'default'
                  }
                >
                  {s}
                </Tag>
              ),
            },
            {
              title: 'Updated',
              dataIndex: 'updated_at',
              render: (v: string) => new Date(v).toLocaleString(),
            },
            {
              title: 'Actions',
              width: 120,
              render: (_: unknown, r: AnnotationListItem) =>
                r.status === 'SUBMITTED' ? (
                  <Space>
                    <Tooltip title="Approve">
                      <Button
                        type="text"
                        icon={<CheckOutlined />}
                        style={{ color: themeToken.colorSuccess }}
                        onClick={() => handleReview(r.id, 'APPROVED')}
                        size="small"
                      />
                    </Tooltip>
                    <Tooltip title="Reject with note">
                      <Button
                        type="text"
                        danger
                        icon={<CloseOutlined />}
                        onClick={() => {
                          setRejectingId(r.id);
                          setRejectModalOpen(true);
                        }}
                        size="small"
                      />
                    </Tooltip>
                  </Space>
                ) : null,
            },
          ]}
        />
      </Card>

      <Modal
        title="Reject Annotation"
        open={rejectModalOpen}
        onCancel={() => {
          setRejectModalOpen(false);
          setRejectNote('');
          setRejectingId(null);
        }}
        onOk={handleRejectWithNote}
      >
        <Input.TextArea
          placeholder="Reason for rejection (optional, visible to annotator)..."
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
          rows={3}
        />
      </Modal>
    </div>
  );
});

export default ProjectReview;
