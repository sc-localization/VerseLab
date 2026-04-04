import React, { useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Typography,
  Card,
  Form,
  Input,
  Button,
  Divider,
  Alert,
  App,
} from 'antd';
import { authStore } from '../store/authStore';
import api from '../api/client';

const Profile: React.FC = observer(() => {
  const { notification } = App.useApp();
  const user = authStore.user;
  const [savingName, setSavingName] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [passwordForm] = Form.useForm();

  const handleSaveName = async (values: { full_name: string }) => {
    setSavingName(true);
    try {
      await api.patch('/users/me', { full_name: values.full_name });
      await authStore.fetchProfile();
      notification.success({ message: 'Name updated' });
    } catch {
      notification.error({ message: 'Failed to update name' });
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (values: {
    password: string;
    confirm: string;
  }) => {
    if (values.password !== values.confirm) {
      notification.error({ message: 'Passwords do not match' });
      return;
    }
    setSavingPassword(true);
    try {
      await api.patch('/users/me', { password: values.password });
      passwordForm.resetFields();
      notification.success({ message: 'Password changed successfully' });
      setPasswordChanged(true);
    } catch {
      notification.error({ message: 'Failed to change password' });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div style={{ maxWidth: 560, padding: 24 }}>
      <Typography.Title level={4} style={{ marginBottom: 24 }}>
        Profile
      </Typography.Title>

      <Card style={{ marginBottom: 16 }}>
        <Typography.Text type="secondary">Email</Typography.Text>
        <Typography.Paragraph strong>{user?.email}</Typography.Paragraph>

        <Divider />

        <Form
          layout="vertical"
          initialValues={{ full_name: user?.full_name ?? '' }}
          onFinish={(values: { full_name: string }) =>
            void handleSaveName(values)
          }
        >
          <Form.Item name="full_name" label="Full Name">
            <Input />
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={savingName}>
            Save Name
          </Button>
        </Form>
      </Card>

      <Card>
        <Typography.Title level={5}>Change Password</Typography.Title>
        {passwordChanged && (
          <Alert
            type="success"
            title="Password changed successfully"
            showIcon
            closable={{ afterClose: () => setPasswordChanged(false) }}
            style={{ marginBottom: 16 }}
          />
        )}

        <Form
          form={passwordForm}
          layout="vertical"
          onFinish={(values: { password: string; confirm: string }) =>
            void handleChangePassword(values)
          }
        >
          <Form.Item
            name="password"
            label="New Password"
            rules={[
              { required: true },
              { min: 12, message: 'At least 12 characters' },
              {
                pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
                message: 'Must include uppercase, lowercase, and a digit',
              },
            ]}
          >
            <Input.Password />
          </Form.Item>

          <Form.Item
            name="confirm"
            label="Confirm Password"
            dependencies={['password']}
            rules={[
              { required: true },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value)
                    return Promise.resolve();
                  return Promise.reject(new Error('Passwords do not match'));
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>

          <Button type="primary" htmlType="submit" loading={savingPassword}>
            Change Password
          </Button>
        </Form>
      </Card>
    </div>
  );
});

export default Profile;
