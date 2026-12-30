// 백업 파일 만들기와 읽기 순수 함수. DOM과 localStorage에 접근하지 않는다.
// 파일은 { app, format, exportedAt, data } JSON이고 data는 저장 데이터(SPEC.md §4)와 같은 모양이다
import { daysInMonth, localIso, parseKey, timeToMinutes, todayKey } from './date.js';
import { DAY_MINUTES, LEAVE_LABELS, isDayOff } from './calc.js';

const APP = 'workcal';
const FORMAT = 1;
const DATA_VERSION = 2;

/** 백업 파일 이름과 내용. 마지막 백업 날짜는 이 기기의 값이라 넣지 않는다 */
export function makeBackup({ version, records, customHolidays }, now = new Date()) {
  const content = { app: APP, format: FORMAT, exportedAt: localIso(now), data: { version, records, customHolidays } };
  return { name: `workcal-backup-${todayKey(now)}.json`, text: `${JSON.stringify(content, null, 2)}\n` };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function isDate(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const { year, month, day } = parseKey(key);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** 기록 하나를 검사해 아는 필드만 옮긴다. 틀리면 null */
function readRecord(date, r) {
  if (!isDate(date) || !isObject(r) || r.date !== date) return null;
  const start = r.start ?? null;
  const end = r.end ?? null;
  const excludeMinutes = r.excludeMinutes ?? null;
  const leave = r.leave ?? null;
  if ((start === null) !== (end === null)) return null;
  if (start !== null && (timeToMinutes(start) === null || timeToMinutes(end) === null)) return null;
  if (excludeMinutes !== null && !(Number.isInteger(excludeMinutes) && excludeMinutes >= 0)) return null;
  const leaveMinutes = r.leaveMinutes ?? null;
  if (leave !== null && !Object.hasOwn(LEAVE_LABELS, leave)) return null;
  if (leaveMinutes !== null && !(Number.isInteger(leaveMinutes) && leaveMinutes > 0 && leaveMinutes <= DAY_MINUTES && leaveMinutes % 60 === 0)) return null;
  // 근무 시각은 하루를 통째로 쉰 날에만 없을 수 있다
  if (start === null && !isDayOff({ leave, leaveMinutes })) return null;
  return { date, start, end, excludeMinutes, leave, leaveMinutes, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '' };
}

/**
 * 백업 파일을 읽어 저장할 데이터로 바꾼다. 한 곳이라도 틀리면 일부만 가져오지 않고 사용자에게 보일 문구로 Error를 던진다
 * @param {string} text
 */
export function parseBackup(text) {
  let file;
  try {
    // 메모장 등으로 저장하면 붙는 BOM은 떼고 읽는다
    file = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('백업 파일이 아니거나 내용이 깨졌어요');
  }
  if (!isObject(file) || file.app !== APP || !isObject(file.data)) throw new Error('이 앱의 백업 파일이 아니에요');
  if (file.format !== FORMAT || file.data.version !== DATA_VERSION) {
    throw new Error('다른 버전의 앱에서 만든 파일이라 읽을 수 없어요. 앱을 업데이트해 주세요');
  }
  // 예전 파일에 있는 입사일은 더 쓰지 않으므로 읽지 않는다
  const { records, customHolidays } = file.data;
  if (!isObject(records) || !Array.isArray(customHolidays)) throw new Error('백업 파일의 내용이 빠져 있어요');

  /** @type {Record<string, any>} */
  const read = {};
  for (const [date, value] of Object.entries(records)) {
    const record = readRecord(date, value);
    if (!record) throw new Error(`백업 파일의 ${date} 기록이 잘못됐어요`);
    read[date] = record;
  }
  const holidays = customHolidays.map((h) => {
    if (!isObject(h) || !isDate(h.date) || typeof h.name !== 'string' || !h.name) throw new Error('백업 파일의 사용자 휴일이 잘못됐어요');
    return { date: h.date, name: h.name };
  });
  const exportedDate = String(file.exportedAt).slice(0, 10);
  return {
    exportedDate: isDate(exportedDate) ? exportedDate : null,
    data: { version: DATA_VERSION, records: read, customHolidays: holidays },
  };
}
