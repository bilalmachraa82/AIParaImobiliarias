export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const payload = req.body;
    console.log('Post-call webhook received:', JSON.stringify(payload).slice(0, 500));

    // Extract conversation data from ElevenLabs webhook payload
    const conversationId = payload.conversation_id || payload.data?.conversation_id;
    let transcript = payload.transcript || payload.data?.transcript || [];
    let analysis = payload.analysis || payload.data?.analysis || {};
    let metadata = payload.metadata || payload.data?.metadata || {};
    let callDuration = payload.duration_seconds || payload.data?.duration_seconds || 0;
    let callStatus = payload.status || payload.data?.status || 'unknown';
    const agentId = payload.agent_id || payload.data?.agent_id || null;

    // If analysis is empty/missing, fetch full conversation from ElevenLabs API
    // The webhook payload often only contains conversation_id + agent_id
    const hasAnalysis = analysis && Object.keys(analysis).length > 0 &&
      (analysis.data_collection_results || analysis.data_collection);
    if (!hasAnalysis && conversationId) {
      console.log('Analysis missing from payload, fetching from ElevenLabs API...');
      try {
        const convData = await fetchConversationFromElevenLabs(conversationId);
        if (convData) {
          analysis = convData.analysis || analysis;
          transcript = convData.transcript || transcript;
          metadata = convData.metadata || metadata;
          callDuration = callDuration || convData.call_duration_secs || 0;
          callStatus = callStatus !== 'unknown' ? callStatus : (convData.status || 'unknown');
        }
      } catch (e) {
        console.error('Failed to fetch conversation from ElevenLabs:', e.message);
      }
    }

    // Extract lead info from transcript/analysis
    const leadInfo = extractLeadInfo(transcript, analysis, metadata);
    console.log('Extracted lead info:', JSON.stringify(leadInfo));

    const results = { sms: null, whatsapp: null, email: null, hubspot: null, sheets: null };

    // 1. Create/update HubSpot contact
    try {
      results.hubspot = await createHubSpotContact(leadInfo, conversationId, callDuration, callStatus, agentId);
      console.log('HubSpot:', results.hubspot);
    } catch (e) {
      console.error('HubSpot failed:', e.message);
      results.hubspot = { error: e.message };
    }

    // 2. MULTI-CHANNEL MESSAGING — Smart routing
    // Priority: WhatsApp (rich) > Telnyx SMS (links) > Zadarma SMS (basic)
    if (leadInfo.phone) {
      const channelResult = await sendMultiChannelMessage(leadInfo, agentId);
      results.sms = channelResult.sms || null;
      results.whatsapp = channelResult.whatsapp || null;
      console.log('Messaging:', channelResult);
    }

    // 3. Send email confirmation if we have a valid email
    if (leadInfo.email && leadInfo.email.includes('@')) {
      try {
        results.email = await sendConfirmationEmail(leadInfo, agentId);
        console.log('Email sent:', results.email);
      } catch (e) {
        console.error('Email failed:', e.message);
        results.email = { error: e.message };
      }
    }

    // 4. Log to Google Sheets (real-time tracking dashboard)
    try {
      results.sheets = await appendToGoogleSheets(leadInfo, conversationId, callDuration, callStatus, results);
      console.log('Sheets:', results.sheets);
    } catch (e) {
      console.error('Google Sheets failed:', e.message);
      results.sheets = { error: e.message };
    }

    // 5. Notify Bilal via email with full summary
    try {
      await notifyBilal(leadInfo, conversationId, callDuration, results, agentId);
    } catch (e) {
      console.error('Bilal notification failed:', e.message);
    }

    // 6. SMS notification to Bilal (instant alert)
    try {
      const agentName = getAgentName(agentId);
      const bilalSmsText = `[AiParaTi] ${agentName}: ${leadInfo.name || 'Lead'} | ${leadInfo.interest || '?'} | ${leadInfo.meeting_booked ? 'REUNIAO MARCADA' : 'Sem reuniao'} | ${Math.round(callDuration/60)}min`;
      await sendZadarmaSMSDirect('+351918911308', bilalSmsText);
      console.log('SMS to Bilal sent');
    } catch (e) {
      console.error('Bilal SMS failed:', e.message);
    }

    return res.status(200).json({
      success: true,
      conversation_id: conversationId,
      agent_id: agentId,
      lead: leadInfo,
      results
    });

  } catch (error) {
    console.error('Post-call webhook error:', error);
    return res.status(200).json({ success: false, error: error.message });
  }
}

