// 연차 일수 계산 순수 함수 (근로기준법 제60조, 회계연도 3월 1일 기준). DOM과 localStorage에 접근하지 않는다.
//  - 1년 미만: 한 달을 채울 때마다 1일 (최대 11일)
//  - 입사 뒤 첫 3월 1일: 15 × 재직일수 ÷ 365, 소수는 1일 단위로 올림 (최대 15일)
//  - 그 뒤 3월 1일마다 15일, 근속 3년부터 2년마다 1일씩 더해 최대 25일
import { addMonths, daysInMonth, fiscalYear, parseKey, toKey } from './date.js';
import { isBusinessDay } from './calc.js';

const BASE_DAYS = 15;
const MAX_DAYS = 25;
const MONTHLY_MAX = 11;

/** 입사일에서 n달을 채운 다음 날. 그 달에 같은 날짜가 없으면(예: 1월 31일 입사의 2월) 다음 달 1일 */
function monthlyDate(hireDate, n) {
  const { year, month, day } = parseKey(hireDate);
  const target = addMonths(year, month, n);
  if (day <= daysInMonth(target.year, target.month)) return toKey(target.year, target.month, day);
  const next = addMonths(target.year, target.month, 1);
  return toKey(next.year, next.month, 1);
}

/** from부터 to 전날까지의 날수 */
function daysUntil(from, to) {
  const utc = (key) => {
    const { year, month, day } = parseKey(key);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((utc(to) - utc(from)) / 86400000);
}

/**
 * 그 연도(3월~2월)에 생기는 연차
 * @param {string} hireDate 입사일 'YYYY-MM-DD'
 * @param {number} fy 연도 (2026 = 2026년 3월 ~ 2027년 2월)
 */
export function annualLeave(hireDate, fy) {
  const hire = parseKey(hireDate);
  const hireFy = fiscalYear(hire.year, hire.month);
  const start = toKey(fy, 3, 1);

  /** @type {string[]} 이 연도에 생기는 월차 날짜 */
  const monthly = [];
  for (let n = 1; n <= MONTHLY_MAX; n += 1) {
    const date = monthlyDate(hireDate, n);
    const { year, month } = parseKey(date);
    if (fiscalYear(year, month) === fy) monthly.push(date);
  }

  let base = 0;
  let workedDays = 0;
  let years = 0;
  const prorated = hireFy === fy - 1;
  if (prorated) {
    workedDays = daysUntil(hireDate, start);
    base = Math.min(BASE_DAYS, Math.ceil((BASE_DAYS * workedDays) / 365));
  } else if (hireFy < fy - 1) {
    // 3월 1일에 꽉 채운 근속 연수
    years = fy - hire.year - (hireDate.slice(5) > '03-01' ? 1 : 0);
    base = Math.min(MAX_DAYS, BASE_DAYS + Math.floor((years - 1) / 2));
  }
  return { monthly, base, prorated, workedDays, years, total: base + monthly.length };
}

/** 그 연도에 저장한 연차 일수. 앞으로 쓸 날도 센다. 휴일이 된 날의 기록은 뺀다 */
export function usedLeave(fy, records, holidays) {
  return Object.keys(records).filter((key) => {
    const { year, month } = parseKey(key);
    return records[key].leave === 'annual' && fiscalYear(year, month) === fy && isBusinessDay(key, holidays);
  }).length;
}
