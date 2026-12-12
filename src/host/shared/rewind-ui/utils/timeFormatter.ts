import dayjs from 'dayjs';
import type {ConfigType} from 'dayjs';
import languageModule from '../native/language';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import simplifiedChinese from 'dayjs/locale/zh-cn';
import taiwanChinese from 'dayjs/locale/zh-tw';
import hongKongChinese from 'dayjs/locale/zh-hk';
const localeByLanguage: Record<string, string> = {
  zh_CN: simplifiedChinese.name,
  zh_TW: taiwanChinese.name,
  zh_HK: hongKongChinese.name,
  en_US: 'en',
};
const dateLocale = localeByLanguage[languageModule.language] ?? simplifiedChinese.name;
dayjs.extend(localizedFormat);
const useDate = function (e: number | string | Date) {
  const t = new Date(e);
  return {
    year: t.getFullYear(),
    month: t.getMonth() + 1,
    day: t.getDate(),
  };
};
const g = {
  parseTime: function (e?: number | null) {
    if (!e) {
      return '0:00';
    }
    const t = Math.floor(e / 60);
    const a = Math.floor(e - 60 * t);
    const minutes = t < 60 ? t : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    return `${minutes}:${String(a).padStart(2, '0')}`;
  },
  isToday: function (e: number | string | Date) {
    const t = useDate(e);
    const {month, day} = t;
    const n = useDate(Date.now());
    const {month: month_1, day: day_1} = n;
    return month == month_1 && day == day_1;
  },
  useDate,
  diffInDays: function (e: Date, t: Date) {
    const a = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
    const r = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
    return Math.floor((r - a) / 86400000);
  },
  isSameDay: function (e: ConfigType, t: ConfigType) {
    return dayjs(e).isSame(dayjs(t), 'day');
  },
  localeString: function (e?: ConfigType) {
    const date = dayjs(e).locale(dateLocale);
    const sameYear = date.isSame(Date.now(), 'year');
    if (dateLocale === 'en') return date.format(sameYear ? 'dddd, MMM D' : 'dddd, MMM D, YYYY');
    return date.format(sameYear ? 'M月D日 dddd' : 'YYYY年M月D日 dddd');
  },
};
export default g;