// ─── FETCH CONVERSATION FROM ELEVENLABS API ─────────────────────────
async function fetchConversationFromElevenLabs(conversationId) {
  const API_KEY = process.env.ELEVENLABS_API_KEY;
  if (!API_KEY) {
    console.log('ELEVENLABS_API_KEY not configured, cannot fetch conversation');
    return null;
  }
  const response = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversations/${conversationId}`,
    { headers: { 'xi-api-key': API_KEY } }
  );
  if (!response.ok) {
    throw new Error(`ElevenLabs API ${response.status}: ${await response.text()}`);
  }
  return await response.json();
}

// ─── EXTRACT LEAD INFO ──────────────────────────────────────────────
function extractLeadInfo(transcript, analysis, metadata) {
  const info = {
    name: null,
    email: null,
    phone: null,
    business_area: null,
    interest: 'Baixo',
    meeting_booked: false,
    meeting_date: null,
    objections: null,
    pain_type: null,
    company_name: null
  };

  // Extract from ElevenLabs analysis.data_collection_results (structured data)
  // Each field is an object: { value: "...", rationale: "...", data_collection_id: "..." }
  // Also try legacy data_collection path for backwards compatibility
  const dcr = analysis.data_collection_results || analysis.data_collection || {};

  // Helper: extract .value from nested object, or use direct value if string
  const dcVal = (key) => {
    const field = dcr[key];
    if (!field) return null;
    if (typeof field === 'string') return field || null;
    if (typeof field === 'object' && field.value !== undefined) return field.value || null;
    return null;
  };

  if (Object.keys(dcr).length > 0) {
    info.name = dcVal('lead_name') || dcVal('name') || dcVal('nome') || null;
    info.email = dcVal('email') || null;
    info.phone = dcVal('phone_number') || dcVal('phone') || dcVal('telefone') || null;
    info.business_area = dcVal('business_area') || dcVal('area_negocio') || null;
    const interestVal = dcVal('interest_level') || dcVal('nivel_interesse');
    if (interestVal) info.interest = interestVal;
    const meetingVal = dcVal('meeting_booked');
    info.meeting_booked = meetingVal === 'yes' || meetingVal === 'sim' || meetingVal === true;
    info.meeting_date = dcVal('meeting_date') || dcVal('data_reuniao') || null;
    info.objections = dcVal('objections') || dcVal('objecoes') || null;
    info.pain_type = dcVal('pain_type') || dcVal('tipo_problema') || null;
    info.company_name = dcVal('company_name') || dcVal('empresa') || null;
  }

  // Parse transcript for missing info
  const fullText = transcript.map(m => m.message || m.text || '').join(' ');

  if (!info.email) {
    const emailMatch = fullText.match(/[\w.-]+@[\w.-]+\.\w+/);
    if (emailMatch) info.email = emailMatch[0];
  }

  if (!info.meeting_booked) {
    if (fullText.includes('agendad') || fullText.includes('marcad') || fullText.includes('confirmação') || fullText.includes('confirmado')) {
      info.meeting_booked = true;
    }
  }

  // Get evaluation results — each field is { criteria_id, result, rationale }
  if (analysis.evaluation_criteria_results) {
    const ecr = analysis.evaluation_criteria_results;
    const ecrVal = (key) => {
      const f = ecr[key];
      if (!f) return null;
      if (typeof f === 'string') return f;
      if (typeof f === 'object' && f.result !== undefined) return f.result || null;
      return null;
    };
    const interestEcr = ecrVal('interest_level');
    if (interestEcr && interestEcr !== 'unknown') info.interest = interestEcr;
    if (!info.meeting_booked) {
      const meetingEcr = ecrVal('meeting_booked');
      if (meetingEcr) info.meeting_booked = meetingEcr.toLowerCase().includes('success') || meetingEcr.toLowerCase().includes('yes') || meetingEcr.toLowerCase().includes('sim');
    }
    const painEcr = ecrVal('pain_type');
    if (painEcr && !info.pain_type) info.pain_type = painEcr;
  }

  // Get phone from metadata (outbound call destination)
  if (!info.phone) {
    info.phone = metadata.to_number || metadata.phone_number || analysis.to_number || null;
  }

  return info;
}

// ─── MULTI-CHANNEL MESSAGING ENGINE ─────────────────────────────────
// Priority: WhatsApp (richest) > Telnyx SMS (links OK) > Zadarma SMS (no links)
async function sendMultiChannelMessage(leadInfo, agentId) {
  const result = { channel: null, sms: null, whatsapp: null };

  // Determine if message needs links (imobiliário = yes)
  const needsLinks = leadInfo.business_area &&
    (leadInfo.business_area.toLowerCase().includes('imobili') ||
     leadInfo.business_area.toLowerCase().includes('real estate') ||
     leadInfo.business_area.toLowerCase().includes('propriedade'));

  // Determine agent name for branding
  const agentName = getAgentName(agentId);

  // CHANNEL 1: Try WhatsApp Business API first (richest experience)
  const WHATSAPP_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
  const WHATSAPP_PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (WHATSAPP_TOKEN && WHATSAPP_PHONE_ID) {
    try {
      result.whatsapp = await sendWhatsAppMessage(leadInfo, agentName);
      result.channel = 'whatsapp';
      console.log('WhatsApp sent:', result.whatsapp);
      return result; // WhatsApp sent — no need for SMS
    } catch (e) {
      console.error('WhatsApp failed, falling back to SMS:', e.message);
      result.whatsapp = { error: e.message };
    }
  }

  // CHANNEL 2: Try Telnyx SMS (supports links for PT numbers)
  const TELNYX_API_KEY = process.env.TELNYX_API_KEY;
  if (TELNYX_API_KEY && (needsLinks || !process.env.ZADARMA_API_KEY)) {
    try {
      result.sms = await sendTelnyxSMS(leadInfo, agentName);
      result.channel = 'telnyx';
      console.log('Telnyx SMS sent:', result.sms);
      return result;
    } catch (e) {
      console.error('Telnyx SMS failed, falling back to Zadarma:', e.message);
      result.sms = { error: e.message, provider: 'telnyx' };
    }
  }

  // CHANNEL 3: Zadarma SMS (basic, no links allowed for PT numbers)
  try {
    result.sms = await sendZadarmaSMS(leadInfo, agentName);
    result.channel = 'zadarma';
    console.log('Zadarma SMS sent:', result.sms);
  } catch (e) {
    console.error('Zadarma SMS failed:', e.message);
    result.sms = { error: e.message, provider: 'zadarma' };
  }

  return result;
}

function getAgentName(agentId) {
  const agents = {
    'agent_9701kk5bypjgeha85hseehjh64zg': 'Lia',
    'agent_2601kk2e11xcedav48wqr2c2gwhw': 'Clara',
    'agent_4501kk38dcr8ee8arjq9jxpxqv8n': 'Sofia',
    'agent_0501kk2x1t24evf8msj67h99b1zq': 'MarIA',
    'agent_3701kk2x3rtjfr8af9np4hmhetc7': 'Rita'
  };
  return agents[agentId] || 'Lia';
}

// ─── WHATSAPP BUSINESS API ──────────────────────────────────────────
// Uses Meta Cloud API — requires WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID
async function sendWhatsAppMessage(leadInfo, agentName) {
  const WHATSAPP_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN;
  const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!WHATSAPP_TOKEN || !PHONE_ID) {
    return { skipped: true, reason: 'WhatsApp not configured' };
  }

  // Clean phone number for WhatsApp (remove + and spaces)
  const waPhone = leadInfo.phone.replace(/[\s+\-()]/g, '');

  // Use approved template for outbound (Meta requirement)
  // Template: post_call_followup — must be created & approved in Meta Business Manager
  const templateName = leadInfo.meeting_booked ? 'meeting_confirmation' : 'post_call_followup';

  const body = {
    messaging_product: 'whatsapp',
    to: waPhone,
    type: 'template',
    template: {
      name: templateName,
      language: { code: 'pt_PT' },
      components: [
        {
          type: 'body',
          parameters: [
            { type: 'text', text: leadInfo.name || 'estimado cliente' },
            { type: 'text', text: agentName }
          ]
        }
      ]
    }
  };

  // If meeting booked and date available, add it
  if (leadInfo.meeting_booked && leadInfo.meeting_date) {
    body.template.components[0].parameters.push(
      { type: 'text', text: leadInfo.meeting_date }
    );
  }

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${PHONE_ID}/messages`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${WHATSAPP_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    }
  );

  const data = await response.json();
  if (data.error) throw new Error(data.error.message);
  return { provider: 'whatsapp', message_id: data.messages?.[0]?.id, status: 'sent' };
}

