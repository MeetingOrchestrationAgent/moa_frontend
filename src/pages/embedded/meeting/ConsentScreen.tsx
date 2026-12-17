import { useState } from 'react';
import { paths } from '@/app/paths';
import { isApiError } from '@/shared/api';
import type { MeetingDetail } from '@/shared/model';
import { BottomBar, Button, Checkbox, Hint, MoaMark, PageHeader, Screen } from '@/shared/ui';
import styles from './ConsentScreen.module.css';
import { useConsentMutation } from './meetingQueries';
import { formatDateTime } from './meetingStatus';
import { HeaderUserSlot } from '../HeaderUserSlot';

export interface ConsentScreenProps {
  meeting: MeetingDetail;
  projectName: string | null;
  /** 거절·철회 후 다시 동의하러 들어온 경우 닫기 */
  onClose?: () => void;
}

/**
 * 음성 수집 동의 (B-11, A05). 디자인이 없어 E-01a 약관 동의 모양에 맞췄다.
 * 동의 전(PENDING)이면 회의 화면 대신 이 화면을 먼저 보여 준다.
 */
export function ConsentScreen({ meeting, projectName, onClose }: ConsentScreenProps) {
  const [checked, setChecked] = useState(false);
  const consent = useConsentMutation(meeting.meetingId);

  function decide(decision: 'ACCEPTED' | 'DECLINED') {
    consent.mutate(decision, { onSuccess: () => onClose?.() });
  }

  const errorText = consent.error
    ? isApiError(consent.error)
      ? consent.error.message
      : '요청을 처리하지 못했습니다. 다시 시도해 주세요.'
    : null;
  const again = meeting.myConsent === 'DECLINED' || meeting.myConsent === 'REVOKED';

  return (
    <Screen
      header={
        <PageHeader
          end={<HeaderUserSlot />}
          back={
            onClose
              ? { onClick: onClose, label: '회의로 돌아가기' }
              : { to: paths.embedded.project(meeting.projectId), label: projectName ?? '프로젝트' }
          }
        />
      }
      bodyClassName={styles.body}
      footer={
        <BottomBar>
          <Button
            variant="primary"
            size="xl"
            block
            disabled={!checked || consent.isPending}
            aria-busy={consent.isPending && consent.variables === 'ACCEPTED'}
            onClick={() => decide('ACCEPTED')}
          >
            동의하고 참여하기
          </Button>
          {!again && (
            <Button
              variant="ghost"
              size="lg"
              block
              disabled={consent.isPending}
              onClick={() => decide('DECLINED')}
            >
              동의하지 않음
            </Button>
          )}
          {errorText ? (
            <p className={styles.error} role="alert">
              {errorText}
            </p>
          ) : (
            <Hint center>참석자 모두 동의해야 음성 수집이 시작됩니다.</Hint>
          )}
        </BottomBar>
      }
    >
      <div className={styles.intro}>
        <span className={styles.eyebrow}>회의 참여 · 음성 수집 동의</span>
        <h1 className={styles.title}>이 회의의 음성 수집에 동의해 주세요</h1>
      </div>

      <div className={styles.meeting}>
        <MoaMark variant="md" />
        <span className={styles.meetingText}>
          <span className={styles.meetingTitle}>{meeting.title}</span>
          <span className={styles.meta}>
            {projectName ?? '프로젝트'}
            {meeting.startedAt && ` · ${formatDateTime(meeting.startedAt)} 시작`}
          </span>
        </span>
      </div>

      <dl className={styles.list}>
        <div className={styles.row}>
          <dt>수집 내용</dt>
          <dd>회의 중 발언을 MOA 가 텍스트로 변환해 이 프로젝트에 저장합니다.</dd>
        </div>
        <div className={styles.row}>
          <dt>볼 수 있는 사람</dt>
          <dd>프로젝트 멤버만 전사 기록과 요약을 볼 수 있습니다.</dd>
        </div>
        <div className={styles.row}>
          <dt>보관 기간</dt>
          <dd>전사 원문은 회의가 끝나고 30일 뒤 삭제됩니다.</dd>
        </div>
        <div className={styles.row}>
          <dt>철회</dt>
          <dd>회의 중 언제든 오른쪽 위 더 보기 메뉴에서 동의를 철회할 수 있습니다.</dd>
        </div>
      </dl>

      <div className={styles.agree}>
        <Checkbox checked={checked} onChange={(e) => setChecked(e.target.checked)}>
          <span className={styles.agreeTitle}>위 내용을 확인했습니다</span>
          <span className={styles.agreeSub}>[필수] 회의 음성 수집 및 전사 동의</span>
        </Checkbox>
      </div>
    </Screen>
  );
}
