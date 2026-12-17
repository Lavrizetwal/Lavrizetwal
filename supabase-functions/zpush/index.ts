import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || '';
const db = createClient(URL_, SRK, { auth: { persistSession: false } });

// web-push est charge a la demande : le demarrage a froid reste rapide pour les appels qui n'envoient rien.
let wp: any = null;
async function WP() { if (!wp) wp = (await import('npm:web-push@3.6.7')).default; return wp; }

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info, x-zpush-token', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });

const T = (ht: string, fr: string, en: string, ru?: string) => ({ ht, fr, en, ru: ru || en });
type Tx = ReturnType<typeof T>;
const EV: Record<string, { aud: string; cat: string; url: string; t: Tx; b: Tx; urgent?: boolean }> = {
  wash_ready: { aud: 'user', cat: 'service', url: '/lavri', t: T('Rad ou pare ✨', 'Votre linge est prêt ✨', 'Your laundry is ready ✨', 'Ваше бельё готово ✨'), b: T('Ou ka vini pran rad ou nan Lavri Zetwal.', 'Vous pouvez passer le récupérer chez Lavri Zetwal.', 'You can pick it up at Lavri Zetwal.', 'Можно забирать в Lavri Zetwal.') },
  order_accepted: { aud: 'user', cat: 'service', url: '/shop', t: T('Kòmand ou aksepte ✅', 'Commande acceptée ✅', 'Order accepted ✅'), b: T('Machann nan ap prepare kòmand ou.', 'Le vendeur prépare votre commande.', 'The seller is preparing your order.') },
  order_refused: { aud: 'user', cat: 'service', url: '/shop', t: T('Kòmand ou pa pase', 'Commande refusée', 'Order declined'), b: T('Gade detay yo nan Zetwal.', 'Consultez les détails sur Zetwal.', 'See the details on Zetwal.') },
  ride_new: { aud: 'drivers', cat: 'service', url: '/taxi', t: T('Nouvo kous 🚕', 'Nouvelle course 🚕', 'New ride 🚕'), b: T('Yon kliyan toupre ou ap chèche yon chofè.', 'Un client près de toi cherche un chauffeur.', 'A rider near you is looking for a driver.') },
  ride_accepted: { aud: 'user', cat: 'service', url: '/taxi', t: T('Chofè a ap vini 🚕', 'Chauffeur en route 🚕', 'Driver on the way 🚕'), b: T('Yon chofè aksepte kous ou. Suiv li sou kat la.', 'Un chauffeur a accepté votre course. Suivez-le sur la carte.', 'A driver accepted your ride. Follow him on the map.') },
  ride_arrived: { aud: 'user', cat: 'service', url: '/taxi', t: T('Chofè a rive 📍', 'Votre chauffeur est arrivé 📍', 'Your driver has arrived 📍'), b: T('Li ap tann ou.', 'Il vous attend.', 'He is waiting for you.') },
  ride_done: { aud: 'user', cat: 'service', url: '/taxi', t: T('Kous la fini 🙏', 'Course terminée 🙏', 'Ride completed 🙏'), b: T('Mèsi! Ou ka bay yon nòt.', 'Merci ! Vous pouvez laisser une note.', 'Thanks! You can leave a rating.') },
  ride_cancelled: { aud: 'user', cat: 'service', url: '/taxi', t: T('Kous anile', 'Course annulée', 'Ride cancelled'), b: T('Kliyan an anile kous la.', 'Le client a annulé la course.', 'The rider cancelled the ride.') },
  mo_new: { aud: 'partner', cat: 'service', url: '/shop', t: T('Nouvo demann 📦', 'Nouvelle demande 📦', 'New request 📦'), b: T('Ou resevwa yon demann nouvo.', 'Vous avez reçu une nouvelle demande.', 'You received a new request.') },
  mo_accepted: { aud: 'user', cat: 'service', url: '/taxi', t: T('Demann ou aksepte ✅', 'Demande acceptée ✅', 'Request accepted ✅'), b: T('Patnè a pran demann ou.', 'Le partenaire a pris votre demande.', 'The partner took your request.') },
  mo_ready: { aud: 'user', cat: 'service', url: '/taxi', t: T('Pare! 🎉', 'Prêt ! 🎉', 'Ready! 🎉'), b: T('Demann ou pare.', 'Votre demande est prête.', 'Your request is ready.') },
  shop_open: { aud: 'user', cat: 'service', url: '/taxi', t: T('Magazen an ouvè kounye a 🟢', 'Le magasin est ouvert 🟢', 'The store is now open 🟢'), b: T('Ou ka vin chèche kòmand ou oswa kòmande yon taksi pou yo pote l.', 'Vous pouvez passer chercher votre commande ou commander un taxi pour la recevoir.', 'You can pick up your order or book a taxi to get it delivered.') },
  app_new: { aud: 'admins', cat: 'service', url: '/admin', t: T('Nouvo kandidati', 'Nouvelle candidature', 'New application'), b: T('Gade li nan admin.', 'À examiner dans l’admin.', 'Review it in admin.') },
  app_approved: { aud: 'user', cat: 'service', url: '/travay', t: T('Kandidati ou aksepte 🎉', 'Candidature acceptée 🎉', 'Application approved 🎉'), b: T('Byenveni nan ekip Zetwal!', 'Bienvenue dans l’équipe Zetwal !', 'Welcome to the Zetwal team!') },
  app_rejected: { aud: 'user', cat: 'service', url: '/travay', t: T('Repons kandidati ou', 'Réponse à votre candidature', 'Update on your application'), b: T('Gade repons lan nan Zetwal.', 'Consultez la réponse sur Zetwal.', 'See the answer on Zetwal.') },
  duel_join: { aud: 'user', cat: 'service', url: '/duel', t: T('Yon jwè antre nan salon ou ⚔️', 'Un joueur a rejoint ton salon ⚔️', 'A player joined your room ⚔️', 'Игрок вошёл в твою комнату ⚔️'), b: T('Louvri Duel Mental pou kòmanse.', 'Ouvre Duel Mental pour commencer.', 'Open Duel Mental to start.', 'Открой Duel Mental, чтобы начать.') },
  admin_note: { aud: 'admins', cat: 'service', url: '/admin', t: T('Zetwal', 'Zetwal', 'Zetwal'), b: T('', '', '') },
  user_note: { aud: 'user', cat: 'service', url: '/', t: T('Zetwal', 'Zetwal', 'Zetwal'), b: T('', '', '') },
  sos_admin: { aud: 'admins', cat: 'sos', url: '/admin?tab=sos', urgent: true, t: T('🚨 URGENCE en course', '🚨 URGENCE en course', '🚨 EMERGENCY during a ride'), b: T('Yon moun peze bouton ijans lan. Louvri admin kounye a.', 'Une personne a appuyé sur le bouton urgence. Ouvre l’admin maintenant.', 'Someone pressed the emergency button. Open admin now.') },
  sos_health: { aud: 'user', cat: 'sos', url: '/urgence', urgent: true, t: T('🚑 Ijans: èske ou ka ede?', '🚑 Urgence : peux-tu aider ?', '🚑 Emergency: can you help?'), b: T('Zetwal mande èd toupre ou. Louvri pou wè kote li ye.', 'Zetwal demande de l’aide près de toi. Ouvre pour voir où.', 'Zetwal needs help near you. Open to see where.') },
};
const JOB = {
  enigme: { cat: 'enigme', url: '/?zp=enigme', t: T('Yon nouvo devinèt ap tann ou 🧩', 'Une nouvelle énigme t’attend 🧩', 'A new riddle awaits 🧩', 'Тебя ждёт новая загадка 🧩'), b: T('Vini eseye jwenn repons lan!', 'Viens tenter ta chance !', 'Come and give it a try!', 'Заходи и попробуй!') },
  savais: { cat: 'savais', url: '/?zp=savais', t: T('Èske ou te konnen? 💡', 'Le savais-tu ? 💡', 'Did you know? 💡', 'А ты знал? 💡'), b: T('Yon nouvo fè ap tann ou.', 'Un nouveau fait t’attend.', 'A new fact is waiting for you.', 'Тебя ждёт новый факт.') },
};
const STREAK = {
  t: (n: number): Tx => T(`Sèi ou a: ${n} jou 🔥`, `Ta série de ${n} jours 🔥`, `Your ${n}-day streak 🔥`, `Твоя серия: ${n} дн. 🔥`),
  b: T('Fini dèfi jou a anvan minui pou kenbe l.', 'Termine le défi du jour avant minuit pour la garder.', 'Finish today’s challenge before midnight to keep it.', 'Заверши задание дня до полуночи.'),
};
// Sitiyasyon jounen an : rappel de 10 h (Port-au-Prince), seulement pour ceux qui l'ont demande ; jamais le contenu ni la reponse.
const SIT = {
  t: T('Sitiyasyon jounen an 🕵️', 'La situation du jour 🕵️', 'Today’s situation 🕵️', 'Ситуация дня 🕵️'),
  b: (n: number): Tx => T(`Nouvo sitiyasyon an pare (nivo ${n}). Ou gen yon sèl chans.`, `La nouvelle situation est prête (niveau ${n}). Une seule chance.`, `The new situation is ready (level ${n}). One chance only.`, `Новая ситуация готова (уровень ${n}). Один шанс.`),
};
// Pub produit : 3 par jour (9 h, 14 h, 19 h Port-au-Prince), un produit du Shop au hasard, categorie « pub » que l'utilisateur peut couper.
const PUB = {
  t: T('Nan Shop Zetwal 🛍️', 'Dans le Shop Zetwal 🛍️', 'In the Zetwal Shop 🛍️', 'В магазине Zetwal 🛍️'),
};
const LANGS = ['ht', 'fr', 'en', 'ru'];
const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const safeUrl = (u: unknown) => { const s = String(u ?? '').trim(); if (/^\/(?!\/)[\w\-./?=&#%]{0,200}$/.test(s)) return s; if (/^https:\/\/(www\.)?zetwal\.org(\/[\w\-./?=&#%]{0,200})?$/.test(s)) return s; return '/'; };

let vapidReady = false;
async function vapid() {
  if (vapidReady) return true;
  const { data } = await db.from('push_cfg').select('k,v').in('k', ['vapid_public', 'vapid_private']);
  const m: Record<string, string> = {}; (data || []).forEach((r: any) => m[r.k] = r.v);
  if (!m.vapid_public || !m.vapid_private) return false;
  (await WP()).setVapidDetails('mailto:contact@zetwal.org', m.vapid_public, m.vapid_private);
  vapidReady = true; return true;
}

async function setting(k: string, d: string) {
  const { data } = await db.from('site_settings').select('value').eq('key', k).maybeSingle();
  return data?.value ?? d;
}

type Msg = { title: string; body: string; url: string; tag?: string; urgent?: boolean; image?: string };
async function deliver(subs: any[], mk: (lang: string, s: any) => Msg) {
  if (!subs.length) return { sent: 0, failed: 0 };
  if (!(await vapid())) return { sent: 0, failed: 0, error: 'no_vapid' };
  const w = await WP();
  let sent = 0, failed = 0; const dead: string[] = [], bad: string[] = [], ok: string[] = [];
  for (let i = 0; i < subs.length; i += 40) {
    const chunk = subs.slice(i, i + 40);
    await Promise.all(chunk.map(async (s) => {
      const p = mk(LANGS.includes(s.lang) ? s.lang : 'ht', s);
      try {
        await w.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: p.title, body: p.body, url: p.url, tag: p.tag || 'zetwal', urgent: p.urgent ? 1 : 0, image: p.image || '' }), p.urgent ? { TTL: 300, urgency: 'high' } : { TTL: 6 * 3600, urgency: 'normal' });
        sent++; ok.push(s.id);
      } catch (e: any) {
        failed++;
        if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.id); else bad.push(s.id);
      }
    }));
  }
  if (dead.length) await db.from('push_subs').delete().in('id', dead);
  for (const id of bad) { const { data } = await db.from('push_subs').select('fails').eq('id', id).maybeSingle(); if (data) await db.from('push_subs').update({ fails: (data.fails || 0) + 1 }).eq('id', id); }
  if (ok.length) await db.from('push_subs').update({ fails: 0, last_ok: new Date().toISOString() }).in('id', ok);
  return { sent, failed };
}

