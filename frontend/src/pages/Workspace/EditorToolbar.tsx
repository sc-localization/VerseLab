import React from 'react';
import { Button, Space, Tag, Tooltip, Badge, theme } from 'antd';
import {
  LeftOutlined,
  RightOutlined,
  MenuOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import type { Project } from '../../types/api';
import { projectTypeColor } from '../../types';
import { workspaceStore } from '../../store/workspaceStore';

interface PresenceUser {
  name: string;
  task_id?: number;
}

interface Props {
  project: Project;
  isNarrow: boolean;
  presenceUsers: PresenceUser[];
  onToggleTaskList: () => void;
  onToggleContext: () => void;
}

const EditorToolbar: React.FC<Props> = observer(
  ({ project, isNarrow, presenceUsers, onToggleTaskList, onToggleContext }) => {
    const { token: themeToken } = theme.useToken();
    const { selectedTask } = workspaceStore;

    return (
      <div
        style={{
          padding: '8px 16px',
          borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: themeToken.colorBgContainer,
        }}
      >
        <Space>
          {isNarrow && (
            <Button
              type="text"
              icon={<MenuOutlined />}
              size="small"
              onClick={onToggleTaskList}
            />
          )}
          <span style={{ fontWeight: 600 }}>{project.name}</span>
          <Tag color={projectTypeColor(project.type)}>{project.type}</Tag>
          {presenceUsers.length > 0 && (
            <Tooltip
              title={presenceUsers
                .map(
                  (u) =>
                    `${u.name}${u.task_id ? ` (#${String(u.task_id)})` : ''}`
                )
                .join(', ')}
            >
              <Badge
                count={presenceUsers.length}
                size="small"
                style={{ backgroundColor: themeToken.colorSuccess }}
              >
                <span
                  style={{
                    fontSize: 11,
                    padding: '0 4px',
                    color: themeToken.colorTextSecondary,
                  }}
                >
                  online
                </span>
              </Badge>
            </Tooltip>
          )}
        </Space>
        <Space>
          <Tooltip title="Previous (↑)">
            <Button
              type="text"
              icon={<LeftOutlined />}
              size="small"
              onClick={() => workspaceStore.selectPrev()}
            />
          </Tooltip>
          <span style={{ fontSize: 12 }}>
            {selectedTask ? `#${String(selectedTask.id)}` : '--'}
          </span>
          <Tooltip title="Next (↓)">
            <Button
              type="text"
              icon={<RightOutlined />}
              size="small"
              onClick={() => workspaceStore.selectNext()}
            />
          </Tooltip>
          {!isNarrow && (
            <Tooltip title="Context panel">
              <Button
                type="text"
                icon={<InfoCircleOutlined />}
                size="small"
                onClick={onToggleContext}
              />
            </Tooltip>
          )}
        </Space>
      </div>
    );
  }
);

export default EditorToolbar;
