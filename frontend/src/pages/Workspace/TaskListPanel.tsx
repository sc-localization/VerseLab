import React from 'react';
import { Input, Select, Spin, Empty, Pagination, theme } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import { getTaskText, type TaskListItem } from '../../types/api';
import { taskStatus } from '../../types';
import { workspaceStore } from '../../store/workspaceStore';

const STATUS_STYLES: Record<string, { color: string; bg: string }> = {
  success: { color: '#52c41a', bg: '#f6ffed' },
  processing: { color: '#1677ff', bg: '#e6f4ff' },
  default: { color: '#8c8c8c', bg: '#fafafa' },
};

interface Props {
  isNarrow: boolean;
  tasksLoading: boolean;
  pageSize: number;
}

const getTaskPreview = (t: TaskListItem) => {
  return getTaskText(t.data) || JSON.stringify(t.data).slice(0, 80);
};

const TaskListPanel: React.FC<Props> = observer(
  ({ isNarrow, tasksLoading, pageSize }) => {
    const { token: themeToken } = theme.useToken();
    const { filteredTasks, completedCount, progressPercent } = workspaceStore;

    return (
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
              {completedCount} / {workspaceStore.totalTasks}
            </span>

            <span
              style={{ fontSize: 13, color: themeToken.colorTextSecondary }}
            >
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
            value={workspaceStore.search}
            onChange={(e) => workspaceStore.setSearch(e.target.value)}
            allowClear
            style={{ flex: 1 }}
          />

          <Select
            size="small"
            value={workspaceStore.statusFilter}
            onChange={(v) => workspaceStore.setStatusFilter(v)}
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
              const status = taskStatus(task.annotation_count, task.has_final);
              const isSelected = task.id === workspaceStore.selectedTaskId;
              return (
                <div
                  key={task.id}
                  role="option"
                  aria-selected={task.id === workspaceStore.selectedTaskId}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      workspaceStore.selectTask(task.id);
                    }
                  }}
                  onClick={() => workspaceStore.selectTask(task.id)}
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
                      {status.label}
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
        {workspaceStore.totalTasks > pageSize && (
          <div
            style={{
              padding: '8px 12px',
              borderTop: `1px solid ${themeToken.colorBorderSecondary}`,
              textAlign: 'center',
            }}
          >
            <Pagination
              simple
              current={workspaceStore.page}
              total={workspaceStore.totalTasks}
              pageSize={pageSize}
              onChange={(p) => workspaceStore.setPage(p)}
              size="small"
            />
          </div>
        )}
      </div>
    );
  }
);

export default TaskListPanel;
