// APK 홈 화면 위젯과 주고받기. 브라우저(PWA)에는 위젯이 없으므로 아무것도 하지 않는다.
// 위젯은 계산하지 않고 여기서 만든 글자와 칸 종류를 그대로 그린다 (계산은 calc.js)
import { formatMinutes, formatSignedMinutes, monthKeys, pad, parseKey, weekdayOf } from './date.js';
import { breakMinutes, dayTone, isBusinessDay, isDayOff, leaveLabel, monthSummary, recordMinutes, stayMinutes } from './calc.js';

const PLUGIN = 'WidgetBridge';
const cap = /** @type {any} */ (window).Capacitor;
const native = typeof cap?.nativePromise === 'function';

/** 달력 칸 종류: 위젯이 글자색을 고른다 */
function cellKind(key, records, holidays) {
  const wd = weekdayOf(key);
  if (wd === 0 || holidays.has(key)) return 'red';
  if (wd === 6) return 'sat';
  if (isBusinessDay(key, holidays) && records[key]?.leave) return 'leave';
  return 'work';
}

/**
 * 날짜 밑 둘째 줄: 근무일은 근무시간, 연차·휴가·D-Day는 이름(시간으로 썼으면 '연차 2h'). 주말·휴일은 비운다 (공휴일 이름은 칸이 좁아 넣지 않는다).
 * tone은 둘째 줄 색: 8h보다 많으면 over, 적으면 under, 같으면 even
 */
function cellDetail(key, records, holidays) {
  const record = records[key];
  if (!isBusinessDay(key, holidays) || !record) return { text: '', tone: 'even' };
  if (record.leave) return { text: leaveLabel(record), tone: 'leave' };
  if (!record.start || !record.end) return { text: '', tone: 'even' };
  const minutes = recordMinutes(record);
  return { text: formatMinutes(minutes), tone: dayTone(minutes) };
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * 위젯 맨 아래 상세 칸 두 줄: 첫 줄은 날짜와 출퇴근 시각, 둘째 줄(infoSub)은 자동 휴게와 제외(없어도 0:00),
 * 오른쪽은 근무시간 (색은 cellDetail의 tone). 근무 기록이 아니면 둘째 줄은 비운다.
 * 날짜를 바꿔 봐도 시각 위치가 움직이지 않게 일은 두 자리(10/02)로 쓴다
 */
function cellInfo(key, records, holidays) {
  const { month, day } = parseKey(key);
  const date = `${month}/${pad(day)}(${WEEKDAYS[weekdayOf(key)]})`;
  const plain = (info, infoRight = '') => ({ info, infoSub: '', infoRight });
  if (!isBusinessDay(key, holidays)) return plain(`${date} ${holidays.get(key) ?? '쉬는 날'}`);
  const record = records[key];
  if (isDayOff(record)) return plain(`${date} ${leaveLabel(record)}`);
  if (!record?.start || !record?.end) return plain(`${date} 미입력`);
  const exclude = record.excludeMinutes ?? 0;
  const rest = breakMinutes(stayMinutes(record.start, record.end));
  return {
    info: `${date} ${record.start}~${record.end}`,
    infoSub: `휴게 ${formatMinutes(rest)} · 제외 ${formatMinutes(exclude)}${record.leave ? ` · ${leaveLabel(record)}` : ''}`,
    infoRight: `근무 ${formatMinutes(recordMinutes(record))}`,
  };
}

/**
 * 위젯 첫 줄 오른쪽: 남은 근무일과 하루 평균. 평균을 나눈 날(수정 안 한 날)이 남은 날보다 적으면
 * `남은 6일 중 5일 평균 7:59`로 나눈 날 수를 함께 보이고,
 * 같으면 `남은 6일 평균 8:00`으로 쓴다
 * @param {{remainingDays: number, openDays: number, dailyAverage: number|null}} s
 */
function dailyText({ remainingDays, openDays, dailyAverage }) {
  if (remainingDays === 0) return '남은 근무일 없음';
  if (dailyAverage === null) return `남은 ${remainingDays}일 · 모두 입력함`;
  const average = formatMinutes(dailyAverage);
  if (openDays < remainingDays) return `남은 ${remainingDays}일 중 ${openDays}일 평균 ${average}`;
  return `남은 ${remainingDays}일 평균 ${average}`;
}

/** 초과 값의 글자와 부호. 지난 근무일이 없으면 — @param {number|null} minutes */
const signedText = (minutes) => (minutes === null ? { text: '—', sign: 0 } : { text: formatSignedMinutes(minutes), sign: Math.sign(minutes) });

/**
 * 이번 달 요약과 달력을 위젯에 넘긴다.
 * 하루 평균과 어제까지·오늘까지 초과는 날짜마다 미리 계산해 두어, 앱을 열지 않은 날에도 위젯이 그날 값을 고른다
 * @param {{year: number, month: number, records: Record<string, any>, holidays: Map<string,string>, today: string}} p
 */
export function pushWidget({ year, month, records, holidays, today }) {
  if (!native) return;
  const s = monthSummary({ year, month, records, holidays, today });
  const keys = monthKeys(year, month);
  /** @type {Record<string, string>} */
  const daily = {};
  /** @type {Record<string, {text: string, sign: number}>} */
  const current = {};
  /** @type {Record<string, {text: string, sign: number}>} */
  const todayOver = {};
  for (const key of keys) {
    const d = monthSummary({ year, month, records, holidays, today: key });
    daily[key] = dailyText(d);
    current[key] = signedText(d.currentOvertimeMinutes);
    todayOver[key] = signedText(d.todayOvertimeMinutes);
  }
  const data = {
    // 위젯은 이번 달만 보이고 폭이 좁아 연도는 뺀다
    title: `${month}월`,
    required: `필수 ${formatMinutes(s.requiredMinutes)}`,
    current,
    todayOver,
    overtime: formatSignedMinutes(s.overtimeMinutes),
    overtimeSign: Math.sign(s.overtimeMinutes),
    daily,
    offset: weekdayOf(keys[0]),
    cells: keys.map((key) => ({
      date: key, day: parseKey(key).day, kind: cellKind(key, records, holidays),
      ...cellDetail(key, records, holidays), ...cellInfo(key, records, holidays),
    })),
  };
  cap.nativePromise(PLUGIN, 'update', { data: JSON.stringify(data) }).catch(() => {
    // 위젯 갱신에 실패해도 앱은 그대로 쓴다
  });
}

/**
 * 위젯의 날짜 칸을 누른 경우. 앱이 꺼져 있다가 켜져도 네이티브가 이벤트를 붙잡아 두었다가 넘긴다
 * @param {(date: string) => void} handler 누른 날짜 'YYYY-MM-DD'
 */
export function onOpenDate(handler) {
  if (!native) return;
  cap.addListener(PLUGIN, 'openDate', (data) => {
    if (data?.date) handler(data.date);
  });
}