// ─── TELNYX SMS (supports links for PT numbers!) ────────────────────
async function sendTelnyxSMS(leadInfo, agentName) {
  const TELNYX_API_KEY = process.env.TELNYX_API_KEY;
  if (!TELNYX_API_KEY) {
    return { skipped: true, reason: 'Telnyx not configured' };
  }

  // Telnyx CAN send links to PT numbers — no content restrictions!
  const message = leadInfo.meeting_booked
    ? `Ola${leadInfo.name ? ' ' + leadInfo.name : ''}! ${agentName} da AiParaTi: demonstracao confirmada${leadInfo.meeting_date ? ' para ' + leadInfo.meeting_date : ''}. Detalhes: https://aiparati.pt/demo`
    : `Ola${leadInfo.name ? ' ' + leadInfo.name : ''}! Obrigada pelo tempo. ${agentName} da AiParaTi. Saiba mais: https://aiparati.pt`;

  const response = await fetch('https://api.telnyx.com/v2/messages', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TELNYX_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: '+351210210196',
      to: leadInfo.phone,
      text: message,
      type: 'SMS'
    })
  });

  const data = await response.json();
  if (data.errors) throw new Error(JSON.stringify(data.errors));
  return { provider: 'telnyx', message_id: data.data?.id, status: 'sent', has_link: true };
}

