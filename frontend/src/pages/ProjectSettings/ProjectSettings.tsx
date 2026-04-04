import React, { useEffect } from 'react';
import { useParams } from 'react-router';
import { Typography, Tabs } from 'antd';
import { observer } from 'mobx-react-lite';
import { useQuery } from '@tanstack/react-query';
import { authStore } from '../../store/authStore';
import { projectRoleStore } from '../../store/projectRoleStore';
import { projectSettingsStore } from '../../store/projectSettingsStore';
import api from '../../api/client';
import type { Project } from '../../types/api';
import GeneralTab from './GeneralTab';
import ImportExportTab from './ImportExportTab';
import MembersTab from './MembersTab';
import DangerZoneTab from './DangerZoneTab';

const ProjectSettings: React.FC = observer(() => {
  const { projectId } = useParams();
  const canManage = projectRoleStore.canManageProject;

  // Reset store on unmount
  useEffect(() => {
    return () => projectSettingsStore.reset();
  }, []);

  const { data: project, refetch: refetchProject } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: () =>
      api.get<Project>(`/projects/${String(projectId)}`).then((r) => r.data),
    enabled: !!projectId,
  });

  const tabItems = [
    {
      key: 'general',
      label: 'General',
      children: project ? (
        <GeneralTab
          project={project}
          projectId={String(projectId)}
          refetchProject={() => void refetchProject()}
        />
      ) : null,
    },
    ...(canManage
      ? [
          {
            key: 'import-export',
            label: 'Import / Export',
            children: <ImportExportTab projectId={String(projectId)} />,
          },
        ]
      : []),
    ...(canManage
      ? [
          {
            key: 'members',
            label: 'Members',
            children: <MembersTab projectId={String(projectId)} />,
          },
        ]
      : []),
    ...(authStore.isAdmin
      ? [
          {
            key: 'danger',
            label: 'Danger Zone',
            children: <DangerZoneTab projectId={String(projectId)} />,
          },
        ]
      : []),
  ];

  return (
    <div style={{ padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 16 }}>
        Project Settings
      </Typography.Title>

      <Tabs
        items={tabItems}
        onChange={(key) => {
          if (key === 'members')
            void projectSettingsStore.fetchMembers(String(projectId));
        }}
      />
    </div>
  );
});

export default ProjectSettings;
