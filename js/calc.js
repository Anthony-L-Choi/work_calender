// 근무시간 계산 순수 함수. 모든 값은 분 단위 정수다. DOM과 localStorage에 접근하지 않는다.
import { addMonths, minutesToTime, monthKeys, timeToMinutes, toKey, weekdayOf } from './date.js';

export const DAY_MINUTES = 8 * 60;
// 새 날짜를 열 때 채우는 기본값 (출근 08:00, 제외 0:00. 휴게는 자동으로 빠져 퇴근 17:00)
export const DEFAULT_START_MINUTES = 8 * 60;
export const DEFAULT_EXCLUDE_MINUTES = 0;
// 자동 휴게: 머문 시간(퇴근 − 출근, 제외를 빼기 전)이 기준 이상이면 그만큼 뺀다. 긴 기준부터 본다
const BREAK_RULES = [{ from: 9 * 60, minutes: 60 }, { from: 4 * 60 + 30, minutes: 30 }];
// annual·vacation: 쓴 시간(leaveMinutes)만큼 필수 시간을 뺀다. 연차는 8시간을 1개로 세고, 휴가는 연차 개수에 넣지 않는다.
// dday: 근무 0이지만 필수 시간은 그대로다
export const LEAVE_LABELS = { annual: '연차', vacation: '휴가', dday: 'D-Day' };
// D-Day 날짜의 기본 기록: 근무 시각 없이 D-Day로 둔다
export const DDAY_RECORD = { start: null, end: null, excludeMinutes: null, leave: 'dday' };

/**
 * 내장 공휴일 + 사용자 휴일 → Map(date → name). 내장 공휴일은 끌 수 없고 항상 휴일이다
 * @param {{date: string, name: string}[]} builtin
 * @param {{date: string, name: string}[]} custom
 */
export function holidayMap(builtin, custom = []) {
  const map = new Map();
  for (const h of builtin) map.set(h.date, h.name);
  for (const h of custom) map.set(h.date, h.name);
  return map;
}

/** 월~금이고 휴일이 아니면 근무일 */
export function isBusinessDay(key, holidays) {
  const wd = weekdayOf(key);
  return wd >= 1 && wd <= 5 && !holidays.has(key);
}

/**
 * 그 달의 D-Day: 21일이 있는 주(월~일)의 금요일. 그 금요일이 휴일이면 한 주씩 앞 금요일로 옮긴다
 * @returns {string|null} 달 안에서 찾지 못하면 null
 */
export function dDayKey(year, month, holidays) {
  const mondayOffset = (weekdayOf(toKey(year, month, 21)) + 6) % 7;
  for (let day = 21 - mondayOffset + 4; day >= 1; day -= 7) {
    const key = toKey(year, month, day);
    if (isBusinessDay(key, holidays)) return key;
  }
  return null;
}

/** 머문 시간(분)에 따른 자동 휴게: 9:00 이상 60분, 4:30 이상 30분, 그 밖에는 0 */
export function breakMinutes(stayMinutes) {
  return BREAK_RULES.find((rule) => stayMinutes >= rule.from)?.minutes ?? 0;
}

/** 머문 시간 = max(0, 퇴근 − 출근). 제외 시간은 빼지 않는다. 시각이 없으면 0 */
export function stayMinutes(start, end) {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  if (s === null || e === null) return 0;
  return Math.max(0, e - s);
}

/** 일 근무시간 = max(0, 머문 시간 − 제외 시간 − 자동 휴게). 휴게는 제외를 빼기 전 머문 시간으로 정한다 */
export function workMinutes(start, end, excludeMinutes = 0) {
  const stay = stayMinutes(start, end);
  return Math.max(0, stay - (excludeMinutes || 0) - breakMinutes(stay));
}

