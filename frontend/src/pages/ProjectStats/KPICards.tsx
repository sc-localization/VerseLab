import React from 'react';
import { observer } from 'mobx-react-lite';
import { Card, Row, Col, Statistic, theme } from 'antd';
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { motion } from 'framer-motion';
import type { ProjectStats } from '../../types/api';

interface Props {
  stats: ProjectStats;
}

const KPICards: React.FC<Props> = observer(({ stats }) => {
  const { token: themeToken } = theme.useToken();

  const kpis = [
    {
      title: 'Total Tasks',
      value: stats.total_tasks,
      icon: <FileTextOutlined />,
      color: themeToken.colorPrimary,
    },
    {
      title: 'Approved',
      value: stats.approved_tasks,
      icon: <CheckCircleOutlined />,
      color: themeToken.colorSuccess,
    },
    {
      title: 'Rejected',
      value: stats.rejected_tasks,
      icon: <CloseCircleOutlined />,
      color: themeToken.colorError,
    },
    {
      title: 'Pending Review',
      value: stats.pending_review,
      icon: <ClockCircleOutlined />,
      color: themeToken.colorWarning,
    },
  ];

  return (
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
  );
});

export default KPICards;
