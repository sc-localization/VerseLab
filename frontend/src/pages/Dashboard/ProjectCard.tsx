import React from 'react';
import { useNavigate } from 'react-router';
import {
  Typography,
  Button,
  Card,
  Col,
  Tag,
  Space,
  Progress,
  Tooltip,
  Avatar,
  Flex,
  theme,
} from 'antd';
import {
  FolderOutlined,
  SettingOutlined,
  BarChartOutlined,
  AppstoreOutlined,
} from '@ant-design/icons';
import { motion } from 'framer-motion';
import { observer } from 'mobx-react-lite';
import { authStore } from '../../store/authStore';
import type { Project, ProjectStats } from '../../types/api';
import { projectTypeColor, ProjectRoles } from '../../types';

interface Props {
  project: Project;
  stats: ProjectStats | undefined;
  index: number;
}

const ProjectCard: React.FC<Props> = observer(({ project, stats, index }) => {
  const { token: themeToken } = theme.useToken();
  const navigate = useNavigate();
  const progress = stats?.progress_percent ?? 0;

  return (
    <Col xs={24} sm={12} lg={8}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.05 }}
      >
        <Card
          style={{ borderRadius: 16 }}
          actions={[
            <Tooltip key="workspace" title="Open workspace">
              <Button
                type="link"
                icon={<AppstoreOutlined />}
                onClick={() =>
                  void navigate(`/projects/${String(project.id)}/workspace`)
                }
              >
                Workspace
              </Button>
            </Tooltip>,
            <Button
              key="stats"
              type="link"
              icon={<BarChartOutlined />}
              onClick={() =>
                void navigate(`/projects/${String(project.id)}/stats`)
              }
            >
              Stats
            </Button>,
            ...(authStore.isAdmin || project.my_role === ProjectRoles.MANAGER
              ? [
                  <Button
                    key="settings"
                    type="link"
                    icon={<SettingOutlined />}
                    onClick={() =>
                      void navigate(`/projects/${String(project.id)}/settings`)
                    }
                  >
                    Settings
                  </Button>,
                ]
              : []),
          ]}
        >
          <Card.Meta
            avatar={
              <Avatar
                shape="square"
                size={40}
                icon={<FolderOutlined />}
                style={{
                  borderRadius: 10,
                  background: themeToken.colorPrimary,
                }}
              />
            }
            title={
              <Space>
                {project.name}
                <Tag
                  color={projectTypeColor(project.type)}
                  style={{ fontSize: 11 }}
                >
                  {project.type}
                </Tag>
              </Space>
            }
            description={
              <Flex vertical gap={8}>
                {stats && (
                  <Flex vertical gap={4}>
                    <Flex justify="space-between">
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12 }}
                      >
                        {stats.total_tasks} tasks
                      </Typography.Text>
                      <Typography.Text
                        type="secondary"
                        style={{ fontSize: 12 }}
                      >
                        {progress}%
                      </Typography.Text>
                    </Flex>
                    <Progress
                      percent={progress}
                      showInfo={false}
                      size="small"
                      strokeColor={themeToken.colorSuccess}
                    />
                  </Flex>
                )}
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {new Date(project.created_at).toLocaleDateString()}
                </Typography.Text>
              </Flex>
            }
          />
        </Card>
      </motion.div>
    </Col>
  );
});

export default ProjectCard;
