/**
 * CB SouthBay — Unified API Router
 * Consolidates: missed-call-webhook, callback-request, smartlink-track, parse-email
 *
 * Usage via query param ?action=
 *   POST /api/cb-southbay?action=missed-call    → C1: SMS callback
 *   POST /api/cb-southbay?action=callback       → Callback form submission
 *   POST /api/cb-southbay?action=track          → SmartLink event tracking
 *   POST /api/cb-southbay?action=parse-email    → Parse portal notification email
 *   POST /api/cb-southbay?action=inbound-email  → Resend inbound email webhook
 *   GET  /api/cb-southbay?action=stats          → Analytics dashboard data
 *   GET  /api/cb-southbay?action=health         → Health check
 */

// ============================================================
// CONFIG & CONSTANTS
// ============================================================
const SMARTLINK_BASE = 'https://aiparati-api.vercel.app/smartlink.html';
const HUBSPOT_TOKEN = () => process.env.HUBSPOT_ACCESS_TOKEN || process.env.HUBSPOT_TOKEN;
const RESEND_KEY = () => process.env.RESEND_API_KEY;
const ZADARMA_KEY = () => process.env.ZADARMA_API_KEY;
const ZADARMA_SECRET = () => process.env.ZADARMA_API_SECRET;
const CB_NOTIFY = () => process.env.CB_NOTIFY_EMAIL || 'bilal.machraa@aiparati.pt';
const OWNER_ID = () => process.env.HUBSPOT_OWNER_ID || '79818368';
const TELNYX_KEY = () => process.env.TELNYX_API_KEY;
const TELNYX_PHONE_NUM = () => process.env.TELNYX_PHONE || '+351308800522';
const CB_API_KEY = () => process.env.CB_API_KEY || '';
const DATABASE_URL = () => process.env.DATABASE_URL || '';
const PERISKOPE_API_KEY = () => process.env.PERISKOPE_API_KEY || '';
const PERISKOPE_PHONE = () => process.env.PERISKOPE_PHONE || ''; // WhatsApp number linked in Periskope (e.g. '+351...')

// In-memory analytics store (kept as fast fallback; Neon is primary persistence)
const eventStore = [];

// Rate limiting store: Map<phone, timestamp[]>
const rateLimits = new Map();

// Email deduplication store: Map<hash, timestamp>
const processedEmails = new Map();

// ============================================================
// AUTHENTICATION & RATE LIMITING
// ============================================================
function requireAuth(req) {
  const key = CB_API_KEY();
  if (!key) return true; // No key configured = open access (backwards compat)
  return req.headers['x-api-key'] === key;
}

function checkRateLimit(phone, maxPerHour = 5) {
  const now = Date.now();
  const key = phone || 'unknown';
  const entries = rateLimits.get(key) || [];
  const recent = entries.filter(t => now - t < 3600000);
  if (recent.length >= maxPerHour) return false;
  recent.push(now);
  rateLimits.set(key, recent);
  // Cleanup old entries periodically
  if (rateLimits.size > 1000) {
    for (const [k, v] of rateLimits) {
      const valid = v.filter(t => now - t < 3600000);
      if (valid.length === 0) rateLimits.delete(k);
      else rateLimits.set(k, valid);
    }
  }
  return true;
}

function isDuplicateEmail(body) {
  const crypto = require('crypto');
  const hash = crypto.createHash('md5').update((body || '').substring(0, 500)).digest('hex');
  const now = Date.now();
  if (processedEmails.has(hash) && now - processedEmails.get(hash) < 300000) return true;
  processedEmails.set(hash, now);
  // Cleanup old entries
  if (processedEmails.size > 500) {
    for (const [k, v] of processedEmails) {
      if (now - v > 300000) processedEmails.delete(k);
    }
  }
  return false;
}

// ============================================================
// LEAD SCORING
// ============================================================
function scoreLead(parsed) {
  let score = 0;
  const reasons = [];
  if (parsed.phone) { score += 20; reasons.push('+20 phone'); }
  if (parsed.email) { score += 10; reasons.push('+10 email'); }
  if (parsed.name) { score += 10; reasons.push('+10 name'); }
  if (parsed.message && parsed.message.length > 20) { score += 15; reasons.push('+15 detailed message'); }
  if (parsed.preferred_date) { score += 30; reasons.push('+30 visit request'); }
  if (parsed.type === 'visit_request') { score += 20; reasons.push('+20 visit type'); }
  if (parsed.price) {
    const p = parseInt((parsed.price || '').replace(/[^\d]/g, ''));
    if (p >= 500000) { score += 15; reasons.push('+15 high-value'); }
    else if (p >= 200000) { score += 10; reasons.push('+10 mid-value'); }
  }
  if (parsed.ref) { score += 5; reasons.push('+5 ref'); }
  if (parsed.country && parsed.country !== 'Portugal') { score += 10; reasons.push('+10 international'); }
  // Urgency signals in message
  if (parsed.message && /urgente|asap|imediata|amanhã|tomorrow/i.test(parsed.message)) {
    score += 20; reasons.push('+20 urgency');
  }
  const tier = score >= 70 ? 'HOT' : score >= 40 ? 'WARM' : 'COLD';
  return { score, tier, reasons };
}

// ============================================================
// SHARED UTILITIES
// ============================================================
function normalizePhone(phone) {
  if (!phone) return null;
  let c = phone.replace(/[^\d+]/g, '');
  if (c.startsWith('00')) c = '+' + c.slice(2);
  if (!c.startsWith('+')) {
    if (c.startsWith('351')) c = '+' + c;
    else if (c.length === 9) c = '+351' + c;
    else c = '+' + c;
  }
  return c;
}

function isBusinessHours() {
  const now = new Date();
  const lisbon = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Lisbon' }));
  const day = lisbon.getDay();
  const hour = lisbon.getHours();
  if (day === 0) return false;
  if (day === 6) return hour >= 10 && hour < 14;
  return hour >= 9 && hour < 19;
}

