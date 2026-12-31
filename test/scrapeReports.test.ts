import { describe, expect, it } from 'vitest';

import { scrapeCourseData, type ScrapeCourseDataOptions } from '../src/fetchCourseData.js';
import {
  getAssignPageLink,
  getIndexPageLink,
  getQuizPageLink,
  getVodPageLink,
  getVodProgressPageLink,
} from '../src/links.js';
import type { ScrapeStep } from '../src/report.js';

const ID = '1';
const INDEX = getIndexPageLink(ID);
const ATTENDANCE = getVodPageLink(ID);
const PROGRESS = getVodProgressPageLink(ID);
const ASSIGN = getAssignPageLink(ID);
const QUIZ = getQuizPageLink(ID);
const QUIZ_DETAIL = 'https://learn.hansung.ac.kr/mod/quiz/view.php?id=9';

const vod = (name: string, href: string, range = '2024-03-04 00:00:00 ~ 2024-03-10 23:59:59', cls = '') =>
  `<li class="modtype_vod ${cls}"><div class="activityinstance"><a href="${href}"><span class="instancename">${name}</span></a>
    <span class="text-ubstrap">${range}</span></div></li>`;
const index = (vods: string, notices = '') =>
  `<ul><li id="section-1"><ul>${vods}</ul></li></ul><div class="upcommings"><ul>${notices}</ul></div>`;
const row = (title: string, date = '-') =>
  `<tr><td class="cell c0"></td><td class="cell c1">${title}</td><td class="cell c2">${date}</td><td class="cell c3"></td></tr>`;
const table = (rows: string) => `<table class="generaltable"><tbody>${rows}</tbody></table>`;
const attendance = (rows: string) =>
  `<table class="user_progress_table"><thead><tr><th></th><th>강의 자료</th><th>총 학습시간</th><th>출석</th><th>주차 출석</th></tr></thead>
    <tbody>${rows}</tbody></table>`;

const PAGES: Record<string, string> = {
  [INDEX]: index(vod('v', 'view.php?id=1')),
  [ATTENDANCE]: attendance('<tr><td>1</td><td>v</td><td>10:00</td><td>O</td><td>O</td></tr>'),
  [PROGRESS]: '<table class="user_progress"><tbody><tr><td><img src="/vod.png">v</td></tr></tbody></table>',
  [ASSIGN]: table(row('<a href="view.php?id=5">a</a>')),
  [QUIZ]: table(row('<a href="view.php?id=9">q</a>', '2099-01-01 00:00')),
  [QUIZ_DETAIL]: '',
};

// null 은 요청 실패
const scrape = (pages: Record<string, string | null> = {}, options?: ScrapeCourseDataOptions) =>
  scrapeCourseData(
    async (url) => {
      const html = { ...PAGES, ...pages }[url];
      if (html === null || html === undefined) throw new Error('HTTP 500');
      return new DOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html');
    },
    ID,
    options
  );

const reportOf = async (step: ScrapeStep, pages?: Record<string, string | null>) =>
  (await scrape(pages)).reports.find((report) => report.step === step);