// ─── ZADARMA SMS (PHP-compatible HMAC-SHA1 auth) ────────────────────
// PHP urlencode: only [a-zA-Z0-9] and -_. are NOT encoded, spaces become +
function phpUrlencode(str) {
  return encodeURIComponent(String(str))
    .replace(/%20/g, '+')
    .replace(/!/g, '%21')
    .replace(/~/g, '%7E')
    .replace(/\*/g, '%2A')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

async function sendZadarmaSMS(leadInfo, agentName) {
  const ZADARMA_KEY = process.env.ZADARMA_API_KEY;
  const ZADARMA_SECRET = process.env.ZADARMA_API_SECRET;

  if (!ZADARMA_KEY || !ZADARMA_SECRET) {
    return { skipped: true, reason: 'Zadarma credentials not configured' };
  }

  // SMS messages to PT numbers: links are PROHIBITED by Zadarma
  const message = leadInfo.meeting_booked
    ? `Ola${leadInfo.name ? ' ' + leadInfo.name : ''}! ${agentName} da AiParaTi: demonstracao confirmada${leadInfo.meeting_date ? ' para ' + leadInfo.meeting_date : ''}. Recebera email com detalhes.`
    : `Ola${leadInfo.name ? ' ' + leadInfo.name : ''}! Obrigada pelo tempo. ${agentName} da AiParaTi. Entraremos em contacto brevemente.`;

  // Build sorted params (PHP-compatible encoding)
  // CRITICAL: must include format=json — PHP client adds this to ALL requests
  const params = {
    number: leadInfo.phone,
    message: message,
    caller_id: '+351308800522',
    format: 'json'
  };
  const sortedKeys = Object.keys(params).sort();
  const paramsStr = sortedKeys.map(k => `${k}=${phpUrlencode(params[k])}`).join('&');

  // Zadarma signature: PHP hash_hmac returns HEX, then base64_encode encodes the HEX STRING
  const method = '/v1/sms/send/';
  const { createHmac, createHash } = await import('crypto');
  const md5 = createHash('md5').update(paramsStr).digest('hex');
  const signString = method + paramsStr + md5;
  const hexHmac = createHmac('sha1', ZADARMA_SECRET).update(signString).digest('hex');
  const sign = Buffer.from(hexHmac, 'utf-8').toString('base64');

  const response = await fetch('https://api.zadarma.com/v1/sms/send/', {
    method: 'POST',
    headers: {
      'Authorization': `${ZADARMA_KEY}:${sign}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: paramsStr
  });

  const data = await response.json();
  return { ...data, provider: 'zadarma', has_link: false };
}

// ─── ZADARMA DIRECT SMS (for Bilal notifications) ─────────────────────
// Direct SMS to specific number without relying on leadInfo
async function sendZadarmaSMSDirect(toNumber, text) {
  const apiKey = process.env.ZADARMA_API_KEY;
  const apiSecret = process.env.ZADARMA_API_SECRET;
  if (!apiKey || !apiSecret) return { provider: 'zadarma', status: 'skipped', reason: 'no_credentials' };

  const cleanPhone = toNumber.replace(/[^+\d]/g, '');
  const params = `number=${encodeURIComponent(cleanPhone)}&message=${encodeURIComponent(text)}&caller_id=+351308800522`;
  const signStr = '/v1/sms/send/' + params + apiSecret;
  const { createHmac } = await import('crypto');
  const sign = createHmac('sha1', apiSecret).update(signStr).digest('hex');
  const authHeader = `${apiKey}:${sign}`;

  const response = await fetch('https://api.zadarma.com/v1/sms/send/?' + params, {
    method: 'GET',
    headers: { 'Authorization': authHeader }
  });
  const data = await response.json();
  console.log('Zadarma direct SMS:', JSON.stringify(data));
  return { provider: 'zadarma', status: data.status, to: cleanPhone };
}

// ─── HUBSPOT INTEGRATION ────────────────────────────────────────────
async function createHubSpotContact(leadInfo, conversationId, callDuration, callStatus, agentId) {
  const HUBSPOT_TOKEN = process.env.HUBSPOT_TOKEN || process.env.HUBSPOT_ACCESS_TOKEN;
  if (!HUBSPOT_TOKEN) return { skipped: true, reason: 'HubSpot token not configured' };

  const agentName = getAgentName(agentId);
  const properties = {};
  if (leadInfo.email) properties.email = leadInfo.email;
  if (leadInfo.name) {
    const parts = leadInfo.name.split(' ');
    properties.firstname = parts[0];
    if (parts.length > 1) properties.lastname = parts.slice(1).join(' ');
  }
  if (leadInfo.phone) properties.phone = leadInfo.phone;
  if (leadInfo.business_area) properties.industry = leadInfo.business_area;
  if (leadInfo.company_name) properties.company = leadInfo.company_name;

  // Custom properties for lead tracking
  properties.hs_lead_status = leadInfo.meeting_booked ? 'OPEN_DEAL' : (leadInfo.interest === 'Alto' ? 'IN_PROGRESS' : 'NEW');
  properties.lifecyclestage = leadInfo.meeting_booked ? 'salesqualifiedlead' : 'lead';
  properties.hubspot_owner_id = '79818368'; // Bilal

  // Notes about the call
  const noteLines = [
    `[${agentName} AI Call] Conv: ${conversationId}`,
    `Duração: ${Math.round(callDuration)}s`,
    `Interesse: ${leadInfo.interest}`,
    `Reunião: ${leadInfo.meeting_booked ? 'SIM' + (leadInfo.meeting_date ? ' — ' + leadInfo.meeting_date : '') : 'Não'}`,
    leadInfo.pain_type ? `Problema: ${leadInfo.pain_type}` : null,
    leadInfo.objections ? `Objeções: ${leadInfo.objections}` : null
  ].filter(Boolean).join('\n');

  // Try to find existing contact first (by email or phone)
  let contactId = null;

  if (leadInfo.email) {
    try {
      const searchRes = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${HUBSPOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          filterGroups: [{
            filters: [{ propertyName: 'email', operator: 'EQ', value: leadInfo.email }]
          }]
        })
      });
      const searchData = await searchRes.json();
      if (searchData.total > 0) {
        contactId = searchData.results[0].id;
      }
    } catch (e) {
      console.log('HubSpot search failed:', e.message);
    }
  }

  // Also search by phone if no email match
  if (!contactId && leadInfo.phone) {
    try {
      const searchRes = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${HUBSPOT_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          filterGroups: [{
            filters: [{ propertyName: 'phone', operator: 'EQ', value: leadInfo.phone }]
          }]
        })
      });
      const searchData = await searchRes.json();
      if (searchData.total > 0) {
        contactId = searchData.results[0].id;
      }
    } catch (e) {
      console.log('HubSpot phone search failed:', e.message);
    }
  }

  if (contactId) {
    const updateRes = await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${contactId}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${HUBSPOT_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ properties })
    });
    await updateRes.json();
    await createHubSpotNote(HUBSPOT_TOKEN, contactId, noteLines);
    return { action: 'updated', id: contactId };
  } else {
    const createRes = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${HUBSPOT_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ properties })
    });
    const created = await createRes.json();
    contactId = created.id;
    if (contactId) {
      await createHubSpotNote(HUBSPOT_TOKEN, contactId, noteLines);
    }
    return { action: 'created', id: contactId };
  }
}

async function createHubSpotNote(token, contactId, body) {
  try {
    await fetch('https://api.hubapi.com/crm/v3/objects/notes', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        properties: {
          hs_note_body: body,
          hs_timestamp: new Date().toISOString()
        },
        associations: [{
          to: { id: contactId },
          types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }]
        }]
      })
    });
  } catch (e) {
    console.error('Note creation failed:', e.message);
  }
}

// ─── CALENDAR DATE FORMATTER ────────────────────────────────────────
function formatCalendarDate(dateStr) {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return '';
    const start = date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const end = new Date(date.getTime() + 30 * 60000).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    return start + '/' + end;
  } catch { return ''; }
}

// ─── EMAIL CONFIRMATION ─────────────────────────────────────────────
async function sendConfirmationEmail(leadInfo, agentId) {
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_API_KEY) return { skipped: true, reason: 'Resend not configured' };

  const agentName = getAgentName(agentId);

  const subject = leadInfo.meeting_booked
    ? 'Confirmação da sua demonstração — AiParaTi'
    : 'Obrigada pelo seu interesse — AiParaTi';

  const calendarLink = leadInfo.meeting_date ?
    `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Visita Imóvel - ' + (leadInfo.name || 'Cliente'))}&dates=${formatCalendarDate(leadInfo.meeting_date)}&details=${encodeURIComponent('Visita agendada via ' + agentName + ' (AiParaTi) para ' + (leadInfo.name || 'Cliente'))}&location=${encodeURIComponent('Coldwell Banker SouthBay, Almada')}`
    : null;

  const html = leadInfo.meeting_booked
    ? `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#1a1a2e">Demonstração Confirmada!</h2>
        <p>Olá${leadInfo.name ? ' ' + leadInfo.name : ''},</p>
        <p>A sua demonstração personalizada com o Bilal Machraa está confirmada${leadInfo.meeting_date ? ' para <strong>' + leadInfo.meeting_date + '</strong>' : ''}.</p>
        <p>Vai receber um convite do Google Calendar com o link da videochamada.</p>
        <p>Na demonstração, o Bilal vai mostrar-lhe:</p>
        <ul>
          <li>Como a IA pode automatizar tarefas repetitivas no seu negócio</li>
          <li>Exemplos reais de empresas portuguesas que já poupam horas por dia</li>
          <li>Uma proposta personalizada para a sua situação</li>
        </ul>
        ${calendarLink ? `<a href="${calendarLink}" style="display:inline-block; background:#0D9488; color:white; padding:12px 24px; border-radius:8px; text-decoration:none; font-weight:600; margin-top:16px;">📅 Adicionar ao Google Calendar</a>` : ''}
        <p>Qualquer questão, responda a este email.</p>
        <p>Até breve!<br><strong>${agentName} — AiParaTi</strong></p>
        <hr style="border:none;border-top:1px solid #eee;margin:20px 0">
        <p style="font-size:12px;color:#999">AiParaTi — Soluções de IA para Empresas Portuguesas<br>
        <a href="https://aiparati.pt">aiparati.pt</a> | Tel: 308 800 522</p>
      </div>`
    : `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
        <h2 style="color:#1a1a2e">Obrigada pelo seu tempo!</h2>
        <p>Olá${leadInfo.name ? ' ' + leadInfo.name : ''},</p>
        <p>Foi um prazer falar consigo. Na AiParaTi, ajudamos empresas portuguesas a crescer com inteligência artificial.</p>
        <p>Quando quiser saber mais, estamos disponíveis para uma demonstração gratuita de 15 minutos.</p>
        <p>Visite <a href="https://aiparati.pt">aiparati.pt</a> para ver casos de sucesso.</p>
        <p>Até breve!<br><strong>${agentName} — AiParaTi</strong></p>
      </div>`;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: `${agentName} - AiParaTi <bilal.machraa@send.aiparati.pt>`,
      to: [leadInfo.email],
      subject,
      html,
      reply_to: 'bilal.machraa@aiparati.pt'
    })
  });

  return await response.json();
}

