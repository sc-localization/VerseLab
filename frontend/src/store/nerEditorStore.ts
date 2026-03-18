import { makeAutoObservable } from 'mobx';
import type { NEREntity } from '../types/api';

interface HistoryState {
  entities: NEREntity[];
}

class NEREditorStore {
  entities: NEREntity[] = [];
  selectedLabel = '';
  labelSearch = '';
  history: HistoryState[] = [{ entities: [] }];
  historyIndex = 0;
  isDragging = false;
  dragStart: number | null = null;
  dragEnd: number | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  initForTask = (preEntities: NEREntity[], labels: string[]) => {
    const initial = preEntities.length > 0 ? [...preEntities] : [];
    this.entities = initial;
    this.history = [{ entities: initial }];
    this.historyIndex = 0;
    this.selectedLabel = labels[0] ?? '';
    this.labelSearch = '';
    this.isDragging = false;
    this.dragStart = null;
    this.dragEnd = null;
  };

  pushHistory = (newEntities: NEREntity[]) => {
    this.history = [
      ...this.history.slice(0, this.historyIndex + 1),
      { entities: newEntities },
    ];
    this.historyIndex += 1;
    this.entities = newEntities;
  };

  undo = () => {
    if (this.historyIndex > 0) {
      this.historyIndex -= 1;
      this.entities = this.history[this.historyIndex].entities;
    }
  };

  redo = () => {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex += 1;
      this.entities = this.history[this.historyIndex].entities;
    }
  };

  startDrag = (idx: number) => {
    this.isDragging = true;
    this.dragStart = idx;
    this.dragEnd = idx;
  };

  updateDrag = (idx: number) => {
    if (this.isDragging) {
      this.dragEnd = idx;
    }
  };

  endDrag = (text: string, tokenOffsets: { start: number; end: number }[]) => {
    if (!this.isDragging || this.dragStart === null || this.dragEnd === null) {
      this.isDragging = false;
      return;
    }
    this.isDragging = false;

    const start = Math.min(this.dragStart, this.dragEnd);
    const end = Math.max(this.dragStart, this.dragEnd);

    // Single click on existing entity -> remove it
    if (start === end) {
      const charStart = tokenOffsets[start].start;
      const charEnd = tokenOffsets[start].end;
      const existing = this.entities.findIndex(
        (e) => e.start <= charStart && e.end >= charEnd
      );
      if (existing >= 0) {
        this.pushHistory(this.entities.filter((_, i) => i !== existing));
        this.dragStart = null;
        this.dragEnd = null;
        return;
      }
    }

    const charStart = tokenOffsets[start].start;
    const charEnd = tokenOffsets[end].end;
    const selectedText = text.slice(charStart, charEnd).trim();

    if (!selectedText) {
      this.dragStart = null;
      this.dragEnd = null;
      return;
    }

    const trimmedStart =
      charStart +
      (text.slice(charStart, charEnd).length -
        text.slice(charStart, charEnd).trimStart().length);
    const trimmedEnd =
      charEnd -
      (text.slice(charStart, charEnd).length -
        text.slice(charStart, charEnd).trimEnd().length);

    const filtered = this.entities.filter(
      (e) => e.end <= trimmedStart || e.start >= trimmedEnd
    );

    this.pushHistory([
      ...filtered,
      {
        start: trimmedStart,
        end: trimmedEnd,
        label: this.selectedLabel,
        text: selectedText,
      },
    ]);

    this.dragStart = null;
    this.dragEnd = null;
  };

  removeEntity = (entity: NEREntity) => {
    this.pushHistory(
      this.entities.filter(
        (e) => !(e.start === entity.start && e.end === entity.end)
      )
    );
  };

  changeEntityLabel = (entity: NEREntity, newLabel: string) => {
    this.pushHistory(
      this.entities.map((e) =>
        e.start === entity.start && e.end === entity.end
          ? { ...e, label: newLabel }
          : e
      )
    );
  };

  acceptAllPre = (preEntities: NEREntity[]) => {
    if (preEntities.length > 0) {
      this.pushHistory([...preEntities]);
    }
  };

  setSelectedLabel = (label: string) => {
    this.selectedLabel = label;
  };

  setLabelSearch = (text: string) => {
    this.labelSearch = text;
  };

  handleKeyboardShortcut = (e: React.KeyboardEvent, labels: string[]) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      this.undo();
      return;
    }
    if (e.ctrlKey && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
      e.preventDefault();
      this.redo();
      return;
    }
    const num = parseInt(e.key);
    if (num >= 1 && num <= labels.length) {
      this.setSelectedLabel(labels[num - 1]);
    }
  };

  get canUndo(): boolean {
    return this.historyIndex > 0;
  }

  get canRedo(): boolean {
    return this.historyIndex < this.history.length - 1;
  }

  get dragRange(): { start: number; end: number } | null {
    if (this.isDragging && this.dragStart !== null && this.dragEnd !== null) {
      return {
        start: Math.min(this.dragStart, this.dragEnd),
        end: Math.max(this.dragStart, this.dragEnd),
      };
    }
    return null;
  }
}

export const nerEditorStore = new NEREditorStore();