async function targets(aud: string, cat: string, o: any = {}) {
  const { data, error } = await db.rpc('push_targets', { p_aud: aud, p_uid: o.uid || null, p_email: o.email || null, p_phone: o.phone || null, p_cat: cat, p_partner: o.partner || null });
  if (error) throw new Error(error.message);
  return (data || []) as any[];
}
async function targetsUids(uids: string[], cat: string) {
  const { data, error } = await db.rpc('push_targets_uids', { p_uids: uids, p_cat: cat });
  if (error) throw new Error(error.message);
  return (data || []) as any[];
}

async function logIt(row: any): Promise<number | null> {
  const { data, error } = await db.from('push_log').insert(row).select('id').maybeSingle();
  if (error) return null; // conflit de dedup
  return data?.id ?? null;
}

async function isAdmin(req: Request) {
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const h = { apikey: ANON, Authorization: auth, 'Content-Type': 'application/json' };
  try {
    const r = await fetch(`${URL_}/rest/v1/rpc/is_admin`, { method: 'POST', headers: h, body: '{}' });
    if (!r.ok || (await r.json()) !== true) return null;
    let email = 'admin';
    try { const e = await fetch(`${URL_}/rest/v1/rpc/z_email`, { method: 'POST', headers: h, body: '{}' }); if (e.ok) email = String(await e.json() || 'admin'); } catch (_) { /* ignore */ }
    return email;
  } catch (_) { return null; }
}

