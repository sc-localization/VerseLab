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
  const { defaultAlgorithm, darkAlgorithm, getDesignToken } = antTheme;

  const algorithm = isDarkTheme ? darkAlgorithm : defaultAlgorithm;

  // Define theme tokens for grayscale look with centralized accents
  const themeConfig = {
    algorithm,
    token: {
      // Base colors (Grayscale)
      colorPrimary: isDarkTheme ? '#3a3a3a' : '#3a3a3a',
      colorLink: isDarkTheme ? '#3a3a3a' : '#3a3a3a',

      // Accent colors (Centralized here)
      // These will affect all components using color="blue", color="magenta", etc.
      blue: '#1677ff',
      magenta: '#eb2f96',
      green: '#52c41a',
      red: '#ff4d4f',
      orange: '#faad14',

      // Semantic colors
      colorInfo: '#1677ff',
      colorSuccess: '#52c41a',
      colorWarning: '#faad14',
      colorError: '#ff4d4f',

      borderRadius: 4,
      motion: false,
    },
    components: {
      Layout: {
        headerBg: isDarkTheme ? '#141414' : '#ffffff',
      },
      // You can also fine-tune specific components here
      Tag: {
        borderRadiusSM: 2,
      },
    },
  };

  const dt = getDesignToken(themeConfig);

  useEffect(() => {
    document.body.style.backgroundColor = dt.colorBgLayout;
  }, [dt.colorBgLayout]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={themeConfig}>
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
