import React, { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { observer } from 'mobx-react-lite';
import { ConfigProvider, theme as antTheme, App as AntApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { themeStore } from './store/themeStore';
import router from './routes';
import ErrorBoundary from './components/ErrorBoundary';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

const App: React.FC = observer(function App() {
  const isDarkTheme = themeStore.mode === 'dark';

  useEffect(() => {
    // https://github.com/ant-design/ant-design/discussions/40290
    document.body.style.backgroundColor = isDarkTheme ? '#1a1a1a' : '#edeae5';
  }, [isDarkTheme]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        theme={{
          algorithm: isDarkTheme
            ? antTheme.darkAlgorithm
            : antTheme.defaultAlgorithm,
        }}
      >
        <AntApp notification={{ placement: 'topRight' }}>
          <ErrorBoundary>
            <RouterProvider router={router} />
          </ErrorBoundary>
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
});

export default App;
