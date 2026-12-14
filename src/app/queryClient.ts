import { QueryClient } from '@tanstack/react-query';
import { isApiError } from '@/shared/api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // 4xx 는 다시 보내도 같은 결과라 재시도하지 않는다
      retry: (failureCount, error) =>
        !(isApiError(error) && error.isClientError) && failureCount < 2,
    },
    mutations: { retry: false },
  },
});
