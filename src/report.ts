export type ScrapeKind = 'vod' | 'assign' | 'quiz' | 'announcement';
export type ScrapeStep = 'attendance' | 'progress' | 'vodList' | 'assign' | 'quiz' | 'announcement';
export type ScrapeIssue = 'hidden' | 'noTitle' | 'noLink' | 'noAttendance' | 'rowError' | 'badDate';

/** 진단용으로 밖에 보낼 수 있도록 개수와 사유만 담는다. 제목·URL 같은 페이지 글자는 넣지 않는다 */
export interface StepReport {
  step: ScrapeStep;
  ok: boolean;
  /** 페이지에 표/목록 영역이 있는지 */
  found: boolean;
  /** 읽은 행(또는 활동) 수 */
  rows: number;
  /** 돌려준 항목 수 */
  parsed: number;
  issues: Partial<Record<ScrapeIssue, number>>;
  /** ok 가 false 일 때의 실패 원인 */
  error?: unknown;
}

/** 파서가 읽으면서 채워 넣는 값 */
export type ParseStats = Pick<StepReport, 'found' | 'rows' | 'issues'>;

export const createStats = (): ParseStats => ({ found: false, rows: 0, issues: {} });

export const addIssue = (stats: ParseStats | undefined, issue: ScrapeIssue) => {
  if (stats) stats.issues[issue] = (stats.issues[issue] ?? 0) + 1;
};

/** 정규화 함수는 못 읽은 날짜를 원문 그대로 돌려주므로, 결과의 형식을 보고 판별한다 */
export const checkDate = (stats: ParseStats | undefined, raw: string | null | undefined, normalized: string | null) => {
  if (!raw || raw === '-') return;
  if (!normalized?.split('~').every((part) => /^\d{4}-\d{2}-\d{2}/.test(part.trim()))) addIssue(stats, 'badDate');
};