/**
 * 하루 필수 8시간을 채우는 퇴근 시각(분) = 출근 + 8h + 휴게(8h면 1h) + 제외 시간.
 * 연차·휴가를 몇 시간 썼으면 8h에서 그만큼 뺀 근무시간이 되는 가장 이른 시각이다 (2시간 → 08:00~14:30, 휴게 0:30).
 * 하루를 넘으면 23:59로 맞춘다
 */
export function requiredEndMinutes(startMinutes, excludeMinutes, leaveMinutes = 0) {
  const stay = DAY_MINUTES - leaveMinutes + excludeMinutes;
  const rest = leaveMinutes === 0 ? 60 : [0, 30, 60].find((minutes) => breakMinutes(stay + minutes) === minutes) ?? 60;
  return Math.min(24 * 60 - 1, startMinutes + stay + rest);
}

/**
 * 그날 쓴 연차·휴가 시간(분). 시간이 없는 연차(예전 기록)는 하루 8시간이다. D-Day는 필수 시간이 줄지 않으므로 0
 * @param {{leave?: string|null, leaveMinutes?: number|null}|null|undefined} record
 */
export function leaveMinutesOf(record) {
  return record?.leave === 'annual' || record?.leave === 'vacation' ? record.leaveMinutes ?? DAY_MINUTES : 0;
}

/** 달력·위젯에 보일 이름: '연차'·'휴가'·'D-Day', 몇 시간만 썼으면 '연차 2h' */
export function leaveLabel(record) {
  return LEAVE_LABELS[record.leave] + (isDayOff(record) ? '' : ` ${leaveMinutesOf(record) / 60}h`);
}

/** 하루를 통째로 쉬어 근무 시각이 없는 날: D-Day이거나 연차·휴가 8시간 */
export function isDayOff(record) {
  return record?.leave === 'dday' || leaveMinutesOf(record) >= DAY_MINUTES;
}

/** 기본 근무 시각: 출근 08:00, 퇴근 17:00, 제외 0분 (휴게 1h를 빼면 일 근무 8:00) */
export function defaultTimes() {
  return {
    start: minutesToTime(DEFAULT_START_MINUTES),
    end: minutesToTime(requiredEndMinutes(DEFAULT_START_MINUTES, DEFAULT_EXCLUDE_MINUTES)),
    excludeMinutes: DEFAULT_EXCLUDE_MINUTES,
  };
}

/** @param {{start?: string|null, end?: string|null, excludeMinutes?: number|null}|undefined} record */
export function recordMinutes(record) {
  return record ? workMinutes(record.start, record.end, record.excludeMinutes ?? 0) : 0;
}

/** 기록이 없거나 기본 기록(08:00~17:00, 제외 0, 연차·D-Day 아님) 그대로면 수정 안 한 날
 * @param {{start?: string|null, end?: string|null, excludeMinutes?: number|null, leave?: string|null}|undefined} record
 */
export function isUntouched(record) {
  if (!record) return true;
  const d = defaultTimes();
  return !record.leave && record.start === d.start && record.end === d.end
    && (record.excludeMinutes ?? 0) === d.excludeMinutes;
}

/** 직접 입력하지 않은 날: 기본 기록 그대로이거나, D-Day 날짜에 D-Day인 날 */
export function isDefaultRecord(record, isDDay) {
  return isUntouched(record) || (isDDay && record?.leave === 'dday');
}

/**
 * 그 달의 기록. 기록이 없는 근무일은 기본 기록(D-Day 날짜는 D-Day)으로 채운다. 저장하지는 않는다
 * @param {number} year @param {number} month
 * @param {Record<string, any>} records 저장된 기록
 * @param {Map<string, string>} holidays
 * @returns {Record<string, any>}
 */
export function monthRecords(year, month, records, holidays) {
  const dday = dDayKey(year, month, holidays);
  const times = { ...defaultTimes(), leave: null };
  /** @type {Record<string, any>} */
  const filled = {};
  for (const key of monthKeys(year, month)) {
    if (records[key]) filled[key] = records[key];
    else if (isBusinessDay(key, holidays)) filled[key] = key === dday ? DDAY_RECORD : times;
  }
  return filled;
}

