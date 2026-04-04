import { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router';
import { observer } from 'mobx-react-lite';
import { Layout, Menu, Button, Typography, Flex, theme } from 'antd';
import {
  TeamOutlined,
  MailOutlined,
  UserOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  AuditOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  SettingOutlined,
  HomeOutlined,
  BookOutlined,
  FileSearchOutlined,
} from '@ant-design/icons';
import { authStore } from '../../store/authStore';
import { projectRoleStore } from '../../store/projectRoleStore';
import { inboxStore } from '../../store/inboxStore';
import CommandPalette from '../CommandPalette';
import AppHeader from './AppHeader';
import styles from './AppLayout.module.scss';

const { Sider, Content } = Layout;

const AppLayout: React.FC = observer(() => {
  const navigate = useNavigate();
  const location = useLocation();
  const { token: themeToken } = theme.useToken();
  const [collapsed, setCollapsed] = useState(false);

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
    inboxStore.startPolling();
    return () => inboxStore.stopPolling();
  }, []);

  const canManageProject = projectRoleStore.canManageProject;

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

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        theme="light"
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={240}
        className={styles.sider}
        style={{
          borderRight: `1px solid ${themeToken.colorBorderSecondary}`,
        }}
      >
        <Flex
          align="center"
          justify={collapsed ? 'center' : 'space-between'}
          className={styles.siderHeader}
          style={{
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
        </Flex>
        <Flex vertical className={styles.siderMenuWrapper}>
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            items={menuItems}
            onClick={({ key }) => {
              void navigate(key);
            }}
            className={styles.siderMenu}
          />
        </Flex>
      </Sider>

      <Layout
        style={{
          marginLeft: collapsed ? 80 : 240,
          transition: 'margin-left 0.2s',
        }}
      >
        <AppHeader mode="full" projectId={projectId} />

        <Content className={styles.content}>
          <Outlet />
        </Content>
      </Layout>
      <CommandPalette />
    </Layout>
  );
});

export default AppLayout;