function papNow() { const d = new Date(Date.now() - 5 * 3600 * 1000); return { h: d.getUTCHours(), day: d.toISOString().slice(0, 10) }; }

async function runJob(name: 'enigme' | 'savais' | 'citation', day: string, h: number) {
  const dedup = `job:${name}:${day}:${h}`;
  let mk: (l: string) => Msg;
  if (name === 'citation') {
    const { data } = await db.rpc('edu_quote_today');
    const q: any = Array.isArray(data) ? data[0] : data;
    if (!q) return { skipped: 'no_quote' };
    const ti = T('Sitasyon jou a ✨', 'Citation du jour ✨', 'Quote of the day ✨', 'Цитата дня ✨');
    mk = (l) => ({ title: (ti as any)[l], body: clip(`« ${(l === 'en' || l === 'ru') && q.en ? q.en : q.fr} » — ${q.author}`, 170), url: '/?zp=citation', tag: 'zp-citation' });
  } else {
    const j = JOB[name];
    mk = (l) => ({ title: (j.t as any)[l], body: (j.b as any)[l], url: j.url, tag: 'zp-' + name });
  }
  const id = await logIt({ kind: 'auto', cat: name, aud: 'all', title: name, body: '', url: '/', dedup });
  if (id === null) return { skipped: 'dedup' };
  const subs = await targets('all', name);
  const r = await deliver(subs, mk);
  await db.from('push_log').update({ sent: r.sent, failed: r.failed }).eq('id', id);
  return r;
}

