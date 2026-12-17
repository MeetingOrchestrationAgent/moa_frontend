import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMe, signup, type AgreementsRequest } from '@/shared/api/endpoints';
import { signupTicketStore } from '@/shared/auth/signupTicket';
import { tokenStore } from '@/shared/auth/tokenStore';
import { getWebexContext } from '@/shared/webex/context';

export const meKey = ['users', 'me'] as const;

/** U04. 로그인하지 않았으면 부르지 않는다 */
export function useMe() {
  const hasToken = !!tokenStore.getAccessToken();
  return useQuery({
    queryKey: meKey,
    queryFn: ({ signal }) => getMe(signal),
    enabled: hasToken,
    staleTime: 0,
  });
}

/**
 * 가입 티켓 + 약관 동의로 가입한다 (POST /auth/signup). 받은 토큰을 저장하고 응답 User 로 내 정보를 채운다.
 * 티켓은 한 번만 쓸 수 있어 성공·티켓 오류 모두 지운다.
 */
export function useSignupMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticket, agreements }: { ticket: string; agreements: AgreementsRequest }) =>
      signup({ ticket, ...agreements }),
    onSuccess: (token) => {
      signupTicketStore.clear();
      tokenStore.save(token);
      qc.setQueryData(meKey, token.user);
    },
  });
}

/** 지금 Webex 회의 안에서 열렸는가. 가입 완료 뒤 '회의로 돌아가기'를 보여 줄지 정한다 */
export function useInWebexMeeting() {
  return useQuery({
    queryKey: ['webex', 'context'],
    queryFn: () => getWebexContext().then(() => true),
    retry: false,
    staleTime: Infinity,
  });
}
