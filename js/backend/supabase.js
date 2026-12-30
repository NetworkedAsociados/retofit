// Supabase como servidor: cuentas (Auth), datos (funciones SQL de supabase/cenit.sql) y adjuntos (Storage).
// Sin bibliotecas: se habla con sus API por fetch. La sesión se guarda en este dispositivo y se renueva sola.
const MSG = {
  out: 'Tu sesión terminó. Vuelve a entrar.',
  net: 'Sin conexión con el servidor. Tus cambios quedan guardados en este dispositivo.',
  any: 'Algo salió mal. Inténtalo de nuevo.',
  busy: 'Demasiados intentos. Espera unos minutos y vuelve a probar.',
  setup: 'Falta preparar la base de datos de Reto Diario Net en Supabase (ejecuta supabase/cenit.sql en el SQL Editor).'
};
const AUTH = {
  invalid_credentials: 'El correo o la contraseña no coinciden.',
  user_already_exists: 'Ya existe una cuenta con ese correo.', email_exists: 'Ya existe una cuenta con ese correo.',
  weak_password: 'La contraseña debe tener al menos 10 caracteres.',
  email_not_confirmed: 'Confirma tu correo antes de entrar: abre el mensaje que te enviamos.',
  signup_disabled: 'El registro de cuentas nuevas está cerrado en este servidor.',
  invite: 'El correo o el código de invitación no coinciden. Usa el mismo correo al que te invitaron y el último código que recibiste.',
  email_address_invalid: 'Escribe un correo válido.', validation_failed: 'Revisa el correo y la contraseña.',
  same_password: 'La nueva contraseña debe ser distinta de la actual.',
  over_request_rate_limit: MSG.busy, over_email_send_rate_limit: MSG.busy
};
const BUCKET = 'cenit';
const FILES = 'No se pudieron borrar tus fotos y archivos, así que tu cuenta sigue igual. Revisa tu conexión e inténtalo de nuevo.';
const err = (message, status, more) => Object.assign(new Error(message), { status }, more);

