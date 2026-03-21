import React, { useEffect } from 'react';
import { observer } from 'mobx-react-lite';
import { useNavigate, useSearchParams } from 'react-router';
import { authStore } from '../store/authStore';
import { Form, Input, Button, Typography, Spin, App, Card, Result } from 'antd';
import {
  UserOutlined,
  LockOutlined,
  MailOutlined,
  CloseCircleOutlined,
} from '@ant-design/icons';
import { toUserError } from '../types/api';

const { Paragraph, Text, Title, Link } = Typography;

const AuthForm: React.FC = observer(() => {
  const { notification } = App.useApp();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('token');

  const {
    formMode,
    invitedEmail,
    isValidatingToken,
    isLoading: loading,
    setupError,
  } = authStore;

  const navigate = useNavigate();
  const [form] = Form.useForm();

  useEffect(() => {
    const checkSetup = async () => {
      await authStore.checkSetupStatus();
    };

    void checkSetup();
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        await authStore.initializeAuthForm(inviteToken);
      } catch (error) {
        notification.error({
          message: 'Invalid or expired invitation',
          description: toUserError(error),
        });
      }
    };

    void init();
  }, [inviteToken, notification]);

  useEffect(() => {
    if (invitedEmail) {
      form.setFieldsValue({ email: invitedEmail });
    }
  }, [invitedEmail, form]);

  const handleSubmit = async (values: Record<string, string>) => {
    try {
      if (formMode === 'setup') {
        await authStore.setup(values.email, values.password, values.fullName);
        void navigate('/dashboard');
      } else if (formMode === 'login') {
        await authStore.login(values.email, values.password);
        void navigate('/dashboard');
      } else {
        if (!inviteToken || authStore.tokenError) {
          notification.error({
            message: 'Invitation Required',
            description:
              authStore.tokenError ??
              'No invitation token. You need an invite link to register.',
          });

          authStore.setMode('login');

          return;
        }

        await authStore.register(
          values.email,
          values.password,
          values.fullName,
          inviteToken
        );

        void navigate('/dashboard');
      }
    } catch (error) {
      notification.error({
        message:
          formMode === 'setup'
            ? 'Setup failed'
            : formMode === 'login'
              ? 'Login failed'
              : 'Registration failed',
        description: toUserError(error),
      });
    }
  };

  const title =
    formMode === 'setup'
      ? 'Setup VerseLab'
      : formMode === 'login'
        ? 'Welcome back'
        : 'Create account';

  const subtitle =
    formMode === 'setup'
      ? 'Create the admin account'
      : formMode === 'login'
        ? 'Sign in to VerseLab'
        : 'Join via invitation';

  if (setupError) {
    return (
      <div style={{ padding: '64px 32px' }}>
        <Result
          status="error"
          title="App setup failed"
          subTitle="Connection error or server is unavailable."
          extra={
            <Button type="primary" onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        >
          <div className="desc">
            <Paragraph>
              <Text strong style={{ fontSize: 16 }}>
                Technical details:
              </Text>
            </Paragraph>

            <Paragraph>
              <CloseCircleOutlined style={{ color: 'red' }} />{' '}
              {setupError || 'Unknown error'}
            </Paragraph>
          </div>
        </Result>
      </div>
    );
  }

  if (authStore.isSetup === null || isValidatingToken) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 64 }}>
        <Spin
          size="large"
          description={isValidatingToken ? 'Validating invitation...' : ''}
        />
      </div>
    );
  }

  const cardHeaderTextEl = (
    <div
      style={{
        padding: '40px 32px',
        textAlign: 'center',
      }}
    >
      <Title level={3} style={{ margin: 0, marginBottom: 4 }}>
        {title}
      </Title>

      <Text type="secondary">{subtitle}</Text>
    </div>
  );

  return (
    <Card
      title={cardHeaderTextEl}
      style={{
        maxWidth: 420,
        width: '100%',
      }}
    >
      <Form
        form={form}
        onFinish={(values: Record<string, string>) => {
          void handleSubmit(values);
        }}
        layout="vertical"
        size="large"
        style={{ padding: '32px' }}
      >
        {formMode !== 'login' && (
          <Form.Item
            name="fullName"
            rules={[{ required: true, message: 'Full name is required' }]}
          >
            <Input prefix={<UserOutlined />} placeholder="Full name" />
          </Form.Item>
        )}

        <Form.Item
          name="email"
          rules={[
            { required: true, message: 'Email is required' },
            { type: 'email', message: 'Enter a valid email' },
          ]}
        >
          <Input
            prefix={<MailOutlined />}
            placeholder="Email"
            disabled={!!invitedEmail}
          />
        </Form.Item>

        <Form.Item
          name="password"
          rules={[
            { required: true, message: 'Password is required' },
            { min: 12, message: 'At least 12 characters' },
            {
              pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
              message: 'Must include uppercase, lowercase, and a digit',
            },
          ]}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="Password" />
        </Form.Item>

        {formMode !== 'login' && (
          <Form.Item
            name="confirmPassword"
            dependencies={['password']}
            rules={[
              { required: true, message: 'Confirm your password' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) {
                    return Promise.resolve();
                  }

                  return Promise.reject(new Error('Passwords do not match'));
                },
              }),
            ]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="Confirm password"
            />
          </Form.Item>
        )}

        <Form.Item style={{ marginBottom: 16 }}>
          <Button type="primary" htmlType="submit" loading={loading} block>
            {formMode === 'setup'
              ? 'Complete Setup'
              : formMode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </Button>
        </Form.Item>

        {formMode !== 'setup' && (
          <div style={{ textAlign: 'center' }}>
            <Text>
              {formMode === 'login'
                ? inviteToken && !authStore.tokenError
                  ? 'Have an invite link? Use it to '
                  : 'Welcome to VerseLab. '
                : 'Already have an account? '}

              {((formMode === 'login' &&
                !!inviteToken &&
                !authStore.tokenError) ||
                formMode === 'invite' ||
                formMode === 'register') && (
                <Link
                  onClick={() => {
                    if (formMode === 'invite' || formMode === 'register') {
                      authStore.setMode('login');
                      form.setFieldsValue({ email: '' });
                    } else {
                      authStore.setMode('register');
                    }
                  }}
                >
                  {formMode === 'login' ? 'register' : 'Sign in'}
                </Link>
              )}
            </Text>
          </div>
        )}

        {(formMode === 'register' || formMode === 'invite') && !inviteToken && (
          <div style={{ marginTop: 16, textAlign: 'center' }}>
            <Text type="secondary" style={{ fontSize: 13 }}>
              Registration requires an invitation link from your admin.
            </Text>
          </div>
        )}
      </Form>
    </Card>
  );
});

export default AuthForm;
