import React from 'react';
import { useNavigate, useLocation } from 'react-router';
import { observer } from 'mobx-react-lite';
import {
  Layout,
  Typography,
  Space,
  Switch,
  Tooltip,
  Popover,
  Badge,
  Button,
  Dropdown,
  Avatar,
  Tag,
  Breadcrumb,
  List,
  Empty,
  Flex,
  theme,
} from 'antd';
import {
  SunOutlined,
  MoonOutlined,
  BellOutlined,
  UserOutlined,
  LogoutOutlined,
} from '@ant-design/icons';
import { themeStore } from '../../store/themeStore';
import { inboxStore } from '../../store/inboxStore';
import { authStore } from '../../store/authStore';
import { GlobalRoles } from '../../types';
import styles from './AppHeader.module.scss';

const { Header } = Layout;

interface AppHeaderProps {
  mode: 'minimal' | 'full';
  projectId?: string | null;
}

const AppHeader: React.FC<AppHeaderProps> = observer(({ mode, projectId }) => {
  const { token: themeToken } = theme.useToken();
  const isDark = themeStore.mode === 'dark';

  if (mode === 'minimal') {
    return (
      <Header
        className={styles.headerMinimal}
        style={{
          borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
        }}
      >
        <Flex justify="space-between" align="center" style={{ height: '100%' }}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            VerseLab
          </Typography.Title>
          <Tooltip title={isDark ? 'Dark mode' : 'Light mode'}>
            <Switch
              checked={isDark}
              onChange={() => themeStore.toggle()}
              checkedChildren={<MoonOutlined />}
              unCheckedChildren={<SunOutlined />}
            />
          </Tooltip>
        </Flex>
      </Header>
    );
  }

  // Full mode
  const navigate = useNavigate();
  const location = useLocation();
  const user = authStore.user;

  const handleLogout = () => {
    authStore.logout();
    void navigate('/auth');
  };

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

  const inboxContent = (
    <Flex vertical style={{ width: 320 }}>
      <Flex
        justify="space-between"
        align="center"
        style={{
          padding: '8px 12px',
          borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
        }}
      >
        <Typography.Text strong>Inbox</Typography.Text>
        {inboxStore.unreadCount > 0 && (
          <Button
            type="link"
            size="small"
            onClick={() => {
              void inboxStore.markAllRead();
            }}
          >
            Mark all read
          </Button>
        )}
      </Flex>
      {inboxStore.notifications.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No notifications"
          style={{ padding: 24 }}
        />
      ) : (
        <List
          dataSource={inboxStore.notifications}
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
          className={styles.inboxList}
        />
      )}
    </Flex>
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
    <Header
      className={styles.header}
      style={{
        borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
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

        <Popover content={inboxContent} trigger="click" placement="bottomRight">
          <Badge count={inboxStore.unreadCount} size="small" offset={[-2, 2]}>
            <Button type="text" icon={<BellOutlined />} shape="circle" />
          </Badge>
        </Popover>

        <Dropdown menu={{ items: userMenuItems }} trigger={['click']}>
          <Space style={{ cursor: 'pointer' }}>
            <Avatar
              size="small"
              // style={{ background: themeToken.colorPrimary }}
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
  );
});

export default AppHeader;
