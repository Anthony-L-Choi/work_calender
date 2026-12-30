// 요약 카드 토글팁: 칸을 누르면 그 값이 어떻게 나왔는지 지금 숫자로 설명하는 말풍선을 칸 아래에 띄운다.
// 브라우저 Popover API(popover="auto")가 바깥 누르기·Esc·뒤로가기로 닫아 준다 (light dismiss)
import { formatLeave, formatMinutes, formatSignedMinutes } from './date.js';

const tip = /** @type {HTMLElement} */ (document.getElementById('tip'));
const buttons = /** @type {HTMLButtonElement[]} */ ([...document.querySelectorAll('.stat')]);
const MARGIN = 8;

/** @type {Record<string, any>|null} 마지막으로 그린 월 요약 (monthSummary 결과) */
let summary = null;
/** @type {HTMLButtonElement|null} 말풍선을 연(열려는) 칸 */
let current = null;

const signed = (m) => (m === null ? '—' : formatSignedMinutes(m));
const leaveNote = (s) => (s.leaveMinutes > 0 ? ` 필수는 연차·휴가 ${formatMinutes(s.leaveMinutes)}을 뺀 값이에요.` : '');

/**
 * 칸마다 제목·본문(공식과 지금 숫자)·각주
 * @param {string} key
 * @param {Record<string, any>} s
 * @returns {{title: string, body: string, note: string}}
 */
export function tipContent(key, s) {
  switch (key) {
    case 'current':
      return {
        title: '어제까지',
        body: s.currentOvertimeMinutes === null
          ? '아직 지난 근무일이 없어 계산할 값이 없어요.'
          : `어제까지 근무일마다 (근무시간 − 그날 몫)을 더한 값 = ${signed(s.currentOvertimeMinutes)}`,
        note: '그날 몫은 보통 8:00이고 연차·휴가를 쓴 만큼 줄어요. D-Day는 근무 0이라 그날 몫만큼 부족으로 잡혀요.',
      };
    case 'today':
      return {
        title: '오늘까지',
        body: s.todayOvertimeMinutes === null
          ? '아직 지난 근무일이 없어 계산할 값이 없어요.'
          : `어제까지 ${signed(s.currentOvertimeMinutes ?? 0)}에 오늘 (근무시간 − 그날 몫)을 더한 값 = ${signed(s.todayOvertimeMinutes)}`,
        note: '오늘 퇴근 시각을 아직 안 넣었으면 17:00에 퇴근한다고 보고 계산해요. 오늘이 쉬는 날이면 어제까지와 같아요.',
      };
    case 'overtime':
      return {
        title: '예상',
        body: `채운 ${formatMinutes(s.filledMinutes)} − 필수 ${formatMinutes(s.requiredMinutes)} = ${signed(s.overtimeMinutes)}`,
        note: '남은 날도 지금 기록(입력 안 한 날은 기본 8:00)대로 일한다고 보고 그 달 전체를 계산해요.' + leaveNote(s),
      };
    case 'open':
      return {
        title: '미입력일',
        body: `남은 근무일 ${s.remainingDays}일 중 아직 기본값(08:00~17:00) 그대로인 날이 ${s.openDays}일이에요.`,
        note: '달력에 점선으로 보이는 날이에요. 시각을 고쳐 저장하면 빠지고, 하루 평균은 미입력일에만 나눠요. 남은 근무일에서 하루 연차·휴가와 D-Day는 빼요.',
      };
    case 'final':
      return {
        title: '최종 초과',
        body: `채운 ${formatMinutes(s.filledMinutes)} − 필수 ${formatMinutes(s.requiredMinutes)} = ${signed(s.overtimeMinutes)}`,
        note: '입력하지 않은 날은 기본 8:00으로 계산해요. D-Day는 근무 0이고 필수 시간은 줄지 않아요.' + leaveNote(s),
      };
    case 'filled':
      return {
        title: '채운 시간',
        body: `근무일 ${s.businessDays}일의 근무시간을 모두 더하면 ${formatMinutes(s.filledMinutes)}`,
        note: '달력의 점선 칸은 입력하지 않아 기본값(08:00~17:00)으로 계산한 날이에요.',
      };
    case 'annual':
      return {
        title: '연차',
        body: s.annualMinutes === 0 ? '이 달에는 연차가 없어요.'
          : `연차 ${formatLeave(s.annualMinutes, '개')}만큼 필수 시간이 ${formatMinutes(s.annualMinutes)} 줄었어요.`,
        note: '시간으로 쓴 연차는 8시간이 모이면 1개로 세요.',
      };
    case 'vacation':
      return {
        title: '휴가',
        body: s.vacationMinutes === 0 ? '이 달에는 휴가가 없어요.'
          : `휴가 ${formatLeave(s.vacationMinutes, '일')}만큼 필수 시간이 ${formatMinutes(s.vacationMinutes)} 줄었어요.`,
        note: '연차가 아닌 휴가예요. 연차 개수에는 넣지 않아요.',
      };
    case 'entered':
      return {
        title: '입력한 날',
        body: `근무일 ${s.businessDays}일 중 직접 입력한 날이 ${s.enteredDays}일이에요.`,
        note: '나머지는 기본값(08:00~17:00, D-Day는 0)으로 계산했고 달력에 점선으로 보여요.',
      };
    default: {
      const fixed = s.filledMinutes - s.openMinutes;
      return {
        title: '미입력일 평균',
        body: s.dailyAverage === null
          ? '남은 근무일을 모두 입력해서 나눌 날이 없어요.'
          : `(필수 ${formatMinutes(s.requiredMinutes)} − 입력한 날 ${formatMinutes(fixed)}) ÷ ${s.openDays}일 = 하루 ${formatMinutes(s.dailyAverage)}`,
        note: '입력한 날은 지난날과 미리 고쳐 둔 날의 합이에요. 분 단위로 올림해요.',
      };
    }
  }
}

