import React from 'react';
import AuthForm from '../components/AuthForm';
import { observer } from 'mobx-react-lite';
import { Flex } from 'antd';

const Auth: React.FC = observer(() => {
  return (
    <Flex
      vertical
      align="center"
      justify="center"
      style={{ minHeight: '100vh' }}
    >
      <AuthForm />
    </Flex>
  );
});

export default Auth;
