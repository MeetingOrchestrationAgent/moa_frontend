import { isRouteErrorResponse, useRouteError } from 'react-router';
import { isApiError } from '@/shared/api';

export function RouteErrorPage() {
  const error = useRouteError();

  let message = '알 수 없는 오류가 발생했습니다.';
  let requestId: string | undefined;
  if (isRouteErrorResponse(error)) {
    message = `${error.status} ${error.statusText}`;
  } else if (isApiError(error)) {
    message = error.message;
    requestId = error.requestId;
  } else if (error instanceof Error) {
    message = error.message;
  }

  return (
    <section role="alert" style={{ padding: 24 }}>
      <h1>문제가 발생했습니다</h1>
      <p>{message}</p>
      {requestId && <p style={{ color: 'var(--color-text-muted)' }}>요청 ID: {requestId}</p>}
    </section>
  );
}
