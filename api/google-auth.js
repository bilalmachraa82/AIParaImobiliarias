// /api/google-auth.js
// Redireciona para Google OAuth consent para autorizar Calendar API
// Uso único: Bilal visita este URL para autorizar

export default function handler(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(500).json({
      error: 'GOOGLE_CLIENT_ID não configurado',
      setup: 'Vai a console.cloud.google.com → APIs & Services → Credentials → Create OAuth 2.0 Client'
    });
  }

  const redirectUri = `https://${req.headers.host}/api/google-callback`;
  const scopes = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/calendar.events'
  ].join(' ');

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
    `client_id=${clientId}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent(scopes)}` +
    `&access_type=offline` +
    `&prompt=consent`;

  res.redirect(302, authUrl);
}
