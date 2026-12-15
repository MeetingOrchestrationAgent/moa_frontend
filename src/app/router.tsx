import { createBrowserRouter } from 'react-router';
import { EmbeddedLayout } from '@/layouts/EmbeddedLayout';
import { WebLayout } from '@/layouts/WebLayout';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RouteErrorPage } from '@/pages/RouteErrorPage';
import { paths } from './paths';

/**
 * 웹과 Webex 임베디드 앱이 한 빌드를 공유한다.
 * 페이지는 lazy 로 나눠, 임베디드 진입 시 웹 페이지 코드를 받지 않게 한다.
 */
export const router = createBrowserRouter([
  {
    element: <WebLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: paths.home,
        lazy: () => import('@/pages/web/HomePage').then((m) => ({ Component: m.HomePage })),
      },
    ],
  },
  {
    path: paths.embeddedWebex,
    element: <EmbeddedLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        lazy: () =>
          import('@/pages/embedded/WebexEntryPage').then((m) => ({ Component: m.WebexEntryPage })),
      },
      // PoC 진단 화면 (X-01, X-02). 프로덕션 빌드에는 포함하지 않는다.
      ...(import.meta.env.DEV
        ? [
            {
              path: 'debug',
              lazy: () =>
                import('@/pages/embedded/WebexDebugPage').then((m) => ({
                  Component: m.WebexDebugPage,
                })),
            },
          ]
        : []),
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