async function runStreak(day: string, h: number) {
  const id = await logIt({ kind: 'auto', cat: 'service', aud: 'users', title: 'streak', url: '/duel', dedup: `job:streak:${day}:${h}` });
  if (id === null) return { skipped: 'dedup' };
  const { data, error } = await db.rpc('push_streak_targets');
  if (error) throw new Error(error.message);
  const r = await deliver((data || []) as any[], (l, s) => ({ title: (STREAK.t(s.streak) as any)[l], body: (STREAK.b as any)[l], url: '/duel', tag: 'zp-streak' }));
  await db.from('push_log').update({ sent: r.sent, failed: r.failed }).eq('id', id);
  return r;
}

async function runSit(day: string, h: number) {
  const id = await logIt({ kind: 'auto', cat: 'service', aud: 'users', title: 'sitiyasyon', url: '/sitiyasyon.html', dedup: `job:sitiyasyon:${day}:${h}` });
  if (id === null) return { skipped: 'dedup' };
  const { data, error } = await db.rpc('push_sit_targets');
  if (error) throw new Error(error.message);
  const r = await deliver((data || []) as any[], (l, s) => ({ title: (SIT.t as any)[l], body: (SIT.b(s.lv) as any)[l], url: '/sitiyasyon.html', tag: 'zp-sitiyasyon' }));
  await db.from('push_log').update({ sent: r.sent, failed: r.failed }).eq('id', id);
  return r;
}

