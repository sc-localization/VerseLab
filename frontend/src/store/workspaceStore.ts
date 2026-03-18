import { makeAutoObservable } from 'mobx';
import type { QueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { getTaskText, type TaskListItem } from '../types/api';
import type { TaskStatusFilter } from '../types/domain';

class WorkspaceStore {
  selectedTaskId: number | null = null;
  page = 1;
  search = '';
  statusFilter: TaskStatusFilter = '';
  tasks: TaskListItem[] = [];
  totalTasks = 0;

  constructor() {
    makeAutoObservable(this);
  }

  setTasks = (items: TaskListItem[], total: number) => {
    this.tasks = items;
    this.totalTasks = total;
  };

  selectTask = (id: number) => {
    this.selectedTaskId = id;
  };

  selectPrev = () => {
    const filtered = this.filteredTasks;
    const idx = filtered.findIndex((t) => t.id === this.selectedTaskId);
    if (idx > 0) this.selectedTaskId = filtered[idx - 1].id;
  };

  selectNext = () => {
    const filtered = this.filteredTasks;
    const idx = filtered.findIndex((t) => t.id === this.selectedTaskId);
    if (idx >= 0 && idx < filtered.length - 1) {
      this.selectedTaskId = filtered[idx + 1].id;
    }
  };

  autoSelectFirst = () => {
    if (this.filteredTasks.length > 0 && !this.selectedTaskId) {
      this.selectedTaskId = this.filteredTasks[0].id;
    }
  };

  setSearch = (text: string) => {
    this.search = text;
  };

  setStatusFilter = (f: TaskStatusFilter) => {
    this.statusFilter = f;
  };

  setPage = (p: number) => {
    this.page = p;
  };

  submitAnnotation = async (
    result: unknown,
    queryClient: QueryClient,
    projectId: string,
    sendSubmitted: (taskId: number) => void
  ) => {
    const task = this.selectedTask;
    if (!task) return;
    await api.post(`/tasks/${String(task.id)}/annotations`, { result });
    await api
      .post(`/annotations/${String(task.id)}/submit`)
      .catch(() => undefined);
    sendSubmitted(task.id);
    void queryClient.invalidateQueries({
      queryKey: ['workspace-tasks', projectId],
    });
    // Move to next task
    this.selectNext();
  };

  reset = () => {
    this.selectedTaskId = null;
    this.page = 1;
    this.search = '';
    this.statusFilter = '';
    this.tasks = [];
    this.totalTasks = 0;
  };

  get filteredTasks(): TaskListItem[] {
    let result = this.tasks;
    if (this.search) {
      const q = this.search.toLowerCase();
      result = result.filter((t) => {
        const text = getTaskText(t.data);
        return text.toLowerCase().includes(q) || String(t.id).includes(q);
      });
    }
    if (this.statusFilter === 'pending')
      result = result.filter((t) => t.annotation_count === 0);
    else if (this.statusFilter === 'in_progress')
      result = result.filter((t) => t.annotation_count > 0 && !t.has_final);
    else if (this.statusFilter === 'final')
      result = result.filter((t) => t.has_final);
    return result;
  }

  get selectedTask(): TaskListItem | null {
    return this.tasks.find((t) => t.id === this.selectedTaskId) ?? null;
  }

  get completedCount(): number {
    return this.tasks.filter((t) => t.has_final).length;
  }

  get progressPercent(): number {
    return this.totalTasks > 0
      ? Math.round((this.completedCount / this.totalTasks) * 100)
      : 0;
  }
}

export const workspaceStore = new WorkspaceStore();
