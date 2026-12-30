// 날짜·시각 유틸. 날짜 문자열은 로컬 시간 기준으로 만든다 (toISOString 금지).

/** @param {number} n */
export const pad = (n) => String(n).padStart(2, '0');

/** 1부터 시작하는 월로 'YYYY-MM-DD'를 만든다. */
export function toKey(year, month, day) {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** @param {string} key 'YYYY-MM-DD' → { year, month, day } */
export function parseKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month, day };
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/** 0=일 … 6=토 */
export function weekdayOf(key) {
  const { year, month, day } = parseKey(key);
  return new Date(year, month - 1, day).getDay();
}

/** 지금 시각 'HH:MM' */
export const nowTime = (now = new Date()) => `${pad(now.getHours())}:${pad(now.getMinutes())}`;

export function todayKey(now = new Date()) {
  return toKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** 그 달의 모든 날짜 키 */
export function monthKeys(year, month) {
  const keys = [];
  for (let d = 1; d <= daysInMonth(year, month); d += 1) keys.push(toKey(year, month, d));
  return keys;
}

/** month에 delta를 더한 { year, month } */
export function addMonths(year, month, delta) {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** @typedef {{year: number, month: number}} YearMonth */

/** 달의 앞뒤를 견주는 수. @param {YearMonth} m */
export const monthIndex = (m) => m.year * 12 + m.month - 1;

/** 연도는 3월에 시작해 다음 해 2월에 끝난다 (2027년 1월 → 2026년도) */
export const fiscalYear = (year, month) => (month >= 3 ? year : year - 1);

/** 볼 수 있는 달: 오늘이 속한 연도와 앞뒤 1년 (3월~2월, 36달) */
export function viewRange(today) {
  const { year, month } = parseKey(today);
  const fy = fiscalYear(year, month);
  return { min: { year: fy - 1, month: 3 }, max: { year: fy + 2, month: 2 } };
}

/** 'HH:MM'(00:00~23:59) → 자정부터의 분. 형식이 아니면 null */
export function timeToMinutes(text) {
  const m = /^(\d{2}):(\d{2})$/.exec(text ?? '');
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * 사용자가 친 시각을 'HH:MM'으로 맞춘다. '9:30', '0930', '930' → '09:30'.
 * 빈 칸이면 '', 00:00~23:59로 읽을 수 없으면 null
 * @param {string|null|undefined} text
 */
export function normalizeTime(text) {
  const t = (text ?? '').trim();
  if (t === '') return '';
  const m = /^(\d{1,2}):?(\d{2})$/.exec(t);
  if (!m) return null;
  const hhmm = `${pad(Number(m[1]))}:${m[2]}`;
  return timeToMinutes(hhmm) === null ? null : hhmm;
}

/** 분 → 'HH:MM' (24시간 미만일 때 입력 칸에 다시 채우는 용도) */
export const minutesToTime = (total) => `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;

/** 분 → 'h:mm' (시간은 24를 넘을 수 있다) */
export function formatMinutes(total) {
  return `${Math.floor(total / 60)}:${pad(total % 60)}`;
}

/**
 * 연차·휴가 시간(분) → '2개 3시간'. 8시간을 1로 올려 센다. 0이면 '0개'
 * @param {number} minutes @param {string} unit 8시간의 단위 (연차 '개', 휴가 '일') @param {string} hourUnit 표처럼 좁은 곳은 'h'
 */
export function formatLeave(minutes, unit, hourUnit = '시간') {
  const days = Math.floor(minutes / 480);
  const hours = (minutes % 480) / 60;
  return [days > 0 || hours === 0 ? `${days}${unit}` : '', hours > 0 ? `${hours}${hourUnit}` : ''].filter(Boolean).join(' ');
}

/** 로컬 시간대 오프셋을 붙인 ISO 8601 (예: 2026-10-06T18:41:02+09:00) */
export function localIso(now = new Date()) {
  const offset = -now.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return `${todayKey(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    + `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** 분 → '+h:mm' / '−h:mm' / '0:00' (초과 근무처럼 부호가 있는 값) */
export function formatSignedMinutes(total) {
  const sign = total > 0 ? '+' : total < 0 ? '−' : '';
  return sign + formatMinutes(Math.abs(total));
}
