import React from 'react';
import { observer } from 'mobx-react-lite';
import { useParams } from 'react-router';
import {
  Typography,
  Card,
  Row,
  Col,
  Progress,
  Table,
  Tag,
  Skeleton,
  Statistic,
  theme,
} from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import api from '../api/client';
import type {
  ProjectStats as ProjectStatsType,
  AnnotatorStats,
} from '../types/api';
import { tokens } from '../styles/design-tokens';
import { LABEL_COLORS } from '../types/domain';

interface TimelineEntry {
  date: string;
  total: number;
  approved: number;
  rejected: number;
}

interface LabelEntry {
  label: string;
  count: number;
}

const ProjectStats: React.FC = observer(() => {
  const { projectId } = useParams();
  const { token: themeToken } = theme.useToken();

  const { data: stats, isLoading } = useQuery<ProjectStatsType>({
    queryKey: ['project-stats', projectId],
    queryFn: () =>
      api
        .get<ProjectStatsType>(`/projects/${String(projectId)}/stats`)
        .then((r) => r.data),
  });

  const { data: annotatorStats = [] } = useQuery<AnnotatorStats[]>({
    queryKey: ['annotator-stats', projectId],
    queryFn: () =>
      api
        .get<AnnotatorStats[]>(`/projects/${String(projectId)}/annotator-stats`)
        .then((r) => r.data),
  });

  const { data: timeline = [] } = useQuery<TimelineEntry[]>({
    queryKey: ['stats-timeline', projectId],
    queryFn: () =>
      api
        .get<TimelineEntry[]>(`/projects/${String(projectId)}/stats/timeline`)
        .then((r) => r.data),
  });

  const { data: labelStats = [] } = useQuery<LabelEntry[]>({
    queryKey: ['stats-labels', projectId],
    queryFn: () =>
      api
        .get<LabelEntry[]>(`/projects/${String(projectId)}/stats/labels`)
        .then((r) => r.data),
  });

  if (isLoading) {
    return <Skeleton active paragraph={{ rows: 8 }} />;
  }

  if (!stats) return null;

  // ETA calculation
  const remainingTasks = stats.total_tasks - stats.approved_tasks;
  const recentDays = timeline.filter((t) => t.approved > 0);
  const avgApprovedPerDay =
    recentDays.length > 0
      ? recentDays.reduce((sum, t) => sum + t.approved, 0) / recentDays.length
      : 0;
  const etaDays =
    avgApprovedPerDay > 0
      ? Math.ceil(remainingTasks / avgApprovedPerDay)
      : null;

  const kpis = [
    {
      title: 'Total Tasks',
      value: stats.total_tasks,
      icon: <FileTextOutlined />,
      color: tokens.colors.primary,
    },
    {
      title: 'Approved',
      value: stats.approved_tasks,
      icon: <CheckCircleOutlined />,
      color: tokens.colors.success,
    },
    {
      title: 'Rejected',
      value: stats.rejected_tasks,
      icon: <CloseCircleOutlined />,
      color: tokens.colors.error,
    },
    {
      title: 'Pending Review',
      value: stats.pending_review,
      icon: <ClockCircleOutlined />,
      color: tokens.colors.warning,
    },
  ];

  // Max for timeline bar chart
  const timelineMax = Math.max(...timeline.map((t) => t.total), 1);

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 24 }}>
        Project Statistics
      </Typography.Title>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {kpis.map((kpi, i) => (
          <Col xs={12} sm={6} key={kpi.title}>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <Card>
                <Statistic
                  title={kpi.title}
                  value={kpi.value}
                  prefix={<span style={{ color: kpi.color }}>{kpi.icon}</span>}
                  styles={{ content: { fontWeight: 700 } }}
                />
              </Card>
            </motion.div>
          </Col>
        ))}
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12}>
          <Card title="Progress">
            <Progress
              type="circle"
              percent={stats.progress_percent}
              format={(pct) => `${String(pct)}%`}
              strokeColor={tokens.colors.primary}
              size={160}
            />
            <div style={{ marginTop: 16 }}>
              <Typography.Text type="secondary">
                {stats.annotated_tasks} of {stats.total_tasks} tasks annotated
              </Typography.Text>
              <br />
              <Typography.Text type="secondary">
                Avg. {stats.avg_annotations_per_task} annotations per task
              </Typography.Text>
              {etaDays !== null && (
                <>
                  <br />
                  <Typography.Text strong>
                    ETA: ~{etaDays} day{etaDays !== 1 ? 's' : ''} remaining
                  </Typography.Text>
                  <Typography.Text
                    type="secondary"
                    style={{ fontSize: 11, display: 'block' }}
                  >
                    ({avgApprovedPerDay.toFixed(1)} approved/day avg)
                  </Typography.Text>
                </>
              )}
            </div>
          </Card>
        </Col>
        <Col xs={24} sm={12}>
          <Card title="Annotator Leaderboard">
            <Table
              dataSource={annotatorStats}
              rowKey="user_id"
              pagination={false}
              size="small"
              columns={[
                {
                  title: 'Annotator',
                  render: (_value: string | undefined, r: AnnotatorStats) =>
                    r.full_name ?? r.email,
                },
                {
                  title: 'Total',
                  dataIndex: 'total_annotations',
                  width: 60,
                  align: 'center',
                },
                {
                  title: 'Status',
                  width: 180,
                  render: (_value: string | undefined, r: AnnotatorStats) => (
                    <>
                      <Tag color="success">{r.approved}</Tag>
                      <Tag color="error">{r.rejected}</Tag>
                      <Tag color="warning">{r.pending}</Tag>
                    </>
                  ),
                },
              ]}
            />
          </Card>
        </Col>
      </Row>

      {/* Timeline chart (simple CSS bar chart) */}
      {timeline.length > 0 && (
        <Card title="Activity (Last 30 Days)" style={{ marginBottom: 24 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 2,
              height: 120,
            }}
          >
            {timeline.map((entry) => (
              <div
                key={entry.date}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 0,
                  minWidth: 0,
                }}
                title={`${entry.date}: ${String(entry.total)} total, ${String(entry.approved)} approved`}
              >
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    height: 100,
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: `${String((entry.approved / timelineMax) * 100)}%`,
                      background: tokens.colors.success,
                      borderRadius: '2px 2px 0 0',
                      minHeight: entry.approved > 0 ? 2 : 0,
                    }}
                  />
                  <div
                    style={{
                      width: '100%',
                      height: `${String(((entry.total - entry.approved) / timelineMax) * 100)}%`,
                      background: themeToken.colorBorderSecondary,
                      minHeight: entry.total - entry.approved > 0 ? 2 : 0,
                    }}
                  />
                </div>
                <Typography.Text
                  type="secondary"
                  style={{ fontSize: 8, lineHeight: 1, marginTop: 2 }}
                >
                  {entry.date.slice(5)}
                </Typography.Text>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 8, display: 'flex', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 2,
                  background: tokens.colors.success,
                }}
              />
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                Approved
              </Typography.Text>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 2,
                  background: themeToken.colorBorderSecondary,
                }}
              />
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                Other
              </Typography.Text>
            </div>
          </div>
        </Card>
      )}

      {/* Label distribution (NER) */}
      {labelStats.length > 0 && (
        <Card title="Entity Label Distribution">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {labelStats.map((entry) => {
              const maxCount = labelStats[0]?.count ?? 1;
              return (
                <div
                  key={entry.label}
                  style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <Tag
                    color={LABEL_COLORS[entry.label]}
                    style={{ width: 80, textAlign: 'center', margin: 0 }}
                  >
                    {entry.label}
                  </Tag>
                  <div
                    style={{
                      flex: 1,
                      height: 20,
                      background: themeToken.colorBgLayout,
                      borderRadius: 4,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${String((entry.count / maxCount) * 100)}%`,
                        background:
                          LABEL_COLORS[entry.label] || themeToken.colorPrimary,
                        borderRadius: 4,
                        transition: 'width 0.3s',
                      }}
                    />
                  </div>
                  <Typography.Text
                    style={{ fontSize: 12, width: 40, textAlign: 'right' }}
                  >
                    {entry.count}
                  </Typography.Text>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
});

export default ProjectStats;
