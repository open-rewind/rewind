const providers = {
  netEase: 'netEase',
  qqMusic: 'qqMusic',
  local: 'local',
} as const;
export type PluginProvider = `plugin:${string}`;
export type BuiltinProvider = (typeof providers)[keyof typeof providers];
export type Provider = BuiltinProvider | PluginProvider;
export type OnlineProvider = Exclude<BuiltinProvider, 'local'>;
export function isPluginProvider(api: string): api is PluginProvider {
  return api.startsWith('plugin:');
}
export default providers;
