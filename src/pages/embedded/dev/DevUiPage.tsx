import { useState } from 'react';
import { paths } from '@/app/paths';
import { FIXTURE_SCENARIOS, type FixtureScenario } from '@/shared/api/fixtures/scenario';
import { tokenStore } from '@/shared/auth/tokenStore';
import {
  Avatar,
  AvatarStack,
  BottomBar,
  Button,
  HeaderUser,
  Hint,
  IconButton,
  MicIcon,
  MoaMark,
  MoreIcon,
  PageHeader,
  PersonChip,
  PlusIcon,
  Screen,
  SettingsIcon,
  StateView,
  StatusDot,
  Tabs,
  VideoIcon,
} from '@/shared/ui';
import styles from './DevUiPage.module.css';

const SWATCHES = [
  'bg',
  'surface',
  'elevated',
  'fill',
  'border',
  'text',
  'text-muted',
  'text-subtle',
  'success',
  'danger',
  'danger-text',
  'white',
] as const;

/** 개발 모드 전용: 공통 컴포넌트 견본과 가짜 응답 시나리오 전환. 디자인 파일과 나란히 비교한다. */
export function DevUiPage() {
  const [hasToken, setHasToken] = useState(() => tokenStore.getAccessToken() !== null);
  const here = paths.embedded.devUi;

  return (
    <Screen
      header={
        <PageHeader
          end={
            <HeaderUser
              userName="김지훈"
              notificationsTo={paths.embedded.notifications}
              unreadCount={1}
            />
          }
        />
      }
      bodyClassName={styles.body}
      footer={
        <BottomBar>
          <Button variant="primary" size="xl" block>
            동의하고 가입하기
          </Button>
          <Hint center>BottomBar · Hint (E-01a 하단)</Hint>
        </BottomBar>
      }
    >
      <section className={styles.section}>
        <h2 className={styles.heading}>가짜 응답 시나리오 · 진입(B-10) 확인</h2>
        <div className={styles.row}>
          <span>토큰: {hasToken ? '있음' : '없음'}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              tokenStore.clear();
              setHasToken(false);
            }}
          >
            토큰 지우기
          </Button>
        </div>
        <div className={styles.scenarios}>
          {(Object.keys(FIXTURE_SCENARIOS) as FixtureScenario[]).map((s) => (
            <a key={s} className={styles.scenario} href={`${paths.embedded.entry}?fixture=${s}`}>
              <span>{s}</span>
              <span className={styles.scenarioDesc}>{FIXTURE_SCENARIOS[s]}</span>
            </a>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>PageHeader · Tabs (회의 화면 머리)</h2>
        <div className={styles.frame}>
          <PageHeader
            back={{ to: here, label: '결제 시스템 리뉴얼' }}
            actions={
              <IconButton label="더 보기">
                <MoreIcon />
              </IconButton>
            }
            title="3차 스프린트 계획 회의"
            subtitle={
              <>
                <span className={styles.connection}>
                  <StatusDot large />
                  연결됨
                </span>
                <span className={styles.sep}>·</span>
                <span>음성 수집 중 00:35:02</span>
              </>
            }
            tabs={
              <Tabs
                label="회의 화면"
                items={[
                  { to: here, label: 'AI 채팅' },
                  { to: `${here}/x`, label: '전사 기록' },
                ]}
              />
            }
          />
        </div>
        <div className={styles.frame}>
          <PageHeader
            back={{ to: here, label: '프로젝트' }}
            actions={
              <IconButton label="프로젝트 설정">
                <SettingsIcon />
              </IconButton>
            }
          />
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Button</h2>
        <div className={styles.row}>
          <Button variant="primary">primary</Button>
          <Button variant="secondary">secondary</Button>
          <Button variant="outline">outline</Button>
          <Button variant="ghost">ghost</Button>
        </div>
        <div className={styles.row}>
          <Button variant="danger">danger</Button>
          <Button variant="dangerOutline" size="md">
            dangerOutline
          </Button>
          <Button variant="secondary" size="sm" disabled>
            disabled
          </Button>
        </div>
        <div className={styles.row}>
          <Button size="sm" variant="secondary" icon={<PlusIcon size={14} />}>
            sm 28
          </Button>
          <Button size="md" icon={<PlusIcon size={14} />}>
            md 32
          </Button>
          <Button size="lg" variant="secondary" icon={<MicIcon />}>
            lg 40
          </Button>
        </div>
        <Button size="xl" pill block icon={<VideoIcon />}>
          xl 44 · pill · block
        </Button>
        <Button size="xl" pill block variant="outline">
          outline · pill
        </Button>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Avatar · AvatarStack · PersonChip · StatusDot · MoaMark</h2>
        <div className={styles.row}>
          <Avatar name="김지훈" size={18} />
          <Avatar name="이서연" size={26} />
          <Avatar name="박민준" size={28} />
          <Avatar name="정하은" size={32} />
          <Avatar name="최도윤" size={36} />
          <Avatar unknown size={18} />
          <AvatarStack names={['김지훈', '이서연', '박민준', '정하은', '최도윤']} />
        </div>
        <div className={styles.row}>
          <PersonChip name="김지훈" note="호스트" />
          <PersonChip name="이서연" />
          <PersonChip kind="moa" />
          <PersonChip kind="unknown" />
        </div>
        <div className={styles.row}>
          <StatusDot /> <StatusDot large /> <StatusDot tone="danger" /> <StatusDot tone="neutral" />
          <MoaMark variant="sm" /> <MoaMark variant="md" /> <MoaMark variant="round" />
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>StateView (디자인에 없는 상태)</h2>
        <div className={styles.frame}>
          <StateView kind="loading" compact description="불러오는 중입니다" />
        </div>
        <div className={styles.frame}>
          <StateView
            kind="empty"
            compact
            title="아직 회의가 없습니다"
            description="Webex 회의를 프로젝트에 연결하면 여기에 표시됩니다."
          />
        </div>
        <div className={styles.frame}>
          <StateView
            kind="error"
            compact
            error={new Error('서버에서 요청을 처리하지 못했습니다.')}
            actions={
              <Button variant="secondary" size="md">
                다시 시도
              </Button>
            }
          />
        </div>
        <div className={styles.frame}>
          <StateView kind="forbidden" compact description="프로젝트 멤버만 볼 수 있습니다." />
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>글자 · 색 토큰</h2>
        <div className={styles.typeScale}>
          <span className={styles.t18}>18 제목 프로젝트</span>
          <span className={styles.t16}>16 회의 제목</span>
          <span>14 본문 회의 내용에 대해 질문하세요</span>
          <span className={styles.t13}>13 보조 설명</span>
          <span className={styles.t12}>12 메타 정보 · 14:31</span>
        </div>
        <div className={styles.swatches}>
          {SWATCHES.map((name) => (
            <div key={name}>
              <div className={`${styles.swatch} ${styles[`c-${name}`]}`} />
              {name}
            </div>
          ))}
        </div>
      </section>
    </Screen>
  );
}
