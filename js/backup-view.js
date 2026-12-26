// 설정의 백업 칸: 내보내기(파일 저장)와 가져오기(파일 고르기 → 내용 확인 → 모두 바꾸기)
import { parseKey, todayKey } from './date.js';
import { makeBackup, parseBackup } from './backup.js';
import { loadData, replaceData, saveBackupDate } from './store.js';

const $ = (id) => document.getElementById(id);
const fileInput = /** @type {HTMLInputElement} */ ($('backup-file'));
const cap = /** @type {any} */ (window).Capacitor;
const native = typeof cap?.nativePromise === 'function';

/** 고른 파일의 내용. [가져오기]로 확정할 때까지 붙잡아 둔다 */
let picked = /** @type {ReturnType<typeof parseBackup> | null} */ (null);

function daysAgo(date) {
  const at = (key) => {
    const { year, month, day } = parseKey(key);
    return new Date(year, month - 1, day).getTime();
  };
  const n = Math.round((at(todayKey()) - at(date)) / 86400000);
  return n === 0 ? '오늘' : n > 0 ? `${n}일 전` : '';
}

function showMessage(text, error = false) {
  const message = $('backup-message');
  message.textContent = text;
  message.classList.toggle('error', error);
}

/** 마지막 백업 날짜를 그리고, 열려 있던 확인 칸과 문구를 지운다 */
export function renderBackupPanel() {
  const { backupDate } = loadData();
  const ago = backupDate ? daysAgo(backupDate) : '';
  $('backup-last').textContent = backupDate ? `마지막 백업 ${backupDate}${ago && ` (${ago})`}` : '아직 백업한 적이 없어요';
  picked = null;
  $('backup-confirm').hidden = true;
  showMessage('');
}

/** 파일로 저장한다. 저장 창에서 취소하면 false */
async function saveFile({ name, text }) {
  if (native) {
    // APK의 웹 화면은 파일을 내려받지 못해, 안드로이드 저장 창을 띄운다 (BackupPlugin)
    const result = await cap.nativePromise('BackupFile', 'save', { name, text });
    return result?.saved === true;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

async function exportBackup() {
  try {
    if (!await saveFile(makeBackup(loadData()))) return;
    saveBackupDate(todayKey());
    renderBackupPanel();
    showMessage('백업 파일을 저장했어요');
  } catch {
    showMessage('파일을 저장하지 못했어요. 다른 폴더를 골라 다시 해 보세요', true);
  }
}

function describe({ records, customHolidays, hireDate }) {
  const dates = Object.keys(records).sort();
  const span = dates.length > 0 ? ` (${dates[0]} ~ ${dates[dates.length - 1]})` : '';
  return `기록 ${dates.length}일${span}, 사용자 휴일 ${customHolidays.length}개, 입사일 ${hireDate ?? '없음'}`;
}

async function readPicked() {
  const file = fileInput.files?.[0];
  // 같은 파일을 다시 골라도 change가 오게 비운다
  const text = file ? await file.text().catch(() => '') : null;
  fileInput.value = '';
  if (text === null) return;
  renderBackupPanel();
  try {
    picked = parseBackup(text);
  } catch (error) {
    showMessage(/** @type {Error} */ (error).message, true);
    return;
  }
  $('backup-new').textContent = `${picked.exportedDate ? `${picked.exportedDate} 백업: ` : ''}${describe(picked.data)}`;
  $('backup-now').textContent = describe(loadData());
  $('backup-confirm').hidden = false;
  $('backup-confirm').scrollIntoView({ block: 'nearest' });
}

/** @param {{onReplace: () => void}} options 가져온 뒤 화면을 모두 다시 그린다 */
export function initBackup({ onReplace }) {
  $('backup-export').addEventListener('click', exportBackup);
  $('backup-import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', readPicked);
  $('backup-cancel').addEventListener('click', renderBackupPanel);
  $('backup-apply').addEventListener('click', () => {
    if (!picked) return;
    replaceData({ ...picked.data, backupDate: picked.exportedDate });
    onReplace();
    renderBackupPanel();
    showMessage('가져왔어요');
  });
}
