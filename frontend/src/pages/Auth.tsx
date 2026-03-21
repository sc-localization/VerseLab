import React from 'react';
import AuthForm from '../components/AuthForm';
import { observer } from 'mobx-react-lite';

const Auth: React.FC = observer(() => {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
      }}
    >
      <AuthForm />
    </main>
  );
});

export default Auth;