describe('scrapeCourseData failed and reports', () => {
  it('reports every step of a successful course', async () => {
    const { failed, reports } = await scrape();
    expect(failed).toEqual([]);
    expect(reports).toEqual(
      ['attendance', 'progress', 'vodList', 'assign', 'quiz', 'announcement'].map((step) => ({
        step,
        ok: true,
        found: true,
        rows: step === 'announcement' ? 0 : 1,
        parsed: step === 'announcement' ? 0 : 1,
        issues: {},
      }))
    );
  });

  it('marks only assign when the assign page fails', async () => {
    const data = await scrape({ [ASSIGN]: null });
    expect(data.failed).toEqual(['assign']);
    expect(data.assignDataArray).toEqual([]);
    expect(data.vodDataArray).toHaveLength(1);
    expect(data.quizDataArray).toHaveLength(1);
  });

  it('keeps vod when attendance fails but progress works', async () => {
    const data = await scrape({ [ATTENDANCE]: null });
    expect(data.failed).toEqual([]);
    expect(data.reports[0]).toEqual({
      step: 'attendance',
      ok: false,
      found: false,
      rows: 0,
      parsed: 0,
      issues: {},
      error: expect.objectContaining({ message: '출석부 조회 실패' }),
    });
  });

  it('marks vod when attendance and progress both fail', async () => {
    expect((await scrape({ [ATTENDANCE]: null, [PROGRESS]: null })).failed).toEqual(['vod']);
  });

  it('judges a community course by progress only', async () => {
    const data = await scrape({ [PROGRESS]: null }, { isCommunity: true });
    expect(data.failed).toEqual(['vod']);
    expect(data.reports.map((r) => r.step)).not.toContain('attendance');
    expect((await scrape({ [ATTENDANCE]: null }, { isCommunity: true })).failed).toEqual([]);
  });

  it('marks vod and announcement when the index page fails', async () => {
    const data = await scrape({ [INDEX]: null });
    expect(data.failed).toEqual(['vod', 'announcement']);
    expect(data.reports.find((r) => r.step === 'announcement')).toMatchObject({ ok: false, error: expect.any(Error) });
  });

  it('does not treat an empty page as a failure', async () => {
    const data = await scrape({ [INDEX]: '', [ATTENDANCE]: null, [PROGRESS]: '', [ASSIGN]: '', [QUIZ]: '' });
    expect(data.failed).toEqual([]);
    expect(data.reports.find((r) => r.step === 'assign')).toMatchObject({ ok: true, found: false, rows: 0 });
  });

  it('does not mark quiz when only a quiz detail page fails', async () => {
    const data = await scrape({ [QUIZ_DETAIL]: null });
    expect(data.failed).toEqual([]);
    expect(data.reports.find((r) => r.step === 'quiz')).toMatchObject({ ok: true, parsed: 1 });
  });

  it('counts hidden, noTitle, noLink and badDate VOD activities', async () => {
    const report = await reportOf('vodList', {
      [INDEX]: index(
        vod('hidden', 'view.php?id=1', undefined, 'dimmed') +
          vod('', 'https://example.com/') +
          vod('external', 'https://example.com/') +
          vod('bad', 'view.php?id=2', 'soon ~ later') +
          vod('dash', 'view.php?id=3', '-')
      ),
    });
    expect(report).toMatchObject({
      rows: 5,
      parsed: 2,
      issues: { hidden: 1, noTitle: 1, noLink: 1, badDate: 1 },
    });
  });

  it.each([
    ['assign', ASSIGN],
    ['quiz', QUIZ],
  ] as const)('counts %s row issues and ignores divider rows', async (step, url) => {
    const report = await reportOf(step, {
      [url]: table(
        '<tr><td class="tabledivider" colspan="4"></td></tr>' +
          row('<a href="view.php?id=1"></a>') +
          row('<a href="https://example.com/">external</a>') +
          row('<a href="view.php?id=9">bad</a>', 'soon')
      ),
    });
    expect(report).toMatchObject({ rows: 3, parsed: 1, issues: { noTitle: 1, noLink: 1, badDate: 1 } });
  });

  it('counts noAttendance and skips empty weeks', async () => {
    const report = await reportOf('attendance', {
      [ATTENDANCE]: attendance(
        '<tr><td>1</td><td>v</td><td>-</td><td></td><td></td></tr><tr><td>2</td><td></td><td></td><td></td><td></td></tr>'
      ),
    });
    expect(report).toMatchObject({ found: true, rows: 1, parsed: 0, issues: { noAttendance: 1 } });
  });

  it('counts announcement issues and ignores the empty notice', async () => {
    const item = (date: string) =>
      `<li><a href="/mod/ubboard/article.php?id=7"><span class="date">${date}</span><h5>n</h5></a></li>`;
    const report = await reportOf('announcement', {
      [INDEX]: index('', '<li>No posts</li>' + item('26/06/05') + item('today')),
    });
    expect(report).toMatchObject({ found: true, rows: 2, parsed: 1, issues: { badDate: 1 } });
  });
});