export function create(cfg, env = {}) {
  const base = String(cfg.url || '').replace(/\/+$/, ''), key = cfg.key;
  const mem = env.storage || localStorage, doFetch = env.fetch || ((...a) => fetch(...a));
  const locks = 'locks' in env ? env.locks : globalThis.navigator?.locks;
  const KEY = 'cenit.sb';
  const read = () => { try { const s = JSON.parse(mem.getItem(KEY)); return s?.access_token && s.user?.id ? s : null; } catch { return null; } };
  let ses = read();
  const save = d => {
    ses = d ? { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: { id: d.user.id, email: d.user.email } } : null;
    try { if (ses) mem.setItem(KEY, JSON.stringify(ses)); else mem.removeItem(KEY); } catch {}
  };
  const alive = s => s.expires_at * 1000 - Date.now() > 60000;
  if (!env.storage && typeof addEventListener === 'function') addEventListener('storage', e => { if (e.key === KEY) ses = read(); }); // otra pestaña entró o salió

  async function call(method, path, { body, raw, token, headers, cache } = {}) {
    try {
      return await doFetch(base + path, { method, ...(cache ? { cache } : {}), headers: { apikey: key, Authorization: `Bearer ${token || key}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined) });
    } catch { throw err(MSG.net, undefined, { network: true }); }
  }
  const authErr = (r, d) => err(/código de invitación/i.test(d?.msg || d?.message || '') ? AUTH.invite : AUTH[d?.error_code] || (r.status === 429 ? MSG.busy : /already registered/i.test(d?.msg || '') ? AUTH.user_already_exists : /invalid login/i.test(d?.msg || d?.error_description || '') ? AUTH.invalid_credentials : MSG.any), r.status === 429 ? 429 : 400);

  /** Cambia el token de acceso por uno nuevo. `bad` es el que acaba de ser rechazado (si lo hubo). */
  async function renew(bad) {
    const run = async () => {
      const cur = read(); // otra pestaña pudo renovarlo ya
      if (!cur) { ses = null; throw err(MSG.out, 401); }
      ses = cur;
      if (cur.access_token !== bad && alive(cur)) return;
      const r = await call('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: cur.refresh_token } });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.access_token) return save(d);
      if (r.status >= 500 || r.status === 429) throw err(MSG.net, r.status, { network: true }); // pasajero: se reintenta
      save(null); throw err(MSG.out, 401);
    };
    await (locks ? locks.request(KEY, run) : run());
    return ses.access_token;
  }
  async function token() { if (!ses) throw err(MSG.out, 401); return alive(ses) ? ses.access_token : renew(); }
  /** Petición con la sesión de la persona; si el token fue rechazado, lo renueva y reintenta una vez. */
  async function authed(method, path, opts = {}) {
    let t = await token(), r = await call(method, path, { ...opts, token: t });
    const stale = async () => r.status === 401 || ((r.status === 400 || r.status === 403) && /jwt|token is expired/i.test(await r.clone().text().catch(() => '')));
    if (await stale()) { t = await renew(t); r = await call(method, path, { ...opts, token: t }); }
    return r;
  }
  async function rpc(fn, args, anon) {
    const r = anon ? await call('POST', `/rest/v1/rpc/${fn}`, { body: args }) : await authed('POST', `/rest/v1/rpc/${fn}`, { body: args });
    const d = await r.json().catch(() => null);
    if (!r.ok) {
      if (d?.code === '23503') { save(null); throw err(MSG.out, 401); } // la cuenta ya no existe
      if (r.status === 401) throw err(MSG.out, 401);
      if (d?.code === 'PGRST202' || r.status === 404) throw err(MSG.setup, 500);
      throw err(d?.code === 'P0001' && d.message ? d.message : r.status === 429 ? MSG.busy : MSG.any, r.status);
    }
    if (d?.error) throw err(d.error, 400);
    return d || {};
  }
  function creds({ email, password }) {
    email = String(email || '').trim().toLowerCase(); password = String(password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw err('Escribe un correo válido.', 400);
    if (password.length < 10 || password.length > 72) throw err('La contraseña debe tener entre 10 y 72 caracteres.', 400);
    return { email, password };
  }
  /** Tras entrar: prepara la ficha de la cuenta; la primera vez devuelve el código de recuperación. */
  async function begin(d) {
    save(d);
    try { const r = await rpc('cenit_start', {}); return { user: ses.user, ...(r.recoveryCode ? { recoveryCode: r.recoveryCode } : {}) }; }
    catch (e) { save(null); throw e; }
  }
  async function signIn(email, password, wrong = AUTH.invalid_credentials) {
    const r = await call('POST', '/auth/v1/token?grant_type=password', { body: { email: String(email || '').trim().toLowerCase(), password: String(password || '') } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.access_token) throw d.error_code === 'invalid_credentials' || /invalid login/i.test(d.msg || d.error_description || '') ? err(wrong, 401) : authErr(r, d);
    return d;
  }
  const mine = (id, owner = ses.user.id) => { if (!/^[\w-]{1,64}$/.test(String(id)) || !/^[\w-]{1,64}$/.test(owner)) throw err('Ese archivo ya no existe.', 404); return `/storage/v1/object/${BUCKET}/${owner}/${id}`; };
  async function fileBlob(f, owner) { // `owner`: la persona a la que se entrena, si las fotos son suyas
    await token(); const r = await authed('GET', mine(f.id, owner).replace(`/object/${BUCKET}/`, `/object/authenticated/${BUCKET}/`), { cache: 'no-store' }); // no deja copia en la memoria del navegador
    if (!r.ok) throw r.status >= 500 || r.status === 429 ? err(MSG.net, r.status) : err(r.status === 401 ? MSG.out : 'Ese archivo ya no existe.', r.status === 401 ? 401 : 404);
    return r.blob();
  }

  return {
    session: () => ses,
    async health() {
      try { const r = await call('GET', '/auth/v1/settings'), d = await r.json(); return { ok: r.ok, signup: d.disable_signup !== true, invite: !!cfg.invite, dev: !!cfg.dev }; }
      catch { return { dev: !!cfg.dev }; }
    },
    async me() {
      if (!ses) throw err(MSG.out, 401);
      const r = await authed('GET', '/auth/v1/user');
      if ([401, 403, 404].includes(r.status)) { save(null); throw err(MSG.out, 401); }
      if (!r.ok) throw err(MSG.net, r.status, { network: true });
      const u = await r.json(); save({ ...ses, user: u });
      return { user: ses.user };
    },
    async register(b) {
      const c = creds(b), invite = String(b.invite || '').trim().slice(0, 60);
      if (cfg.invite && !invite) throw err('Escribe el código de invitación que te enviaron.', 400);
      const r = await call('POST', '/auth/v1/signup', { body: { ...c, data: { app: 'cenit', ...(invite ? { invitacion: invite } : {}) } } }), d = await r.json().catch(() => ({}));
      if (!r.ok) throw authErr(r, d);
      if (!d.access_token) throw err('Te enviamos un correo para confirmar la cuenta. Ábrelo y después entra con tu contraseña.', 202);
      return begin(d);
    },
    async login(b) { return begin(await signIn(b.email, b.password)); },
    async recover(b) {
      const c = creds(b), r = await rpc('cenit_recover', { p_email: c.email, p_code: String(b.code || ''), p_password: c.password }, true);
      save(await signIn(c.email, c.password));
      return { user: ses.user, recoveryCode: r.recoveryCode };
    },
    async logout() { const t = ses?.access_token; save(null); if (t) await call('POST', '/auth/v1/logout?scope=local', { token: t }).catch(() => {}); return { ok: true }; },
    sync: b => rpc('cenit_sync', { p_since: b.since || 0, p_ops: b.ops || [] }),
    async changePassword(b) {
      const { password } = creds({ email: (await token(), ses.user.email), password: b.password });
      save(await signIn(ses.user.email, b.current, 'La contraseña actual no es correcta.')); // comprueba la actual
      const r = await authed('PUT', '/auth/v1/user', { body: { password } });
      if (!r.ok) throw authErr(r, await r.json().catch(() => ({})));
      await call('POST', '/auth/v1/logout?scope=others', { token: ses.access_token }).catch(() => {});
      return { ok: true };
    },
    /** Comprueba la contraseña sin cambiar la sesión actual: la que se abre para comprobar se cierra enseguida. */
    async checkPassword(password) {
      await token(); const d = await signIn(ses.user.email, password, 'La contraseña no es correcta.');
      await call('POST', '/auth/v1/logout?scope=local', { token: d.access_token }).catch(() => {});
      return { ok: true };
    },
    /** Lee (nunca escribe) una tabla de RETOFIT, solo las filas de la persona que tiene la sesión. */
    async retofit(table, select = '*', extra = '') {
      await token(); const r = await authed('GET', `/rest/v1/${table}?select=${select}&cliente_id=eq.${ses.user.id}${extra}`), d = await r.json().catch(() => null);
      if (!r.ok || !Array.isArray(d)) throw err(r.status === 401 ? MSG.out : r.status === 404 ? 'RETOFIT no está en este servidor.' : 'No se pudo leer RETOFIT. Inténtalo de nuevo.', r.status);
      return d;
    },
    async deleteAccount(b) {
      await token(); save(await signIn(ses.user.email, b.password, 'La contraseña no es correcta.'));
      for (let n = 0; n < 50; n++) { // primero los adjuntos: no se borran solos con la cuenta
        const r = await authed('POST', `/storage/v1/object/list/${BUCKET}`, { body: { prefix: ses.user.id, limit: 100, offset: 0 } });
        const list = r.ok ? await r.json().catch(() => null) : null;
        if (!list) throw err(FILES, r.status);
        if (!list.length) break;
        const d = await authed('DELETE', `/storage/v1/object/${BUCKET}`, { body: { prefixes: list.map(o => `${ses.user.id}/${o.name}`) } });
        if (!d.ok) throw err(FILES, d.status);
      }
      const r = await rpc('cenit_delete_account', { p_password: String(b.password || '') });
      const t = ses?.access_token; save(null);
      if (r.kept && t) await call('POST', '/auth/v1/logout?scope=global', { token: t }).catch(() => {}); // el usuario sigue existiendo: se cierran sus sesiones
      return { ok: true, kept: !!r.kept };
    },
    async upload(file) {
      await token(); const id = crypto.randomUUID();
      const r = await authed('POST', mine(id), { raw: file, headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' } });
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        if (r.status === 401) throw err(MSG.out, 401);
        if (r.status === 413 || d.statusCode === '413') throw err('El archivo supera 8 MB.', 413);
        if (/row-level security/i.test(d.message || '')) throw err('Alcanzaste el espacio máximo para archivos (50 MB). Elimina alguno que no uses.', 413);
        if (/bucket/i.test(d.message || d.error || '')) throw err(MSG.setup, 500);
        throw err('No se pudo subir el archivo. Inténtalo de nuevo.', r.status);
      }
      return { id, name: String(file.name || 'archivo').replace(/[\x00-\x1f"\\/]/g, '_').slice(0, 150), size: file.size };
    },
    async removeFile(id) { await token(); const r = await authed('DELETE', mine(id)); if (r.status === 401) throw err(MSG.out, 401); if (r.status >= 500 || r.status === 429) throw err('No se pudo eliminar el archivo. Inténtalo de nuevo.', r.status); return { ok: true }; },
    fileBlob,
    // Entrenador opcional de Cambio físico (supabase/entrenador.sql)
    coach: {
      state: () => rpc('cenit_coach_state', {}), code: (measures, photos) => rpc('cenit_coach_code', { p_measures: measures, p_photos: photos }),
      share: (measures, photos) => rpc('cenit_coach_share', { p_measures: measures, p_photos: photos }), end: client => rpc('cenit_coach_end', client ? { p_client: client } : {}),
      accept: code => rpc('cenit_coach_accept', { p_code: String(code || '') }), read: client => rpc('cenit_coach_read', { p_client: client }), write: (client, ops) => rpc('cenit_coach_write', { p_client: client, p_ops: ops })
    },
    async download(f) { // siempre como descarga: un HTML adjunto nunca se abre dentro de la aplicación
      const url = URL.createObjectURL(new Blob([await fileBlob(f)], { type: 'application/octet-stream' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: f.name || 'archivo' });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  };
}
