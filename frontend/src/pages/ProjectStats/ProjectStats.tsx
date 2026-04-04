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
  theme,
} from 'antd';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import type {
  ProjectStats as ProjectStatsType,
  AnnotatorStats,
} from '../../types/api';
import KPICards from './KPICards';
import TimelineChart from './TimelineChart';
import LabelDistribution from './LabelDistribution';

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

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 24 }}>
        Project Statistics
      </Typography.Title>

      <KPICards stats={stats} />

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12}>
          <Card title="Progress">
            <Progress
              type="circle"
              percent={stats.progress_percent}
              format={(pct) => `${String(pct)}%`}
              strokeColor={themeToken.colorPrimary}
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

      {timeline.length > 0 && <TimelineChart timeline={timeline} />}

      {labelStats.length > 0 && <LabelDistribution labelStats={labelStats} />}
    </div>
  );
});

export default ProjectStats;
