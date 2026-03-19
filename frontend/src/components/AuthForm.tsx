import React, { useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { useNavigate, useSearchParams } from 'react-router';
import { authStore } from '../store/authStore';
import { Form, Input, Button, Typography, Alert, Spin } from 'antd';
import { UserOutlined, LockOutlined, MailOutlined } from '@ant-design/icons';
import { tokens } from '../styles/design-tokens';
import type { AuthFormMode } from '../types/domain';

const AuthForm: React.FC = observer(() => {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('token');

  const [mode, setMode] = useState<'login' | 'register'>(
    inviteToken ? 'register' : 'login'
  );
  const [invitedEmail, setInvitedEmail] = useState<string | null>(null);
  const [isValidatingToken, setIsValidatingToken] = useState(false);

  const formMode: AuthFormMode =
    authStore.isSetup === false
      ? 'setup'
      : inviteToken && mode === 'register'
        ? 'invite'
        : mode === 'login'
          ? 'login'
          : 'register';

  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const loading = authStore.isLoading;
  const [form] = Form.useForm();

  useEffect(() => {
    void authStore.checkSetupStatus();
  }, []);

  useEffect(() => {
    const verifyToken = async () => {
      if (inviteToken && mode === 'register' && !invitedEmail) {
        setIsValidatingToken(true);
        const result = await authStore.verifyInvitation(inviteToken);
        if (typeof result === 'string') {
          setError(`Invalid or expired invitation: ${result}`);
          setMode('login');
        } else {
          setInvitedEmail(result.email);
          form.setFieldsValue({ email: result.email });
        }
        setIsValidatingToken(false);
      }
    };
    void verifyToken();
  }, [inviteToken, mode, invitedEmail, form]);

  const handleSubmit = async (values: Record<string, string>) => {
    setError(null);

    if (formMode === 'setup') {
      const err = await authStore.setup(
        values.email,
        values.password,
        values.fullName
      );
      if (err) setError(err);
      else void navigate('/dashboard');
    } else if (formMode === 'login') {
      const err = await authStore.login(values.email, values.password);
      if (err) setError(err);
      else void navigate('/dashboard');
    } else {
      if (!inviteToken) {
        setError('No invitation token. You need an invite link to register.');
        return;
      }
      const err = await authStore.register(
        values.email,
        values.password,
        values.fullName,
        inviteToken
      );
      if (err) setError(err);
      else void navigate('/dashboard');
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

  if (authStore.isSetup === null || isValidatingToken) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 64 }}>
        <Spin
          size="large"
          tip={isValidatingToken ? 'Validating invitation...' : ''}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        maxWidth: 420,
        width: '100%',
        margin: '0 auto',
        borderRadius: tokens.radius.xl,
        overflow: 'hidden',
        boxShadow: tokens.shadows.elevated,
        background: 'var(--ant-color-bg-container)',
      }}
    >
      <div
        style={{
          background: tokens.gradients.card,
          padding: '40px 32px',
          textAlign: 'center',
        }}
      >
        <Typography.Title
          level={3}
          style={{ color: 'white', margin: 0, marginBottom: 4 }}
        >
          {title}
        </Typography.Title>
        <Typography.Text style={{ color: 'rgba(255,255,255,0.8)' }}>
          {subtitle}
        </Typography.Text>
      </div>

      <div style={{ padding: '32px' }}>
        {error && (
          <Alert
            message={error}
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
          />
        )}

        <Form
          form={form}
          onFinish={(values: Record<string, string>) => {
            void handleSubmit(values);
          }}
          layout="vertical"
          size="large"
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
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              style={{
                height: 44,
                background: tokens.gradients.primary,
                border: 'none',
              }}
            >
              {formMode === 'setup'
                ? 'Complete Setup'
                : formMode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </Button>
          </Form.Item>

          {formMode !== 'setup' && (
            <div style={{ textAlign: 'center' }}>
              <Typography.Text>
                {formMode === 'login'
                  ? 'Have an invite link? Use it to '
                  : 'Already have an account? '}
                <Typography.Link
                  onClick={() => {
                    if (formMode === 'invite') {
                      setMode('login');
                      // Clear token-related state when switching away from invite
                      setInvitedEmail(null);
                      form.setFieldsValue({ email: '' });
                    } else {
                      setMode(formMode === 'login' ? 'register' : 'login');
                    }
                    setError(null);
                  }}
                >
                  {formMode === 'login' ? 'register' : 'Sign in'}
                </Typography.Link>
              </Typography.Text>
            </div>
          )}

          {formMode === 'register' && !inviteToken && (
            <Alert
              message="Registration requires an invitation link from your admin."
              type="info"
              showIcon
              style={{ marginTop: 16 }}
            />
          )}
        </Form>
      </div>
    </div>
  );
});

export default AuthForm;
