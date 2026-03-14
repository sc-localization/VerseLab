import { useEffect, useState, useMemo } from 'react';
import { observer } from 'mobx-react-lite';
import { useParams } from 'react-router';
import {
  Card,
  Typography,
  Spin,
  Empty,
  Input,
  Select,
  Tag,
  Badge,
  Button,
  Space,
  Tooltip,
  Pagination,
  theme,
  Drawer,
} from 'antd';
import {
  SearchOutlined,
  LeftOutlined,
  RightOutlined,
  MenuOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import TranslationEditor from '../components/editors/TranslationEditor';
import NEREditor from '../components/editors/NEREditor';
import ContextPanel from '../components/workspace/ContextPanel';
import VotingPanel from '../components/workspace/VotingPanel';
import { usePresence } from '../hooks/usePresence';
import api from '../api/client';
import {
  isProject,
  type Project,
  type TaskListItem,
  type TaskListResponse,
} from '../types/api';

type StatusFilter = '' | 'pending' | 'in_progress' | 'final';

const Workspace: React.FC = observer(() => {
  const { projectId } = useParams();
  const { token: themeToken } = theme.useToken();
  const queryClient = useQueryClient();

  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [taskListOpen, setTaskListOpen] = useState(true);
  const [contextOpen, setContextOpen] = useState(true);
  const pageSize = 50;
  const { users: presenceUsers, sendEditing, sendSubmitted } = usePresence(projectId);

  // Responsive
  const [isNarrow, setIsNarrow] = useState(window.innerWidth < 1024);
  useEffect(() => {
    const handler = () => setIsNarrow(window.innerWidth < 1024);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  // Fetch project
  const { data: project } = useQuery<Project>({
    queryKey: ['project', projectId],
    queryFn: async () => {
      const res = await api.get(`/projects/${projectId}`);
      if (!isProject(res.data)) throw new Error('Invalid project');
      return res.data;
    },
  });

  // Fetch tasks
  const { data: tasksData, isLoading: tasksLoading } = useQuery<TaskListResponse>({
    queryKey: ['workspace-tasks', projectId, page],
    queryFn: () =>
      api.get(`/tasks/projects/${projectId}/tasks?page=${page}&page_size=${pageSize}`).then((r) => r.data),
    enabled: !!projectId,
  });

  const tasks = tasksData?.items || [];
  const totalTasks = tasksData?.total || 0;

  // Filter tasks client-side for search and status
  const filteredTasks = useMemo(() => {
    let result = tasks;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((t) => {
        const text = 'text' in t.data ? (t.data as { text: string }).text : 'source' in t.data ? (t.data as { source: string }).source : '';
        return text.toLowerCase().includes(q) || String(t.id).includes(q);
      });
    }
    if (statusFilter === 'pending') result = result.filter((t) => t.annotation_count === 0);
    else if (statusFilter === 'in_progress') result = result.filter((t) => t.annotation_count > 0 && !t.has_final);
    else if (statusFilter === 'final') result = result.filter((t) => t.has_final);
    return result;
  }, [tasks, search, statusFilter]);

  // Auto-select first task
  useEffect(() => {
    if (filteredTasks.length > 0 && !selectedTaskId) {
      setSelectedTaskId(filteredTasks[0].id);
    }
  }, [filteredTasks, selectedTaskId]);

  // Send presence when editing a task
  useEffect(() => {
    if (selectedTaskId) sendEditing(selectedTaskId);
  }, [selectedTaskId, sendEditing]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  // Stats
  const completedCount = tasks.filter((t) => t.has_final).length;
  const progressPercent = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  const handleSubmit = async (result: unknown) => {
    if (!selectedTask) return;
    await api.post(`/api/tasks/${selectedTask.id}/annotations`, { result });
    await api.post(`/api/annotations/${selectedTask.id}/submit`).catch(() => {});
    sendSubmitted(selectedTask.id);
    queryClient.invalidateQueries({ queryKey: ['workspace-tasks', projectId] });
    // Move to next task
    const idx = filteredTasks.findIndex((t) => t.id === selectedTaskId);
    if (idx >= 0 && idx < filteredTasks.length - 1) {
      setSelectedTaskId(filteredTasks[idx + 1].id);
    }
  };

  const handlePrev = () => {
    const idx = filteredTasks.findIndex((t) => t.id === selectedTaskId);
    if (idx > 0) setSelectedTaskId(filteredTasks[idx - 1].id);
  };

  const handleNext = () => {
    const idx = filteredTasks.findIndex((t) => t.id === selectedTaskId);
    if (idx >= 0 && idx < filteredTasks.length - 1) {
      setSelectedTaskId(filteredTasks[idx + 1].id);
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowUp' || (e.key === 'k' && !e.ctrlKey)) {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowDown' || (e.key === 'j' && !e.ctrlKey)) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  const getTaskStatus = (t: TaskListItem) => {
    if (t.has_final) return { color: 'success' as const, text: 'Approved' };
    if (t.annotation_count > 0) return { color: 'processing' as const, text: 'In Progress' };
    return { color: 'default' as const, text: 'Pending' };
  };

  const getTaskPreview = (t: TaskListItem) => {
    if ('text' in t.data) return (t.data as { text: string }).text;
    if ('source' in t.data) return (t.data as { source: string }).source;
    return JSON.stringify(t.data).slice(0, 80);
  };

  if (!project) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 64 }}>
        <Spin size="large" />
      </div>
    );
  }

  // --- Task List Panel ---
  const taskListPanel = (
    <div
      style={{
        width: isNarrow ? '100%' : 320,
        minWidth: isNarrow ? undefined : 280,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        borderRight: isNarrow ? undefined : `1px solid ${themeToken.colorBorderSecondary}`,
        background: themeToken.colorBgContainer,
      }}
    >
      {/* Progress bar */}
      <div
        style={{
          padding: '12px 16px',
          borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <Typography.Text strong style={{ fontSize: 13 }}>
            {completedCount} / {totalTasks}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {progressPercent}%
          </Typography.Text>
        </div>
        <div
          style={{
            height: 4,
            background: themeToken.colorBorderSecondary,
            borderRadius: 2,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${progressPercent}%`,
              background: themeToken.colorPrimary,
              borderRadius: 2,
              transition: 'width 0.3s',
            }}
          />
        </div>
      </div>

      {/* Search & Filter */}
      <div style={{ padding: '8px 12px', display: 'flex', gap: 8 }}>
        <Input
          size="small"
          placeholder="Search..."
          prefix={<SearchOutlined />}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
          style={{ flex: 1 }}
        />
        <Select
          size="small"
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ width: 110 }}
          options={[
            { value: '', label: 'All' },
            { value: 'pending', label: 'Pending' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'final', label: 'Approved' },
          ]}
        />
      </div>

      {/* Task list */}
      <div role="listbox" aria-label="Task list" style={{ flex: 1, overflow: 'auto' }}>
        {tasksLoading ? (
          <div style={{ padding: 24, textAlign: 'center' }}>
            <Spin />
          </div>
        ) : filteredTasks.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="No tasks"
            style={{ padding: 24 }}
          />
        ) : (
          filteredTasks.map((task) => {
            const status = getTaskStatus(task);
            const isSelected = task.id === selectedTaskId;
            return (
              <div
                key={task.id}
                role="option"
                aria-selected={task.id === selectedTaskId}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedTaskId(task.id); } }}
                onClick={() => setSelectedTaskId(task.id)}
                style={{
                  padding: '10px 16px',
                  cursor: 'pointer',
                  borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
                  background: isSelected ? themeToken.colorBgTextHover : 'transparent',
                  borderLeft: isSelected ? `3px solid ${themeToken.colorPrimary}` : '3px solid transparent',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) e.currentTarget.style.background = themeToken.colorBgTextHover;
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) e.currentTarget.style.background = 'transparent';
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <Typography.Text style={{ fontSize: 12, color: themeToken.colorTextSecondary }}>
                    #{task.id}
                  </Typography.Text>
                  <Badge status={status.color} text={<span style={{ fontSize: 11 }}>{status.text}</span>} />
                </div>
                <Typography.Text
                  ellipsis
                  style={{ fontSize: 13, display: 'block', lineHeight: 1.4 }}
                >
                  {getTaskPreview(task)}
                </Typography.Text>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {totalTasks > pageSize && (
        <div style={{ padding: '8px 12px', borderTop: `1px solid ${themeToken.colorBorderSecondary}`, textAlign: 'center' }}>
          <Pagination
            simple
            current={page}
            total={totalTasks}
            pageSize={pageSize}
            onChange={setPage}
            size="small"
          />
        </div>
      )}
    </div>
  );

  // --- Editor Panel ---
  const editorPanel = (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {/* Editor toolbar */}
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
              onClick={() => setTaskListOpen(true)}
            />
          )}
          <Typography.Text strong>{project.name}</Typography.Text>
          <Tag color={project.type === 'NER' ? 'magenta' : 'blue'}>{project.type}</Tag>
          {presenceUsers.length > 0 && (
            <Tooltip title={presenceUsers.map((u) => `${u.name}${u.task_id ? ` (#${u.task_id})` : ''}`).join(', ')}>
              <Badge count={presenceUsers.length} size="small" style={{ backgroundColor: themeToken.colorSuccess }}>
                <Typography.Text type="secondary" style={{ fontSize: 11, padding: '0 4px' }}>online</Typography.Text>
              </Badge>
            </Tooltip>
          )}
        </Space>
        <Space>
          <Tooltip title="Previous (↑)">
            <Button type="text" icon={<LeftOutlined />} size="small" onClick={handlePrev} />
          </Tooltip>
          <Typography.Text style={{ fontSize: 12 }}>
            {selectedTask ? `#${selectedTask.id}` : '--'}
          </Typography.Text>
          <Tooltip title="Next (↓)">
            <Button type="text" icon={<RightOutlined />} size="small" onClick={handleNext} />
          </Tooltip>
          {!isNarrow && (
            <Tooltip title="Context panel">
              <Button
                type="text"
                icon={<InfoCircleOutlined />}
                size="small"
                onClick={() => setContextOpen(!contextOpen)}
              />
            </Tooltip>
          )}
        </Space>
      </div>

      {/* Editor content */}
      <div style={{ flex: 1, overflow: 'auto', padding: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1, overflow: 'auto' }}>
          {!selectedTask ? (
            <Card style={{ margin: 16 }}>
              <Empty description="Select a task from the list" />
            </Card>
          ) : project.type === 'TRANSLATION' ? (
            <TranslationEditor
              task={{ id: selectedTask.id, data: selectedTask.data, project_id: selectedTask.project_id }}
              config={project.config}
              onSubmit={handleSubmit}
            />
          ) : (
            <NEREditor
              task={{ id: selectedTask.id, data: selectedTask.data, project_id: selectedTask.project_id }}
              config={project.config}
              onSubmit={handleSubmit}
            />
          )}
        </div>
        {/* Voting panel - shown when task has multiple annotations */}
        {selectedTask && selectedTask.annotation_count > 1 && (
          <VotingPanel
            taskId={selectedTask.id}
            projectType={project.type}
            labels={project.config.labels}
          />
        )}
      </div>
    </div>
  );

  // --- Narrow layout: use drawer for task list ---
  if (isNarrow) {
    return (
      <div style={{ height: 'calc(100vh - 56px)', display: 'flex', flexDirection: 'column' }}>
        <Drawer
          placement="left"
          open={taskListOpen}
          onClose={() => setTaskListOpen(false)}
          width={320}
          styles={{ body: { padding: 0 } }}
        >
          {taskListPanel}
        </Drawer>
        {editorPanel}
      </div>
    );
  }

  // --- Desktop layout: 3 columns ---
  return (
    <div style={{ height: 'calc(100vh - 56px)', display: 'flex' }}>
      {taskListOpen && taskListPanel}
      {editorPanel}
      {contextOpen && selectedTask && project && (
        <ContextPanel
          task={selectedTask}
          project={project}
          themeToken={themeToken}
        />
      )}
    </div>
  );
});

export default Workspace;
