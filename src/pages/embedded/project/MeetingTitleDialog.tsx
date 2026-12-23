import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/shared/ui';
import dialogStyles from '@/shared/ui/ConfirmDialog.module.css';
import styles from './Project.module.css';
import { errorText, MEETING_TITLE_MAX, meetingTitleError } from './projectRules';

export interface MeetingTitleDialogProps {
  open: boolean;
  /** 열 때 채워 둘 이름 */
  initialTitle: string;
  pending: boolean;
  error: unknown;
  onSubmit: (title: string) => void;
  onCancel: () => void;
}

/** 현재 Webex 회의 연결 (A01) 전에 회의 이름을 정한다. 디자인에 없어 새 프로젝트 대화상자 모양을 따랐다 */
export function MeetingTitleDialog({
  open,
  initialTitle,
  pending,
  error,
  onSubmit,
  onCancel,
}: MeetingTitleDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const inputId = useId();
  const hintId = useId();
  const [title, setTitle] = useState(initialTitle);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setTitle(initialTitle);
      setTouched(false);
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open, initialTitle]);

  const invalid = meetingTitleError(title);
  const shownError = touched && invalid ? invalid : error ? errorText(error) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!invalid && !pending) onSubmit(title.trim());
  };

  return (
    <dialog
      ref={ref}
      className={dialogStyles.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onCancel();
      }}
    >
      {open && (
        <form className={dialogStyles.body} onSubmit={submit} noValidate>
          <div className={dialogStyles.text}>
            <h2 id={titleId} className={dialogStyles.title}>
              현재 Webex 회의 연결
            </h2>
            <div className={styles.field}>
              <label htmlFor={inputId} className={styles.label}>
                회의 이름
              </label>
              <input
                id={inputId}
                className={styles.input}
                value={title}
                maxLength={MEETING_TITLE_MAX + 10}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setTouched(true)}
                onFocus={(e) => e.currentTarget.select()}
                aria-invalid={!!shownError}
                aria-describedby={hintId}
                autoFocus
                autoComplete="off"
              />
              {shownError ? (
                <span id={hintId} className={styles.fieldError} role="alert">
                  {shownError}
                </span>
              ) : (
                <span id={hintId} className={styles.fieldHint}>
                  프로젝트 회의 목록에 이 이름으로 보입니다. (최대 {MEETING_TITLE_MAX}자)
                </span>
              )}
            </div>
          </div>
          <div className={dialogStyles.actions}>
            <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
              취소
            </Button>
            <Button type="submit" disabled={pending} aria-busy={pending}>
              연결
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