function generateRef() {
  const d = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `CB-${d}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function generateSmartLink(phone, source = 'missed_call', ctx = {}) {
  // Pass lead context so SmartLink can personalize the experience
  const ref = Math.random().toString(36).slice(2, 8);
  const params = new URLSearchParams({ p: phone || '', s: source, r: ref });
  // Add context params (short keys to keep URL compact for SMS)
  if (ctx.name) params.set('n', ctx.name.substring(0, 50));
  if (ctx.property) params.set('prop', ctx.property.substring(0, 60));
  if (ctx.portal) params.set('portal', ctx.portal.substring(0, 20));
  if (ctx.email) params.set('e', ctx.email);
  if (ctx.interest || ctx.type) params.set('i', ctx.interest || ctx.type || '');
  if (ctx.listing_url) params.set('url', ctx.listing_url);
  return `${SMARTLINK_BASE}?${params.toString()}`;
}

// ============================================================
// DATABASE (Neon PostgreSQL)
// ============================================================
let _neonSql = null;
async function getDB() {
  const url = DATABASE_URL();
  if (!url) return null;
  if (!_neonSql) {
    const { neon } = await import('@neondatabase/serverless');
    _neonSql = neon(url);
  }
  return _neonSql;
}

async function dbSaveLead(data) {
  try {
    const sql = await getDB();
    if (!sql) return null;
    const result = await sql`
      INSERT INTO leads (phone, email, name, portal, lead_type, lead_score, lead_tier,
        property, listing_url, ref, ad_code, message, hubspot_id, smartlink, source)
      VALUES (${data.phone || null}, ${data.email || null}, ${data.name || null},
        ${data.portal || null}, ${data.lead_type || null}, ${data.score || 0}, ${data.tier || 'COLD'},
        ${data.property || null}, ${data.listing_url || null}, ${data.ref || null},
        ${data.ad_code || null}, ${data.message || null}, ${data.hubspot_id || null},
        ${data.smartlink || null}, ${data.source || null})
      ON CONFLICT (phone, portal, ref) DO UPDATE SET
        lead_score = GREATEST(leads.lead_score, EXCLUDED.lead_score),
        lead_tier = EXCLUDED.lead_tier,
        updated_at = NOW()
      RETURNING id`;
    return result[0]?.id;
  } catch (e) { console.error('dbSaveLead error:', e.message); return null; }
}

async function dbLogEvent(data) {
  try {
    const sql = await getDB();
    if (!sql) return;
    await sql`
      INSERT INTO events (event_type, phone, email, source, portal, lead_id, payload)
      VALUES (${data.event_type}, ${data.phone || null}, ${data.email || null},
        ${data.source || null}, ${data.portal || null}, ${data.lead_id || null},
        ${JSON.stringify(data.payload || {})})`;
  } catch (e) { console.error('dbLogEvent error:', e.message); }
}

async function dbLogSMS(data) {
  try {
    const sql = await getDB();
    if (!sql) return;
    await sql`
      INSERT INTO sms_log (phone, message, provider, status, external_id)
      VALUES (${data.phone}, ${data.message || null}, ${data.provider || null},
        ${data.status || null}, ${data.external_id || null})`;
  } catch (e) { console.error('dbLogSMS error:', e.message); }
}

async function dbSaveCallback(data) {
  try {
    const sql = await getDB();
    if (!sql) return null;
    const result = await sql`
      INSERT INTO callbacks (ref, phone, name, email, interest, preferred_time,
        message, source, portal, property, hubspot_id)
      VALUES (${data.ref}, ${data.phone || null}, ${data.name || null}, ${data.email || null},
        ${data.interest || null}, ${data.preferred_time || null}, ${data.message || null},
        ${data.source || null}, ${data.portal || null}, ${data.property || null},
        ${data.hubspot_id || null})
      ON CONFLICT (ref) DO NOTHING
      RETURNING id`;
    return result[0]?.id;
  } catch (e) { console.error('dbSaveCallback error:', e.message); return null; }
}

async function dbGetStats(since = null) {
  try {
    const sql = await getDB();
    if (!sql) return null;
    const rows = since
      ? await sql`SELECT event_type, COUNT(*)::int as count FROM events WHERE created_at > ${since} GROUP BY event_type`
      : await sql`SELECT event_type, COUNT(*)::int as count FROM events GROUP BY event_type`;
    const uniquePhones = since
      ? await sql`SELECT COUNT(DISTINCT phone)::int as count FROM events WHERE phone IS NOT NULL AND created_at > ${since}`
      : await sql`SELECT COUNT(DISTINCT phone)::int as count FROM events WHERE phone IS NOT NULL`;
    const recentEvents = since
      ? await sql`SELECT event_type as event, phone, source, portal, created_at as timestamp FROM events WHERE created_at > ${since} ORDER BY created_at DESC LIMIT 100`
      : await sql`SELECT event_type as event, phone, source, portal, created_at as timestamp FROM events ORDER BY created_at DESC LIMIT 100`;
    const counts = {};
    for (const r of rows) counts[r.event_type] = r.count;
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const opened = counts['smartlink_opened'] || 0;
    const callbacks = counts['callback_submitted'] || 0;
    return {
      stats: {
        total,
        smartlink_opened: opened,
        callback_form_opened: counts['callback_form_opened'] || 0,
        callback_submitted: callbacks,
        chat_opened: counts['chat_opened'] || 0,
        missed_calls: counts['missed_call_processed'] || 0,
        portal_emails: counts['portal_email_parsed'] || 0,
        unique_phones: uniquePhones[0]?.count || 0,
        conversion_rate: opened > 0 ? ((callbacks / opened) * 100).toFixed(1) + '%' : '0%'
      },
      recent: recentEvents,
      total,
      source: 'neon'
    };
  } catch (e) { console.error('dbGetStats error:', e.message); return null; }
}

// ============================================================
// SMS SENDING
// ============================================================
// SMART SMS ROUTING:
// - Zadarma: cheapest (€0.02/SMS) but NO LINKS allowed for PT numbers, sender="Teamsale"
// - Telnyx:  supports links + alphanumeric sender "AiParaTi" ($0.04/SMS)
// Strategy: Send text-only via Zadarma first. If message has URL, go straight to Telnyx.
async function sendSMS(to, message) {
  const hasLink = /https?:\/\//i.test(message);
  let zadarmaError = null, telnyxError = null;

  // Route 1: No links → try Zadarma first (cheaper)
  if (!hasLink) {
    try {
      const result = await sendZadarmaSMS(to, message);
      if (result.success) {
        dbLogSMS({ phone: to, message, provider: 'zadarma', status: 'sent', external_id: null }).catch(() => {});
        return { provider: 'zadarma', ...result };
      }
      zadarmaError = result.data;
    } catch (e) { zadarmaError = e.message; console.error('Zadarma SMS fail:', e.message); }
  } else {
    zadarmaError = 'Skipped: links not allowed for PT direction';
  }

  // Route 2: Telnyx — supports links + alphanumeric sender "AiParaTi"
  try {
    const tk = TELNYX_KEY();
    if (tk) {
      const mp = process.env.TELNYX_MESSAGING_PROFILE || '40019cc6-98ca-4283-9f37-7deebf280f33';
      const sender = process.env.TELNYX_SENDER || 'AiParaTi';
      const payload = { from: sender, to, text: message, type: 'SMS', messaging_profile_id: mp };
      const r = await fetch('https://api.telnyx.com/v2/messages', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${tk}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await r.json();
      if (r.ok) {
        dbLogSMS({ phone: to, message, provider: 'telnyx', status: 'sent', external_id: data?.data?.id || null }).catch(() => {});
        return { provider: 'telnyx', success: true, data };
      }
      telnyxError = data;
    } else { telnyxError = 'TELNYX_API_KEY not set'; }
  } catch (e) { telnyxError = e.message; }

  dbLogSMS({ phone: to, message, provider: 'none', status: 'failed' }).catch(() => {});
  return { provider: 'none', success: false, error: 'All SMS providers failed', zadarmaError, telnyxError };
}

async function sendZadarmaSMS(to, message) {
  const key = ZADARMA_KEY(), secret = ZADARMA_SECRET();
  if (!key || !secret) throw new Error('Zadarma not configured');
  const crypto = await import('crypto');
  const number = to.replace('+', '');
  // Zadarma auth: sort params, URL-encode, sign = method + queryString + md5(queryString)
  // CRITICAL: HMAC-SHA1 returns HEX string, then base64-encode that hex string
  const paramsObj = { message, number }; // No caller_id until SenderID approved
  // Use URLSearchParams for PHP-compatible encoding (+ for spaces, not %20)
  const sp = new URLSearchParams();
  Object.keys(paramsObj).sort().forEach(k => sp.append(k, paramsObj[k]));
  const sortedStr = sp.toString();
  const md5 = crypto.default.createHash('md5').update(sortedStr).digest('hex');
  const signStr = `/v1/sms/send/` + sortedStr + md5;
  // CRITICAL: HMAC returns HEX string, then base64 the hex (not binary)
  const hmacHex = crypto.default.createHmac('sha1', secret).update(signStr).digest('hex');
  const signature = Buffer.from(hmacHex).toString('base64');
  const auth = `${key}:${signature}`;
  const r = await fetch(`https://api.zadarma.com/v1/sms/send/`, {
    method: 'POST',
    headers: { 'Authorization': auth, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: sortedStr
  });
  const d = await r.json();
  return { success: d.status === 'success', data: d };
}

