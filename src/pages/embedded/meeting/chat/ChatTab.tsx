import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { isApiError } from '@/shared/api';
import type { MeetingDetail } from '@/shared/model';
import { ArrowUpIcon, Button, MicIcon, StateView, StopIcon } from '@/shared/ui';
import {
  useAskMutation,
  useCancelMutation,
  useInteractions,
  useParticipants,
} from '../live/liveQueries';
import { isMeetingLive, useMeetingOutlet } from '../meetingContext';
import { MeetingTabPlaceholder } from '../MeetingTabPlaceholder';
import { TabPane } from '../TabPane';
import { useStickToBottom } from '../useStickToBottom';
import {
  activeInteractionId,
  canCancel,
  chatBlockReason,
  newIdempotencyKey,
  voiceBlockReason,
} from './chatRules';
import { ChatMessage } from './ChatMessage';
import styles from './ChatTab.module.css';

/** E-03 회의 중 AI 채팅 (B-12) */
export function ChatTab() {
  const { meeting } = useMeetingOutlet();
  if (!isMeetingLive(meeting)) {
    // 종료된 회의의 AI 채팅(E-05a)은 B-14 에서 만든다
    return <MeetingTabPlaceholder code="E-05a" title="종료된 회의 AI 채팅" task="B-14" />;
  }
  return <LiveChat meeting={meeting} />;
}

function LiveChat({ meeting }: { meeting: MeetingDetail }) {
  const interactions = useInteractions(meeting.meetingId);
  const participants = useParticipants(meeting.meetingId);
  const list = interactions.data ?? [];
  const last = list.at(-1);
  const { ref, atBottom, scrollToBottom } = useStickToBottom<HTMLDivElement>(
    `${list.length}:${last?.interactionId}:${last?.status}`,
  );

  let content;
  if (interactions.isPending) {
    content = <StateView kind="loading" description="질문과 답변을 불러오는 중입니다" />;
  } else if (interactions.isError) {
    content = (
      <StateView
        kind="error"
        title="질문과 답변을 불러오지 못했습니다"
        error={interactions.error}
        actions={
          <Button variant="secondary" size="md" onClick={() => void interactions.refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (list.length === 0) {
    content = (
      <StateView
        kind="empty"
        title="아직 질문이 없습니다"
        description="회의 내용에 대해 질문하거나, AI 호출을 누르고 말로 물어보세요."
      />
    );
  } else {
    content = list.map((i) => (
      <ChatMessage
        key={i.interactionId}
        meetingId={meeting.meetingId}
        interaction={i}
        participants={participants.data}
        myParticipantId={meeting.myParticipantId}
      />
    ));
  }

  return (
    <TabPane
      scrollRef={ref}
      label="AI 채팅"
      bottomAligned
      listClassName={styles.list}
      showJump={!atBottom && list.length > 0}
      onJump={scrollToBottom}
      jumpLabel="최신 답변 보기"
      footer={<ChatFooter meeting={meeting} />}
    >
      {content}
    </TabPane>
  );
}

function errorMessage(e: unknown) {
  if (isApiError(e)) {
    if (e.code === 'INTERACTION_IN_PROGRESS')
      return '다른 질문에 답하는 중입니다. 잠시 뒤 다시 보내 주세요.';
    return e.message;
  }
  return '요청을 처리하지 못했습니다.';
}

/** AI 호출 · 답변 중단 · 질문 입력 (E-03 하단) */
function ChatFooter({ meeting }: { meeting: MeetingDetail }) {
  const interactions = useInteractions(meeting.meetingId);
  const ask = useAskMutation(meeting);
  const cancel = useCancelMutation(meeting.meetingId);
  const [text, setText] = useState('');
  /** 같은 질문을 다시 보낼 때 같은 Idempotency-Key 를 쓴다 */
  const pendingKey = useRef<{ text: string; key: string } | null>(null);

  const activeId = activeInteractionId(meeting);
  const active = interactions.data?.find((i) => i.interactionId === activeId);
  const cancellable = active ? canCancel(meeting, active) : false;
  const voiceReason = voiceBlockReason(meeting);
  const chatReason = chatBlockReason(meeting);
  const trimmed = text.trim();
  const canSend = !!trimmed && !chatReason && !ask.isPending;
  const error = ask.error ?? cancel.error;
  const hintId = `chat-hint-${meeting.meetingId}`;

  const send = () => {
    if (!canSend) return;
    if (pendingKey.current?.text !== trimmed) {
      pendingKey.current = { text: trimmed, key: newIdempotencyKey() };
    }
    cancel.reset();
    ask.mutate(
      { body: { channel: 'CHAT', questionText: trimmed }, key: pendingKey.current.key },
      {
        onSuccess: () => {
          pendingKey.current = null;
          setText('');
        },
      },
    );
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter 로 보내고 Shift+Enter 는 줄바꿈. 한글 조합 중 Enter 는 무시한다
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const hint = error
    ? null
    : ((voiceReason && !activeId ? voiceReason : null) ??
      chatReason ??
      '이 프로젝트의 이전 회의 기록을 바탕으로 답변합니다.');

  return (
    <div className={styles.footer}>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="lg"
          icon={<MicIcon size={15} />}
          disabled={!!voiceReason || ask.isPending}
          aria-describedby={voiceReason ? hintId : undefined}
          onClick={() => {
            cancel.reset();
            ask.mutate({ body: { channel: 'VOICE' }, key: newIdempotencyKey() });
          }}
        >
          AI 호출
        </Button>
        <Button
          variant={cancellable ? 'primary' : 'secondary'}
          size="lg"
          icon={<StopIcon />}
          disabled={!cancellable || cancel.isPending}
          aria-busy={cancel.isPending}
          onClick={() => {
            if (!activeId) return;
            ask.reset();
            cancel.mutate(activeId);
          }}
        >
          답변 중단
        </Button>
      </div>
      <form className={styles.composer} onSubmit={onSubmit}>
        <label htmlFor={`question-${meeting.meetingId}`} className={styles.srOnly}>
          질문 입력
        </label>
        <textarea
          id={`question-${meeting.meetingId}`}
          className={styles.input}
          rows={2}
          placeholder="회의 내용에 대해 질문하세요"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          aria-describedby={hintId}
        />
        <button
          type="submit"
          className={styles.send}
          aria-label="질문 보내기"
          disabled={!canSend}
          aria-busy={ask.isPending}
        >
          <ArrowUpIcon size={15} />
        </button>
      </form>
      {error ? (
        <p id={hintId} className={styles.error} role="alert">
          {errorMessage(error)}
        </p>
      ) : (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}
