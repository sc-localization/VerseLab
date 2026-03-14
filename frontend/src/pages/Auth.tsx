import React from 'react';
import AuthForm from '../components/AuthForm';
import { observer } from 'mobx-react-lite';
import { themeStore } from '../store/themeStore';
import { tokens } from '../styles/design-tokens';

const Auth: React.FC = observer(() => {
  const isDark = themeStore.resolvedMode === 'dark';

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        background: isDark
          ? tokens.gradients.dark
          : tokens.gradients.primarySubtle,
        padding: 24,
      }}
    >
      <AuthForm />
    </div>
  );
});

export default Auth;