// ============================================================
// WHATSAPP (via Periskope API)
// ============================================================
// Periskope Send Message API: https://docs.periskope.app
// Sends WhatsApp message using linked WhatsApp number in Periskope
// Requires: PERISKOPE_API_KEY + PERISKOPE_PHONE env vars
async function sendWhatsApp(to, message) {
  const apiKey = PERISKOPE_API_KEY();
  const fromPhone = PERISKOPE_PHONE();
  if (!apiKey || !fromPhone) {
    return { provider: 'periskope', success: false, error: 'PERISKOPE_API_KEY or PERISKOPE_PHONE not set' };
  }
  try {
    const r = await fetch('https://api.periskope.app/v1/message/sendMessage', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        phoneNumber: fromPhone,
        to: to.replace('+', ''),
        text: message
      })
    });
    const data = await r.json();
    if (r.ok && (data.success || data.status === 'sent' || data.id)) {
      dbLogSMS({ phone: to, message, provider: 'periskope_wa', status: 'sent', external_id: data.id || null }).catch(() => {});
      return { provider: 'periskope_wa', success: true, data };
    }
    console.error('Periskope WA fail:', JSON.stringify(data));
    return { provider: 'periskope_wa', success: false, error: data.message || data.error || 'Unknown error', data };
  } catch (e) {
    console.error('Periskope WA error:', e.message);
    return { provider: 'periskope_wa', success: false, error: e.message };
  }
}

