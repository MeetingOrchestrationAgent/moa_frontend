import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { AppHeader, Button, Screen, StateView, VideoIcon } from '@/shared/ui';
import { entryDeps } from './entry/entryDeps';
import { entryRedirect, resolveEntry } from './entry/resolveEntry';
import { HeaderUserSlot } from './HeaderUserSlot';

/**
 * /embedded/webex 진입 (B-10). Webex 회의 정보 → 로그인 확인 → 현재 회의 조회 후 알맞은 화면으로 보낸다.
 * 이동하지 않는 결과(Webex 밖, 오류)는 이 화면에 상태로 보여 준다. 멤버가 아니면 참여 요청(E-06)으로 보낸다.
 */
export function WebexEntryPage() {
  const navigate = useNavigate();
  const entry = useQuery({
    queryKey: ['embedded', 'entry'],
    queryFn: ({ signal }) => resolveEntry(entryDeps, signal),
    // 로그인하고 돌아올 때마다 다시 확인한다
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const result = entry.data;
  const target = result ? entryRedirect(result) : null;

  useEffect(() => {
    if (!result || !target) return;
    navigate(target, {
      replace: true,
      state: result.kind === 'login' ? { loginReason: result.reason } : undefined,
    });
  }, [navigate, result, target]);

  let body;
  if (!result || target || entry.isFetching) {
    body = <StateView kind="loading" description="Webex 회의에 연결하는 중입니다" />;
  } else if (result.kind === 'outside-webex') {
    body = (
      <StateView
        kind="info"
        icon={<VideoIcon size={20} />}
        title="Webex 회의 안에서 열어 주세요"
        description="MOA 는 Webex 회의의 앱 패널에서 사용할 수 있습니다. 회의에 참여한 뒤 앱을 다시 열어 주세요."
        actions={
          <Button variant="secondary" onClick={() => void entry.refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  } else {
    body = (
      <StateView
        kind="error"
        title="MOA 에 연결하지 못했습니다"
        error={result.kind === 'error' ? result.error : undefined}
        actions={
          <Button variant="secondary" onClick={() => void entry.refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  }

  return <Screen header={<AppHeader end={<HeaderUserSlot />} />}>{body}</Screen>;
}
