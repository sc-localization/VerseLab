import React from 'react';
import AuthForm from '../components/AuthForm';
import { observer } from 'mobx-react-lite';
import { Flex, Layout } from 'antd';
import AppHeader from '../components/layout/AppHeader';

const Auth: React.FC = observer(() => {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <AppHeader mode="minimal" />

      <Layout.Content>
        <Flex
          vertical
          align="center"
          justify="center"
          style={{ minHeight: 'calc(100vh - 56px)' }}
        >
          <AuthForm />
        </Flex>
      </Layout.Content>
    </Layout>
  );
});

export default Auth;
