import { useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useNavigate } from 'react-router';
import {
  Typography,
  Button,
  Card,
  Row,
  Col,
  Input,
  Select,
  Skeleton,
  Empty,
  Space,
  Flex,
} from 'antd';
import {
  PlusOutlined,
  AppstoreOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authStore } from '../../store/authStore';
import api from '../../api/client';
import type {
  Project,
  ProjectType,
  OverviewStats,
  ProjectStats,
} from '../../types/api';
import StatsCards from './StatsCards';
import ProjectCard from './ProjectCard';
import NewProjectModal from './NewProjectModal';

const Dashboard: React.FC = observer(() => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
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
    },
  });

  const filteredProjects = projects.filter((p) => {
    if (searchText && !p.name.toLowerCase().includes(searchText.toLowerCase()))
      return false;

    if (typeFilter && p.type !== typeFilter) return false;

    return true;
  });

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
    <Flex vertical gap={24} style={{ padding: 24 }}>
      {/* Continue button */}
      {lastActiveProject && (
        <Button
          type="primary"
          size="large"
          icon={<AppstoreOutlined />}
          onClick={() =>
            void navigate(`/projects/${String(lastActiveProject.id)}/workspace`)
          }
        >
          Continue: {lastActiveProject.name}
        </Button>
      )}

      {/* Personal metrics */}
      {overview && (
        <StatsCards
          overview={overview}
          projectCount={projects.length}
          projectStats={projectStats}
        />
      )}

      {/* Header with search and filters */}
      <Flex justify="space-between" align="center" wrap gap={12}>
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
      </Flex>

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
          {filteredProjects.map((project, i) => (
            <ProjectCard
              key={project.id}
              project={project}
              stats={
                (projectStats as Record<number, ProjectStats | undefined>)[
                  project.id
                ]
              }
              index={i}
            />
          ))}
        </Row>
      )}

      <NewProjectModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        createProject={createProject}
      />
    </Flex>
  );
});

export default Dashboard;