// ============================================================
// HUBSPOT
// ============================================================
async function hubspotFindOrCreate(phone, properties = {}) {
  const token = HUBSPOT_TOKEN();
  if (!token) return { skipped: true };
  try {
    const sr = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ filterGroups: [{ filters: [{ propertyName: 'phone', operator: 'EQ', value: phone }] }], limit: 1 })
    });
    const sd = await sr.json();
    if (sd.total > 0) {
      const cid = sd.results[0].id;
      const propsToSet = { hs_lead_status: 'OPEN', ...properties };
      // Wrap custom property assignment in try/catch
      const safeProps = {};
      for (const [k, v] of Object.entries(propsToSet)) {
        try {
          safeProps[k] = v;
        } catch (e) {
          console.warn(`Skipping property ${k}:`, e.message);
        }
      }
      await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${cid}`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ properties: safeProps })
      });
      return { action: 'updated', contactId: cid };
    }
    const cr = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ properties: { phone, lifecyclestage: 'lead', hs_lead_status: 'NEW', hubspot_owner_id: OWNER_ID(), ...properties } })
    });
    const cd = await cr.json();
    return { action: 'created', contactId: cd.id };
  } catch (e) { return { error: e.message }; }
}

// ============================================================
// EMAIL NOTIFICATIONS
// ============================================================
async function sendNotification(subject, html) {
  const key = RESEND_KEY();
  if (!key) return { skipped: true };
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'CB SouthBay Leads <bilal.machraa@send.aiparati.pt>',
        to: [CB_NOTIFY()], subject, reply_to: 'bilal.machraa@aiparati.pt', html
      })
    });
    return { sent: true };
  } catch (e) { return { error: e.message }; }
}

function getScoreBadgeHTML(tier) {
  const badgeStyles = {
    'HOT': 'background:#DC2626;color:white;',
    'WARM': 'background:#F97316;color:white;',
    'COLD': 'background:#2563EB;color:white;'
  };
  const style = badgeStyles[tier] || badgeStyles['COLD'];
  return `<div style="display:inline-block;padding:6px 12px;border-radius:6px;font-weight:bold;font-size:12px;${style}">${tier}</div>`;
}

function missedCallEmail(phone, source, smartlink, afterHours, ctx = {}, leadScore = null) {
  const badge = afterHours ? '⏰ AFTER-HOURS' : '📞 CHAMADA PERDIDA';
  const color = afterHours ? '#F59E0B' : '#EF4444';
  const scoreBadge = leadScore ? `<div style="margin:12px 0;"><strong>Lead Score:</strong> ${getScoreBadgeHTML(leadScore.tier)} (${leadScore.score} pts)</div><div style="font-size:12px;color:#64748b;margin-top:8px;">${leadScore.reasons.join(', ')}</div>` : '';
  const ctxRows = [
    ctx.name ? `<tr><td style="padding:8px;color:#64748b;">Nome:</td><td style="padding:8px;font-weight:600;">${ctx.name}</td></tr>` : '',
    ctx.property ? `<tr><td style="padding:8px;color:#64748b;">Imovel:</td><td style="padding:8px;">${ctx.property}</td></tr>` : '',
    ctx.portal ? `<tr><td style="padding:8px;color:#64748b;">Portal:</td><td style="padding:8px;">${ctx.portal}</td></tr>` : '',
    ctx.listing_url ? `<tr><td style="padding:8px;color:#64748b;">Anuncio:</td><td style="padding:8px;"><a href="${ctx.listing_url}" style="color:#0D9488;">Ver</a></td></tr>` : ''
  ].join('');
  return `<div style="font-family:Inter,sans-serif;max-width:600px;margin:0 auto;">
    <div style="background:#002D5F;color:white;padding:20px;border-radius:12px 12px 0 0;text-align:center;">
      <h2 style="margin:0;font-size:18px;">🔔 Nova Lead — CB SouthBay</h2></div>
    <div style="background:white;padding:24px;border:1px solid #e2e8f0;border-radius:0 0 12px 12px;">
      <p><span style="color:${color};font-weight:bold;">${badge}</span></p>
      ${scoreBadge}
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        ${ctxRows}
        <tr><td style="padding:8px;color:#64748b;">Telefone:</td><td style="padding:8px;font-weight:600;">${phone}</td></tr>
        <tr><td style="padding:8px;color:#64748b;">Origem:</td><td style="padding:8px;">${source}</td></tr>
        <tr><td style="padding:8px;color:#64748b;">Hora:</td><td style="padding:8px;">${new Date().toLocaleString('pt-PT',{timeZone:'Europe/Lisbon'})}</td></tr>
        <tr><td style="padding:8px;color:#64748b;">SmartLink:</td><td style="padding:8px;"><a href="${smartlink}" style="color:#0D9488;">Abrir</a></td></tr>
      </table>
      <p style="font-size:13px;color:#94a3b8;">SMS automatico ja enviado.</p>
      <a href="tel:${phone}" style="display:inline-block;background:#0D9488;color:white;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">📞 Ligar Agora</a>
    </div></div>`;
}

function callbackEmail(data, ref) {
  const tl = { morning:'Manhã (9h-12h)', afternoon:'Tarde (12h-17h)', evening:'Final tarde (17h-19h)', asap:'ASAP' };
  const il = { compra:'Compra', venda:'Venda', arrendamento:'Arrendamento', avaliacao:'Avaliação', outro:'Outro' };
  return `<div style="font-family:Inter,sans-serif;max-width:600px;margin:0 auto;">
    <div style="background:linear-gradient(135deg,#0D9488,#0F766E);color:white;padding:20px;border-radius:12px 12px 0 0;text-align:center;">
      <h2 style="margin:0;font-size:18px;">📞 Callback Request</h2><p style="margin:4px 0 0;font-size:13px;opacity:0.8;">Ref: ${ref}</p></div>
    <div style="background:white;padding:24px;border:1px solid #e2e8f0;border-radius:0 0 12px 12px;">
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:10px;color:#64748b;border-bottom:1px solid #f1f5f9;">Nome:</td><td style="padding:10px;font-weight:600;border-bottom:1px solid #f1f5f9;">${data.name||'—'}</td></tr>
        <tr><td style="padding:10px;color:#64748b;border-bottom:1px solid #f1f5f9;">Telefone:</td><td style="padding:10px;font-weight:600;border-bottom:1px solid #f1f5f9;"><a href="tel:${data.phone}" style="color:#0D9488;">${data.phone}</a></td></tr>
        <tr><td style="padding:10px;color:#64748b;border-bottom:1px solid #f1f5f9;">Horário:</td><td style="padding:10px;border-bottom:1px solid #f1f5f9;">${tl[data.preferred_time]||data.preferred_time||'—'}</td></tr>
        <tr><td style="padding:10px;color:#64748b;border-bottom:1px solid #f1f5f9;">Interesse:</td><td style="padding:10px;border-bottom:1px solid #f1f5f9;">${il[data.interest]||data.interest||'—'}</td></tr>
        <tr><td style="padding:10px;color:#64748b;">Mensagem:</td><td style="padding:10px;">${data.message||'—'}</td></tr>
      </table>
      <div style="text-align:center;margin-top:20px;">
        <a href="tel:${data.phone}" style="display:inline-block;background:#0D9488;color:white;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:700;">📞 Ligar para ${data.name?.split(' ')[0]||'Lead'}</a></div>
      <p style="text-align:center;font-size:12px;color:#94a3b8;margin-top:12px;">Recebido: ${new Date().toLocaleString('pt-PT',{timeZone:'Europe/Lisbon'})}</p>
    </div></div>`;
}

// ============================================================
// ACTION HANDLERS
// ============================================================
async function handleMissedCall(payload) {
  let phone, source, disposition;
  // Portal context from email webhook or manual payload
  const ctx = {
    name: payload.name || payload.contact_name || (payload.ctx && payload.ctx.name) || '',
    property: payload.property || payload.listing_title || (payload.ctx && payload.ctx.property) || '',
    portal: payload.portal || payload.lead_source || (payload.ctx && payload.ctx.portal) || '',
    listing_url: payload.listing_url || (payload.ctx && payload.ctx.listing_url) || '',
    email: payload.email || (payload.ctx && payload.ctx.email) || '',
    interest: payload.interest || payload.type || (payload.ctx && payload.ctx.type) || (payload.ctx && payload.ctx.interest) || ''
  };

  if (payload.event) {
    disposition = payload.disposition || '';
    const isMissed = ['busy','no answer','cancel','noanswer'].includes(disposition.toLowerCase());
    if (!isMissed && payload.event !== 'NOTIFY_END') return { status: 'ignored', reason: 'answered', disposition };
    phone = normalizePhone(payload.caller_id);
    source = `zadarma_${payload.event}_${disposition}`;
  } else {
    phone = normalizePhone(payload.phone);
    source = payload.source || ctx.portal || 'manual';
  }
  if (!phone) throw new Error('No phone');

  // Rate limiting check
  if (!checkRateLimit(phone)) {
    return { status: 'rate_limited', reason: 'Maximum 5 SMS per phone per hour' };
  }

  const afterHours = !isBusinessHours();
  const smartlink = generateSmartLink(phone, source, ctx);
  const firstName = ctx.name ? ctx.name.split(' ')[0] : '';
  const receivedAt = new Date().toISOString();

  // DUAL SMS + WHATSAPP STRATEGY:
  // SMS 1 (Zadarma, €0.02): Quick personalized text, no links, via "Teamsale"
  // SMS 2 (Telnyx, $0.04): SmartLink with "AiParaTi" sender
  // WhatsApp (Periskope, $20/mo): Rich message with link + greeting (non-blocking)
  // If no context, send single combined SMS via Telnyx + WhatsApp

  let sms1 = null, sms2 = null, wa = null;
  if (firstName || ctx.property) {
    // Personalized flow: 2 SMS + WhatsApp
    const greeting = firstName ? `Ola ${firstName}! ` : '';
    const propRef = ctx.property ? `Ref: ${ctx.property.substring(0, 40)}. ` : '';
    const textMsg = afterHours
      ? `${greeting}CB SouthBay. ${propRef}Fora do horario, registamos o seu contacto. Entraremos em breve.\nResp STOP p/cancelar`
      : `${greeting}CB SouthBay. ${propRef}Lamentamos nao ter atendido. Um consultor ira contacta-lo em breve.\nResp STOP p/cancelar`;
    // WhatsApp: rich personalized message with link (non-blocking, parallel with SMS)
    const waMsg = afterHours
      ? `${greeting}Obrigado por contactar a CB SouthBay 🏠\n${propRef}\nEstamos fora do horário, mas registámos o seu interesse.\n\n📅 Agende uma conversa: ${smartlink}\n\nEntraremos em contacto brevemente!`
      : `${greeting}Obrigado por contactar a CB SouthBay 🏠\n${propRef}\nLamentamos não ter atendido a sua chamada.\n\n📅 Agende aqui o melhor horário: ${smartlink}\n\nUm consultor irá contactá-lo em breve!`;
    const [s1, s2, w] = await Promise.all([
      sendSMS(phone, textMsg),
      sendSMS(phone, `Agende aqui: ${smartlink}\nResp STOP p/cancelar`),
      sendWhatsApp(phone, waMsg).catch(e => ({ provider: 'periskope_wa', success: false, error: e.message }))
    ]);
    sms1 = s1; sms2 = s2; wa = w;
  } else {
    // Generic flow: single SMS with link + WhatsApp
    const msg = afterHours
      ? `CB SouthBay: Fora do horario. Msg registada. Agende: ${smartlink}\nResp STOP p/cancelar`
      : `CB SouthBay: Nao atendemos. Agende aqui: ${smartlink}\nResp STOP p/cancelar`;
    const waMsg = afterHours
      ? `Obrigado por contactar a CB SouthBay 🏠\nEstamos fora do horário, mas registámos o seu contacto.\n\n📅 Agende uma conversa: ${smartlink}`
      : `Obrigado por contactar a CB SouthBay 🏠\nLamentamos não ter atendido.\n\n📅 Agende aqui: ${smartlink}`;
    const [s, w] = await Promise.all([
      sendSMS(phone, msg),
      sendWhatsApp(phone, waMsg).catch(e => ({ provider: 'periskope_wa', success: false, error: e.message }))
    ]);
    sms2 = s; wa = w;
  }

  // HubSpot: enrich with portal context
  const hsProps = {
    lead_source_detail: afterHours ? 'missed_call_afterhours' : 'missed_call',
    ...(ctx.name && { firstname: firstName, lastname: ctx.name.split(' ').slice(1).join(' ') }),
    ...(ctx.portal && { lead_source: ctx.portal }),
    ...(ctx.property && { hs_lead_status: 'NEW' })
  };
  // Wrap property_interest in try/catch
  if (ctx.property) {
    try {
      hsProps.property_interest = ctx.property;
    } catch (e) {
      console.warn('Could not set property_interest:', e.message);
    }
  }

  const [hs, notif] = await Promise.all([
    hubspotFindOrCreate(phone, hsProps),
    sendNotification(
      `🔔 ${afterHours ? 'After-Hours' : 'Chamada Perdida'}: ${firstName || phone}${ctx.property ? ' - ' + ctx.property : ''}`,
      missedCallEmail(phone, source, smartlink, afterHours, ctx)
    )
  ]);

  eventStore.push({ event: 'missed_call_processed', phone, source, ctx, timestamp: receivedAt, afterHours, receivedAt });

  // Persist to Neon (non-blocking)
  const leadId = dbSaveLead({
    phone, name: ctx.name || firstName, portal: ctx.portal, lead_type: afterHours ? 'missed_call_afterhours' : 'missed_call',
    score: 0, tier: 'COLD', property: ctx.property, listing_url: ctx.listing_url, ref: ctx.ref || ref,
    source, smartlink, hubspot_id: hs?.contactId || null
  }).catch(() => null);
  leadId.then(lid => dbLogEvent({
    event_type: 'missed_call_processed', phone, source, portal: ctx.portal, lead_id: lid,
    payload: { afterHours, smartlink, sms1: sms1?.provider, sms2: sms2?.provider, whatsapp: wa?.provider, wa_success: wa?.success }
  }).catch(() => {}));

  return { success: true, phone, source, afterHours, smartlink, context: ctx, sms: sms1 || sms2, sms_link: sms2, whatsapp: wa, hubspot: hs, notification: notif, receivedAt };
}

async function handleCallback(data) {
  if (!data.phone && !data.name) throw new Error('Missing name or phone');
  const ref = generateRef();
  const receivedAt = new Date().toISOString();
  const [hs, notif] = await Promise.all([
    hubspotFindOrCreate(data.phone, {
      firstname: data.name?.split(' ')[0] || '',
      lastname: data.name?.split(' ').slice(1).join(' ') || '',
      lead_source_detail: data.source || 'smartlink_callback'
    }),
    sendNotification(`📞 Callback: ${data.name||data.phone} [${ref}]`, callbackEmail(data, ref))
  ]);
  eventStore.push({ event: 'callback_submitted', phone: data.phone, source: data.source, timestamp: receivedAt, receivedAt });

  // Persist to Neon (non-blocking)
  dbSaveCallback({
    ref, phone: data.phone, name: data.name, email: data.email, interest: data.interest,
    preferred_time: data.preferred_time, message: data.message, source: data.source,
    portal: data.portal, property: data.property, hubspot_id: hs?.contactId || null
  }).catch(() => {});
  dbLogEvent({ event_type: 'callback_submitted', phone: data.phone, source: data.source || 'smartlink_callback' }).catch(() => {});

  return { success: true, ref, hubspot: hs, notification: notif, receivedAt };
}

function handleTrack(data) {
  const record = {
    event: data.event || 'unknown', phone: data.phone || null,
    source: data.source || null, timestamp: data.timestamp || new Date().toISOString(),
    userAgent: data.userAgent || null
  };
  eventStore.push(record);
  if (eventStore.length > 10000) eventStore.splice(0, eventStore.length - 10000);

  // Persist to Neon (non-blocking)
  dbLogEvent({ event_type: record.event, phone: record.phone, source: record.source, payload: { userAgent: record.userAgent } }).catch(() => {});

  return { tracked: true, event: record.event };
}

async function handleStats(query) {
  const limit = parseInt(query.limit) || 100;
  const since = query.since ? new Date(query.since).toISOString() : null;

  // Try Neon first (persistent data)
  const dbStats = await dbGetStats(since).catch(() => null);
  if (dbStats) return dbStats;

  // Fallback: in-memory eventStore
  let filtered = since ? eventStore.filter(e => new Date(e.timestamp) > new Date(since)) : eventStore;
  const stats = {
    total: filtered.length,
    smartlink_opened: filtered.filter(e => e.event === 'smartlink_opened').length,
    callback_form_opened: filtered.filter(e => e.event === 'callback_form_opened').length,
    callback_submitted: filtered.filter(e => e.event === 'callback_submitted').length,
    chat_opened: filtered.filter(e => e.event === 'chat_opened').length,
    missed_calls: filtered.filter(e => e.event === 'missed_call_processed').length,
    unique_phones: [...new Set(filtered.filter(e => e.phone).map(e => e.phone))].length,
    conversion_rate: filtered.length > 0
      ? ((filtered.filter(e => e.event === 'callback_submitted').length / Math.max(1, filtered.filter(e => e.event === 'smartlink_opened').length)) * 100).toFixed(1) + '%'
      : '0%'
  };
  return { stats, recent: filtered.slice(-limit).reverse(), total: filtered.length, source: 'memory' };
}

// ============================================================
// PORTAL EMAIL PARSER
// 5 portals: Idealista, Imovirtual, Green-Acres, Properstar, JamesEdition
// 10 scenarios: calls (missed/busy/answered), messages, visit requests, new leads
// ============================================================

function detectPortal(body, subject = '') {
  // Check forwarded "De:" sender in body (emails forwarded by Miriam/geral@cbsouthbay.pt)
  const b = body || '';
  const s = subject || '';
  if (/forward@egorealestate\.com/i.test(b) || /naoresponder@idealista/i.test(b)) return 'idealista_call';
  if (/reply@idealista\.pt/i.test(b)) return 'idealista_msg';
  if (/profissional@imovirtual\.com/i.test(b)) return 'imovirtual_call';
  if (/noreply@imovirtual\.com/i.test(b)) return 'imovirtual_msg';
  if (/no-reply-pt@email\.green-acres\.com/i.test(b)) {
    return /ligou-lhe/i.test(b) ? 'greenacres_call' : 'greenacres_msg';
  }
  if (/noreply@properstar\.com/i.test(b)) return 'properstar';
  if (/contact@account\.jamesedition\.com/i.test(b)) return 'jamesedition';
  // Fallback: check subject patterns
  if (/chamada.*anuncios/i.test(s)) return 'idealista_call';
  if (/mensagem.*imóvel/i.test(s) || /resposta.*imóvel/i.test(s)) return 'idealista_msg';
  if (/interessado.*imovirtual/i.test(s)) return 'imovirtual_call';
  if (/mensagem.*imovirtual/i.test(s)) return 'imovirtual_msg';
  if (/pedido de informação/i.test(s) && /green-acres/i.test(b)) return 'greenacres_msg';
  if (/properstar/i.test(s) || /pedido de visita/i.test(s)) return 'properstar';
  if (/jamesedition/i.test(s) || /new lead/i.test(s)) return 'jamesedition';
  return 'unknown';
}

function parseIdealistaCall(body) {
  const phoneM = body.match(/telefone é:\s*(\d+)/);
  const dateM = body.match(/Data e hora:\s*([\d/]+ [\d:]+)/);
  const statusM = body.match(/Estado:\s*(.+?)[\r\n]/);
  const durationM = body.match(/Duração em segundos:\s*(\d+)/);
  const trackingM = body.match(/controlo de chamadas:\s*(\d+)/);
  const adCodeM = body.match(/Código do anúncio contactado:\s*(\d+)/);
  const refM = body.match(/Ref\.\s*(CB[\w-]+)/);
  const adUrlM = body.match(/idealista\.pt\/(\d+)/);

  const status = (statusM?.[1] || '').trim().toLowerCase();
  return {
    type: status === 'atendida' ? 'answered_call' : 'missed_call',
    portal: 'idealista',
    phone: phoneM?.[1] || null,
    name: null,
    email: null,
    message: null,
    call_status: status,
    call_duration: durationM?.[1] ? parseInt(durationM[1]) : 0,
    call_datetime: dateM?.[1] || null,
    tracking_number: trackingM?.[1] || null,
    ad_code: adCodeM?.[1] || null,
    ref: refM?.[1] || null,
    listing_url: adUrlM?.[1] ? `https://www.idealista.pt/${adUrlM[1]}` : null,
    property: refM?.[1] ? `Ref. ${refM[1]}` : null,
    price: null
  };
}

