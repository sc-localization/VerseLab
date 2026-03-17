import { useEffect, useState, useMemo } from 'react';
import { observer } from 'mobx-react-lite';
import { useParams } from 'react-router';
import {
  Card,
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

const STATUS_STYLES: Record<string, { color: string; bg: string }> = {
  success: { color: '#52c41a', bg: '#f6ffed' },
  processing: { color: '#1677ff', bg: '#e6f4ff' },
  default: { color: '#8c8c8c', bg: '#fafafa' },
};
import { useQuery, useQueryClient } from '@tanstack/react-query';
import TranslationEditor from '../components/editors/TranslationEditor';
import NEREditor from '../components/editors/NEREditor';
import ContextPanel from '../components/workspace/ContextPanel';
import VotingPanel from '../components/workspace/VotingPanel';
import { usePresence } from '../hooks/usePresence';
import api from '../api/client';
import {
  isProject,
  type NERAnnotationResult,
  type TranslationAnnotationResult,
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
  const {
    users: presenceUsers,
    sendEditing,
    sendSubmitted,
  } = usePresence(projectId);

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
      const res = await api.get<Project>(`/projects/${String(projectId)}`);
      if (!isProject(res.data)) throw new Error('Invalid project');
      return res.data;
    },
  });

  // Fetch tasks
  const { data: tasksData, isLoading: tasksLoading } =
    useQuery<TaskListResponse>({
      queryKey: ['workspace-tasks', projectId, page],
      queryFn: () =>
        api
          .get<TaskListResponse>(
            `/tasks/projects/${String(projectId)}/tasks?page=${String(page)}&page_size=${String(pageSize)}`
          )
          .then((r) => r.data),
      enabled: !!projectId,
    });

  const tasks = useMemo(() => tasksData?.items ?? [], [tasksData?.items]);
  const totalTasks = tasksData?.total ?? 0;

  // Filter tasks client-side for search and status
  const filteredTasks = useMemo(() => {
    let result = tasks;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((t) => {
        const text =
          'text' in t.data
            ? (t.data as { text: string }).text
            : 'source' in t.data
              ? (t.data as { source: string }).source
              : '';
        return text.toLowerCase().includes(q) || String(t.id).includes(q);
      });
    }
    if (statusFilter === 'pending')
      result = result.filter((t) => t.annotation_count === 0);
    else if (statusFilter === 'in_progress')
      result = result.filter((t) => t.annotation_count > 0 && !t.has_final);
    else if (statusFilter === 'final')
      result = result.filter((t) => t.has_final);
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
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  // Stats
  const completedCount = tasks.filter((t) => t.has_final).length;
  const progressPercent =
    totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  const handleSubmit = async (
    result: NERAnnotationResult | TranslationAnnotationResult
  ) => {
    if (!selectedTask) return;
    await api.post(`/tasks/${String(selectedTask.id)}/annotations`, { result });
    await api
      .post(`/annotations/${String(selectedTask.id)}/submit`)
      .catch(() => undefined);
    sendSubmitted(selectedTask.id);
    void queryClient.invalidateQueries({
      queryKey: ['workspace-tasks', projectId],
    });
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
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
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
    if (t.annotation_count > 0)
      return { color: 'processing' as const, text: 'In Progress' };
    return { color: 'default' as const, text: 'Pending' };
  };

  const getTaskPreview = (t: TaskListItem) => {
    if ('text' in t.data) return (t.data as { text: string }).text;
    if ('source' in t.data) return (t.data as { source: string }).source;
    return JSON.stringify(t.data).slice(0, 80);
  };

  if (!project) {
    return <div style={{ padding: 64, textAlign: 'center' }}>Loading...</div>;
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
        borderRight: isNarrow
          ? undefined
          : `1px solid ${themeToken.colorBorderSecondary}`,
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
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {completedCount} / {totalTasks}
          </span>
          <span style={{ fontSize: 13, color: themeToken.colorTextSecondary }}>
            {progressPercent}%
          </span>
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
              width: `${String(progressPercent)}%`,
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
      <div
        role="listbox"
        aria-label="Task list"
        style={{ flex: 1, overflow: 'auto' }}
      >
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
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedTaskId(task.id);
                  }
                }}
                onClick={() => setSelectedTaskId(task.id)}
                style={{
                  padding: '10px 16px',
                  cursor: 'pointer',
                  borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
                  background: isSelected
                    ? themeToken.colorBgTextHover
                    : 'transparent',
                  borderLeft: isSelected
                    ? `3px solid ${themeToken.colorPrimary}`
                    : '3px solid transparent',
                  transition: 'all 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected)
                    e.currentTarget.style.background =
                      themeToken.colorBgTextHover;
                }}
                onMouseLeave={(e) => {
                  if (!isSelected)
                    e.currentTarget.style.background = 'transparent';
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 4,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12,
                      color: themeToken.colorTextSecondary,
                    }}
                  >
                    #{task.id}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: STATUS_STYLES[status.color].color,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        backgroundColor: STATUS_STYLES[status.color].color,
                        display: 'inline-block',
                      }}
                    />
                    {status.text}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 13,
                    lineHeight: 1.4,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {getTaskPreview(task)}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {totalTasks > pageSize && (
        <div
          style={{
            padding: '8px 12px',
            borderTop: `1px solid ${themeToken.colorBorderSecondary}`,
            textAlign: 'center',
          }}
        >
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
    <div
      style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}
    >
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
          <span style={{ fontWeight: 600 }}>{project.name}</span>
          <Tag color={project.type === 'NER' ? 'magenta' : 'blue'}>
            {project.type}
          </Tag>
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
              onClick={handlePrev}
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
              onClick={handleNext}
            />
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
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ flex: 1, overflow: 'auto' }}>
          {!selectedTask ? (
            <Card style={{ margin: 16 }}>
              <Empty description="Select a task from the list" />
            </Card>
          ) : project.type === 'TRANSLATION' ? (
            <TranslationEditor
              task={{
                id: selectedTask.id,
                data: selectedTask.data,
                project_id: selectedTask.project_id,
              }}
              config={project.config}
              onSubmit={(result: TranslationAnnotationResult) =>
                void handleSubmit(result)
              }
            />
          ) : (
            <NEREditor
              task={{
                id: selectedTask.id,
                data: selectedTask.data,
                project_id: selectedTask.project_id,
              }}
              config={project.config}
              onSubmit={(result: NERAnnotationResult) =>
                void handleSubmit(result)
              }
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
      <div
        style={{
          height: 'calc(100vh - 56px)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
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
  // DEBUG: only task list panel
  return (
    <div style={{ height: 'calc(100vh - 56px)', display: 'flex' }}>
      {taskListOpen && taskListPanel}
      {editorPanel}
      {contextOpen && selectedTask && (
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
