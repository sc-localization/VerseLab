import { useEffect } from 'react';
import { useParams, Outlet, Navigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { observer } from 'mobx-react-lite';
import { Skeleton } from 'antd';
import api from '../api/client';
import { projectRoleStore } from '../store/projectRoleStore';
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

  useEffect(() => {
    if (data) {
      projectRoleStore.setRole(data.role);
    }

    return () => {
      projectRoleStore.clear();
    };
  }, [data]);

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

  return <Outlet />;
});

export default ProjectRoute;
