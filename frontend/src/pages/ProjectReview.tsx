import { useState, useEffect } from 'react';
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
  NEREntity,
  NERAnnotationResult,
  TranslationAnnotationResult,
  Project,
  AnnotationStatus,
} from '../types/api';
import { getTaskText } from '../types/api';

import {
  LABEL_COLORS,
  annotationStatusColor,
  AnnotationStatuses,
  ProjectTypes,
} from '../types/domain';
import { reviewStore } from '../store/reviewStore';

const ProjectReview: React.FC = observer(() => {
  const { projectId } = useParams();
  const { notification } = App.useApp();
  const { token: themeToken } = theme.useToken();

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectingId, setRejectingId] = useState<number | null>(null);

  const { data: project } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: () =>
      api.get<Project>(`/projects/${String(projectId)}`).then((r) => r.data),
    enabled: !!projectId,
  });

  // Reset store on unmount
  useEffect(() => {
    return () => reviewStore.reset();
  }, []);

  // Fetch annotations when filter or projectId changes
  useEffect(() => {
    if (projectId) {
      void reviewStore.fetchAnnotations(projectId).catch(() => {
        notification.error({ message: 'Failed to load annotations' });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- MobX observer handles reactivity for reviewStore.statusFilter
  }, [projectId, reviewStore.statusFilter, notification]);

  const handleReview = async (
    annotationId: number,
    status: 'APPROVED' | 'REJECTED',
    reviewNote?: string
  ) => {
    try {
      await reviewStore.reviewAnnotation(
        annotationId,
        status,
        String(projectId),
        reviewNote
      );
    } catch {
      notification.error({ message: 'Failed to review annotation' });
    }
  };

  const handleBatchReview = async (status: 'APPROVED' | 'REJECTED') => {
    const count = reviewStore.selectedRowKeys.length;
    try {
      await reviewStore.batchReview(status, String(projectId));
      notification.success({
        message: `${String(count)} annotations ${status.toLowerCase()}`,
      });
    } catch {
      notification.error({ message: 'Failed to review annotations' });
    }
  };

  const handleRejectWithNote = async () => {
    if (rejectingId) {
      await handleReview(rejectingId, 'REJECTED', rejectNote);
    }
    setRejectModalOpen(false);
    setRejectNote('');
    setRejectingId(null);
  };

  const renderNERAnnotation = (result: NERAnnotationResult) => {
    const entities = result;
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

  const renderTranslationAnnotation = (result: TranslationAnnotationResult) => {
    return (
      <div>
        {Object.entries(result).map(([lang, text]) => (
          <div key={lang}>
            <Tag
              style={{ fontSize: 10, padding: '0 4px', margin: '0 4px 0 0' }}
            >
              {lang}
            </Tag>
            <Typography.Text style={{ fontSize: 12 }}>{text}</Typography.Text>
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
              value={reviewStore.statusFilter}
              onChange={(v) => reviewStore.setStatusFilter(v)}
              style={{ width: 160 }}
              options={[
                { value: '', label: 'All' },
                { value: 'DRAFT', label: 'Draft' },
                { value: 'SUBMITTED', label: 'Submitted' },
                { value: 'APPROVED', label: 'Approved' },
                { value: 'REJECTED', label: 'Rejected' },
              ]}
            />
            <Typography.Text type="secondary">
              {reviewStore.annotationsTotal} annotation
              {reviewStore.annotationsTotal !== 1 ? 's' : ''}
            </Typography.Text>
          </Space>
          {reviewStore.selectedRowKeys.length > 0 && (
            <Space>
              <Typography.Text strong>
                {reviewStore.selectedRowKeys.length} selected
              </Typography.Text>
              <Button
                type="primary"
                icon={<CheckOutlined />}
                onClick={() => void handleBatchReview('APPROVED')}
                style={{ background: themeToken.colorSuccess }}
              >
                Approve All
              </Button>
              <Button
                danger
                icon={<CloseOutlined />}
                onClick={() => void handleBatchReview('REJECTED')}
              >
                Reject All
              </Button>
            </Space>
          )}
        </div>
        <Table
          dataSource={reviewStore.annotations}
          rowKey="id"
          loading={reviewStore.isLoading}
          pagination={false}
          size="small"
          rowSelection={{
            selectedRowKeys: reviewStore.selectedRowKeys,
            onChange: (keys) => reviewStore.setSelectedRowKeys(keys),
            getCheckboxProps: (record: AnnotationListItem) => ({
              disabled: record.status !== AnnotationStatuses.SUBMITTED,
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
                {project?.type === ProjectTypes.NER
                  ? renderNERAnnotation(record.result as NERAnnotationResult)
                  : renderTranslationAnnotation(
                      record.result as TranslationAnnotationResult
                    )}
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
                      {getTaskText(record.task_data)}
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
              render: (v: number) => `#${String(v)}`,
            },
            {
              title: 'Annotator',
              render: (_value: string | undefined, r: AnnotationListItem) =>
                r.user_full_name ?? r.user_email,
            },
            {
              title: 'Preview',
              render: (_value: string | undefined, r: AnnotationListItem) => {
                if (project?.type === ProjectTypes.NER) {
                  const entities = r.result as NEREntity[];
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
              render: (s: AnnotationStatus) => (
                <Tag color={annotationStatusColor(s)}>{s}</Tag>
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
              render: (_value: string | undefined, r: AnnotationListItem) =>
                r.status === AnnotationStatuses.SUBMITTED ? (
                  <Space>
                    <Tooltip title="Approve">
                      <Button
                        type="text"
                        icon={<CheckOutlined />}
                        style={{ color: themeToken.colorSuccess }}
                        onClick={() => void handleReview(r.id, 'APPROVED')}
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
        onOk={() => void handleRejectWithNote()}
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
