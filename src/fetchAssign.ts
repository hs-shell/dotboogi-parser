import { getText, getHref } from './dom.js';
import type { FetchHtml } from './types.js';

// 과제 테이블 컬럼 (generaltable)
// [주(c0)] [과제(c1)] [종료 일시(c2)] [제출(c3)] [성적(c4)]
const COL = {
  WEEK: '.cell.c0',
  TITLE_LINK: '.cell.c1 a',
  DUE_DATE: '.cell.c2',
  SUBMIT_STATUS: '.cell.c3',
} as const;

import { NOT_SUBMITTED, normalizeLmsDate } from './lmsKeywords.js';
import { addIssue, checkDate, type ParseStats } from './report.js';

export const fetchAssign = async (fetchHtml: FetchHtml, link: string, stats?: ParseStats) => {
  try {
    const doc = await fetchHtml(link);
    const rows = doc.querySelectorAll('table.generaltable tbody tr');
    if (stats) stats.found = !!doc.querySelector('table.generaltable');

    let lastWeekLabel = '';

    return Array.from(rows).flatMap((row) => {
      const weekLabel = getText(row, COL.WEEK);
      if (weekLabel) lastWeekLabel = weekLabel;

      const title = getText(row, COL.TITLE_LINK);
      const url = getHref(row, COL.TITLE_LINK, link);
      const rawDueDate = getText(row, COL.DUE_DATE)?.trim();
      // 구분선 행은 과제 칸이 비어 있어 항목으로 세지 않는다
      const isItem = !!(getText(row, '.cell.c1') || row.querySelector(COL.TITLE_LINK));
      if (stats && isItem) stats.rows++;
      if (!title || !url) {
        if (isItem) addIssue(stats, title ? 'noLink' : 'noTitle');
        return [];
      }
      const dueDate = rawDueDate && rawDueDate !== '-' ? (normalizeLmsDate(rawDueDate) ?? null) : null;
      checkDate(stats, rawDueDate, dueDate);

      const submitText = getText(row, COL.SUBMIT_STATUS) ?? '';
      const isSubmit = !NOT_SUBMITTED.some((keyword) => submitText.includes(keyword));
      return { subject: lastWeekLabel, title, url, dueDate, isSubmit };
    });
  } catch (error) {
    throw new Error(`과제 조회 실패`, { cause: error });
  }
};
