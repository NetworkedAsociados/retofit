import { h, icon, field, safe } from '../ui.js';
import * as api from '../api.js';
import { legal } from '../common.js';
/** `invite`: hace falta código de invitación para crear cuenta. `code`: el que venía en el enlace recibido. */
export default function authView({ signup, invite, inviteCode = '', done }) {
  let mode = signup && inviteCode ? 'register' : 'login'; const box = h('div.auth-box');
  const draw = () => {
    const email = h('input', { type: 'email', autocomplete: 'email', required: true, inputmode: 'email' }), pass = h('input', { type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password', required: true, minlength: mode === 'login' ? 1 : 10 }), code = h('input', { type: 'text', autocomplete: 'off', placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX' }), inv = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, required: true, maxlength: 60, placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX', value: inviteCode }), err = h('p.small', { role: 'alert', style: 'color:var(--bad);min-height:1.4em' }), btn = h('button.btn.primary.lg.block', { type: 'submit' }, { login: 'Entrar', register: 'Crear mi cuenta', recover: 'Cambiar contraseña' }[mode]);
    const submit = async e => { e.preventDefault(); err.textContent = ''; btn.disabled = true;
      try { const r = await api[mode]({ email: email.value, password: pass.value, code: code.value, invite: inv.value }); if (r.recoveryCode) showCode(r); else done(r.user); }
      catch (x) { err.textContent = x.message; btn.disabled = false; } };
    box.replaceChildren(h('div.brand', icon('sun', 34), 'Reto Diario Net'), h('p.lead', 'Planifica, ejecuta, mide y mejora. Un día a la vez.'), h('span.house', 'Una app de ', h('b', 'NetworkedAPP')),
      h('form.card.form', { onsubmit: submit }, h('h2', { login: 'Entra a tu espacio', register: 'Crea tu espacio', recover: 'Recupera tu acceso' }[mode]), field('Correo', email, mode === 'register' && invite && 'El mismo correo al que te invitaron.'), mode === 'register' && invite && field('Código de invitación', inv, 'Te lo envió quien te invitó.'), mode === 'recover' && field('Código de recuperación', code, 'Lo recibiste al crear la cuenta.'), field(mode === 'recover' ? 'Nueva contraseña' : 'Contraseña', pass, mode !== 'login' && 'Mínimo 10 caracteres. Una frase larga es mejor que símbolos raros.'), err, btn, mode === 'register' && h('p.tiny', 'Al crear tu cuenta confirmas que eres mayor de 18 años y aceptas las condiciones de uso y la política de privacidad.')),
      h('div.row.wrap.between', { style: 'margin-top:14px' }, mode !== 'login' ? h('button.linkish', { type: 'button', onclick: () => { mode = 'login'; draw(); } }, 'Ya tengo cuenta') : signup ? h('button.linkish', { type: 'button', onclick: () => { mode = 'register'; draw(); } }, 'Crear una cuenta') : h('span.tiny', 'El registro está cerrado en este servidor.'), mode === 'login' && h('button.linkish', { type: 'button', onclick: () => { mode = 'recover'; draw(); } }, 'Olvidé mi contraseña')), legal());
    setTimeout(() => email.focus(), 30);
  };
  const showCode = r => { const ck = h('input', { type: 'checkbox' }), go = h('button.btn.primary.lg.block', { type: 'button', disabled: true, onclick: () => done(r.user) }, 'Continuar'); ck.onchange = () => { go.disabled = !ck.checked; };
    box.replaceChildren(h('div.brand', icon('sun', 34), 'Reto Diario Net'), h('div.card.form', h('h2', 'Guarda tu código de recuperación'), h('p.muted', 'Es la única forma de recuperar tu cuenta si olvidas la contraseña. Este servidor no envía correos, así que no hay otro camino. Cada código sirve una sola vez.'), h('div.code', r.recoveryCode), h('button.btn', { type: 'button', onclick: safe(async e => { await navigator.clipboard.writeText(r.recoveryCode); e.target.textContent = 'Copiado'; }) }, 'Copiar'), h('label.row', ck, 'Ya lo guardé en un lugar seguro'), go)); };
  draw(); return h('div.auth', box);
}
