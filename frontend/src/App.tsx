import React, { useEffect, useState } from 'react';
import { RouterProvider } from 'react-router';
import router from './routes';
import { observer } from 'mobx-react-lite';
import { ConfigProvider, theme as antTheme, App as AntApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { themeStore } from './store/themeStore';
import { tokens } from './styles/design-tokens';
import ErrorBoundary from './components/ErrorBoundary';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

const App: React.FC = observer(function App() {
  const [systemDark, setSystemDark] = useState(
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isDark =
    themeStore.mode === 'dark' || (themeStore.mode === 'auto' && systemDark);

  useEffect(() => {
    document.body.style.backgroundColor = isDark
      ? tokens.colors.darkBg
      : tokens.colors.lightBg;
  }, [isDark]);

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        theme={{
          algorithm: isDark
            ? antTheme.darkAlgorithm
            : antTheme.defaultAlgorithm,
          token: {
            colorPrimary: isDark
              ? tokens.colors.primaryDark
              : tokens.colors.primary,
            borderRadius: tokens.radius.md,
            fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
            colorBgContainer: isDark
              ? tokens.colors.darkSurface
              : tokens.colors.lightSurface,
            colorBgLayout: isDark
              ? tokens.colors.darkBg
              : tokens.colors.lightBg,
            colorBorder: isDark
              ? tokens.colors.darkBorder
              : tokens.colors.lightBorder,
            colorBorderSecondary: isDark
              ? tokens.colors.darkBorder
              : tokens.colors.lightBorder,
          },
          components: {
            Layout: {
              siderBg: isDark
                ? tokens.colors.darkSurface
                : tokens.colors.lightSurface,
              headerBg: isDark
                ? tokens.colors.darkSurface
                : tokens.colors.lightSurface,
            },
            Menu: {
              itemBorderRadius: tokens.radius.sm,
            },
          },
        }}
      >
        <AntApp>
          <ErrorBoundary>
            <RouterProvider router={router} />
          </ErrorBoundary>
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
});

export default App;