async function runPub(day: string, h: number) {
  const { data: prods } = await db.from('products').select('id,name,price,currency,image_url').eq('status', 'available').gt('stock_quantity', 0).not('image_url', 'is', null).limit(80);
  const list = (prods || []).filter((p: any) => p.price > 0 && /^https:\/\//.test(p.image_url || ''));
  if (!list.length) return { skipped: 'no_product' };
  const { data: last } = await db.from('push_log').select('target').eq('cat', 'pub').order('id', { ascending: false }).limit(8);
  const seen = (last || []).map((r: any) => r.target);
  const fresh = list.filter((p: any) => !seen.includes(p.id));
  const pool = fresh.length ? fresh : list;
  const p: any = pool[Math.floor(Math.random() * pool.length)];
  const rate = parseFloat(await setting('rate_usd', '130.5')) || 130.5;
  const usd = String(p.currency || '').toUpperCase() === 'USD';
  const fmt = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const price = usd ? `$${fmt(p.price / rate)} (≈ ${fmt(p.price)} HTG)` : `${fmt(p.price)} HTG`;
  const url = safeUrl('/shop.html?p=' + encodeURIComponent(p.id));
  const id = await logIt({ kind: 'auto', cat: 'pub', aud: 'all', target: p.id, title: 'pub', body: clip(p.name, 60), url, dedup: `job:pub:${day}:${h}` });
  if (id === null) return { skipped: 'dedup' };
  const subs = await targets('all', 'pub');
  const r = await deliver(subs, (l) => ({ title: (PUB.t as any)[l], body: clip(`${p.name} — ${price}`, 140), url, tag: 'zp-pub', image: p.image_url }));
  await db.from('push_log').update({ sent: r.sent, failed: r.failed }).eq('id', id);
  return r;
}

async function runHealth(day: string, h: number) {
  const { data } = await db.rpc('push_health');
  const n = Number(data || 0);
  if (n < 3) return { n };
  const id = await logIt({ kind: 'auto', cat: 'service', aud: 'admins', title: 'health', body: String(n), url: '/admin', dedup: `job:health:${day}:${Math.floor(h / 6)}` });
  if (id === null) return { n, skipped: 'dedup' };
  const subs = await targets('admins', 'service');
  const r = await deliver(subs, () => ({ title: 'Zetwal — vérifier les notifications', body: `${n} appels réseau en échec ces 2 dernières heures (notifications ou autres tâches serveur).`, url: '/admin', tag: 'zp-health' }));
  await db.from('push_log').update({ sent: r.sent, failed: r.failed }).eq('id', id);
  return { n, ...r };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return J({ error: 'method' }, 405);
  let b: any = {};
  try { b = await req.json(); } catch (_) { return J({ error: 'json' }, 400); }
  const op = String(b.op || '');
  const tok = req.headers.get('x-zpush-token');
  let internal = false;
  if (tok) { const { data } = await db.rpc('push_cron_ok', { p_token: tok }); internal = data === true; }
  try {
    if (op === 'init') {
      if (!internal) return J({ error: 'forbidden' }, 403);
      const { data } = await db.from('push_cfg').select('k').eq('k', 'vapid_public').maybeSingle();
      if (data) return J({ ok: true, existing: true });
      const k = (await WP()).generateVAPIDKeys();
      await db.from('push_cfg').upsert([{ k: 'vapid_public', v: k.publicKey }, { k: 'vapid_private', v: k.privateKey }]);
      return J({ ok: true, created: true });
    }
    if (op === 'cron') {
      if (!internal) return J({ error: 'forbidden' }, 403);
      if ((await setting('zp_on', '1')) !== '1') return J({ ok: true, off: true });
      const { h, day } = papNow();
      const out: any = { h };
      try { out.health = await runHealth(day, h); } catch (e: any) { out.health = { error: String(e?.message || e).slice(0, 100) }; }
      const qf = parseInt(await setting('zp_quiet_from', '21')), qt = parseInt(await setting('zp_quiet_to', '6'));
      const quiet = qf > qt ? (h >= qf || h < qt) : (h >= qf && h < qt);
      out.quiet = quiet;
      if (quiet) return J({ ok: true, ...out });
      if (h === 8 && (await setting('zp_citation', '1')) === '1') out.citation = await runJob('citation', day, h);
      if ([0, 6, 12, 18].includes(h) && (await setting('zp_enigme', '1')) === '1') out.enigme = await runJob('enigme', day, h);
      if (h % 4 === 0 && (await setting('zp_savais', '1')) === '1') out.savais = await runJob('savais', day, h);
      if (h === 18 && (await setting('zp_streak', '1')) === '1' && (await setting('zp_events', '1')) === '1') out.streak = await runStreak(day, h);
      if (h === 10 && (await setting('zp_sitiyasyon', '1')) === '1') { try { out.sitiyasyon = await runSit(day, h); } catch (e: any) { out.sitiyasyon = { error: String(e?.message || e).slice(0, 100) }; } }
      const pubHours = (await setting('zp_pub_hours', '9,14,19')).split(',').map((x: string) => parseInt(x)).filter((x: number) => x >= 0 && x < 24);
      if (pubHours.includes(h) && (await setting('zp_pub', '1')) === '1') { try { out.pub = await runPub(day, h); } catch (e: any) { out.pub = { error: String(e?.message || e).slice(0, 100) }; } }
      return J({ ok: true, ...out });
    }
    if (op === 'event') {
      if (!internal) return J({ error: 'forbidden' }, 403);
      if ((await setting('zp_on', '1')) !== '1') return J({ ok: true, off: true });
      const e = EV[String(b.ev)];
      if (!e) return J({ error: 'unknown_event' }, 400);
      // les urgences ne dépendent pas de l'interrupteur « notifications de service »
      if (e.cat !== 'sos' && (await setting('zp_events', '1')) !== '1') return J({ ok: true, off: true });
      const uids: string[] | null = Array.isArray(b.uids) ? b.uids.slice(0, 50).map((x: unknown) => String(x).slice(0, 80)) : null;
      const dedup = b.dedup ? 'ev:' + clip(b.dedup, 80) : null;
      const custom = b.ev === 'admin_note' || b.ev === 'user_note';
      const eurl = custom && b.url ? safeUrl(b.url) : e.url;
      const id = await logIt({ kind: 'event', cat: e.cat, aud: e.aud, target: uids ? uids.length + ' personne(s)' : (clip(b.uid || b.email || b.phone || b.partner || '', 60) || null), title: b.ev, url: eurl, dedup });
      if (id === null && dedup) return J({ ok: true, skipped: 'dedup' });
      const subs = uids ? await targetsUids(uids, e.cat) : await targets(e.aud, e.cat, b);
      const nm = b.ev === 'duel_join' || b.ev === 'sos_admin' ? clip(b.name, 30) : '';
      const tag = e.urgent && typeof b.tag === 'string' && /^zp-sos[\w-]{0,70}$/.test(b.tag) ? b.tag : (b.ev === 'user_note' ? 'zp-n' + Math.floor(Date.now() / 1000) : 'zp-' + b.ev);
      const r = await deliver(subs, (l) => ({ title: custom ? clip(b.title, 80) || 'Zetwal' : (e.t as any)[l], body: custom ? clip(b.body, 140) : (nm ? `${nm} — ` : '') + (e.b as any)[l], url: eurl, tag, urgent: !!e.urgent }));
      if (id) await db.from('push_log').update({ sent: r.sent, failed: r.failed }).eq('id', id);
      return J({ ok: true, ...r });
    }
    if (op === 'send' || op === 'count') {
      const email = await isAdmin(req);
      if (!email) return J({ error: 'forbidden' }, 403);
      const aud = String(b.aud || '');
      if (!['all', 'users', 'drivers', 'partners', 'admins', 'user'].includes(aud)) return J({ error: 'bad_aud' }, 400);
      if (aud === 'user' && !b.uid) return J({ error: 'uid_required' }, 400);
      const uid = aud === 'user' ? clip(b.uid, 80) : null;
      const subs = await targets(aud, 'msg', { uid });
      if (op === 'count') return J({ ok: true, count: subs.length });
      const title = clip(b.title, 80), body = clip(b.body, 180);
      if (!title || !body) return J({ error: 'title_body_required' }, 400);
      const since = new Date(Date.now() - 3600 * 1000).toISOString();
      const { count } = await db.from('push_log').select('id', { count: 'exact', head: true }).eq('kind', 'admin').gte('created_at', since);
      if ((count || 0) >= 30) return J({ error: 'rate_limit' }, 429);
      const url = safeUrl(b.url);
      const id = await logIt({ kind: 'admin', cat: 'msg', aud, target: uid, title, body, url, by_email: email });
      const r = await deliver(subs, () => ({ title, body, url, tag: 'zp-admin' }));
      if (id) await db.from('push_log').update({ sent: r.sent, failed: r.failed }).eq('id', id);
      return J({ ok: true, targets: subs.length, ...r });
    }
    return J({ error: 'unknown_op' }, 400);
  } catch (e: any) {
    return J({ error: 'server', detail: String(e?.message || e).slice(0, 200) }, 500);
  }
});