/** 하루 근무시간을 8h(연차·휴가를 몇 시간 썼으면 그만큼 뺀 시간)와 비교: 많으면 over, 적으면 under, 같으면 even (달력·위젯 글자색) */
export function dayTone(minutes, leaveMinutes = 0) {
  const target = DAY_MINUTES - leaveMinutes;
  return minutes > target ? 'over' : minutes < target ? 'under' : 'even';
}

/** 주 40시간 기준 월 상한 = 40h ÷ 7 × 월 일수. 분 단위로 올림한다 (31일 → 177:09) */
export function weeklyCapMinutes(daysInMonth) {
  return Math.ceil((40 * 60 * daysInMonth) / 7);
}

/**
 * 한 달 요약. records는 빈 날을 채운 기록(monthRecords)이다.
 * phase는 오늘과 견준 그 달: 지난달 past, 이번 달 now, 앞으로 올 달 future
 * @param {{year: number, month: number, records: Record<string, any>, holidays: Map<string,string>, today: string}} p
 */
export function monthSummary({ year, month, records, holidays, today }) {
  let businessDays = 0;
  let annualMinutes = 0;
  let vacationMinutes = 0;
  // 오늘까지 지나간 D-Day (하루짜리라 날 수로 센다)
  let ddayDays = 0;
  let filledMinutes = 0;
  let remainingDays = 0;
  // 오늘부터 수정 안 한(기본 기록 그대로인) 근무일: 하루 평균을 나눌 날
  let openDays = 0;
  let openMinutes = 0;
  // 직접 입력한(기본값이 아닌) 근무일
  let enteredDays = 0;
  const keys = monthKeys(year, month);
  const dday = dDayKey(year, month, holidays);
  /** @type {string[]} 하루 연차·휴가가 아닌 근무일 (현재 초과의 그날 몫을 나눌 날) */
  const workKeys = [];

  for (const key of keys) {
    // 주말·휴일은 입력할 수 없으므로, 남아 있는 옛 기록도 계산에서 뺀다
    if (!isBusinessDay(key, holidays)) continue;
    const record = records[key];
    filledMinutes += recordMinutes(record);
    businessDays += 1;
    if (!isDefaultRecord(record, key === dday)) enteredDays += 1;
    if (record?.leave === 'annual') annualMinutes += leaveMinutesOf(record);
    if (record?.leave === 'vacation') vacationMinutes += leaveMinutesOf(record);
    if (record?.leave === 'dday' && key <= today) ddayDays += 1;
    if (leaveMinutesOf(record) < DAY_MINUTES) workKeys.push(key);
    // 남은 근무일: 오늘 포함 이후 근무일. 하루 연차·휴가와 D-Day는 일하지 않으므로 뺀다
    if (key >= today && !isDayOff(record)) {
      remainingDays += 1;
      if (isUntouched(record)) {
        openDays += 1;
        openMinutes += recordMinutes(record);
      }
    }
  }

  // 필수 = min(근무일 × 8h, 40h ÷ 7 × 월 일수(분 올림)) − 연차·휴가 시간
  const leaveMinutes = annualMinutes + vacationMinutes;
  const baseMinutes = Math.min(businessDays * DAY_MINUTES, weeklyCapMinutes(keys.length));
  const requiredMinutes = Math.max(0, baseMinutes - leaveMinutes);
  // 예상 초과 = 채운 시간 − 필수 시간 (음수면 부족). 남은 날의 기본 기록 8h도 채운 시간에 들어 있다
  const overtimeMinutes = filledMinutes - requiredMinutes;
  const capCut = businessDays * DAY_MINUTES - baseMinutes;
  const currentOvertimeMinutes = currentOvertime(workKeys, records, (key) => key < today, capCut);
  const todayOvertimeMinutes = currentOvertime(workKeys, records, (key) => key <= today, capCut);
  const percent = requiredMinutes === 0 ? 100 : Math.floor((filledMinutes / requiredMinutes) * 100);
  // 하루 평균 = (필수 − 수정 안 한 날을 뺀 채운 시간) ÷ 오늘부터 수정 안 한 근무일. 분 단위 올림, 0 미만은 0
  const dailyAverage = openDays === 0
    ? null
    : Math.max(0, Math.ceil((requiredMinutes - (filledMinutes - openMinutes)) / openDays));

  const phase = keys[keys.length - 1] < today ? 'past' : keys[0] > today ? 'future' : 'now';

  return {
    phase, enteredDays, businessDays, annualMinutes, vacationMinutes, leaveMinutes, ddayDays, requiredMinutes, filledMinutes,
    overtimeMinutes, currentOvertimeMinutes, todayOvertimeMinutes, remainingDays, openDays, openMinutes, percent, dailyAverage,
  };
}

