import { getHref, getText } from './dom.js';
import type { AnnouncementData } from './types.js';
import { addIssue, type ParseStats } from './report.js';

/** 목록의 날짜는 LMS 언어와 상관없이 'YY/MM/DD' 다 */
function parseDate(text: string | null): string | null {
  const match = text?.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
  return match ? `20${match[1]}-${match[2]}-${match[3]}` : null;
}

/**
 * 강좌 메인(`course/view.php`) 오른쪽 위의 최근 공지 목록을 파싱
 * 제목 글자는 LMS 언어에 따라 바뀌므로 게시글 링크로 찾는다
 */
export function parseAnnouncements(doc: Document, link: string, stats?: ParseStats): AnnouncementData[] {
  if (stats) stats.found = !!doc.querySelector('.upcommings');
  return Array.from(doc.querySelectorAll('.upcommings li')).flatMap((item) => {
    const url = getHref(item, 'a[href*="/mod/ubboard/article.php"]', link);
    const title = getText(item, 'h5');
    const rawDate = getText(item, '.date');
    const date = parseDate(rawDate);
    // 링크도 제목도 없는 행은 '게시물 없음' 안내라 항목으로 세지 않는다
    if (stats && item.querySelector('a, h5')) {
      stats.rows++;
      if (!title) addIssue(stats, 'noTitle');
      else if (!url) addIssue(stats, 'noLink');
      else if (rawDate && rawDate !== '-' && !date) addIssue(stats, 'badDate');
    }
    return url && title && date ? [{ title, url, date }] : [];
  });
}
