export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { to, subject, html, text, from_name = 'Bilal Machraa', reply_to = 'bilal.machraa@aiparati.pt' } = req.body;

    if (!to || !subject || (!html && !text)) {
      return res.status(400).json({ error: 'Missing required fields: to, subject, html or text' });
    }

    const RESEND_API_KEY = process.env.RESEND_API_KEY;
    if (!RESEND_API_KEY) {
      return res.status(500).json({ error: 'RESEND_API_KEY not configured' });
    }

    const emailPayload = {
      from: `${from_name} <bilal.machraa@send.aiparati.pt>`,
      to: Array.isArray(to) ? to : [to],
      subject,
      reply_to,
      ...(html ? { html } : { text })
    };

    const resendResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(emailPayload)
    });

    const result = await resendResp.json();

    if (!resendResp.ok) {
      console.error('Resend error:', result);
      return res.status(resendResp.status).json({ error: 'Email send failed', details: result });
    }

    return res.status(200).json({
      success: true,
      message: `Email sent to ${to}`,
      id: result.id
    });

  } catch (error) {
    console.error('Send email error:', error);
    return res.status(500).json({ error: error.message });
  }
}