/**
 * 한 연도(3월~2월) 요약. 달마다 monthSummary와 합계를 낸다.
 * 필수·근무·초과 합계는 이번 달까지의 달 중 직접 입력한 날이 있는 달(counted)만 더한다.
 * 기본값뿐인 달을 더하면 D-Day만큼(달마다 −8:00) 쌓여 실제와 달라지기 때문이다. 그 달의 D-Day도 실제로 썼는지 알 수 없어 세지 않는다.
 * 연차·휴가는 앞으로 쓸 날도 모두 센다
 * @param {number} fy 연도 (2026 = 2026년 3월 ~ 2027년 2월)
 * @param {{records: Record<string, any>, holidays: Map<string,string>, today: string}} p records는 저장된 기록
 */
export function yearSummary(fy, { records: saved, holidays, today }) {
  const total = { months: 0, requiredMinutes: 0, filledMinutes: 0, overtimeMinutes: 0, annualMinutes: 0, vacationMinutes: 0, ddayDays: 0 };
  const months = Array.from({ length: 12 }, (_, i) => {
    const target = addMonths(fy, 3, i);
    const records = monthRecords(target.year, target.month, saved, holidays);
    const s = monthSummary({ ...target, records, holidays, today });
    const counted = s.phase !== 'future' && s.enteredDays > 0;
    total.annualMinutes += s.annualMinutes;
    total.vacationMinutes += s.vacationMinutes;
    if (counted) {
      total.months += 1;
      total.requiredMinutes += s.requiredMinutes;
      total.filledMinutes += s.filledMinutes;
      total.overtimeMinutes += s.overtimeMinutes;
      total.ddayDays += s.ddayDays;
    }
    return { ...s, ...target, counted };
  });
  return { months, total };
}

/**
 * 어제(또는 오늘)까지의 초과 = 그때까지 근무일의 (근무시간 − 그날 몫) 합. 그날 몫은 8h에서, 그날 쓴 연차·휴가 시간과
 * 주 40시간 상한으로 준 시간을 근무일에 분 단위로 고르게 나눈 값을 뺀 것이다. 몫을 모두 더하면 필수 시간과 같아 월말에는 예상 초과와 같다
 * @param {string[]} workKeys 하루 연차·휴가가 아닌 근무일 (날짜순)
 * @param {Record<string, any>} records
 * @param {(key: string) => boolean} counts 셀 날인지
 * @param {number} capCutMinutes 근무일 × 8h − 상한을 적용한 기준 시간
 * @returns {number|null} 지난 근무일이 없으면 null
 */
export function currentOvertime(workKeys, records, counts, capCutMinutes) {
  const n = workKeys.length;
  /** @type {number|null} */
  let total = null;
  workKeys.forEach((key, i) => {
    if (!counts(key)) return;
    const share = Math.floor((capCutMinutes * (i + 1)) / n) - Math.floor((capCutMinutes * i) / n);
    total = (total ?? 0) + recordMinutes(records[key]) - (DAY_MINUTES - leaveMinutesOf(records[key]) - share);
  });
  return total;
}