function parseIdealistaMsg(body, subject = '') {
  // Name from subject: "Nova mensagem de {name} sobre" or "Resposta de {name} sobre"
  const nameSubj = subject.match(/(?:Nova mensagem de|Resposta de)\s+(.+?)\s+sobre/);
  // Name from body: standalone text before phone
  const nameBody = body.match(/(?:empty_avatar\.png[\s\S]*?)\n\s*\n\s*([A-Z][a-záàâãéèêíïóôõöúçñ\s]+)\n/i);
  const name = nameSubj?.[1] || nameBody?.[1]?.trim() || null;

  const phoneM = body.match(/tel:\+?(\d+)/);
  const emailRaw = body.match(/mailto:([^\s?"<>]+@(?!idealista|cbsouthbay)[^\s?"<>]+)/);
  const emailM = emailRaw ? [null, emailRaw[1].replace(/[<>]/g, '')] : null;
  // Message text: after name block, before property block
  const msgM = body.match(/(?:Mensagens de .+?novas\s*\n|Email[\s\S]*?\n\s*\n\s*\n)([\s\S]*?)(?:\n\s*\n\s*<|\n\s*\n\s*Ref)/);
  const msgAlt = body.match(/cumprimentos\s*\n\s*\n([\s\S]*?)(?:\n\s*\n\s*<)/i);
  const message = msgM?.[1]?.trim() || msgAlt?.[1]?.trim() || null;

  const refM = body.match(/Ref\.\s*(CB[\w-]+)/);
  const adCodeM = body.match(/Código do anúncio:\s*(\d+)/);
  const priceM = body.match(/([\d.,]+)\s*€/);
  // Property from subject
  const propSubj = subject.match(/(?:com ref:.*?,\s*|imóvel,\s*)(.*?)$/);
  const propBody = body.match(/idealista\.pt\/\d+[^>]*>\s*([^\n<]+)/);
  const property = propSubj?.[1]?.trim() || propBody?.[1]?.trim() || null;
  const adUrlM = body.match(/idealista\.pt\/(\d+)/);

  const isReply = /resposta de/i.test(subject);

  return {
    type: isReply ? 'chat_reply' : 'new_message',
    portal: 'idealista',
    phone: phoneM?.[1] ? normalizePhone(phoneM[1]) : null,
    name,
    email: emailM?.[1] || null,
    message,
    call_status: null,
    call_duration: null,
    call_datetime: null,
    tracking_number: null,
    ad_code: adCodeM?.[1] || null,
    ref: refM?.[1] || null,
    listing_url: adUrlM?.[1] ? `https://www.idealista.pt/${adUrlM[1]}` : null,
    property,
    price: priceM?.[1] ? priceM[1] + ' €' : null
  };
}

