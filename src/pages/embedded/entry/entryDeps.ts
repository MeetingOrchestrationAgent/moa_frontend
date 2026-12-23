import { findMeetingByWebex, getMe, joinMeeting } from '@/shared/api/endpoints';
import { tokenStore } from '@/shared/auth/tokenStore';
import { getWebexContext } from '@/shared/webex/context';
import type { EntryDeps } from './resolveEntry';

export const entryDeps: EntryDeps = {
  getContext: getWebexContext,
  getAccessToken: () => tokenStore.getAccessToken(),
  clearToken: () => tokenStore.clear(),
  getMe,
  findMeeting: findMeetingByWebex,
  joinMeeting,
};
