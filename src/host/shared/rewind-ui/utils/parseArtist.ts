import type {Artist} from '../../catalog-ui/services/track';
const a = function (e: string | Artist[] | null | undefined) {
  if (e) {
    if (Array.isArray(e)) {
      return e
        .map((e) => e.name)
        .filter(Boolean)
        .join(' / ');
    }
    return e;
  }
};
export default a;
