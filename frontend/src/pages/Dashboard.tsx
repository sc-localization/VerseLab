import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useNavigate } from 'react-router';
import {
  Typography,
  Button,
  Card,
  Row,
  Col,
  Tag,
  Modal,
  Form,
  Input,
  Select,
  Skeleton,
  Empty,
  Statistic,
  Space,
  Progress,
  Tooltip,
} from 'antd';
import {
  PlusOutlined,
  FolderOutlined,
  SettingOutlined,
  BarChartOutlined,
  AppstoreOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authStore } from '../store/authStore';
import api from '../api/client';
import type {
  Project,
  ProjectType,
  OverviewStats,
  ProjectStats,
} from '../types/api';
import { projectTypeColor, ProjectRoles, ProjectTypes } from '../types/domain';
import { tokens } from '../styles/design-tokens';
import { LANGUAGE_OPTIONS } from '../constants/languages';
import { motion } from 'framer-motion';

const Dashboard: React.FC = observer(() => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');

  const { data: projects = [], isLoading } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: () => api.get<Project[]>('/projects').then((r) => r.data),
  });

  const { data: overview } = useQuery<OverviewStats>({
    queryKey: ['overview-stats'],
    queryFn: () =>
      api.get<OverviewStats>('/overview-stats').then((r) => r.data),
  });

  // Fetch stats for each project for progress bars
  const { data: projectStats = {} } = useQuery<Record<number, ProjectStats>>({
    queryKey: ['all-project-stats', projects.map((p) => p.id).join(',')],
    queryFn: async () => {
      const stats: Record<number, ProjectStats> = {};
      await Promise.all(
        projects.map(async (p) => {
          try {
            const res = await api.get<ProjectStats>(
              `/projects/${String(p.id)}/stats`
            );
            stats[p.id] = res.data;
          } catch {
            // ignore
          }
        })
      );
      return stats;
    },
    enabled: projects.length > 0,
    staleTime: 30_000,
  });

  const createProject = useMutation({
    mutationFn: (values: {
      name: string;
      type: ProjectType;
      source_language?: string;
      target_languages?: string[];
    }) => {
      const { source_language, target_languages, ...rest } = values;
      const config: Record<string, unknown> = {};
      if (source_language) config.source_language = source_language;
      if (target_languages?.length) config.target_languages = target_languages;
      return api.post('/projects', { ...rest, config });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      setModalOpen(false);
      form.resetFields();
    },
  });

  const filteredProjects = projects.filter((p) => {
    if (searchText && !p.name.toLowerCase().includes(searchText.toLowerCase()))
      return false;
    if (typeFilter && p.type !== typeFilter) return false;
    return true;
  });

  const totalTasks = Object.values(projectStats).reduce(
    (sum, s) => sum + s.total_tasks,
    0
  );
  const totalPending = Object.values(projectStats).reduce(
    (sum, s) => sum + s.pending_review,
    0
  );

  // Find the project with the most pending work for "Continue" button
  const lastActiveProject =
    projects.length > 0
      ? projects.reduce((best, p) => {
          const s = (projectStats as Record<number, ProjectStats | undefined>)[
            p.id
          ];
          const bS = (projectStats as Record<number, ProjectStats | undefined>)[
            best.id
          ];
          if (!s) return best;
          if (!bS) return p;
          if (
            s.total_tasks - s.approved_tasks >
            bS.total_tasks - bS.approved_tasks
          )
            return p;
          return best;
        })
      : null;

  return (
    <div style={{ padding: 24 }}>
      {/* Continue button */}
      {lastActiveProject && (
        <div style={{ marginBottom: 16 }}>
          <Button
            type="primary"
            size="large"
            icon={<AppstoreOutlined />}
            onClick={() =>
              void navigate(
                `/projects/${String(lastActiveProject.id)}/workspace`
              )
            }
          >
            Continue: {lastActiveProject.name}
          </Button>
        </div>
      )}

      {/* Personal metrics */}
      {overview && (
        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          {[
            ...(authStore.isAdmin
              ? [
                  {
                    title: 'Users',
                    value: overview.total_users,
                    color: tokens.colors.primary,
                  },
                ]
              : []),
            {
              title: 'Projects',
              value: projects.length,
              color: tokens.colors.accent,
            },
            { title: 'Tasks', value: totalTasks, color: tokens.colors.success },
            {
              title: 'Pending Review',
              value: totalPending,
              color: tokens.colors.warning,
            },
          ].map((stat, i) => (
            <Col xs={12} sm={6} key={stat.title}>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
              >
                <Card
                  style={{
                    background: tokens.gradients.primary,
                    border: 'none',
                    borderRadius: tokens.radius.lg,
                  }}
                  styles={{ body: { padding: '20px 24px' } }}
                >
                  <Statistic
                    title={
                      <span
                        style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13 }}
                      >
                        {stat.title}
                      </span>
                    }
                    value={stat.value}
                    valueStyle={{ color: 'white', fontWeight: 700 }}
                  />
                </Card>
              </motion.div>
            </Col>
          ))}
        </Row>
      )}

      {/* Header with search and filters */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Typography.Title level={4} style={{ margin: 0 }}>
          Projects
        </Typography.Title>
        <Space wrap>
          <Input
            prefix={<SearchOutlined />}
            placeholder="Search projects..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            style={{ width: 200 }}
          />
          <Select
            value={typeFilter}
            onChange={setTypeFilter}
            style={{ width: 140 }}
            options={[
              { value: '', label: 'All Types' },
              { value: 'NER', label: 'NER' },
              { value: 'TRANSLATION', label: 'Translation' },
            ]}
          />
          {authStore.isAdmin && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setModalOpen(true)}
            >
              New Project
            </Button>
          )}
        </Space>
      </div>

      {isLoading ? (
        <Row gutter={[16, 16]}>
          {[1, 2, 3].map((i) => (
            <Col xs={24} sm={12} lg={8} key={i}>
              <Card>
                <Skeleton active />
              </Card>
            </Col>
          ))}
        </Row>
      ) : filteredProjects.length === 0 ? (
        <Card>
          <Empty
            description={
              searchText ? 'No matching projects' : 'No projects yet'
            }
          >
            {authStore.isAdmin && !searchText && (
              <Button type="primary" onClick={() => setModalOpen(true)}>
                Create your first project
              </Button>
            )}
          </Empty>
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {filteredProjects.map((project, i) => {
            const stats = (
              projectStats as Record<number, ProjectStats | undefined>
            )[project.id];
            const progress = stats?.progress_percent ?? 0;
            return (
              <Col xs={24} sm={12} lg={8} key={project.id}>
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <Card
                    hoverable
                    style={{ borderRadius: tokens.radius.lg }}
                    actions={[
                      <Tooltip key="workspace" title="Open workspace">
                        <Button
                          type="link"
                          icon={<AppstoreOutlined />}
                          onClick={() =>
                            void navigate(
                              `/projects/${String(project.id)}/workspace`
                            )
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
                      ...(authStore.isAdmin ||
                      project.my_role === ProjectRoles.MANAGER
                        ? [
                            <Button
                              key="settings"
                              type="link"
                              icon={<SettingOutlined />}
                              onClick={() =>
                                void navigate(
                                  `/projects/${String(project.id)}/settings`
                                )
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
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: tokens.radius.md,
                            background: tokens.gradients.primary,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <FolderOutlined
                            style={{ color: 'white', fontSize: 18 }}
                          />
                        </div>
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
                        <div>
                          {stats && (
                            <div style={{ marginBottom: 8 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  marginBottom: 4,
                                }}
                              >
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
                              </div>
                              <Progress
                                percent={progress}
                                showInfo={false}
                                size="small"
                                strokeColor={tokens.colors.success}
                              />
                            </div>
                          )}
                          <Typography.Text
                            type="secondary"
                            style={{ fontSize: 12 }}
                          >
                            {new Date(project.created_at).toLocaleDateString()}
                          </Typography.Text>
                        </div>
                      }
                    />
                  </Card>
                </motion.div>
              </Col>
            );
          })}
        </Row>
      )}

      <Modal
        title="New Project"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={createProject.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(values: {
            name: string;
            type: ProjectType;
            source_language?: string;
            target_languages?: string[];
          }) => createProject.mutate(values)}
          initialValues={{ type: 'TRANSLATION' }}
        >
          <Form.Item
            name="name"
            label="Project Name"
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="type" label="Type" rules={[{ required: true }]}>
            <Select>
              <Select.Option value="TRANSLATION">Translation</Select.Option>
              <Select.Option value="NER">
                Named Entity Recognition (NER)
              </Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            noStyle
            shouldUpdate={(prev: { type: string }, cur: { type: string }) =>
              prev.type !== cur.type
            }
          >
            {({ getFieldValue }) =>
              getFieldValue('type') === ProjectTypes.TRANSLATION && (
                <>
                  <Form.Item
                    name="source_language"
                    label="Source Language"
                    initialValue="en"
                  >
                    <Select showSearch>
                      {LANGUAGE_OPTIONS.map((l) => (
                        <Select.Option key={l.value} value={l.value}>
                          {l.label}
                        </Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                  <Form.Item
                    name="target_languages"
                    label="Target Languages"
                    rules={[
                      {
                        required: true,
                        message: 'Select at least one target language',
                      },
                    ]}
                  >
                    <Select
                      mode="multiple"
                      showSearch
                      placeholder="Select target languages"
                    >
                      {LANGUAGE_OPTIONS.map((l) => (
                        <Select.Option key={l.value} value={l.value}>
                          {l.label}
                        </Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                </>
              )
            }
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
});

export default Dashboard;
