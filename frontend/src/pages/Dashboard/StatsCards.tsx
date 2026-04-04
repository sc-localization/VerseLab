import React from 'react';
import { Typography, Card, Row, Col, Statistic, theme } from 'antd';
import { observer } from 'mobx-react-lite';
import { authStore } from '../../store/authStore';
import type { OverviewStats, ProjectStats } from '../../types/api';

interface Props {
  overview: OverviewStats;
  projectCount: number;
  projectStats: Record<number, ProjectStats>;
}

const StatsCards: React.FC<Props> = observer(
  ({ overview, projectCount, projectStats }) => {
    const { token: themeToken } = theme.useToken();

    const totalTasks = Object.values(projectStats).reduce(
      (sum, s) => sum + s.total_tasks,
      0
    );
    const totalPending = Object.values(projectStats).reduce(
      (sum, s) => sum + s.pending_review,
      0
    );

    const stats = [
      ...(authStore.isAdmin
        ? [
            {
              title: 'Users',
              value: overview.total_users,
              color: themeToken.colorPrimary,
            },
          ]
        : []),
      {
        title: 'Projects',
        value: projectCount,
        color: themeToken.colorInfo,
      },
      {
        title: 'Tasks',
        value: totalTasks,
        color: themeToken.colorSuccess,
      },
      {
        title: 'Pending Review',
        value: totalPending,
        color: themeToken.colorWarning,
      },
    ];

    return (
      <Row gutter={[16, 16]}>
        {stats.map((stat) => (
          <Col xs={12} sm={6} key={stat.title}>
            <Card
              style={{
                border: 'none',
                borderRadius: 16,
              }}
              styles={{ body: { padding: '20px 24px' } }}
            >
              <Statistic
                title={
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {stat.title}
                  </Typography.Text>
                }
                value={stat.value}
                styles={{ content: { fontWeight: 700 } }}
              />
            </Card>
          </Col>
        ))}
      </Row>
    );
  }
);

export default StatsCards;