function parseImovirtualCall(body) {
  const callerM = body.match(/interessado é o \+?(\d+)/);
  const trackingM = body.match(/para o número \+?(\d+)/);
  return {
    type: 'missed_call',
    portal: 'imovirtual',
    phone: callerM?.[1] || null,
    name: null,
    email: null,
    message: null,
    call_status: 'nao atendida',
    call_duration: null,
    call_datetime: null,
    tracking_number: trackingM?.[1] || null,
    ad_code: null,
    ref: null,
    listing_url: null,
    property: null,
    price: null
  };
}

function parseImovirtualMsg(body) {
  // Name: appears after avatar image, before email
  const nameM = body.match(/avatar\.png[\s\S]*?\n\s*\n\s*([A-Z][a-záàâãéèêíïóôõöúçñ\s]+)\s*\n/i);
  const emailRawIV = body.match(/mailto:([^\s?"<>]+@(?!cbsouthbay|imovirtual)[^\s?"<>]+)/);
  const emailM = emailRawIV ? [null, emailRawIV[1].replace(/[<>]/g, '')] : null;
  const phoneM = body.match(/tel:\+?(\d+)/);
  const priceM = body.match(/(\d+)\s*EUR/);
  const refM = body.match(/Referência interna:\s*(CB[\w-]+)/);
  const idM = body.match(/ID:\s*(\d+)/);
  const alsoM = body.match(/enviada também para\s+(\S+@\S+)/);
  // Property: title after price
  const propM = body.match(/imovirtual\.com\/pt\/anuncio\/[^>]*>\s*([^\n<]+)/);
  const propAlt = body.match(/(\d+)\s*EUR[\s\S]*?imovirtual\.com[^>]*>\s*([^\n<]+)/);
  const property = propM?.[1]?.trim() || propAlt?.[2]?.trim() || null;
  // Message
  const msgM = body.match(/\d{2}\s+\w+\.,\s*\d{4},\s*[\d:]+\s+([\s\S]*?)(?:\n\s*\n\s*<|\n\s*\n\s*Responder)/);
  // Address
  const addrM = body.match(/(?:Apartamento|Moradia|Vivenda)[^\n]*\n\s*([^\n]+(?:Setúbal|Lisboa|Porto|Faro|Aveiro|Braga|Coimbra|Leiria)[^\n]*)/i);

  return {
    type: 'new_message',
    portal: 'imovirtual',
    phone: phoneM?.[1] ? normalizePhone(phoneM[1]) : null,
    name: nameM?.[1]?.trim() || null,
    email: emailM?.[1] || null,
    message: msgM?.[1]?.replace(/\[Solicite mais informações\]\s*/g, '').trim() || null,
    call_status: null,
    call_duration: null,
    call_datetime: null,
    tracking_number: null,
    ad_code: idM?.[1] || null,
    ref: refM?.[1] || null,
    listing_url: refM?.[1] ? `https://www.imovirtual.com/pt/anuncio/-ID${idM?.[1]}.html` : null,
    property,
    price: priceM?.[1] ? priceM[1] + ' EUR' : null,
    also_sent_to: alsoM?.[1] || null
  };
}

function parseGreenAcresCall(body, subject = '') {
  const phoneM = body.match(/tel:\+?(\d+)/) || body.match(/Telefone[\s\S]*?([\d\s-]{8,})/);
  const nameM = body.match(/Nome do contacto\s*\n\s*\n\s*(.+?)[\r\n]/);
  const refM = body.match(/Ref\.\s*(_?cb[\w-]+)/i);
  // Subject: "Pedido de informação - {type} - Compra - {location} {area} {price}"
  const subjM = subject.match(/Pedido de informação - (.+?) - Compra - (.+?)\s+(\d+)m²\s+([\d.,]+)\s*€/);
  const descM = body.match(/(?:1\.190\.000|195\.000|[\d.,]+)\s*€[\s\S]*?\n\s*\n\s*\n([\s\S]*?)(?:\nRef\.|>> mais)/);

  const rawPhone = phoneM?.[1] || phoneM?.[2] || null;
  const cleanPhone = rawPhone ? rawPhone.replace(/[\s-]/g, '') : null;

  return {
    type: 'call',
    portal: 'green-acres',
    phone: cleanPhone ? normalizePhone(cleanPhone) : null,
    name: nameM?.[1]?.trim() === 'não informado' ? null : nameM?.[1]?.trim() || null,
    email: null,
    message: null,
    call_status: null,
    call_duration: null,
    call_datetime: null,
    tracking_number: null,
    ad_code: null,
    ref: refM?.[1] || null,
    listing_url: null,
    property: subjM ? `${subjM[1]} - ${subjM[2]} ${subjM[3]}m²` : null,
    price: subjM?.[4] ? subjM[4] + ' €' : null
  };
}

