import React from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Card, Button, Space, App } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router';
import api from '../../api/client';

interface Props {
  projectId: string;
}

const DangerZoneTab: React.FC<Props> = observer(({ projectId }) => {
  const navigate = useNavigate();
  const { notification, modal } = App.useApp();

  const handleDeleteProject = () => {
    modal.confirm({
      title: 'Delete project?',
      content:
        'This will permanently delete the project and all its tasks and annotations.',
      okText: 'Delete',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await api.delete(`/projects/${projectId}`);
          notification.success({ message: 'Project deleted' });
          void navigate('/');
        } catch {
          notification.error({ message: 'Failed to delete project' });
        }
      },
    });
  };

  return (
    <Card>
      <Space orientation="vertical">
        <Typography.Text type="danger">
          Deleting a project removes all tasks, annotations, and members
          permanently.
        </Typography.Text>

        <Button
          danger
          type="primary"
          icon={<DeleteOutlined />}
          onClick={handleDeleteProject}
        >
          Delete Project
        </Button>
      </Space>
    </Card>
  );
});

export default DangerZoneTab;
