import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
  useMemo,
} from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Tag, Button, Space, Tooltip, Input } from 'antd';
import {
  UndoOutlined,
  RedoOutlined,
  SendOutlined,
  ForwardOutlined,
  CheckOutlined,
  DeleteOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { motion } from 'framer-motion';
import type {
  NEREntity,
  NERAnnotationResult,
  Task,
  ProjectConfig,
} from '../../types/api';
import { tokens } from '../../styles/design-tokens';

interface Props {
  task: Task;
  config: ProjectConfig;
  onSubmit: (result: NERAnnotationResult) => void;
}

const LABEL_COLORS: Record<string, string> = {
  PER: '#3b82f6',
  ORG: '#8b5cf6',
  LOC: '#10b981',
  GPE: '#06b6d4',
  FAC: '#f59e0b',
  MISC: '#6b7280',
  PRODUCT: '#ec4899',
  EVENT: '#f97316',
  SHIP: '#0ea5e9',
  ARMOR: '#84cc16',
  WEAPON: '#ef4444',
  QUANTITY: '#14b8a6',
  DATE: '#a855f7',
  MONEY: '#eab308',
};

interface HistoryState {
  entities: NEREntity[];
}

const DEFAULT_LABELS = [
  'PER',
  'LOC',
  'ORG',
  'MISC',
  'GPE',
  'FAC',
  'PRODUCT',
  'EVENT',
  'SHIP',
  'ARMOR',
  'WEAPON',
];

const NEREditor: React.FC<Props> = observer(({ task, config, onSubmit }) => {
  const labels = useMemo(
    () => config?.labels || DEFAULT_LABELS,
    [config?.labels]
  );

  const [selectedLabel, setSelectedLabel] = useState(labels[0]);
  const [entities, setEntities] = useState<NEREntity[]>([]);
  const [labelSearch, setLabelSearch] = useState('');

  // Undo/Redo
  const [history, setHistory] = useState<HistoryState[]>([{ entities: [] }]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // Drag selection state
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragEnd, setDragEnd] = useState<number | null>(null);
  const textContainerRef = useRef<HTMLDivElement>(null);

  const text = 'text' in task.data ? (task.data as { text: string }).text : '';
  const tokensArr = useMemo(() => text.split(/(\s+)/), [text]);

  // Pre-populated entities from task data
  const preEntities = useMemo(() => {
    if (
      'entities' in task.data &&
      Array.isArray((task.data as Record<string, unknown>).entities)
    ) {
      return (task.data as { entities: NEREntity[] }).entities;
    }
    return [];
  }, [task.data]);

  // Reset on task change
  useEffect(() => {
    const initial = preEntities.length > 0 ? [...preEntities] : [];
    setEntities(initial);
    setHistory([{ entities: initial }]);
    setHistoryIndex(0);
  }, [task.id, preEntities]);

  const pushHistory = useCallback(
    (newEntities: NEREntity[]) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, { entities: newEntities }];
      });
      setHistoryIndex((prev) => prev + 1);
      setEntities(newEntities);
    },
    [historyIndex]
  );

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const newIdx = historyIndex - 1;
      setHistoryIndex(newIdx);
      setEntities(history[newIdx].entities);
    }
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const newIdx = historyIndex + 1;
      setHistoryIndex(newIdx);
      setEntities(history[newIdx].entities);
    }
  }, [history, historyIndex]);

  // Compute char offsets for tokens
  const tokenOffsets = useMemo(() => {
    const offsets: { start: number; end: number }[] = [];
    let pos = 0;
    for (const t of tokensArr) {
      offsets.push({ start: pos, end: pos + t.length });
      pos += t.length;
    }
    return offsets;
  }, [tokensArr]);

  // Mouse drag selection
  const handleMouseDown = (tokenIdx: number) => {
    if (!tokensArr[tokenIdx].trim()) return;
    setIsDragging(true);
    setDragStart(tokenIdx);
    setDragEnd(tokenIdx);
  };

  const handleMouseEnter = (tokenIdx: number) => {
    if (isDragging && tokensArr[tokenIdx].trim()) {
      setDragEnd(tokenIdx);
    }
  };

  const handleMouseUp = () => {
    if (!isDragging || dragStart === null || dragEnd === null) {
      setIsDragging(false);
      return;
    }
    setIsDragging(false);

    const start = Math.min(dragStart, dragEnd);
    const end = Math.max(dragStart, dragEnd);

    // Check if single click on existing entity -> remove it
    if (start === end) {
      const charStart = tokenOffsets[start].start;
      const charEnd = tokenOffsets[start].end;
      const existing = entities.findIndex(
        (e) => e.start <= charStart && e.end >= charEnd
      );
      if (existing >= 0) {
        pushHistory(entities.filter((_, i) => i !== existing));
        setDragStart(null);
        setDragEnd(null);
        return;
      }
    }

    // Build entity spanning all selected tokens (including whitespace between)
    const charStart = tokenOffsets[start].start;
    const charEnd = tokenOffsets[end].end;
    const selectedText = text.slice(charStart, charEnd).trim();

    if (!selectedText) {
      setDragStart(null);
      setDragEnd(null);
      return;
    }

    // Adjust for leading/trailing whitespace
    const trimmedStart =
      charStart +
      (text.slice(charStart, charEnd).length -
        text.slice(charStart, charEnd).trimStart().length);
    const trimmedEnd =
      charEnd -
      (text.slice(charStart, charEnd).length -
        text.slice(charStart, charEnd).trimEnd().length);

    // Remove overlapping entities
    const filtered = entities.filter(
      (e) => e.end <= trimmedStart || e.start >= trimmedEnd
    );

    pushHistory([
      ...filtered,
      {
        start: trimmedStart,
        end: trimmedEnd,
        label: selectedLabel,
        text: selectedText,
      },
    ]);

    setDragStart(null);
    setDragEnd(null);
  };

  const handleAcceptAll = () => {
    if (preEntities.length > 0) {
      pushHistory([...preEntities]);
    }
  };

  const handleEntityClick = (entity: NEREntity) => {
    pushHistory(
      entities.filter(
        (e) => !(e.start === entity.start && e.end === entity.end)
      )
    );
  };

  const handleEntityLabelChange = (entity: NEREntity, newLabel: string) => {
    pushHistory(
      entities.map((e) =>
        e.start === entity.start && e.end === entity.end
          ? { ...e, label: newLabel }
          : e
      )
    );
  };

  // Keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (e.ctrlKey && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
        return;
      }
      const num = parseInt(e.key);
      if (num >= 1 && num <= labels.length) {
        setSelectedLabel(labels[num - 1]);
      }
    },
    [labels, undo, redo]
  );

  const filteredLabels = labelSearch
    ? labels.filter((l) => l.toLowerCase().includes(labelSearch.toLowerCase()))
    : labels;

  // Determine drag highlight range
  const dragRange =
    isDragging && dragStart !== null && dragEnd !== null
      ? {
          start: Math.min(dragStart, dragEnd),
          end: Math.max(dragStart, dragEnd),
        }
      : null;

  /* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */
  return (
    <div
      role="application"
      style={{ display: 'flex', height: '100%' }}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      {/* Labels sidebar */}
      <div
        style={{
          width: 200,
          display: 'flex',
          flexDirection: 'column',
          borderRight: '1px solid var(--ant-color-border)',
          overflow: 'hidden',
        }}
      >
        <div style={{ padding: '12px 12px 8px' }}>
          <Typography.Text
            strong
            style={{ fontSize: 13, marginBottom: 8, display: 'block' }}
          >
            Labels
          </Typography.Text>
          {labels.length > 10 && (
            <Input
              size="small"
              prefix={<SearchOutlined />}
              placeholder="Filter..."
              value={labelSearch}
              onChange={(e) => setLabelSearch(e.target.value)}
              allowClear
              style={{ marginBottom: 8 }}
            />
          )}
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '0 12px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {filteredLabels.map((label) => {
              const origIdx = labels.indexOf(label);
              return (
                <Tag
                  key={label}
                  color={
                    selectedLabel === label
                      ? LABEL_COLORS[label] || tokens.colors.primary
                      : undefined
                  }
                  onClick={() => setSelectedLabel(label)}
                  style={{
                    cursor: 'pointer',
                    padding: '3px 8px',
                    fontSize: 12,
                    border: selectedLabel === label ? 'none' : undefined,
                    margin: 0,
                  }}
                >
                  <span style={{ opacity: 0.5, marginRight: 4, fontSize: 10 }}>
                    {origIdx + 1}
                  </span>
                  {label}
                </Tag>
              );
            })}
          </div>
        </div>

        {/* Entity list */}
        <div
          style={{
            borderTop: '1px solid var(--ant-color-border)',
            padding: 12,
            maxHeight: 200,
            overflow: 'auto',
          }}
        >
          <Typography.Text
            type="secondary"
            style={{ fontSize: 11, marginBottom: 6, display: 'block' }}
          >
            Entities ({entities.length})
          </Typography.Text>
          {entities.map((e, idx) => (
            <div
              key={`${e.start}-${e.end}-${idx}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                marginBottom: 3,
                fontSize: 11,
              }}
            >
              <Tag
                color={LABEL_COLORS[e.label]}
                style={{
                  margin: 0,
                  padding: '0 4px',
                  fontSize: 10,
                  cursor: 'pointer',
                }}
                onClick={() => {
                  const idx = labels.indexOf(e.label);
                  const nextLabel = labels[(idx + 1) % labels.length];
                  handleEntityLabelChange(e, nextLabel);
                }}
              >
                {e.label}
              </Tag>
              <Typography.Text ellipsis style={{ flex: 1, fontSize: 11 }}>
                {e.text}
              </Typography.Text>
              <Button
                type="text"
                size="small"
                danger
                icon={<DeleteOutlined style={{ fontSize: 10 }} />}
                onClick={() => handleEntityClick(e)}
                style={{ width: 20, height: 20, minWidth: 20 }}
              />
            </div>
          ))}
        </div>

        {/* Actions */}
        <div
          style={{
            padding: 12,
            borderTop: '1px solid var(--ant-color-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {preEntities.length > 0 && (
            <Button
              size="small"
              icon={<CheckOutlined />}
              onClick={handleAcceptAll}
            >
              Accept All ({preEntities.length})
            </Button>
          )}
          <Space>
            <Tooltip title="Undo (Ctrl+Z)">
              <Button
                size="small"
                icon={<UndoOutlined />}
                onClick={undo}
                disabled={historyIndex <= 0}
              />
            </Tooltip>
            <Tooltip title="Redo (Ctrl+Y)">
              <Button
                size="small"
                icon={<RedoOutlined />}
                onClick={redo}
                disabled={historyIndex >= history.length - 1}
              />
            </Tooltip>
          </Space>
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={() => onSubmit(entities)}
          >
            Submit
          </Button>
          <Button
            size="small"
            icon={<ForwardOutlined />}
            onClick={() => onSubmit([])}
          >
            Skip
          </Button>
        </div>
      </div>

      {/* Text area */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        ref={textContainerRef}
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 24,
          fontSize: '1.1rem',
          lineHeight: 2.2,
          userSelect: 'none',
          cursor: 'text',
        }}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          if (isDragging) handleMouseUp();
        }}
      >
        {tokensArr.map((token, i) => {
          const { start: charStart, end: charEnd } = tokenOffsets[i];

          const activeEntity = entities.find(
            (e) => e.start <= charStart && e.end >= charEnd && token.trim()
          );

          const isInDragRange =
            dragRange &&
            i >= dragRange.start &&
            i <= dragRange.end &&
            token.trim();

          if (activeEntity) {
            const color =
              LABEL_COLORS[activeEntity.label] || tokens.colors.primary;
            return (
              <motion.span
                key={`${i}-${activeEntity.label}`}
                initial={{ scale: 0.95 }}
                animate={{ scale: 1 }}
                style={{
                  backgroundColor: `${color}20`,
                  padding: '2px 4px',
                  borderRadius: 4,
                  margin: '0 1px',
                  cursor: 'pointer',
                  borderBottom: `2px solid ${color}`,
                  display: 'inline',
                }}
                onMouseDown={() => handleMouseDown(i)}
                onMouseEnter={() => handleMouseEnter(i)}
              >
                {token}
                <sub
                  style={{
                    fontSize: '0.55em',
                    color,
                    verticalAlign: 'sub',
                    marginLeft: 2,
                    fontWeight: 600,
                  }}
                >
                  {activeEntity.label}
                </sub>
              </motion.span>
            );
          }

          return (
            // eslint-disable-next-line jsx-a11y/no-static-element-interactions
            <span
              key={i}
              onMouseDown={() => handleMouseDown(i)}
              onMouseEnter={() => handleMouseEnter(i)}
              style={{
                cursor: token.trim() ? 'text' : undefined,
                backgroundColor: isInDragRange
                  ? 'rgba(59, 130, 246, 0.15)'
                  : undefined,
                borderRadius: isInDragRange ? 3 : undefined,
              }}
            >
              {token}
            </span>
          );
        })}
      </div>
    </div>
  );
});

export default NEREditor;
