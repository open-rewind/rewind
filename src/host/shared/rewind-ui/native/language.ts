import {device} from './info';
export const languageNames: Record<string, string> = {
  zh_CN: '简体中文',
  zh_TW: '繁體中文（台灣）',
  zh_HK: '繁體中文（香港）',
  en_US: 'English',
};
export default {
  language: device.language,
  setLanguageCode: (code: string) => device.setLanguageCode(code),
};
