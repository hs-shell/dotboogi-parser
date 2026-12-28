import { getText, getHref, toLmsUrl } from './dom.js';
import type { FetchHtml } from './types.js';
import { normalizeLmsRange } from './lmsKeywords.js';
import { VIDEO_ACTIVITY_SELECTOR } from './videoModules.js';

function parseWeekNumber(section: Element): number {
  const match = section.id?.match(/section-(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

function parseVodTitle(activity: Element): string | undefined {
  const nameEl = activity.querySelector('.instancename');
  if (!nameEl) return;
  const clone = nameEl.cloneNode(true) as Element;
  clone.querySelector('.accesshide')?.remove();
  return clone.textContent?.trim();
}

/**
 * 링크를 누르면 열리는 재생 창 주소 (`onclick="window.open('...')"`)
 * xncommons 는 `viewer.php?i=<인스턴스 id>` 라서 `view.php?id=<모듈 id>` 로부터 만들 수 없다
 */
function parseViewerUrl(activity: Element, base: string): string | null {
  const onclick = activity.querySelector('a')?.getAttribute('onclick');
  return toLmsUrl(onclick?.match(/window\.open\(\s*(['"])(.+?)\1/)?.[2], base);
}

export const fetchVodList = async (fetchHtml: FetchHtml, link: string) => {
  try {
    const doc = await fetchHtml(link);
    const sections = doc.querySelectorAll('li[id^="section-"]');

    return Array.from(sections).flatMap((section) => {
      const week = parseWeekNumber(section);
      const subject = getText(section, '.sectionname') || `${week}`;
      const vodActivities = section.querySelectorAll(VIDEO_ACTIVITY_SELECTOR);

      return Array.from(vodActivities).flatMap((activity) => {
        const title = parseVodTitle(activity);
        const url = getHref(activity, 'a', link);
        const rawRange = getText(activity, '.text-ubstrap');
        if (!title || !url || !rawRange) return [];
        const range = normalizeLmsRange(rawRange)!;

        const length = getText(activity, '.text-info')?.replace(',', '') ?? '';
        const viewerUrl = parseViewerUrl(activity, link);
        return { week, subject, title, url, range, length, ...(viewerUrl && { viewerUrl }) };
      });
    });
  } catch (error) {
    throw new Error(`VOD 목록 조회 실패`, { cause: error });
  }
};