function fill() {
  if (!summary || !current) return;
  const { title, body, note } = tipContent(current.dataset.tip || '', summary);
  const parts = [['tip-title', title], ['tip-body', body], ['tip-note', note]];
  tip.replaceChildren(...parts.map(([className, textContent]) => Object.assign(document.createElement('p'), { className, textContent })));
}

/** 칸 아래 가운데에 두되 화면 밖으로 나가지 않게 안쪽으로 민다. 꼬리(캐럿)는 칸 가운데를 가리킨다 */
function place() {
  if (!current) return;
  const rect = current.getBoundingClientRect();
  const width = tip.offsetWidth;
  const center = rect.left + rect.width / 2;
  const left = Math.min(Math.max(center - width / 2, MARGIN), window.innerWidth - width - MARGIN);
  tip.style.top = `${rect.bottom + MARGIN}px`;
  tip.style.left = `${left}px`;
  tip.style.setProperty('--caret-x', `${center - left}px`);
}

/** @param {HTMLButtonElement|null} open */
function markExpanded(open) {
  for (const button of buttons) button.setAttribute('aria-expanded', String(button === open));
}

/** 요약을 다시 그릴 때마다 부른다. 말풍선이 열려 있으면 새 숫자로 바꾼다 */
export function updateTips(s) {
  summary = s;
  if (tip.matches(':popover-open')) fill();
}

export function initTips() {
  if (typeof tip.showPopover !== 'function') return; // Popover API가 없으면 칸은 그냥 값만 보인다
  for (const button of buttons) {
    // popovertarget은 칸 버튼을 말풍선의 주인(invoker)으로 묶어, 다른 칸을 눌러도 light dismiss로 닫히지 않게 한다.
    // 여닫기는 여기서 직접 한다: 같은 칸이면 닫고, 다른 칸이면 내용과 위치만 바꾼다 (한 번에 전환)
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const open = tip.matches(':popover-open');
      if (open && current === button) {
        tip.hidePopover();
        return;
      }
      current = button;
      fill();
      if (!open) {
        tip.showPopover();
        return;
      }
      markExpanded(button);
      place();
    });
  }
  tip.addEventListener('toggle', (event) => {
    const open = /** @type {ToggleEvent} */ (event).newState === 'open';
    markExpanded(open ? current : null);
    if (open) place();
  });
  // 화면 크기가 바뀌거나(키보드·회전) 화면이 밀리면 말풍선 위치가 어긋나므로 닫는다
  window.addEventListener('resize', () => tip.hidePopover());
}
