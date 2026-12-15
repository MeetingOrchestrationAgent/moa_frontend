import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getMe, submitAgreements, type AgreementsRequest } from '@/shared/api/endpoints';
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

/** 약관 동의 저장. 응답 User 로 내 정보를 바로 고친다 */
export function useAgreementsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AgreementsRequest) => submitAgreements(body),
    onSuccess: (user) => qc.setQueryData(meKey, user),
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
