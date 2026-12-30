import { fetchVodAttendance } from './fetchVodAttendance.js';
import { fetchVodProgress } from './fetchVodProgress.js';
import { fetchVodList } from './fetchVodList.js';
import {
  getAssignPageLink,
  getVodProgressPageLink,
  getIndexPageLink,
  getQuizPageLink,
  getVodPageLink,
} from './links.js';
import { fetchAssign } from './fetchAssign.js';
import { fetchQuiz } from './fetchQuiz.js';
import { parseAbsenceCount } from './parseAbsenceCount.js';
import { parseAnnouncements } from './parseAnnouncements.js';
import { createStats, type ParseStats, type ScrapeKind, type ScrapeStep, type StepReport } from './report.js';
import type { FetchHtml } from './types.js';

export interface ScrapeCourseDataOptions {
  /** 이전에 저장된 퀴즈 목록. 마감된 퀴즈는 상세 페이지 대신 이 제출 상태를 재사용 */
  cachedQuizzes?: { url: string; isSubmit: boolean }[];
  /** 커뮤니티(비교과) 강좌 여부 */
  isCommunity?: boolean;
  /** 개별 요청 실패 시 호출 (부분 실패는 빈 값으로 대체되므로 로깅용) */
  onError?: (reason: unknown) => void;
}

export const scrapeCourseData = async (
  fetchHtml: FetchHtml,
  courseId: string,
  { cachedQuizzes, isCommunity, onError }: ScrapeCourseDataOptions = {}
) => {
  const settled = <T>(result: PromiseSettledResult<T>, fallback: T): T => {
    if (result.status === 'fulfilled') return result.value;
    onError?.(result.reason);
    return fallback;
  };

  // 캐시된 퀴즈의 제출 상태 맵 생성 (url → isSubmit)
  const cachedSubmitMap = cachedQuizzes ? new Map(cachedQuizzes.map((q) => [q.url, q.isSubmit])) : undefined;

  // 일반 강좌: _a.php 우선, 실패 시 .php 폴백
  // 커뮤니티: .php만 사용 (_a.php 접근 불가)
  const progressLink = getVodProgressPageLink(courseId);

  // 강좌 메인은 VOD 목록·공지·결석 수가 함께 쓰므로 한 번만 요청한다
  const indexLink = getIndexPageLink(courseId);
  const indexPage = fetchHtml(indexLink);

  const stats: Record<ScrapeStep, ParseStats> = {
    attendance: createStats(),
    progress: createStats(),
    vodList: createStats(),
    assign: createStats(),
    quiz: createStats(),
    announcement: createStats(),
  };

  const results = await Promise.allSettled([
    isCommunity ? Promise.resolve(null) : fetchVodAttendance(fetchHtml, getVodPageLink(courseId), stats.attendance),
    fetchVodProgress(fetchHtml, progressLink, stats.progress),
    fetchVodList(() => indexPage, indexLink, stats.vodList),
    fetchAssign(fetchHtml, getAssignPageLink(courseId), stats.assign),
    fetchQuiz(fetchHtml, getQuizPageLink(courseId), cachedSubmitMap, onError, stats.quiz),
  ]);

  // 요청 실패는 VOD 목록 쪽에서 이미 알린다
  const [announcementResult] = await Promise.allSettled([
    indexPage.then((doc) => parseAnnouncements(doc, indexLink, stats.announcement)),
  ]);
  const announcements = announcementResult.status === 'fulfilled' ? announcementResult.value : [];

  // 페이지 요청 실패는 failed 의 vod·announcement 로 드러나므로 따로 알리지 않는다
  const absenceCount = await indexPage.then(parseAbsenceCount, () => null);

  const vodAttendanceRaw = settled(results[0], null);
  const vodProgress = settled(results[1], []);
  const vodList = settled(results[2], []);
  const assignList = settled(results[3], []);
  const quizList = settled(results[4], []);

  // 모든 요청이 실패하면 에러로 처리
  const allFailed = results.every((r) => r.status === 'rejected');
  if (allFailed) {
    throw new Error('모든 강의 데이터 요청 실패');
  }

  // 일반 강좌: _a.php 데이터 사용 (출석 + 시간 데이터 포함)
  // _a.php 실패 또는 커뮤니티: .php 폴백 (시간 비교 기반 출석 판정)
  const vodAttendance = isCommunity || !vodAttendanceRaw ? vodProgress : vodAttendanceRaw;

  const toReport = (step: ScrapeStep, result: PromiseSettledResult<unknown[] | null>): StepReport =>
    result.status === 'fulfilled'
      ? { step, ok: true, ...stats[step], parsed: result.value?.length ?? 0 }
      : { step, ok: false, ...stats[step], parsed: 0, error: result.reason };

  const [attendanceResult, progressResult, vodListResult, assignResult, quizResult] = results;
  const reports = [
    // 커뮤니티 강좌는 출석부를 요청하지 않는다
    ...(isCommunity ? [] : [toReport('attendance', attendanceResult)]),
    toReport('progress', progressResult),
    toReport('vodList', vodListResult),
    toReport('assign', assignResult),
    toReport('quiz', quizResult),
    toReport('announcement', announcementResult),
  ];

  // 출석 정보는 출석부·진도 중 하나만 성공해도 채워진다
  const noAttendanceSource =
    progressResult.status === 'rejected' && (isCommunity || attendanceResult.status === 'rejected');

  const failed: ScrapeKind[] = [];
  if (vodListResult.status === 'rejected' || noAttendanceSource) failed.push('vod');
  if (assignResult.status === 'rejected') failed.push('assign');
  if (quizResult.status === 'rejected') failed.push('quiz');
  if (announcementResult.status === 'rejected') failed.push('announcement');

  return {
    vodAttendanceArray: vodAttendance,
    vodDataArray: vodList,
    assignDataArray: assignList,
    quizDataArray: quizList,
    announcementArray: announcements,
    absenceCount,
    failed,
    reports,
  };
};
