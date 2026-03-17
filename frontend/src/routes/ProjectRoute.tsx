import { useParams, Outlet, Navigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { observer } from 'mobx-react-lite';
import { Skeleton } from 'antd';
import api from '../api/client';
import { ProjectRoleProvider } from '../contexts/ProjectContext';
import type { ProjectRoleInfo } from '../types/api';

const ProjectRoute: React.FC = observer(() => {
  const { projectId } = useParams();

  const { data, isLoading, isError } = useQuery<ProjectRoleInfo>({
    queryKey: ['project-role', projectId],
    queryFn: () =>
      api
        .get(`/projects/${String(projectId)}/my-role`)
        .then((r) => r.data as ProjectRoleInfo),
    enabled: !!projectId,
    retry: false,
  });

  if (isLoading) {
    return (
      <div style={{ padding: 24 }}>
        <Skeleton active />
      </div>
    );
  }

  if (isError || !data) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <ProjectRoleProvider role={data.role}>
      <Outlet />
    </ProjectRoleProvider>
  );
});

export default ProjectRoute;
