import { useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useParams } from 'react-router';
import { Card, Empty, Drawer, theme } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import TranslationEditor from '../../components/editors/TranslationEditor';
import NEREditor from '../../components/editors/NEREditor';
import ContextPanel from '../../components/workspace/ContextPanel';
import VotingPanel from '../../components/workspace/VotingPanel';
import TaskListPanel from './TaskListPanel';
import EditorToolbar from './EditorToolbar';
import { usePresence } from '../../hooks/usePresence';
import api from '../../api/client';
import {
  isProject,
  type NERAnnotationResult,
  type TranslationAnnotationResult,
  type Project,
  type TaskListResponse,
} from '../../types/api';
import { ProjectTypes } from '../../types';
import { workspaceStore } from '../../store/workspaceStore';

const Workspace: React.FC = observer(() => {
  const { projectId } = useParams();
  const { token: themeToken } = theme.useToken();
  const queryClient = useQueryClient();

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

  // Reset store on unmount
  useEffect(() => {
    return () => workspaceStore.reset();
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
      queryKey: ['workspace-tasks', projectId, workspaceStore.page],
      queryFn: () =>
        api
          .get<TaskListResponse>(
            `/tasks/projects/${String(projectId)}/tasks?page=${String(workspaceStore.page)}&page_size=${String(pageSize)}`
          )
          .then((r) => r.data),
      enabled: !!projectId,
    });

  // Bridge React Query data to store
  useEffect(() => {
    if (tasksData) {
      workspaceStore.setTasks(tasksData.items, tasksData.total);
    }
  }, [tasksData]);

  // Auto-select first task
  useEffect(() => {
    workspaceStore.autoSelectFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- MobX observer handles reactivity
  }, [workspaceStore.filteredTasks.length, workspaceStore.selectedTaskId]);

  // Send presence when editing a task
  useEffect(() => {
    if (workspaceStore.selectedTaskId)
      sendEditing(workspaceStore.selectedTaskId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- MobX observer handles reactivity
  }, [workspaceStore.selectedTaskId, sendEditing]);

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
        workspaceStore.selectPrev();
      } else if (e.key === 'ArrowDown' || (e.key === 'j' && !e.ctrlKey)) {
        e.preventDefault();
        workspaceStore.selectNext();
      }
    };

    window.addEventListener('keydown', handler);

    return () => window.removeEventListener('keydown', handler);
  });

  const handleSubmit = async (
    result: NERAnnotationResult | TranslationAnnotationResult
  ) => {
    await workspaceStore.submitAnnotation(
      result,
      queryClient,
      String(projectId),
      sendSubmitted
    );
  };

  if (!project) {
    return <div style={{ padding: 64, textAlign: 'center' }}>Loading...</div>;
  }

  const { selectedTask } = workspaceStore;

  // --- Editor Panel ---
  const editorPanel = (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
      }}
    >
      <EditorToolbar
        project={project}
        isNarrow={isNarrow}
        presenceUsers={presenceUsers}
        onToggleTaskList={() => setTaskListOpen(true)}
        onToggleContext={() => setContextOpen(!contextOpen)}
      />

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
          ) : project.type === ProjectTypes.TRANSLATION ? (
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
          styles={{ body: { padding: 0 }, wrapper: { width: 320 } }}
        >
          <TaskListPanel
            isNarrow={isNarrow}
            tasksLoading={tasksLoading}
            pageSize={pageSize}
          />
        </Drawer>

        {editorPanel}
      </div>
    );
  }

  // --- Desktop layout: 3 columns ---
  return (
    <div style={{ height: 'calc(100vh - 56px)', display: 'flex' }}>
      {taskListOpen && (
        <TaskListPanel
          isNarrow={isNarrow}
          tasksLoading={tasksLoading}
          pageSize={pageSize}
        />
      )}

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
