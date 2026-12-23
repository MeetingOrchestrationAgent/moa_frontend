import { useEffect, useId, useRef, useState } from 'react';
import type { MeetingInvite } from '@/shared/api/endpoints';
import { Button } from '@/shared/ui';
import dialogStyles from '@/shared/ui/ConfirmDialog.module.css';
import projectStyles from '../project/Project.module.css';
import { copyText, formatInviteExpiry, inviteErrorText } from './inviteRules';

export interface InviteLinkDialogProps {
  open: boolean;
  invite: MeetingInvite | undefined;
  pending: boolean;
  error: unknown;
  /** 새 링크를 다시 만든다 (실패했을 때 다시 시도도 같다) */
  onRenew: () => void;
  onClose: () => void;
}

type CopyState = 'idle' | 'copied' | 'failed';

/** 어느 링크를 복사했는지 함께 기억해, 새 링크를 받으면 안내가 저절로 처음으로 돌아간다 */
interface CopyResult {
  url: string;
  state: Exclude<CopyState, 'idle'>;
}

/**
 * 회의 초대 링크 대화상자. 디자인 파일에 없어 새 프로젝트·회의 이름 대화상자 모양을 따랐다.
 * 링크는 Webex 회의 채팅에 붙여 넣어 공유한다.
 */
export function InviteLinkDialog({
  open,
  invite,
  pending,
  error,
  onRenew,
  onClose,
}: InviteLinkDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descId = useId();
  const inputId = useId();
  const hintId = useId();
  const [copied, setCopied] = useState<CopyResult | null>(null);
  const copy: CopyState = invite && copied?.url === invite.inviteUrl ? copied.state : 'idle';

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const onCopy = async () => {
    if (!invite) return;
    const ok = await copyText(invite.inviteUrl, inputRef.current);
    setCopied({ url: invite.inviteUrl, state: ok ? 'copied' : 'failed' });
  };

  const hint =
    copy === 'copied' ? (
      <span id={hintId} className={projectStyles.fieldOk} role="status">
        복사했습니다. Webex 회의 채팅에 붙여 넣어 공유하세요.
      </span>
    ) : copy === 'failed' ? (
      <span id={hintId} className={projectStyles.fieldError} role="alert">
        복사하지 못했습니다. 링크를 선택해 직접 복사해 주세요.
      </span>
    ) : invite ? (
      <span id={hintId} className={projectStyles.fieldHint}>
        {formatInviteExpiry(invite.expiresAt)}까지 사용할 수 있습니다.
      </span>
    ) : null;

  return (
    <dialog
      ref={ref}
      className={dialogStyles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {open && (
        <div className={dialogStyles.body}>
          <div className={dialogStyles.text}>
            <h2 id={titleId} className={dialogStyles.title}>
              회의 초대 링크
            </h2>
            <p id={descId} className={dialogStyles.description}>
              링크를 받은 사람은 MOA 에서 이 회의에 참여할 수 있습니다. 프로젝트 멤버가 아니면
              참여를 요청하고, 승인된 뒤 함께합니다.
            </p>
            {pending ? (
              <p className={projectStyles.fieldHint} role="status">
                링크를 만드는 중입니다…
              </p>
            ) : error && !invite ? (
              <p className={dialogStyles.error} role="alert">
                {inviteErrorText(error)}
              </p>
            ) : invite ? (
              <div className={projectStyles.field}>
                <label htmlFor={inputId} className={projectStyles.label}>
                  초대 링크
                </label>
                <div className={projectStyles.inputRow}>
                  <input
                    ref={inputRef}
                    id={inputId}
                    className={projectStyles.input}
                    value={invite.inviteUrl}
                    readOnly
                    onFocus={(e) => e.currentTarget.select()}
                    aria-describedby={hintId}
                  />
                  <Button type="button" size="lg" onClick={() => void onCopy()}>
                    복사
                  </Button>
                </div>
                {hint}
              </div>
            ) : null}
          </div>
          <div className={dialogStyles.actions}>
            <Button type="button" variant="secondary" onClick={onClose}>
              닫기
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onRenew}
              disabled={pending}
              aria-busy={pending}
            >
              {error && !invite ? '다시 시도' : '새 링크 만들기'}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
