// @ts-check
//! 左栏的两处：左上角机名标（小之眼方块 + 窄体大写字样，挂载位 `sidebar.brand`），
//! 左下角账号那一行（方头像 initials、名字、下拉角标，点了打开设置的「用户身份」，挂载位 `sidebar.actions`）。

/** @param {string} cls @param {string} [label] */
const span = (cls, label) => {
  const e = document.createElement('span');
  e.className = cls;
  if (label) e.setAttribute('aria-label', label);
  return e;
};

/** 左上角的机名标 */
export function brand() {
  const el = document.createElement('div');
  el.className = 'moss-brand';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'MOSS');
  el.append(span('moss-brand-eye'), span('moss-brand-word', 'MOSS'));
  el.querySelector('.moss-brand-word').textContent = 'MOSS · 550W';
  return el;
}

/** 左下角的账号那一行 @param {any} ctx */
export function account(ctx) {
  const name = span('moss-account-name');
  const initial = span('moss-account-mark');
  const chev = span('moss-account-chev', '⌄');
  chev.textContent = '⌄';
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'moss-account';
  el.append(initial, name, chev);
  el.addEventListener('click', () => ctx.settings?.open?.('user'));
  const me = ctx.host?.avatar ?? null;
  let letter = '';
  const face = () => {
    const img = me?.get?.() ?? null;
    initial.classList.toggle('is-pic', !!img);
    if (img) {
      const pic = document.createElement('img');
      pic.src = img;
      pic.alt = '';
      initial.replaceChildren(pic);
    } else initial.textContent = letter;
  };
  me?.watch?.(face);
  const load = () => ctx.core.request('config.get', { keys: ['profile.name'] }).then((/** @type {any} */ got) => {
    const who = got?.items?.['profile.name']?.value;
    name.textContent = typeof who === 'string' && who.trim() ? who.trim() : '你';
    letter = [...name.textContent][0]?.toUpperCase() ?? '';
    face();
  }).catch(() => { name.textContent = '你'; letter = '你'; face(); });
  return { el, load };
}
