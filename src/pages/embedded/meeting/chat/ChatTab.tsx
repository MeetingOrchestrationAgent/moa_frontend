import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { isApiError } from '@/shared/api';
import type { MeetingDetail } from '@/shared/model';
import { isInteractionFinished } from '@/shared/model';
import { ArrowUpIcon, Button, MicIcon, StateView, StopIcon } from '@/shared/ui';
import {
  useAskMutation,
  useCancelMutation,
  useInteractions,
  useParticipants,
} from '../live/liveQueries';
import { isMeetingLive, useMeetingOutlet } from '../meetingContext';
import { TabPane } from '../TabPane';
import { useStickToBottom } from '../useStickToBottom';
import {
  activeInteractionId,
  canCancel,
  chatBlockReason,
  ENDED_BUSY,
  ENDED_HINT,
  newIdempotencyKey,
  voiceBlockReason,
} from './chatRules';
import { ChatMessage } from './ChatMessage';
import styles from './ChatTab.module.css';

/** E-03 회의 중 AI 채팅 (B-12), E-05a 종료된 회의 AI 채팅 (B-14) */
export function ChatTab() {
  const { meeting } = useMeetingOutlet();
  return <ChatView meeting={meeting} ended={!isMeetingLive(meeting)} />;
}

function ChatView({ meeting, ended }: { meeting: MeetingDetail; ended: boolean }) {
  // 종료된 회의는 실시간 연결을 열지 않으므로 답변이 끝날 때까지 목록을 다시 읽는다
  const interactions = useInteractions(meeting.meetingId, { poll: ended });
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
        description={
          ended
            ? '이 회의에서 정한 내용이나 남은 일을 물어보세요.'
            : '회의 내용에 대해 질문하거나, AI 호출을 누르고 말로 물어보세요.'
        }
      />
    );
  } else {
    content = list.map((i) => (
      <ChatMessage
        key={i.interactionId}
        meetingId={meeting.meetingId}
        meetingTitle={meeting.title}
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
      footer={
        ended ? (
          <EndedChatFooter
            meeting={meeting}
            busy={list.some((i) => !isInteractionFinished(i.status))}
          />
        ) : (
          <ChatFooter meeting={meeting} />
        )
      }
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

interface ComposerState {
  text: string;
  setText: (v: string) => void;
  send: () => void;
  canSend: boolean;
  pending: boolean;
}

/** 질문 입력 + 보내기. A12 CHAT 은 같은 질문을 다시 보낼 때 같은 Idempotency-Key 를 쓴다 */
function useComposer(meeting: MeetingDetail, blocked: boolean, onSend?: () => void) {
  const ask = useAskMutation(meeting);
  const [text, setText] = useState('');
  const pendingKey = useRef<{ text: string; key: string } | null>(null);
  const trimmed = text.trim();
  const canSend = !!trimmed && !blocked && !ask.isPending;

  const send = () => {
    if (!canSend) return;
    if (pendingKey.current?.text !== trimmed) {
      pendingKey.current = { text: trimmed, key: newIdempotencyKey() };
    }
    onSend?.();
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

  const state: ComposerState = { text, setText, send, canSend, pending: ask.isPending };
  return { ask, state };
}

function Composer({
  meetingId,
  hintId,
  placeholder,
  state,
}: {
  meetingId: string;
  hintId: string;
  placeholder: string;
  state: ComposerState;
}) {
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    state.send();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter 로 보내고 Shift+Enter 는 줄바꿈. 한글 조합 중 Enter 는 무시한다
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      state.send();
    }
  };
  return (
    <form className={styles.composer} onSubmit={onSubmit}>
      <label htmlFor={`question-${meetingId}`} className={styles.srOnly}>
        질문 입력
      </label>
      <textarea
        id={`question-${meetingId}`}
        className={styles.input}
        rows={2}
        placeholder={placeholder}
        value={state.text}
        onChange={(e) => state.setText(e.target.value)}
        onKeyDown={onKeyDown}
        aria-describedby={hintId}
      />
      <button
        type="submit"
        className={styles.send}
        aria-label="질문 보내기"
        disabled={!state.canSend}
        aria-busy={state.pending}
      >
        <ArrowUpIcon size={15} />
      </button>
    </form>
  );
}

function FooterHint({ id, error, hint }: { id: string; error: unknown; hint: string }) {
  return error ? (
    <p id={id} className={styles.error} role="alert">
      {errorMessage(error)}
    </p>
  ) : (
    <p id={id} className={styles.hint}>
      {hint}
    </p>
  );
}

/** AI 호출 · 답변 중단 · 질문 입력 (E-03 하단) */
function ChatFooter({ meeting }: { meeting: MeetingDetail }) {
  const interactions = useInteractions(meeting.meetingId);
  const cancel = useCancelMutation(meeting.meetingId);
  const chatReason = chatBlockReason(meeting);
  const { ask, state } = useComposer(meeting, !!chatReason, () => cancel.reset());

  const activeId = activeInteractionId(meeting);
  const active = interactions.data?.find((i) => i.interactionId === activeId);
  const cancellable = active ? canCancel(meeting, active) : false;
  const voiceReason = voiceBlockReason(meeting);
  const error = ask.error ?? cancel.error;
  const hintId = `chat-hint-${meeting.meetingId}`;

  const hint =
    (voiceReason && !activeId ? voiceReason : null) ??
    chatReason ??
    '이 프로젝트의 이전 회의 기록을 바탕으로 답변합니다.';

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
      <Composer
        meetingId={meeting.meetingId}
        hintId={hintId}
        placeholder="회의 내용에 대해 질문하세요"
        state={state}
      />
      <FooterHint id={hintId} error={error} hint={hint} />
    </div>
  );
}

/** E-05a 하단: 질문 입력만. 종료된 회의는 음성 호출을 쓸 수 없다 (이슈 #17) */
function EndedChatFooter({ meeting, busy }: { meeting: MeetingDetail; busy: boolean }) {
  const { ask, state } = useComposer(meeting, busy);
  const hintId = `chat-hint-${meeting.meetingId}`;
  return (
    <div className={styles.footer}>
      <Composer
        meetingId={meeting.meetingId}
        hintId={hintId}
        placeholder="이 회의에 대해 질문하세요"
        state={state}
      />
      <FooterHint id={hintId} error={ask.error} hint={busy ? ENDED_BUSY : ENDED_HINT} />
    </div>
  );
}
