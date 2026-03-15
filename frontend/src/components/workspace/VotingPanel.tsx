import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Typography,
  Button,
  Space,
  Tag,
  Input,
  Tooltip,
  Empty,
  Spin,
  theme,
} from 'antd';
import {
  LikeOutlined,
  LikeFilled,
  DislikeOutlined,
  DislikeFilled,
  CheckCircleOutlined,
  CommentOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import type { TaskAnnotation, NEREntity, ProjectType } from '../../types/api';

interface Props {
  taskId: number;
  projectType: ProjectType;
  labels?: string[];
}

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

const VotingPanel: React.FC<Props> = observer(({ taskId, projectType }) => {
  const { token: themeToken } = theme.useToken();
  const queryClient = useQueryClient();
  const [commentingId, setCommentingId] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');

  const { data: annotations = [], isLoading } = useQuery<TaskAnnotation[]>({
    queryKey: ['task-annotations', taskId],
    queryFn: () =>
      api.get(`/api/tasks/${taskId}/annotations`).then((r) => r.data),
    enabled: !!taskId,
  });

  const handleVote = async (annotationId: number, value: 1 | -1) => {
    await api.post(`/api/annotations/${annotationId}/vote`, { value });
    queryClient.invalidateQueries({ queryKey: ['task-annotations', taskId] });
  };

  const handleComment = async (annotationId: number) => {
    if (!commentText.trim()) return;
    await api.post(`/api/annotations/${annotationId}/comments`, {
      text: commentText,
    });
    setCommentText('');
    setCommentingId(null);
  };

  if (isLoading) return <Spin size="small" />;
  if (annotations.length <= 1) return null;

  const renderNERResult = (result: unknown) => {
    const entities = result as NEREntity[];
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

  const renderTranslationResult = (result: unknown) => {
    const translations = result as Record<string, string>;
    return (
      <div>
        {Object.entries(translations).map(([lang, text]) => (
          <div key={lang} style={{ marginBottom: 2 }}>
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
    <div
      style={{
        borderTop: `1px solid ${themeToken.colorBorderSecondary}`,
        padding: 12,
        background: themeToken.colorBgContainer,
      }}
    >
      <Typography.Text
        strong
        style={{ fontSize: 12, marginBottom: 8, display: 'block' }}
      >
        Annotations ({annotations.length})
      </Typography.Text>

      {annotations.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No annotations yet"
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {annotations.map((ann) => (
            <div
              key={ann.id}
              style={{
                padding: 10,
                borderRadius: 8,
                border: `1px solid ${ann.is_final ? themeToken.colorSuccess : themeToken.colorBorderSecondary}`,
                background: ann.is_final
                  ? `${themeToken.colorSuccess}08`
                  : themeToken.colorBgLayout,
              }}
            >
              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 6,
                }}
              >
                <Space size={4}>
                  <Typography.Text style={{ fontSize: 12 }}>
                    {ann.user_full_name || ann.user_email}
                  </Typography.Text>
                  <Tag
                    color={
                      ann.status === 'APPROVED'
                        ? 'success'
                        : ann.status === 'REJECTED'
                          ? 'error'
                          : ann.status === 'SUBMITTED'
                            ? 'warning'
                            : 'default'
                    }
                    style={{ fontSize: 10, padding: '0 4px', margin: 0 }}
                  >
                    {ann.status}
                  </Tag>
                  {ann.is_final && (
                    <CheckCircleOutlined
                      style={{ color: themeToken.colorSuccess, fontSize: 12 }}
                    />
                  )}
                </Space>
                <Typography.Text type="secondary" style={{ fontSize: 10 }}>
                  {new Date(ann.created_at).toLocaleString()}
                </Typography.Text>
              </div>

              {/* Content */}
              <div style={{ marginBottom: 8 }}>
                {projectType === 'NER'
                  ? renderNERResult(ann.result)
                  : renderTranslationResult(ann.result)}
              </div>

              {/* Review note */}
              {ann.review_note && (
                <div
                  style={{
                    marginBottom: 6,
                    padding: '4px 8px',
                    borderRadius: 4,
                    background: themeToken.colorBgTextHover,
                  }}
                >
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    Review: {ann.review_note}
                  </Typography.Text>
                </div>
              )}

              {/* Vote buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tooltip title="Upvote">
                  <Button
                    type="text"
                    size="small"
                    icon={
                      ann.user_vote === 1 ? (
                        <LikeFilled
                          style={{ color: themeToken.colorSuccess }}
                        />
                      ) : (
                        <LikeOutlined />
                      )
                    }
                    onClick={() => handleVote(ann.id, 1)}
                    style={{ padding: '0 4px' }}
                  >
                    <span style={{ fontSize: 11 }}>{ann.votes_up}</span>
                  </Button>
                </Tooltip>
                <Tooltip title="Downvote">
                  <Button
                    type="text"
                    size="small"
                    icon={
                      ann.user_vote === -1 ? (
                        <DislikeFilled
                          style={{ color: themeToken.colorError }}
                        />
                      ) : (
                        <DislikeOutlined />
                      )
                    }
                    onClick={() => handleVote(ann.id, -1)}
                    style={{ padding: '0 4px' }}
                  >
                    <span style={{ fontSize: 11 }}>{ann.votes_down}</span>
                  </Button>
                </Tooltip>
                <Tooltip title="Comment">
                  <Button
                    type="text"
                    size="small"
                    icon={<CommentOutlined />}
                    onClick={() =>
                      setCommentingId(commentingId === ann.id ? null : ann.id)
                    }
                  />
                </Tooltip>
              </div>

              {/* Comment input */}
              {commentingId === ann.id && (
                <div style={{ marginTop: 6, display: 'flex', gap: 4 }}>
                  <Input
                    size="small"
                    placeholder="Add comment..."
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onPressEnter={() => handleComment(ann.id)}
                    style={{ fontSize: 12 }}
                  />
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => handleComment(ann.id)}
                  >
                    Send
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

export default VotingPanel;
