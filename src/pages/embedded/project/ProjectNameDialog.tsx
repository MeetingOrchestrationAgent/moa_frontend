import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/shared/ui';
import dialogStyles from '@/shared/ui/ConfirmDialog.module.css';
import styles from './Project.module.css';
import { errorText, PROJECT_NAME_MAX, projectNameError } from './projectRules';

export interface ProjectNameDialogProps {
  open: boolean;
  pending: boolean;
  error: unknown;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

/** 새 프로젝트 (P01). 디자인에 없어 E-02e 대화상자 모양에 이름 입력을 넣었다 */
export function ProjectNameDialog({
  open,
  pending,
  error,
  onSubmit,
  onCancel,
}: ProjectNameDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const inputId = useId();
  const hintId = useId();
  const [name, setName] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setName('');
      setTouched(false);
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);

  const invalid = projectNameError(name);
  const shownError = touched && invalid ? invalid : error ? errorText(error) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!invalid && !pending) onSubmit(name.trim());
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
              새 프로젝트
            </h2>
            <div className={styles.field}>
              <label htmlFor={inputId} className={styles.label}>
                프로젝트 이름
              </label>
              <input
                id={inputId}
                className={styles.input}
                value={name}
                maxLength={PROJECT_NAME_MAX + 10}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setTouched(true)}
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
                  만든 사람이 소유자가 됩니다. (최대 {PROJECT_NAME_MAX}자)
                </span>
              )}
            </div>
          </div>
          <div className={dialogStyles.actions}>
            <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
              취소
            </Button>
            <Button type="submit" disabled={pending} aria-busy={pending}>
              만들기
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
