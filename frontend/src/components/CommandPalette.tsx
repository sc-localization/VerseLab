import React, { useState, useEffect, useMemo, useRef } from 'react';
import { observer } from 'mobx-react-lite';
import { useNavigate } from 'react-router';
import { Modal, Input, Typography, Tag, theme } from 'antd';
import type { InputRef } from 'antd';
import {
  HomeOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  SettingOutlined,
  TeamOutlined,
  MailOutlined,
  AuditOutlined,
  UserOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { authStore } from '../store/authStore';
import type { Project } from '../types/api';

interface CommandItem {
  id: string;
  title: string;
  description?: string;
  icon: React.ReactNode;
  action: () => void;
  keywords?: string[];
  section: string;
}

const CommandPalette: React.FC = observer(() => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<InputRef>(null);
  const { token: themeToken } = theme.useToken();

  const { data: projects = [] } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: () => api.get<Project[]>('/projects').then((r) => r.data),
    enabled: open,
  });

  // Keyboard shortcut to open
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
        setSearch('');
        setSelectedIndex(0);
      }
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open]);

  const commands: CommandItem[] = useMemo(() => {
    const items: CommandItem[] = [
      {
        id: 'dashboard',
        title: 'Dashboard',
        icon: <HomeOutlined />,
        action: () => {
          void navigate('/dashboard');
        },
        keywords: ['home', 'projects'],
        section: 'Navigation',
      },
      {
        id: 'profile',
        title: 'Profile',
        icon: <UserOutlined />,
        action: () => {
          void navigate('/profile');
        },
        keywords: ['account', 'settings'],
        section: 'Navigation',
      },
    ];

    // Project commands
    for (const p of projects) {
      items.push({
        id: `project-${String(p.id)}-workspace`,
        title: `${p.name} - Workspace`,
        description: p.type,
        icon: <AppstoreOutlined />,
        action: () => {
          void navigate(`/projects/${String(p.id)}/workspace`);
        },
        keywords: [p.name.toLowerCase(), 'workspace', p.type.toLowerCase()],
        section: 'Projects',
      });
      items.push({
        id: `project-${String(p.id)}-stats`,
        title: `${p.name} - Stats`,
        icon: <BarChartOutlined />,
        action: () => {
          void navigate(`/projects/${String(p.id)}/stats`);
        },
        keywords: [p.name.toLowerCase(), 'stats', 'statistics'],
        section: 'Projects',
      });
      items.push({
        id: `project-${String(p.id)}-settings`,
        title: `${p.name} - Settings`,
        icon: <SettingOutlined />,
        action: () => {
          void navigate(`/projects/${String(p.id)}/settings`);
        },
        keywords: [p.name.toLowerCase(), 'settings', 'config'],
        section: 'Projects',
      });
    }

    // Admin commands
    if (authStore.isAdmin) {
      items.push(
        {
          id: 'admin-members',
          title: 'Manage Members',
          icon: <TeamOutlined />,
          action: () => {
            void navigate('/admin/members');
          },
          keywords: ['users', 'members', 'admin'],
          section: 'Admin',
        },
        {
          id: 'admin-invitations',
          title: 'Invitations',
          icon: <MailOutlined />,
          action: () => {
            void navigate('/admin/invitations');
          },
          keywords: ['invite', 'invitations'],
          section: 'Admin',
        },
        {
          id: 'admin-audit',
          title: 'Audit Log',
          icon: <AuditOutlined />,
          action: () => {
            void navigate('/admin/audit-log');
          },
          keywords: ['audit', 'log', 'history'],
          section: 'Admin',
        }
      );
    }

    return items;
  }, [projects, navigate]);

  const filtered = useMemo(() => {
    if (!search) return commands;
    const q = search.toLowerCase();
    return commands.filter(
      (cmd) =>
        cmd.title.toLowerCase().includes(q) ||
        (cmd.description?.toLowerCase().includes(q) ?? false) ||
        (cmd.keywords?.some((k) => k.includes(q)) ?? false)
    );
  }, [commands, search]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [search]);

  const handleSelect = (cmd: CommandItem) => {
    cmd.action();
    setOpen(false);
    setSearch('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      handleSelect(filtered[selectedIndex]);
    }
  };

  // Group by section
  const sections = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    for (const cmd of filtered) {
      const list = map.get(cmd.section) ?? [];
      list.push(cmd);
      map.set(cmd.section, list);
    }
    return map;
  }, [filtered]);

  let globalIdx = 0;

  return (
    <Modal
      open={open}
      onCancel={() => setOpen(false)}
      footer={null}
      closable={false}
      width={560}
      styles={{
        body: { padding: 0 },
        container: { borderRadius: 12, overflow: 'hidden' },
      }}
      style={{ top: '15%' }}
    >
      <div
        style={{
          padding: '12px 16px',
          borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
        }}
      >
        <Input
          ref={inputRef}
          /* eslint-disable-next-line jsx-a11y/no-autofocus */
          autoFocus
          prefix={<SearchOutlined />}
          placeholder="Search commands, projects..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={handleKeyDown}
          variant="borderless"
          size="large"
          style={{ fontSize: 15 }}
        />
      </div>

      <div style={{ maxHeight: 400, overflow: 'auto', padding: '4px 0' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center' }}>
            <Typography.Text type="secondary">No results found</Typography.Text>
          </div>
        ) : (
          Array.from(sections.entries()).map(([section, items]) => (
            <div key={section}>
              <Typography.Text
                type="secondary"
                style={{
                  fontSize: 11,
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  padding: '8px 16px 4px',
                  display: 'block',
                }}
              >
                {section}
              </Typography.Text>
              {items.map((cmd) => {
                const idx = globalIdx++;
                const isSelected = idx === selectedIndex;
                return (
                  <div
                    key={cmd.id}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={0}
                    onClick={() => handleSelect(cmd)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSelect(cmd);
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    style={{
                      padding: '8px 16px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      background: isSelected
                        ? themeToken.colorBgTextHover
                        : 'transparent',
                      transition: 'background 0.1s',
                    }}
                  >
                    <span
                      style={{
                        fontSize: 16,
                        color: themeToken.colorTextSecondary,
                      }}
                    >
                      {cmd.icon}
                    </span>
                    <div style={{ flex: 1 }}>
                      <Typography.Text style={{ fontSize: 13 }}>
                        {cmd.title}
                      </Typography.Text>
                    </div>
                    {cmd.description && (
                      <Tag
                        style={{ fontSize: 10, padding: '0 4px', margin: 0 }}
                      >
                        {cmd.description}
                      </Tag>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      <div
        style={{
          padding: '6px 16px',
          borderTop: `1px solid ${themeToken.colorBorderSecondary}`,
          display: 'flex',
          gap: 16,
        }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          <Tag style={{ fontSize: 10, padding: '0 4px' }}>Enter</Tag> Select
        </Typography.Text>
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          <Tag style={{ fontSize: 10, padding: '0 4px' }}>Esc</Tag> Close
        </Typography.Text>
      </div>
    </Modal>
  );
});

export default CommandPalette;
