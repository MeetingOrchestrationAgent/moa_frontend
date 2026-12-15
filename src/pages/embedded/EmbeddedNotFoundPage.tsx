import { paths } from '@/app/paths';
import { AppHeader, Button, Screen, StateView } from '@/shared/ui';

export function EmbeddedNotFoundPage() {
  return (
    <Screen header={<AppHeader />}>
      <StateView
        kind="empty"
        title="화면을 찾을 수 없습니다"
        description="주소가 바뀌었거나 없는 화면입니다."
        actions={
          <Button variant="secondary" to={paths.embedded.entry}>
            처음으로
          </Button>
        }
      />
    </Screen>
  );
}
