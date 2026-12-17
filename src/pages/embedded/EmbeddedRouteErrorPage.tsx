import { isRouteErrorResponse, useRouteError } from 'react-router';
import { paths } from '@/app/paths';
import { Button, PageHeader, Screen, StateView } from '@/shared/ui';

/** 임베디드 화면에서 던진 오류. 다크 레이아웃 안에서 보여 준다. */
export function EmbeddedRouteErrorPage() {
  const error = useRouteError();
  const description = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : undefined;

  return (
    <Screen header={<PageHeader />}>
      <StateView
        kind="error"
        description={description}
        error={isRouteErrorResponse(error) ? undefined : error}
        actions={
          <Button variant="secondary" href={paths.embedded.entry}>
            처음으로
          </Button>
        }
      />
    </Screen>
  );
}
