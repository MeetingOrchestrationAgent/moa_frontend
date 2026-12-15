import { useEffect, useId, useRef } from 'react';
import { Button } from '@/shared/ui';
import styles from './TermsDialog.module.css';

export interface TermsDialogProps {
  /** 열린 문서 제목. null 이면 닫힘 */
  title: string | null;
  onClose: () => void;
}

/**
 * 약관 문서 보기 (E-01a '보기', E-01 바닥 링크). 패널 밖으로 나가지 않게 대화상자로 연다.
 * TODO(A-12): 약관 원문이 정해지면 문서 내용을 넣는다. 지금은 준비 중 안내만 보여 준다.
 */
export function TermsDialog({ title, onClose }: TermsDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const open = title !== null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {open && (
        <div className={styles.body}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <div className={styles.document}>
            <p>약관 문서를 준비하고 있습니다.</p>
            <p className={styles.muted}>정식 문서가 정해지면 이 자리에서 전문을 볼 수 있습니다.</p>
          </div>
          <Button variant="secondary" block onClick={onClose} autoFocus>
            닫기
          </Button>
        </div>
      )}
    </dialog>
  );
}