function parseGreenAcresMsg(body, subject = '') {
  const nameM = body.match(/Nome do contacto\s*\n\s*\n\s*(.+?)[\r\n]/);
  const emailM = body.match(/Email\s*\n\s*\n\s*(\S+@\S+)/);
  const msgM = body.match(/Mensagem\s*\n\s*\n\s*([\s\S]*?)(?:\n\s*\n\s*Nome|\n\s*\n\s*\n)/);
  const refM = body.match(/Ref\.\s*(_?cb[\w-]+)/i);
  const subjM = subject.match(/Pedido de informação - (.+?) - Compra - (.+?)\s+(\d+)m²\s+([\d.,]+)\s*€/);

  return {
    type: 'new_message',
    portal: 'green-acres',
    phone: null, // Green-Acres messages don't include phone
    name: nameM?.[1]?.trim() || null,
    email: emailM?.[1]?.trim() || null,
    message: msgM?.[1]?.trim() || null,
    call_status: null,
    call_duration: null,
    call_datetime: null,
    tracking_number: null,
    ad_code: null,
    ref: refM?.[1] || null,
    listing_url: null,
    property: subjM ? `${subjM[1]} - ${subjM[2]} ${subjM[3]}m²` : null,
    price: subjM?.[4] ? subjM[4] + ' €' : null
  };
}

