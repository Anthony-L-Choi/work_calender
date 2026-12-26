// localStorage 접근은 이 파일에서만 한다. 키: workcal.v1 (형식은 SPEC.md §4)
import { localIso } from './date.js';

const KEY = 'workcal.v1';

const VERSION = 2;

function empty() {
  return { version: VERSION, records: {}, customHolidays: [], hireDate: null, backupDate: null };
}

/**
 * version 1 → 2: 휴게가 자동으로 빠지게 되면서, 옛 기본 기록(08:00~17:20, 제외 80분)을
 * 새 기본 기록(08:00~17:00, 제외 0분)으로 바꾼다. 둘 다 일 근무 8:00이다. 직접 고친 기록은 그대로 둔다
 */
function migrate(data) {
  if (data.version === 1) {
    for (const record of Object.values(data.records ?? {})) {
      if (record.start === '08:00' && record.end === '17:20' && record.excludeMinutes === 80 && !record.leave) {
        record.end = '17:00';
        record.excludeMinutes = 0;
      }
    }
    data.version = VERSION;
    saveData(data);
  }
  return data;
}

/** 저장된 전체 데이터. 없거나 깨졌으면 빈 데이터 */
export function loadData() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (parsed && (parsed.version === 1 || parsed.version === VERSION)) return migrate({ ...empty(), ...parsed });
  } catch {
    // 깨진 값은 빈 데이터로 시작한다
  }
  return empty();
}

function saveData(data) {
  localStorage.setItem(KEY, JSON.stringify(data));
}

export function getRecord(date) {
  return loadData().records[date] ?? null;
}

/**
 * 같은 날짜의 기록을 통째로 덮어쓴다.
 * @param {{date: string, start: string|null, end: string|null, excludeMinutes: number|null, leave: string|null}} input
 */
export function saveRecord({ date, start, end, excludeMinutes, leave }) {
  const data = loadData();
  data.records[date] = { date, start, end, excludeMinutes, leave, updatedAt: localIso() };
  saveData(data);
}

/** 연차를 계산할 입사일. null이면 계산하지 않는다 @param {string|null} hireDate */
export function saveHireDate(hireDate) {
  saveData({ ...loadData(), hireDate });
}

/** 마지막으로 백업한 날 @param {string} backupDate */
export function saveBackupDate(backupDate) {
  saveData({ ...loadData(), backupDate });
}

/** 백업에서 가져온 데이터로 모두 바꾼다 (검사는 backup.js가 먼저 한다) */
export function replaceData(data) {
  saveData({ ...empty(), ...data });
}

/** 같은 날짜가 있으면 이름을 바꾼다 */
export function addCustomHoliday(date, name) {
  const data = loadData();
  data.customHolidays = data.customHolidays.filter((h) => h.date !== date);
  data.customHolidays.push({ date, name });
  data.customHolidays.sort((a, b) => a.date.localeCompare(b.date));
  saveData(data);
}

export function removeCustomHoliday(date) {
  const data = loadData();
  data.customHolidays = data.customHolidays.filter((h) => h.date !== date);
  saveData(data);
}
