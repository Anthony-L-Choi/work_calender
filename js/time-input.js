// 시각 글자 칸(출근·퇴근·제외)의 입력 처리: 누르면 비우기, 0930 → 09:30, 다음 칸으로 넘기기
import { normalizeTime } from './date.js';

/** 칸의 값. 눌러서 비운 동안에는 원래 값으로 본다 @param {HTMLInputElement} input */
export function currentText(input) {
  return input.value || (document.activeElement === input ? input.dataset.prev ?? '' : '');
}

/**
 * 숫자와 ':'만 남기고, 숫자 4개를 치면 '0930' → '09:30'으로 바꾼다.
 * 지울 때는 콜론을 다시 넣지 않고, '09:'처럼 끝에 남은 콜론은 함께 지운다
 * @param {HTMLInputElement} input
 * @param {boolean} deleting
 */
function formatTyping(input, deleting) {
  const cleaned = input.value.replace(/[^\d:]/g, '');
  let next = cleaned;
  if (deleting) next = cleaned.replace(/:$/, '');
  else if (/^\d{4}$/.test(cleaned)) next = `${cleaned.slice(0, 2)}:${cleaned.slice(2)}`;
  // 값이 같으면 건드리지 않아 커서 위치를 지킨다
  if (next !== input.value) input.value = next;
}

/**
 * @param {HTMLInputElement[]} inputs 다음(Enter)으로 넘어가는 순서
 * @param {{onLeave: () => void, onDone: () => void}} options 칸을 벗어났을 때, 마지막 칸에서 완료(Enter)를 눌렀을 때
 */
export function initTimeInputs(inputs, { onLeave, onDone }) {
  const last = inputs[inputs.length - 1];

  /** 다음 시각 칸으로 옮긴다. 마지막 칸이면 칸에서 빠져 키보드를 닫는다 */
  const moveNext = (input) => {
    if (input === last) input.blur();
    else inputs[inputs.indexOf(input) + 1].focus();
  };

  for (const input of inputs) {
    input.addEventListener('input', (event) => {
      const deleting = (/** @type {InputEvent} */ (event).inputType ?? '').startsWith('delete');
      formatTyping(input, deleting);
      // 'HH:MM'을 다 쳤고 올바른 시각이면 다음 칸으로. 틀린 값이면 머물러 고치게 한다.
      // 마지막 칸(제외)은 다 쳐도 키보드를 닫지 않는다 (완료 키를 눌러야 닫힌다)
      if (!deleting && input !== last && /^\d{2}:\d{2}$/.test(input.value) && normalizeTime(input.value)) moveNext(input);
    });

    // 키보드의 다음(Enter): 다음 칸으로 옮긴다. 마지막 칸의 완료(Enter): 키보드를 닫고 onDone
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      moveNext(input);
      // blur에서 '930' 같은 값을 '09:30'으로 맞춘 뒤 부른다
      if (input === last) onDone();
    });

    // 칸을 누르면 비워서 처음부터 치게 하고, 원래 값은 안내 글자로 보여준다
    input.addEventListener('focus', () => {
      input.dataset.prev = input.value;
      input.placeholder = input.value || '00:00';
      input.value = '';
    });
    // 벗어날 때 비어 있으면 원래 값으로 되돌리고, '9:30', '930'도 '09:30'으로 맞춘다.
    // 읽을 수 없는 값은 그대로 두고 저장할 때 오류를 보여준다
    input.addEventListener('blur', () => {
      if (input.value === '') input.value = input.dataset.prev ?? '';
      input.placeholder = '00:00';
      const normalized = normalizeTime(input.value);
      if (normalized) input.value = normalized;
      onLeave();
    });
  }
}
