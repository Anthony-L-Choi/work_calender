// 아래에서 올라오는 창(<dialog>) 여닫기. ✕·바깥·Esc·휴대폰 뒤로가기로 닫힌다

/** 창을 열고, 뒤로가기로 창만 닫히게 기록을 하나 쌓는다 (설정 화면과 같은 방식) @param {HTMLDialogElement} dialog */
export function openDialog(dialog) {
  dialog.showModal();
  dialog.scrollTop = 0;
  history.pushState({ ...history.state, dialog: true }, '');
}

/** 창마다 처음에 한 번 부른다 @param {HTMLDialogElement} dialog */
export function initDialog(dialog) {
  dialog.querySelector('.dialog-close')?.addEventListener('click', () => dialog.close());
  // 창 바깥(어두운 배경)을 누르면 닫는다
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  // 뒤로가기가 아닌 방법으로 닫았으면 쌓아 둔 기록을 되돌린다
  dialog.addEventListener('close', () => {
    if (history.state?.dialog) history.back();
  });
  window.addEventListener('popstate', () => {
    if (dialog.open) dialog.close();
  });
}
