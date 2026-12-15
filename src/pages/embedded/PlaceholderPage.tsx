import { useMatches } from 'react-router';
import { paths } from '@/app/paths';
import { AppHeader, PageHeader, Screen, StateView } from '@/shared/ui';
import { isPlaceholderHandle } from './placeholder';

/** 라우트 뼈대: 아직 구현하지 않은 화면. 어떤 WBS 에서 만드는지 보여 준다. */
export function PlaceholderPage() {
  const handle = useMatches()
    .map((m) => m.handle)
    .reverse()
    .find(isPlaceholderHandle);
  const title = handle ? `${handle.code} ${handle.title}` : '준비 중인 화면';

  return (
    <Screen
      header={
        handle?.header === 'app' ? (
          <AppHeader />
        ) : (
          <PageHeader back={{ to: paths.embedded.entry, label: '처음으로' }} />
        )
      }
    >
      <StateView
        kind="empty"
        title={title}
        description={handle ? `WBS ${handle.task} 에서 구현합니다.` : undefined}
      />
    </Screen>
  );
}
