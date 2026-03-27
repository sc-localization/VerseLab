import React, { useState } from 'react';
import {
  Typography,
  Card,
  Button,
  Tag,
  Space,
  Popconfirm,
  Input,
  Select,
  theme,
  App,
} from 'antd';
import {
  DeleteOutlined,
  PlusOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { observer } from 'mobx-react-lite';
import { projectRoleStore } from '../../store/projectRoleStore';
import api from '../../api/client';
import { LANGUAGE_OPTIONS } from '../../constants/languages';
import type { Project, ProjectConfig } from '../../types/api';
import { LABEL_COLORS, ProjectTypes, projectTypeColor } from '../../types';

interface Props {
  project: Project;
  projectId: string;
  refetchProject: () => void;
}

const GeneralTab: React.FC<Props> = observer(
  ({ project, projectId, refetchProject }) => {
    const { notification } = App.useApp();
    const { token: themeToken } = theme.useToken();
    const canManage = projectRoleStore.canManageProject;
    const queryClient = useQueryClient();

    const [newLabel, setNewLabel] = useState('');
    const [autoApproveThreshold, setAutoApproveThreshold] = useState<number>(0);

    const updateProjectConfig = async (newConfig: ProjectConfig) => {
      try {
        await api.patch(`/projects/${projectId}`, { config: newConfig });
        refetchProject();
        void queryClient.invalidateQueries({
          queryKey: ['project', projectId],
        });
      } catch {
        notification.error({ message: 'Failed to update project' });
      }
    };

    const handleAddLabel = () => {
      const label = newLabel.trim().toUpperCase();

      if (!label) return;

      const current = project.config.labels ?? [];

      if (current.includes(label)) {
        notification.warning({ message: 'Label already exists' });

        return;
      }

      void updateProjectConfig({
        ...project.config,
        labels: [...current, label],
      });

      setNewLabel('');
    };

    const handleRemoveLabel = (label: string) => {
      const current = project.config.labels ?? [];

      void updateProjectConfig({
        ...project.config,
        labels: current.filter((l: string) => l !== label),
      });
    };

    const handleMoveLabel = (label: string, direction: 'up' | 'down') => {
      const current = [...(project.config.labels ?? [])];
      const idx = current.indexOf(label);

      if (direction === 'up' && idx > 0) {
        [current[idx - 1], current[idx]] = [current[idx], current[idx - 1]];
      } else if (direction === 'down' && idx < current.length - 1) {
        [current[idx], current[idx + 1]] = [current[idx + 1], current[idx]];
      }

      void updateProjectConfig({ ...project.config, labels: current });
    };

    return (
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Card title="Project Info" style={{ flex: 1, minWidth: 300 }}>
          <div style={{ marginBottom: 16 }}>
            <Typography.Text
              type="secondary"
              style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
            >
              Name
            </Typography.Text>

            <Typography.Text strong>{project.name}</Typography.Text>
          </div>

          <div style={{ marginBottom: 16 }}>
            <Typography.Text
              type="secondary"
              style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
            >
              Type
            </Typography.Text>

            <Tag color={projectTypeColor(project.type)}>{project.type}</Tag>
          </div>

          {project.type === ProjectTypes.TRANSLATION && (
            <>
              <div style={{ marginBottom: 16 }}>
                <Typography.Text
                  type="secondary"
                  style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
                >
                  Source Language
                </Typography.Text>

                <Select
                  size="small"
                  showSearch
                  disabled={!canManage}
                  value={project.config.source_language ?? 'en'}
                  style={{ width: 200 }}
                  onChange={(val) =>
                    void updateProjectConfig({
                      ...project.config,
                      source_language: val,
                    })
                  }
                  options={LANGUAGE_OPTIONS}
                />
              </div>

              <div>
                <Typography.Text
                  type="secondary"
                  style={{ display: 'block', marginBottom: 4, fontSize: 12 }}
                >
                  Target Languages
                </Typography.Text>

                <Select
                  size="small"
                  mode="multiple"
                  showSearch
                  disabled={!canManage}
                  value={project.config.target_languages ?? []}
                  style={{ width: '100%' }}
                  placeholder="Select target languages"
                  onChange={(val) =>
                    void updateProjectConfig({
                      ...project.config,
                      target_languages: val,
                    })
                  }
                  options={LANGUAGE_OPTIONS}
                />
              </div>
            </>
          )}
        </Card>

        {/* Auto-approve threshold */}
        <Card title="Voting & Auto-Approve" style={{ flex: 1, minWidth: 300 }}>
          <Typography.Text
            type="secondary"
            style={{ display: 'block', marginBottom: 12, fontSize: 12 }}
          >
            Automatically approve annotations when they receive enough upvotes.
            Set to 0 to disable auto-approve.
          </Typography.Text>

          <Space>
            <Input
              type="number"
              min={0}
              max={50}
              disabled={!canManage}
              value={project.config.auto_approve_threshold ?? 0}
              onChange={(e) =>
                setAutoApproveThreshold(parseInt(e.target.value) || 0)
              }
              style={{ width: 80 }}
              size="small"
            />

            <Typography.Text style={{ fontSize: 12 }}>
              upvotes to auto-approve
            </Typography.Text>

            <Button
              size="small"
              type="primary"
              disabled={!canManage}
              onClick={() =>
                void updateProjectConfig({
                  ...project.config,
                  auto_approve_threshold: autoApproveThreshold,
                })
              }
            >
              Save
            </Button>
          </Space>
        </Card>

        {/* Label config (NER projects) */}
        {project.type === ProjectTypes.NER && (
          <Card title="NER Labels" style={{ flex: 1, minWidth: 300 }}>
            {canManage && (
              <div style={{ marginBottom: 12, display: 'flex', gap: 8 }}>
                <Input
                  size="small"
                  placeholder="New label..."
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  onPressEnter={handleAddLabel}
                  style={{ width: 160 }}
                />

                <Button
                  size="small"
                  type="primary"
                  icon={<PlusOutlined />}
                  onClick={handleAddLabel}
                >
                  Add
                </Button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {(project.config.labels ?? []).map(
                (label: string, idx: number) => (
                  <div
                    key={label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '4px 8px',
                      borderRadius: 6,
                      background: themeToken.colorBgLayout,
                    }}
                  >
                    <Tag color={LABEL_COLORS[label]} style={{ margin: 0 }}>
                      {label}
                    </Tag>

                    <Typography.Text
                      type="secondary"
                      style={{ fontSize: 11, flex: 1 }}
                    >
                      Hotkey: {idx + 1 <= 9 ? idx + 1 : '-'}
                    </Typography.Text>

                    {canManage && (
                      <>
                        <Button
                          type="text"
                          size="small"
                          icon={<ArrowUpOutlined style={{ fontSize: 10 }} />}
                          onClick={() => handleMoveLabel(label, 'up')}
                          disabled={idx === 0}
                          style={{ width: 24, height: 24, minWidth: 24 }}
                        />

                        <Button
                          type="text"
                          size="small"
                          icon={<ArrowDownOutlined style={{ fontSize: 10 }} />}
                          onClick={() => handleMoveLabel(label, 'down')}
                          disabled={
                            idx === (project.config.labels ?? []).length - 1
                          }
                          style={{ width: 24, height: 24, minWidth: 24 }}
                        />

                        <Popconfirm
                          title={`Remove ${label}?`}
                          onConfirm={() => handleRemoveLabel(label)}
                        >
                          <Button
                            type="text"
                            size="small"
                            danger
                            icon={<DeleteOutlined style={{ fontSize: 10 }} />}
                            style={{ width: 24, height: 24, minWidth: 24 }}
                          />
                        </Popconfirm>
                      </>
                    )}
                  </div>
                )
              )}
            </div>

            {(project.config.labels ?? []).length === 0 && (
              <Typography.Text type="secondary">
                No labels configured. Default labels will be used.
              </Typography.Text>
            )}
          </Card>
        )}
      </div>
    );
  }
);

export default GeneralTab;
