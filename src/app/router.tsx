import { createBrowserRouter, type RouteObject } from 'react-router';
import { EmbeddedAppLayout, EmbeddedHydrateFallback } from '@/layouts/EmbeddedAppLayout';
import { EmbeddedLayout } from '@/layouts/EmbeddedLayout';
import { WebLayout } from '@/layouts/WebLayout';
import { EmbeddedRouteErrorPage } from '@/pages/embedded/EmbeddedRouteErrorPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RouteErrorPage } from '@/pages/RouteErrorPage';
import { paths } from './paths';

/** 임베디드 앱 화면 (design/embedded E-01 ~ E-07) */
const embeddedScreens: RouteObject[] = [
  {
    index: true,
    lazy: () =>
      import('@/pages/embedded/WebexEntryPage').then((m) => ({ Component: m.WebexEntryPage })),
  },
  {
    path: 'login',
    lazy: () => import('@/pages/embedded/LoginPage').then((m) => ({ Component: m.LoginPage })),
  },
  {
    path: 'signup/consent',
    lazy: () =>
      import('@/pages/embedded/signup/SignupConsentPage').then((m) => ({
        Component: m.SignupConsentPage,
      })),
  },
  {
    path: 'signup/done',
    lazy: () =>
      import('@/pages/embedded/signup/SignupDonePage').then((m) => ({
        Component: m.SignupDonePage,
      })),
  },
  // 프로젝트 목록·상세·멤버·설정 (B-15)
  {
    path: 'projects',
    lazy: () =>
      import('@/pages/embedded/project/ProjectsPage').then((m) => ({ Component: m.ProjectsPage })),
  },
  {
    path: 'projects/:projectId',
    lazy: () =>
      import('@/pages/embedded/project/ProjectDetailPage').then((m) => ({
        Component: m.ProjectDetailPage,
      })),
  },
  {
    path: 'projects/:projectId/members',
    lazy: () =>
      import('@/pages/embedded/project/MembersPage').then((m) => ({ Component: m.MembersPage })),
  },
  {
    path: 'projects/:projectId/settings',
    lazy: () =>
      import('@/pages/embedded/project/ProjectSettingsPage').then((m) => ({
        Component: m.ProjectSettingsPage,
      })),
  },
  {
    path: 'join',
    lazy: () =>
      import('@/pages/embedded/join/JoinRequestPage').then((m) => ({
        Component: m.JoinRequestPage,
      })),
  },
  // 회의 화면 공통 틀: 동의 확인 · 회의 머리 · 수집 안내 (B-11). AI 채팅·전사(B-12), 요약·종료 후 채팅(B-14)
  {
    path: 'meetings/:meetingId',
    lazy: () =>
      import('@/pages/embedded/meeting/MeetingLayout').then((m) => ({
        Component: m.MeetingLayout,
      })),
    children: [
      {
        path: 'chat',
        lazy: () =>
          import('@/pages/embedded/meeting/chat/ChatTab').then((m) => ({ Component: m.ChatTab })),
      },
      {
        path: 'transcript',
        lazy: () =>
          import('@/pages/embedded/meeting/transcript/TranscriptTab').then((m) => ({
            Component: m.TranscriptTab,
          })),
      },
      {
        path: 'summary',
        lazy: () =>
          import('@/pages/embedded/meeting/summary/SummaryTab').then((m) => ({
            Component: m.SummaryTab,
          })),
      },
    ],
  },
  {
    path: 'notifications',
    lazy: () =>
      import('@/pages/embedded/notifications/NotificationsPage').then((m) => ({
        Component: m.NotificationsPage,
      })),
  },
  // 공통 컴포넌트 견본 (디자인과 나란히 비교용). 프로덕션 빌드에는 포함하지 않는다.
  ...(import.meta.env.DEV
    ? [
        {
          path: 'dev/ui',
          lazy: () =>
            import('@/pages/embedded/dev/DevUiPage').then((m) => ({ Component: m.DevUiPage })),
        },
      ]
    : []),
  {
    path: '*',
    lazy: () =>
      import('@/pages/embedded/EmbeddedNotFoundPage').then((m) => ({
        Component: m.EmbeddedNotFoundPage,
      })),
  },
];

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
  // 로그인 콜백 복귀 (#status=LOGIN|SIGNUP&ticket=...). 웹·임베디드 공용
  {
    path: paths.authComplete,
    hydrateFallbackElement: <EmbeddedHydrateFallback />,
    errorElement: <RouteErrorPage />,
    lazy: () =>
      import('@/pages/auth/AuthCompletePage').then((m) => ({ Component: m.AuthCompletePage })),
  },
  // 회의 초대 링크. 브라우저와 Webex 패널(함께 열기) 양쪽에서 열린다
  {
    path: '/join/:code',
    element: <EmbeddedAppLayout />,
    hydrateFallbackElement: <EmbeddedHydrateFallback />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        errorElement: <EmbeddedRouteErrorPage />,
        children: [
          {
            index: true,
            lazy: () =>
              import('@/pages/embedded/invite/InvitePage').then((m) => ({
                Component: m.InvitePage,
              })),
          },
        ],
      },
    ],
  },
  {
    path: paths.embeddedWebex,
    element: <EmbeddedAppLayout />,
    hydrateFallbackElement: <EmbeddedHydrateFallback />,
    errorElement: <RouteErrorPage />,
    // 화면 오류는 다크 레이아웃 안에서 보여 준다
    children: [{ errorElement: <EmbeddedRouteErrorPage />, children: embeddedScreens }],
  },
  // PoC 진단 화면 (X-01, X-02). 기존 레이아웃 그대로. 프로덕션 빌드에는 포함하지 않는다.
  ...(import.meta.env.DEV
    ? [
        {
          path: paths.embeddedWebexDebug,
          element: <EmbeddedLayout />,
          errorElement: <RouteErrorPage />,
          children: [
            {
              index: true,
              lazy: () =>
                import('@/pages/embedded/WebexDebugPage').then((m) => ({
                  Component: m.WebexDebugPage,
                })),
            },
          ],
        },
      ]
    : []),
  { path: '*', element: <NotFoundPage /> },
]);
