// /api/book-meeting.js
// Marca reunião no Google Calendar + SMS + HubSpot
// Usado pela Sofia (ElevenLabs) quando o lead confirma horário

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const STAGES = {
    lead: '1476956908',
    qualificacao: '1476956909',
    demo: '1476956910',
    proposta_enviada: '1476956911',
    negociacao: '1476956912',
    fechado_ganho: '1476956913',
    fechado_perdido: '1476956914'
  };

  const KNOWN_DEALS = { luving: '309425604304' };

  try {
    const {
      lead_name = 'Lead',
      lead_email = '',
      lead_phone = '',
      datetime_iso, // ISO string do slot escolhido
      date_text = '', // ex: "Segunda 09/03 às 14:00"
      meeting_type = 'Demo AiParaTi',
      duration_minutes = 30,
      hubspot_deal_id = null,
      notas = ''
    } = req.body;

    if (!datetime_iso && !date_text) {
      return res.status(400).json({ error: 'datetime_iso ou date_text é obrigatório' });
    }

    const results = { calendar: null, sms: null, hubspot: null };

    // 1. CRIAR EVENTO NO GOOGLE CALENDAR
    const accessToken = await getGoogleAccessToken();
    let eventCreated = false;

    if (accessToken && datetime_iso) {
      try {
        const startTime = new Date(datetime_iso);
        const endTime = new Date(startTime);
        endTime.setMinutes(endTime.getMinutes() + (duration_minutes || 30));

        const eventBody = {
          summary: `${meeting_type} - ${lead_name}`,
          description: `Reunião agendada pela Sofia AI\nLead: ${lead_name}\nEmail: ${lead_email}\nTelefone: ${lead_phone}\nNotas: ${notas}`,
          start: {
            dateTime: startTime.toISOString(),
            timeZone: 'Europe/Lisbon'
          },
          end: {
            dateTime: endTime.toISOString(),
            timeZone: 'Europe/Lisbon'
          },
          reminders: {
            useDefault: false,
            overrides: [
              { method: 'popup', minutes: 30 },
              { method: 'email', minutes: 60 }
            ]
          },
          colorId: '9' // Blueberry - para destacar
        };

        // Adicionar attendee se tiver email
        if (lead_email) {
          eventBody.attendees = [
            { email: process.env.GOOGLE_CALENDAR_ID || 'bilal.machraa@gmail.com' },
            { email: lead_email }
          ];
        }

        // Adicionar Google Meet
        eventBody.conferenceData = {
          createRequest: {
            conferenceSolutionKey: { type: 'hangoutsMeet' },
            requestId: `sofia-${Date.now()}`
          }
        };

        const calResp = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(process.env.GOOGLE_CALENDAR_ID || 'primary')}/events?conferenceDataVersion=1`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(eventBody)
          }
        );
        const calData = await calResp.json();

        if (calData.id) {
          eventCreated = true;
          results.calendar = {
            status: 'created',
            event_id: calData.id,
            meet_link: calData.hangoutLink || calData.conferenceData?.entryPoints?.[0]?.uri || null,
            html_link: calData.htmlLink
          };
        } else {
          results.calendar = { status: 'error', detail: calData.error?.message || 'unknown' };
        }
      } catch (calErr) {
        results.calendar = { status: 'error', detail: calErr.message };
      }
    } else {
      results.calendar = {
        status: accessToken ? 'no_datetime' : 'no_credentials',
        note: 'Evento não criado automaticamente'
      };
    }

    // 2. SMS NOTIFICAÇÃO AO BILAL
    const meetLink = results.calendar?.meet_link ? `\nMeet: ${results.calendar.meet_link}` : '';
    const smsText = `AGENDA | ${lead_name} | ${date_text || datetime_iso} | ${meeting_type}${meetLink}`.substring(0, 160);

    try {
      // Telnyx com sender alfanumérico
      const resp = await fetch('https://api.telnyx.com/v2/messages', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.TELNYX_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'AiParaTi',
          to: '+351918911308',
          text: smsText,
          messaging_profile_id: '40019cc6-98ca-4283-9f37-7deebf280f33'
        })
      });
      const smsData = await resp.json();
      results.sms = { status: 'sent', provider: 'telnyx', id: smsData?.data?.id };
    } catch (smsErr) {
      results.sms = { status: 'failed', error: smsErr.message };
    }

    // 3. HUBSPOT - Mover para Demo/Reunião + Nota
    let dealId = hubspot_deal_id;
    if (!dealId) {
      const ln = lead_name.toLowerCase();
      if (ln.includes('luving') || ln.includes('rita') || ln.includes('andre')) {
        dealId = KNOWN_DEALS.luving;
      }
    }

    const hs = process.env.HUBSPOT_TOKEN;
    if (dealId && hs) {
      try {
        // Mover para etapa Demo/Reunião
        await fetch(`https://api.hubapi.com/crm/v3/objects/deals/${dealId}`, {
          method: 'PATCH',
          headers: { 'Authorization': `Bearer ${hs}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ properties: { dealstage: STAGES.demo } })
        });

        // Adicionar nota com detalhes da reunião
        await fetch('https://api.hubapi.com/crm/v3/objects/notes', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${hs}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            properties: {
              hs_note_body: `<h3>📅 Reunião Agendada pela Sofia AI</h3>
                <table border="1" cellpadding="5" style="border-collapse:collapse">
                <tr><td><b>Lead</b></td><td>${lead_name}</td></tr>
                <tr><td><b>Data/Hora</b></td><td>${date_text || datetime_iso}</td></tr>
                <tr><td><b>Tipo</b></td><td>${meeting_type}</td></tr>
                <tr><td><b>Email</b></td><td>${lead_email || 'N/A'}</td></tr>
                <tr><td><b>Telefone</b></td><td>${lead_phone || 'N/A'}</td></tr>
                ${results.calendar?.meet_link ? `<tr><td><b>Google Meet</b></td><td><a href="${results.calendar.meet_link}">${results.calendar.meet_link}</a></td></tr>` : ''}
                <tr><td><b>Notas</b></td><td>${notas}</td></tr>
                <tr><td><b>Agendado em</b></td><td>${new Date().toLocaleString('pt-PT')}</td></tr>
                </table>`,
              hs_timestamp: Date.now()
            },
            associations: [{
              to: { id: dealId },
              types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 214 }]
            }]
          })
        });

        results.hubspot = { status: 'updated', deal_id: dealId, stage: 'demo' };
      } catch (hsErr) {
        results.hubspot = { status: 'error', error: hsErr.message };
      }
    } else {
      results.hubspot = { status: 'skipped', reason: !dealId ? 'no_deal_id' : 'no_token' };
    }

    // Resposta para a Sofia
    const confirmMsg = eventCreated
      ? `Perfeito, reunião agendada para ${date_text || datetime_iso}. O Bilal vai receber uma notificação e um link do Google Meet será enviado.`
      : `Tomei nota da reunião para ${date_text || datetime_iso}. O Bilal vai ser notificado por SMS e entrar em contacto consigo para confirmar.`;

    return res.status(200).json({
      success: true,
      confirmation_message: confirmMsg,
      meet_link: results.calendar?.meet_link || null,
      results
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

async function getGoogleAccessToken() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;

  try {
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      })
    });
    const data = await resp.json();
    return data.access_token || null;
  } catch { return null; }
}
