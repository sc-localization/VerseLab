import React, { useRef, useEffect, useMemo } from 'react';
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
  NERTaskData,
  Task,
  ProjectConfig,
} from '../../types/api';
import { isNERTaskData } from '../../types/api';
import { LABEL_COLORS } from '../../types/domain';
import { nerEditorStore } from '../../store/nerEditorStore';
import { theme } from 'antd';

interface Props {
  task: Task;
  config: ProjectConfig;
  onSubmit: (result: NERAnnotationResult) => void;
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
  const { token: themeToken } = theme.useToken();
  const labels = useMemo(
    () => config.labels ?? DEFAULT_LABELS,
    [config.labels]
  );

  const textContainerRef = useRef<HTMLDivElement>(null);

  const text = isNERTaskData(task.data) ? task.data.text : '';
  const tokensArr = useMemo(() => text.split(/(\s+)/), [text]);

  // Pre-populated entities from task data
  const preEntities = useMemo(() => {
    if (isNERTaskData(task.data)) {
      const data = task.data as NERTaskData & { entities?: NEREntity[] };
      if (Array.isArray(data.entities)) return data.entities;
    }
    return [];
  }, [task.data]);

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

  // Reset on task change
  useEffect(() => {
    nerEditorStore.initForTask(preEntities, labels);
  }, [task.id, preEntities, labels]);

  const handleMouseDown = (tokenIdx: number) => {
    if (!tokensArr[tokenIdx].trim()) return;
    nerEditorStore.startDrag(tokenIdx);
  };

  const handleMouseEnter = (tokenIdx: number) => {
    if (nerEditorStore.isDragging && tokensArr[tokenIdx].trim()) {
      nerEditorStore.updateDrag(tokenIdx);
    }
  };

  const handleMouseUp = () => {
    nerEditorStore.endDrag(text, tokenOffsets);
  };

  const filteredLabels = nerEditorStore.labelSearch
    ? labels.filter((l) =>
        l.toLowerCase().includes(nerEditorStore.labelSearch.toLowerCase())
      )
    : labels;

  const { dragRange, entities } = nerEditorStore;

  /* eslint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */
  return (
    <div
      role="application"
      style={{ display: 'flex', height: '100%' }}
      tabIndex={0}
      onKeyDown={(e) => nerEditorStore.handleKeyboardShortcut(e, labels)}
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
              value={nerEditorStore.labelSearch}
              onChange={(e) => nerEditorStore.setLabelSearch(e.target.value)}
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
                    nerEditorStore.selectedLabel === label
                      ? LABEL_COLORS[label] || themeToken.colorPrimary
                      : undefined
                  }
                  onClick={() => nerEditorStore.setSelectedLabel(label)}
                  style={{
                    cursor: 'pointer',
                    padding: '3px 8px',
                    fontSize: 12,
                    border:
                      nerEditorStore.selectedLabel === label
                        ? 'none'
                        : undefined,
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
              key={`${String(e.start)}-${String(e.end)}-${String(idx)}`}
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
                  const i = labels.indexOf(e.label);
                  const nextLabel = labels[(i + 1) % labels.length];
                  nerEditorStore.changeEntityLabel(e, nextLabel);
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
                onClick={() => nerEditorStore.removeEntity(e)}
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
              onClick={() => nerEditorStore.acceptAllPre(preEntities)}
            >
              Accept All ({preEntities.length})
            </Button>
          )}
          <Space>
            <Tooltip title="Undo (Ctrl+Z)">
              <Button
                size="small"
                icon={<UndoOutlined />}
                onClick={() => nerEditorStore.undo()}
                disabled={!nerEditorStore.canUndo}
              />
            </Tooltip>
            <Tooltip title="Redo (Ctrl+Y)">
              <Button
                size="small"
                icon={<RedoOutlined />}
                onClick={() => nerEditorStore.redo()}
                disabled={!nerEditorStore.canRedo}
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
          if (nerEditorStore.isDragging) handleMouseUp();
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
              LABEL_COLORS[activeEntity.label] || themeToken.colorPrimary;
            return (
              <motion.span
                key={`${String(i)}-${activeEntity.label}`}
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