function parsePropertystar(body, subject = '') {
  const nameM = body.match(/Name:\s*(.+?)[\r\n]/);
  const emailM = body.match(/E-mail:[\s\S]*?(\S+@reply\.properstar\.com)/);
  const phoneM = body.match(/Phone:\s*(\+?\d+)/) || body.match(/tel:(\+?\d+)/);
  const refM = body.match(/Referência:\s*(\w+)/);
  const crmIdM = body.match(/ID do seu CRM:\s*(\S+)/);
  const priceM = body.match(/EUR\s*([\d\s]+)/);
  const msgM = body.match(/Message:\s*\n\s*\n?\s*([\s\S]*?)(?:\n\s*Data pretendida|\n\s*⚠)/);
  const dateM = body.match(/Data pretendida:\s*(.+?)[\r\n]/);
  const leadCodeM = subject.match(/#(\w+)\)/);
  // Property: "Moradia isolada T4+1 | Cabra Figa..."
  const propM = body.match(/Listagem solicitada[\s\S]*?\n\s*\n\s*([^\n]+)/);
  const propAlt = body.match(/(?:Casa|Moradia|Apartamento|Vivenda)[^\n]*\|[^\n]+/i);

  return {
    type: 'visit_request',
    portal: 'properstar',
    phone: phoneM?.[1] ? normalizePhone(phoneM[1]) : null,
    name: nameM?.[1]?.trim() || null,
    email: emailM?.[1] || null,
    message: msgM?.[1]?.trim() || null,
    call_status: null,
    call_duration: null,
    call_datetime: null,
    tracking_number: null,
    ad_code: leadCodeM?.[1] || null,
    ref: refM?.[1] || null,
    listing_url: null,
    property: propM?.[1]?.trim() || propAlt?.[0]?.trim() || null,
    price: priceM?.[1] ? 'EUR ' + priceM[1].trim() : null,
    crm_id: crmIdM?.[1] || null,
    preferred_date: dateM?.[1]?.trim() || null,
    dashboard_url: body.match(/dashboard\.properstar\.com\/messages\/(\d+)/)?.[0] || null
  };
}

function parseJamesEdition(body) {
  const nameM = body.match(/Lead name\s*\n\s*\n\s*(.+?)[\r\n]/);
  const emailRaw = body.match(/Lead email[\s\S]*?mailto:([^\s?<>]+@(?!jamesedition)[^\s?<>]+)/);
  const emailM = emailRaw ? [null, emailRaw[1].replace(/[<>]/g, '')] : null;
  const phoneM = body.match(/Lead phone number\s*\n\s*\n\s*(\+?[\d\s-]+?)[\r\n]/);
  const countryM = body.match(/Country\s*\n\s*\n\s*(.+?)[\r\n]/);
  const refM = body.match(/Internal Reference\s*\n\s*\n\s*(\S+)/);
  const msgM = body.match(/Message\s*\n\s*\n([\s\S]*?)(?:\nTo see the full)/);
  const inboxM = body.match(/jamesedition\.com\/seller\/inbox\/(\d+)/);
  const propM = body.match(/Listing\s*\n\s*\n\s*([\s\S]*?)(?:\n\s*\n|\n\s*Internal)/);

  const phone = phoneM?.[1]?.trim();
  const hasPhone = phone && phone.length > 3 && /\d/.test(phone);

  return {
    type: 'new_lead',
    portal: 'jamesedition',
    phone: hasPhone ? normalizePhone(phone) : null,
    name: nameM?.[1]?.trim() || null,
    email: emailM?.[1] || null,
    message: msgM?.[1]?.trim() || null,
    call_status: null,
    call_duration: null,
    call_datetime: null,
    tracking_number: null,
    ad_code: inboxM?.[1] || null,
    ref: refM?.[1] || null,
    listing_url: inboxM?.[1] ? `https://www.jamesedition.com/seller/inbox/${inboxM[1]}` : null,
    property: propM?.[1]?.trim() || null,
    price: null,
    country: countryM?.[1]?.trim() || null
  };
}

function parsePortalEmail(body, subject = '') {
  const portal = detectPortal(body, subject);
  let parsed;

  switch (portal) {
    case 'idealista_call': parsed = parseIdealistaCall(body); break;
    case 'idealista_msg':  parsed = parseIdealistaMsg(body, subject); break;
    case 'imovirtual_call': parsed = parseImovirtualCall(body); break;
    case 'imovirtual_msg': parsed = parseImovirtualMsg(body); break;
    case 'greenacres_call': parsed = parseGreenAcresCall(body, subject); break;
    case 'greenacres_msg': parsed = parseGreenAcresMsg(body, subject); break;
    case 'properstar':     parsed = parsePropertystar(body, subject); break;
    case 'jamesedition':   parsed = parseJamesEdition(body); break;
    default:
      return { portal: 'unknown', type: 'unknown', error: 'Could not detect portal from email content' };
  }

  return { ...parsed, _portal_detected: portal };
}

async function handleParseEmail(payload) {
  const { body, subject, from, html } = payload;
  const emailContent = body || html || '';
  if (!emailContent) throw new Error('Missing email body/html content');

  // Check for duplicate email
  if (isDuplicateEmail(emailContent)) {
    return { success: false, error: 'Duplicate email detected (within 5 minutes)', isDuplicate: true };
  }

  // Parse the email
  const parsed = parsePortalEmail(emailContent, subject || '');

  if (parsed.portal === 'unknown') {
    return { success: false, error: 'Unrecognized portal email format', parsed };
  }

  // Calculate lead score
  const leadScore = scoreLead(parsed);

  // Decision: what action to take?
  const actions = [];
  const receivedAt = new Date().toISOString();

  // Case 1: Answered call — only log, no SMS
  if (parsed.type === 'answered_call') {
    if (parsed.phone) {
      const hs = await hubspotFindOrCreate(normalizePhone(parsed.phone), {
        lead_source: parsed.portal,
        lead_source_detail: 'answered_call',
        ...(parsed.ref && { property_interest: parsed.ref })
      });
      actions.push({ action: 'hubspot_log', result: hs });
    }
    eventStore.push({ event: 'portal_answered_call', portal: parsed.portal, phone: parsed.phone, timestamp: receivedAt, receivedAt });
    dbLogEvent({ event_type: 'portal_answered_call', phone: parsed.phone, portal: parsed.portal, source: `${parsed.portal}_answered_call` }).catch(() => {});
    return { success: true, type: 'answered_call', parsed, actions, message: 'Call was answered - logged only, no SMS sent', leadScore, receivedAt };
  }

  // Case 2: Has phone → trigger missed-call flow (SMS + HubSpot + Notification)
  if (parsed.phone) {
    const result = await handleMissedCall({
      phone: parsed.phone,
      name: parsed.name || '',
      property: parsed.property || parsed.ref || '',
      portal: parsed.portal,
      listing_url: parsed.listing_url || '',
      source: `${parsed.portal}_${parsed.type}`
    });
    actions.push({ action: 'missed_call_flow', result });
  }

  // Case 3: No phone but has email → HubSpot + notification only (e.g. JamesEdition without phone)
  if (!parsed.phone && parsed.email) {
    const hsProps = {
      email: parsed.email,
      lead_source: parsed.portal,
      lead_source_detail: parsed.type,
      ...(parsed.name && { firstname: parsed.name.split(' ')[0], lastname: parsed.name.split(' ').slice(1).join(' ') }),
      ...(parsed.property && { property_interest: parsed.property }),
      ...(parsed.ref && { hs_lead_status: 'NEW' })
    };
    // For email-only leads, create in HubSpot by searching email
    const token = HUBSPOT_TOKEN();
    let hs = { skipped: true };
    if (token) {
      try {
        const sr = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ filterGroups: [{ filters: [{ propertyName: 'email', operator: 'EQ', value: parsed.email }] }], limit: 1 })
        });
        const sd = await sr.json();
        if (sd.total > 0) {
          const cid = sd.results[0].id;
          await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${cid}`, {
            method: 'PATCH',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ properties: { hs_lead_status: 'OPEN', ...hsProps } })
          });
          hs = { action: 'updated', contactId: cid };
        } else {
          const cr = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ properties: { ...hsProps, lifecyclestage: 'lead', hs_lead_status: 'NEW', hubspot_owner_id: OWNER_ID() } })
          });
          const cd = await cr.json();
          hs = { action: 'created', contactId: cd.id };
        }
      } catch (e) { hs = { error: e.message }; }
    }
    actions.push({ action: 'hubspot_email_lead', result: hs });

    // Send notification
    const firstName = parsed.name?.split(' ')[0] || parsed.email;
    const notif = await sendNotification(
      `🔔 Nova Lead (${parsed.portal}): ${firstName}${parsed.property ? ' - ' + parsed.property : ''}`,
      missedCallEmail(parsed.email, `${parsed.portal}_${parsed.type}`, parsed.listing_url || '#', false, {
        name: parsed.name || '', property: parsed.property || '', portal: parsed.portal, listing_url: parsed.listing_url || ''
      }, leadScore)
    );
    actions.push({ action: 'notification', result: notif });
  }

  // Case 4: No phone AND no email (shouldn't happen but handle gracefully)
  if (!parsed.phone && !parsed.email) {
    return { success: false, parsed, error: 'No phone or email found in email - cannot process lead', leadScore, receivedAt };
  }

  eventStore.push({ event: 'portal_email_parsed', portal: parsed.portal, type: parsed.type, phone: parsed.phone, timestamp: receivedAt, leadScore: leadScore.tier, receivedAt });

  // Persist to Neon (non-blocking)
  dbLogEvent({
    event_type: 'portal_email_parsed', phone: parsed.phone, email: parsed.email,
    portal: parsed.portal, source: `${parsed.portal}_${parsed.type}`,
    payload: { type: parsed.type, tier: leadScore.tier, score: leadScore.score }
  }).catch(() => {});

  return { success: true, parsed, actions, leadScore, receivedAt };
}

async function handleInboundEmail(payload) {
  // Resend inbound email webhook format:
  // { from, to, subject, text, html, ... }
  const { from, to, subject, text, html } = payload;
  const body = text || html || '';
  
  if (!body) throw new Error('Missing email body/html content');

  // Convert to parse-email format and process
  return await handleParseEmail({ from, to, subject, body, html });
}

// ============================================================
// MAIN HANDLER
// ============================================================
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const action = req.query.action || req.body?.action || '';

  try {
    // GET actions (no auth required)
    if (req.method === 'GET') {
      if (action === 'stats') return res.status(200).json(await handleStats(req.query));
      if (action === 'health') return res.status(200).json({
        status: 'ok', timestamp: new Date().toISOString(),
        version: '2.2-whatsapp',
        businessHours: isBusinessHours(),
        auth_enabled: !!CB_API_KEY(),
        lead_scoring_enabled: true,
        deduplication_enabled: true,
        rate_limiting_enabled: true,
        persistence: !!DATABASE_URL() ? 'neon' : 'memory',
        endpoints: ['missed-call', 'callback', 'track', 'parse-email', 'inbound-email', 'stats', 'health'],
        events_in_memory: eventStore.length,
        providers: {
          zadarma: !!ZADARMA_KEY(),
          telnyx: !!TELNYX_KEY(),
          telnyx_profile: !!(process.env.TELNYX_MESSAGING_PROFILE),
          telnyx_sender: process.env.TELNYX_SENDER || 'AiParaTi',
          hubspot: !!HUBSPOT_TOKEN(),
          resend: !!RESEND_KEY(),
          neon: !!DATABASE_URL(),
          periskope_wa: !!PERISKOPE_API_KEY()
        }
      });
      return res.status(200).json(await handleStats(req.query)); // default to stats
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    // POST actions - require auth for sensitive endpoints
    const sensitiveActions = ['missed-call', 'parse-email', 'inbound-email'];
    if (sensitiveActions.includes(action) && !requireAuth(req)) {
      return res.status(401).json({ error: 'Unauthorized - missing or invalid X-API-Key header' });
    }

    switch (action) {
      case 'missed-call':
        return res.status(200).json(await handleMissedCall(req.body));
      case 'callback':
        return res.status(200).json(await handleCallback(req.body));
      case 'track':
        return res.status(200).json(await handleTrack(req.body));
      case 'parse-email':
        return res.status(200).json(await handleParseEmail(req.body));
      case 'inbound-email':
        return res.status(200).json(await handleInboundEmail(req.body));
      default:
        // Auto-detect by payload
        if (req.body.event && (req.body.caller_id || req.body.disposition)) {
          return res.status(200).json(await handleMissedCall(req.body));
        }
        if (req.body.event && typeof req.body.event === 'string' && req.body.event.startsWith('smartlink')) {
          return res.status(200).json(await handleTrack(req.body));
        }
        if (req.body.preferred_time || req.body.interest) {
          return res.status(200).json(await handleCallback(req.body));
        }
        if (req.body.phone) {
          return res.status(200).json(await handleMissedCall(req.body));
        }
        return res.status(400).json({ error: 'Unknown action. Use ?action=missed-call|callback|track|parse-email|inbound-email|stats|health' });
    }
  } catch (error) {
    console.error(`CB SouthBay [${action}] error:`, error);
    return res.status(500).json({ error: error.message });
  }
}
