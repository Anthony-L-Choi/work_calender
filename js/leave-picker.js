// 연차·휴가 고르기 창: 연차는 1시간, 휴가는 2시간 단위. 누르면 바로 시트에 들어가고 창이 닫힌다 (저장은 시트에서 한다)
import { parseKey } from './date.js';
import { initDialog, openDialog } from './dialog.js';

const $ = (id) => document.getElementById(id);
const dialog = /** @type {HTMLDialogElement} */ ($('leave-dialog'));
/** data-leave(annual·vacation·dday, 없음은 빈 값)와 data-hours를 가진 버튼들 */
const chips = /** @type {HTMLButtonElement[]} */ ([...dialog.querySelectorAll('[data-leave]')]);

/** @param {{date: string, showDDay: boolean, leave: string|null, minutes: number}} options 지금 고른 것을 표시해 연다 */
export function openLeavePicker({ date, showDDay, leave, minutes }) {
  const { month, day } = parseKey(date);
  $('leave-dialog-title').textContent = `${month}월 ${day}일 연차·휴가`;
  $('leave-dday').hidden = !showDDay;
  for (const chip of chips) {
    const same = (chip.dataset.leave || null) === leave && Number(chip.dataset.hours ?? 0) * 60 === minutes;
    chip.setAttribute('aria-pressed', String(same));
  }
  openDialog(dialog);
}

/** @param {(next: {leave: string|null, leaveMinutes: number|null}) => void} onPick */
export function initLeavePicker(onPick) {
  initDialog(dialog);
  for (const chip of chips) {
    chip.addEventListener('click', () => {
      dialog.close();
      onPick({ leave: chip.dataset.leave || null, leaveMinutes: Number(chip.dataset.hours ?? 0) * 60 || null });
    });
  }
}
