import { getText, getHref } from './dom.js';
import type { FetchHtml } from './types.js';
import { normalizeLmsRange } from './lmsKeywords.js';
import { addIssue, checkDate, type ParseStats } from './report.js';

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

export const fetchVodList = async (fetchHtml: FetchHtml, link: string, stats?: ParseStats) => {
  try {
    const doc = await fetchHtml(link);
    const sections = doc.querySelectorAll('li[id^="section-"]');
    if (stats) stats.found = sections.length > 0;

    return Array.from(sections).flatMap((section) => {
      const week = parseWeekNumber(section);
      const subject = getText(section, '.sectionname') || `${week}`;
      const vodActivities = section.querySelectorAll('li.modtype_vod:not(.dimmed) .activityinstance');
      if (stats) {
        stats.rows += section.querySelectorAll('li.modtype_vod .activityinstance').length;
        section.querySelectorAll('li.modtype_vod.dimmed .activityinstance').forEach(() => addIssue(stats, 'hidden'));
      }

      return Array.from(vodActivities).flatMap((activity) => {
        const title = parseVodTitle(activity);
        const url = getHref(activity, 'a', link);
        const rawRange = getText(activity, '.text-ubstrap');
        if (!title || !url) {
          addIssue(stats, title ? 'noLink' : 'noTitle');
          return [];
        }
        // 열람 기간이 없는 영상도 돌려준다 — 보여줄지는 쓰는 쪽이 정한다
        const range = normalizeLmsRange(rawRange);
        checkDate(stats, rawRange, range);

        const length = getText(activity, '.text-info')?.replace(',', '') ?? '';
        return { week, subject, title, url, range, length };
      });
    });
  } catch (error) {
    throw new Error(`VOD 목록 조회 실패`, { cause: error });
  }
};
