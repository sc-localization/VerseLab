import { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { observer } from 'mobx-react-lite';
import {
  Layout,
  Menu,
  Avatar,
  Dropdown,
  Badge,
  Button,
  Typography,
  Space,
  Popover,
  List,
  Empty,
  Tag,
  Breadcrumb,
  Tooltip,
  Switch,
  theme,
} from 'antd';
import {
  TeamOutlined,
  MailOutlined,
  UserOutlined,
  LogoutOutlined,
  BellOutlined,
  AuditOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SunOutlined,
  MoonOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  SettingOutlined,
  HomeOutlined,
  BookOutlined,
  FileSearchOutlined,
} from '@ant-design/icons';
import { authStore } from '../../store/authStore';
import { themeStore } from '../../store/themeStore';
import { useProjectRole } from '../../contexts/ProjectContext';
import api from '../../api/client';
import type { Notification, NotificationListResponse } from '../../types/api';
import { GlobalRoles } from '../../types/domain';
import CommandPalette from '../CommandPalette';

const { Header, Sider, Content } = Layout;

const AppLayout: React.FC = observer(() => {
  const navigate = useNavigate();
  const location = useLocation();
  const { token: themeToken } = theme.useToken();
  const [collapsed, setCollapsed] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const user = authStore.user;

  // Detect project context (deferred to avoid antd Menu layout thrashing)
  const projectMatch = /\/projects\/(\d+)/.exec(location.pathname);
  const currentProjectId = projectMatch ? projectMatch[1] : null;
  const [projectId, setProjectId] = useState<string | null>(null);
  useEffect(() => {
    // Defer menu item changes to next frame to prevent Typography ellipsis loop
    const id = requestAnimationFrame(() => setProjectId(currentProjectId));
    return () => cancelAnimationFrame(id);
  }, [currentProjectId]);

  useEffect(() => {
    void fetchNotifications();
    const interval = setInterval(() => {
      void fetchNotifications();
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchNotifications = async () => {
    try {
      const res = await api.get<NotificationListResponse>(
        '/notifications?page_size=10'
      );
      setNotifications(res.data.items);
      setUnreadCount(res.data.unread_count);
    } catch {
      // silent
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // silent
    }
  };

  const handleLogout = () => {
    authStore.logout();
    void navigate('/auth');
  };

  const isDark = themeStore.mode === 'dark';

  const { isManager: isProjectManager } = useProjectRole();
  const canManageProject = isProjectManager || authStore.isAdmin;

  const menuItems = [
    {
      key: '/dashboard',
      icon: <HomeOutlined />,
      label: 'Dashboard',
    },
    // Project-scoped items (shown when inside a project)
    ...(projectId
      ? [
          { type: 'divider' as const },
          {
            key: `/projects/${projectId}/workspace`,
            icon: <AppstoreOutlined />,
            label: 'Workspace',
          },
          {
            key: `/projects/${projectId}/stats`,
            icon: <BarChartOutlined />,
            label: 'Stats',
          },
          {
            key: `/projects/${projectId}/glossary`,
            icon: <BookOutlined />,
            label: 'Glossary',
          },
          // Review and Settings: only MANAGER/ADMIN
          ...(canManageProject
            ? [
                {
                  key: `/projects/${projectId}/review`,
                  icon: <FileSearchOutlined />,
                  label: 'Review',
                },
                {
                  key: `/projects/${projectId}/settings`,
                  icon: <SettingOutlined />,
                  label: 'Settings',
                },
              ]
            : []),
        ]
      : []),
    // Admin items
    ...(authStore.isAdmin
      ? [
          { type: 'divider' as const },
          {
            key: '/admin/members',
            icon: <TeamOutlined />,
            label: 'Members',
          },
          {
            key: '/admin/invitations',
            icon: <MailOutlined />,
            label: 'Invitations',
          },
          {
            key: '/admin/audit-log',
            icon: <AuditOutlined />,
            label: 'Audit Log',
          },
        ]
      : []),
    { type: 'divider' as const },
    {
      key: '/profile',
      icon: <UserOutlined />,
      label: 'Profile',
    },
  ];

  // Breadcrumbs
  const breadcrumbItems: { title: React.ReactNode }[] = [
    {
      title: (
        <span
          role="link"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            void navigate('/dashboard');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void navigate('/dashboard');
          }}
        >
          Projects
        </span>
      ),
    },
  ];
  if (projectId) {
    breadcrumbItems.push({ title: <span>Project #{projectId}</span> });
    if (location.pathname.includes('/workspace'))
      breadcrumbItems.push({ title: <span>Workspace</span> });
    else if (location.pathname.includes('/stats'))
      breadcrumbItems.push({ title: <span>Stats</span> });
    else if (location.pathname.includes('/glossary'))
      breadcrumbItems.push({ title: <span>Glossary</span> });
    else if (location.pathname.includes('/review'))
      breadcrumbItems.push({ title: <span>Review</span> });
    else if (location.pathname.includes('/settings'))
      breadcrumbItems.push({ title: <span>Settings</span> });
  }

  const notificationContent = (
    <div style={{ width: 320 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
        }}
      >
        <Typography.Text strong>Notifications</Typography.Text>
        {unreadCount > 0 && (
          <Button
            type="link"
            size="small"
            onClick={() => {
              void markAllRead();
            }}
          >
            Mark all read
          </Button>
        )}
      </div>
      {notifications.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No notifications"
          style={{ padding: 24 }}
        />
      ) : (
        <List
          dataSource={notifications}
          renderItem={(item) => (
            <List.Item
              style={{
                padding: '8px 12px',
                background: item.is_read
                  ? 'transparent'
                  : themeToken.colorBgTextHover,
              }}
            >
              <List.Item.Meta
                title={
                  <Typography.Text
                    style={{ fontSize: 13 }}
                    strong={!item.is_read}
                  >
                    {item.title}
                  </Typography.Text>
                }
                description={
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {item.message}
                  </Typography.Text>
                }
              />
            </List.Item>
          )}
          style={{ maxHeight: 360, overflow: 'auto' }}
        />
      )}
    </div>
  );

  const userMenuItems = [
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: 'Profile',
      onClick: () => navigate('/profile'),
    },
    { type: 'divider' as const },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: 'Logout',
      danger: true,
      onClick: handleLogout,
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={240}
        style={{
          borderRight: `1px solid ${themeToken.colorBorderSecondary}`,
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          zIndex: 100,
        }}
      >
        <div
          style={{
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'space-between',
            padding: collapsed ? '0' : '0 16px',
            borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
          }}
        >
          {!collapsed && (
            <Typography.Title level={5} style={{ margin: 0 }}>
              VerseLab
            </Typography.Title>
          )}
          <Button
            type="text"
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
            size="small"
          />
        </div>
        <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            items={menuItems}
            onClick={({ key }) => {
              void navigate(key);
            }}
            style={{ border: 'none', padding: '8px 4px' }}
          />
        </div>
      </Sider>

      <Layout
        style={{
          marginLeft: collapsed ? 80 : 240,
          transition: 'margin-left 0.2s',
        }}
      >
        <Header
          style={{
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
            height: 56,
            lineHeight: '56px',
            position: 'sticky',
            top: 0,
            zIndex: 99,
          }}
        >
          <Breadcrumb items={breadcrumbItems} style={{ fontSize: 13 }} />

          <Space size={12}>
            <Tooltip title={isDark ? 'Dark mode' : 'Light mode'}>
              <Switch
                checked={isDark}
                onChange={() => themeStore.toggle()}
                checkedChildren={<MoonOutlined />}
                unCheckedChildren={<SunOutlined />}
              />
            </Tooltip>

            <Popover
              content={notificationContent}
              trigger="click"
              placement="bottomRight"
            >
              <Badge count={unreadCount} size="small" offset={[-2, 2]}>
                <Button type="text" icon={<BellOutlined />} shape="circle" />
              </Badge>
            </Popover>

            <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
              <Space style={{ cursor: 'pointer' }}>
                <Avatar
                  size="small"
                  style={{ background: themeToken.colorPrimary }}
                >
                  {(user?.full_name ?? user?.email ?? '?')[0].toUpperCase()}
                </Avatar>
                <Typography.Text style={{ fontSize: 13 }}>
                  {user?.full_name ?? user?.email}
                </Typography.Text>
                {user?.role === GlobalRoles.ADMIN && (
                  <Tag color="blue" style={{ margin: 0, fontSize: 11 }}>
                    ADMIN
                  </Tag>
                )}
              </Space>
            </Dropdown>
          </Space>
        </Header>

        <Content style={{ padding: 0, minHeight: 'calc(100vh - 56px)' }}>
          <Outlet />
        </Content>
      </Layout>
      <CommandPalette />
    </Layout>
  );
});

export default AppLayout;
