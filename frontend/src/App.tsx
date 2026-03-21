import React, { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { observer } from 'mobx-react-lite';
import { ConfigProvider, theme as antTheme, App as AntApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { themeStore } from './store/themeStore';
import router from './routes';
import ErrorBoundary from './components/ErrorBoundary';
import './styles/index.scss';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

const App: React.FC = observer(function App() {
  const isDarkTheme = themeStore.mode === 'dark';
  const algorithm = isDarkTheme
    ? antTheme.darkAlgorithm
    : antTheme.defaultAlgorithm;
  const dt = antTheme.getDesignToken({ algorithm });

  useEffect(() => {
    document.body.style.backgroundColor = dt.colorBgLayout;
  }, [dt.colorBgLayout]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        theme={{
          algorithm,
          components: {
            Layout: {
              headerBg: dt.colorBgContainer,
              bodyBg: dt.colorBgLayout,
            },
          },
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
