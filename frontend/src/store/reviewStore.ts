import { makeAutoObservable } from 'mobx';
import api from '../api/client';
import type {
  AnnotationListItem,
  AnnotationListResponse,
  AnnotationStatus,
} from '../types/api';
import { AnnotationStatuses } from '../types/domain';

class ReviewStore {
  annotations: AnnotationListItem[] = [];
  annotationsTotal = 0;
  isLoading = false;
  statusFilter: AnnotationStatus | '' = AnnotationStatuses.SUBMITTED;
  selectedRowKeys: React.Key[] = [];

  constructor() {
    makeAutoObservable(this);
  }

  setAnnotationData(items: AnnotationListItem[], total: number) {
    this.annotations = items;
    this.annotationsTotal = total;
  }

  setLoading(value: boolean) {
    this.isLoading = value;
  }

  clearSelectedKeys() {
    this.selectedRowKeys = [];
  }

  removeSelectedKey(id: number) {
    this.selectedRowKeys = this.selectedRowKeys.filter((k) => k !== id);
  }

  fetchAnnotations = async (projectId: string) => {
    this.setLoading(true);
    try {
      const params = this.statusFilter ? `?status=${this.statusFilter}` : '';
      const res = await api.get<AnnotationListResponse>(
        `/projects/${projectId}/annotations${params}`
      );
      this.setAnnotationData(res.data.items, res.data.total);
    } catch {
      // error handling done in component via message
      throw new Error('Failed to load annotations');
    } finally {
      this.setLoading(false);
    }
  };

  setStatusFilter = (f: AnnotationStatus | '') => {
    this.statusFilter = f;
  };

  reviewAnnotation = async (
    id: number,
    status: 'APPROVED' | 'REJECTED',
    projectId: string,
    reviewNote?: string
  ) => {
    await api.post(`/annotations/${String(id)}/review`, {
      status,
      review_note: reviewNote ?? null,
    });
    this.removeSelectedKey(id);
    await this.fetchAnnotations(projectId);
  };

  batchReview = async (status: 'APPROVED' | 'REJECTED', projectId: string) => {
    for (const id of this.selectedRowKeys) {
      await api.post(`/annotations/${String(id as number)}/review`, {
        status,
        review_note: null,
      });
    }
    this.clearSelectedKeys();
    await this.fetchAnnotations(projectId);
  };

  setSelectedRowKeys = (keys: React.Key[]) => {
    this.selectedRowKeys = keys;
  };

  reset = () => {
    this.annotations = [];
    this.annotationsTotal = 0;
    this.isLoading = false;
    this.statusFilter = AnnotationStatuses.SUBMITTED;
    this.selectedRowKeys = [];
  };
}

export const reviewStore = new ReviewStore();
