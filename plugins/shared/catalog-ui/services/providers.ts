const providers = {
  netEase: 'netEase',
  qqMusic: 'qqMusic',
  local: 'local',
} as const;
export type Provider = (typeof providers)[keyof typeof providers] | (string & {});
export type OnlineProvider = 'netEase' | 'qqMusic';
export function isOnlineProvider(api: string | undefined): api is OnlineProvider {
  return api === 'netEase' || api === 'qqMusic';
}
export default providers;