// ─── GOOGLE SHEETS TRACKING (via Apps Script proxy) ─────────────────
async function appendToGoogleSheets(leadInfo, conversationId, callDuration, callStatus, results) {
  const SHEETS_WEBHOOK = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  if (!SHEETS_WEBHOOK) {
    return { skipped: true, reason: 'GOOGLE_SHEETS_WEBHOOK_URL not configured' };
  }

  const now = new Date().toLocaleString('pt-PT', { timeZone: 'Europe/Lisbon' });

  const payload = {
    timestamp: now,
    company: leadInfo.company_name || leadInfo.business_area || '',
    name: leadInfo.name || 'Desconhecido',
    phone: leadInfo.phone || '',
    email: leadInfo.email || '',
    business_area: leadInfo.business_area || '',
    interest: leadInfo.interest || 'Baixo',
    meeting_booked: leadInfo.meeting_booked || false,
    meeting_date: leadInfo.meeting_date || '',
    objections: leadInfo.objections || '',
    pain_type: leadInfo.pain_type || '',
    duration: Math.round(callDuration),
    status: callStatus,
    hubspot_id: results.hubspot?.id || '',
    email_sent: !!results.email?.id,
    sms_channel: results.sms?.provider || results.whatsapp?.provider || 'N/A',
    sms_sent: results.sms?.error ? 'Falhou' : (results.sms?.skipped ? 'N/A' : 'Sim'),
    whatsapp_sent: results.whatsapp?.status === 'sent' ? 'Sim' : 'N/A',
    conversation_id: conversationId || ''
  };

  const r = await fetch(SHEETS_WEBHOOK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await r.json().catch(() => ({ success: true, note: 'Response not JSON, likely redirect — row appended' }));
  return data;
}

// ─── NOTIFY BILAL ───────────────────────────────────────────────────
async function notifyBilal(leadInfo, conversationId, callDuration, results, agentId) {
  const RESEND_API_KEY = process.env.RESEND_API_KEY;
  if (!RESEND_API_KEY) return;

  const agentName = getAgentName(agentId);
  const statusEmoji = leadInfo.meeting_booked ? '✅' : (leadInfo.interest === 'Alto' ? '🔥' : '📞');

  // Determine messaging channel used
  const msgChannel = results.whatsapp?.status === 'sent' ? '💬 WhatsApp'
    : results.sms?.provider === 'telnyx' ? '📱 Telnyx SMS (c/ link)'
    : results.sms?.provider === 'zadarma' ? '📱 Zadarma SMS'
    : '❌ Nenhum';

  const html = `
    <h3>${statusEmoji} Chamada ${agentName} — ${leadInfo.interest}</h3>
    <table style="border-collapse:collapse;width:100%">
      <tr><td style="padding:4px 8px;font-weight:bold">Nome</td><td style="padding:4px 8px">${leadInfo.name || 'Desconhecido'}</td></tr>
      <tr><td style="padding:4px 8px;font-weight:bold">Empresa</td><td style="padding:4px 8px">${leadInfo.company_name || 'N/A'}</td></tr>
      <tr><td style="padding:4px 8px;font-weight:bold">Área</td><td style="padding:4px 8px">${leadInfo.business_area || 'N/A'}</td></tr>
      <tr><td style="padding:4px 8px;font-weight:bold">Email</td><td style="padding:4px 8px">${leadInfo.email || 'Não obtido'}</td></tr>
      <tr><td style="padding:4px 8px;font-weight:bold">Telefone</td><td style="padding:4px 8px">${leadInfo.phone || 'N/A'}</td></tr>
      <tr><td style="padding:4px 8px;font-weight:bold">Reunião</td><td style="padding:4px 8px">${leadInfo.meeting_booked ? '<strong style="color:green">SIM</strong>' + (leadInfo.meeting_date ? ' — ' + leadInfo.meeting_date : '') : 'Não'}</td></tr>
      <tr><td style="padding:4px 8px;font-weight:bold">Interesse</td><td style="padding:4px 8px">${leadInfo.interest}</td></tr>
      <tr><td style="padding:4px 8px;font-weight:bold">Duração</td><td style="padding:4px 8px">${Math.round(callDuration)}s</td></tr>
      ${leadInfo.pain_type ? `<tr><td style="padding:4px 8px;font-weight:bold">Problema</td><td style="padding:4px 8px">${leadInfo.pain_type}</td></tr>` : ''}
      ${leadInfo.objections ? `<tr><td style="padding:4px 8px;font-weight:bold">Objeções</td><td style="padding:4px 8px">${leadInfo.objections}</td></tr>` : ''}
    </table>
    <hr>
    <p style="font-size:12px;color:#666">
      Conv: ${conversationId}<br>
      Agent: ${agentName} (${agentId || 'unknown'})<br>
      HubSpot: ${results.hubspot?.action || 'N/A'} (ID: ${results.hubspot?.id || '-'})<br>
      Mensagem: ${msgChannel}<br>
      Email lead: ${results.email?.id ? 'Enviado' : 'Não enviado'}
    </p>`;

  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: `${agentName} Bot <bilal.machraa@send.aiparati.pt>`,
      to: ['bilal.machraa@gmail.com'],
      subject: `[${agentName}] ${statusEmoji} ${leadInfo.meeting_booked ? 'Reunião marcada' : 'Chamada'} — ${leadInfo.name || 'Lead'} (${leadInfo.interest})`,
      html
    })
  });
}
