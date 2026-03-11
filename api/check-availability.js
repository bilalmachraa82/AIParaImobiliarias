// /api/check-availability.js
// Verifica disponibilidade no Google Calendar do Bilal
// Usado pela Sofia (ElevenLabs) para propor horários aos leads

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const BUSINESS_HOURS = { start: 10, end: 18 }; // 10h-18h horário de Lisboa
  const SLOT_DURATION = 30; // minutos
  const DAYS_AHEAD = 5; // próximos 5 dias úteis
  const TIMEZONE = 'Europe/Lisbon';

  try {
    const { date_preference = null, num_slots = 6 } = req.body || {};

    // Gerar próximos dias úteis
    const businessDays = getNextBusinessDays(DAYS_AHEAD, date_preference);

    // Tentar Google Calendar API
    const accessToken = await getGoogleAccessToken();
    let busySlots = [];

    if (accessToken) {
      busySlots = await getGoogleBusySlots(accessToken, businessDays[0], businessDays[businessDays.length - 1], TIMEZONE);
    }

    // Gerar slots disponíveis
    const availableSlots = [];
    for (const day of businessDays) {
      for (let hour = BUSINESS_HOURS.start; hour < BUSINESS_HOURS.end; hour++) {
        for (let min = 0; min < 60; min += SLOT_DURATION) {
          const slotStart = new Date(day);
          slotStart.setHours(hour, min, 0, 0);
          const slotEnd = new Date(slotStart);
          slotEnd.setMinutes(slotEnd.getMinutes() + SLOT_DURATION);

          // Verificar se não está no passado
          if (slotStart <= new Date()) continue;

          // Verificar conflitos com Google Calendar
          const isBusy = busySlots.some(busy => {
            const busyStart = new Date(busy.start);
            const busyEnd = new Date(busy.end);
            return slotStart < busyEnd && slotEnd > busyStart;
          });

          if (!isBusy) {
            availableSlots.push({
              date: formatDatePT(slotStart),
              time: `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
              datetime_iso: slotStart.toISOString(),
              weekday: getWeekdayPT(slotStart)
            });
          }
        }
      }
    }

    // Limitar número de slots e distribuir pelos dias
    const selectedSlots = distributeSlots(availableSlots, parseInt(num_slots) || 6);

    // Formatar resposta legível para a Sofia
    const slotsText = selectedSlots.map(s =>
      `${s.weekday} ${s.date} às ${s.time}`
    ).join(', ');

    return res.status(200).json({
      available: true,
      slots: selectedSlots,
      slots_text: slotsText,
      calendar_connected: !!accessToken,
      message: selectedSlots.length > 0
        ? `Tenho ${selectedSlots.length} horários disponíveis: ${slotsText}`
        : 'De momento não tenho horários disponíveis. Posso pedir ao Bilal para entrar em contacto consigo.'
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

// --- Google Calendar API ---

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
  } catch {
    return null;
  }
}

async function getGoogleBusySlots(accessToken, startDate, endDate, timezone) {
  try {
    const timeMin = new Date(startDate);
    timeMin.setHours(0, 0, 0, 0);
    const timeMax = new Date(endDate);
    timeMax.setHours(23, 59, 59, 999);

    const resp = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        timeZone: timezone,
        items: [{ id: process.env.GOOGLE_CALENDAR_ID || 'primary' }]
      })
    });
    const data = await resp.json();
    const calId = process.env.GOOGLE_CALENDAR_ID || 'primary';
    return data.calendars?.[calId]?.busy || [];
  } catch {
    return [];
  }
}

// --- Helpers ---

function getNextBusinessDays(count, preferredDate = null) {
  const days = [];
  const start = preferredDate ? new Date(preferredDate) : new Date();

  // Se é fim de semana ou passado, avançar para próximo dia útil
  if (start <= new Date()) start.setDate(new Date().getDate() + 1);

  let current = new Date(start);
  while (days.length < count) {
    const dow = current.getDay();
    if (dow !== 0 && dow !== 6) { // Excluir sábado e domingo
      days.push(new Date(current));
    }
    current.setDate(current.getDate() + 1);
  }
  return days;
}

function formatDatePT(date) {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function getWeekdayPT(date) {
  const days = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  return days[date.getDay()];
}

function distributeSlots(slots, maxTotal) {
  // Agrupar por data
  const byDate = {};
  for (const s of slots) {
    if (!byDate[s.date]) byDate[s.date] = [];
    byDate[s.date].push(s);
  }

  const dates = Object.keys(byDate);
  const perDay = Math.max(1, Math.ceil(maxTotal / dates.length));
  const result = [];

  for (const date of dates) {
    const daySlots = byDate[date];
    // Escolher slots distribuídos ao longo do dia (manhã, tarde)
    const morning = daySlots.filter(s => parseInt(s.time) < 13);
    const afternoon = daySlots.filter(s => parseInt(s.time) >= 13);

    const picks = [];
    if (morning.length > 0) picks.push(morning[Math.floor(morning.length / 2)]);
    if (afternoon.length > 0) picks.push(afternoon[Math.floor(afternoon.length / 2)]);

    // Adicionar mais se necessário
    for (const s of daySlots) {
      if (picks.length >= perDay) break;
      if (!picks.includes(s)) picks.push(s);
    }

    result.push(...picks);
    if (result.length >= maxTotal) break;
  }

  return result.slice(0, maxTotal);
}
