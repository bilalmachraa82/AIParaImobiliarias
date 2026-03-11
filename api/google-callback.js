// /api/google-callback.js
// Recebe o código OAuth do Google e troca por tokens
// Mostra o refresh_token para guardar como env var

export default async function handler(req, res) {
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'Código não recebido' });

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = `https://${req.headers.host}/api/google-callback`;

  try {
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code'
      })
    });
    const tokens = await resp.json();

    if (tokens.error) {
      return res.status(400).json({ error: tokens.error, description: tokens.error_description });
    }

    // Mostrar página com instruções
    res.setHeader('Content-Type', 'text/html');
    return res.status(200).send(`
      <!DOCTYPE html>
      <html><head><title>Google Calendar Conectado</title>
      <style>
        body { font-family: system-ui; max-width: 600px; margin: 40px auto; padding: 20px; background: #0a0a0a; color: #e0e0e0; }
        .success { background: #1a3a1a; border: 1px solid #2d6b2d; padding: 20px; border-radius: 8px; margin: 20px 0; }
        .token { background: #1a1a2e; padding: 15px; border-radius: 6px; word-break: break-all; font-family: monospace; font-size: 12px; margin: 10px 0; }
        .step { background: #1e1e1e; padding: 15px; border-radius: 6px; margin: 10px 0; }
        h1 { color: #4ade80; }
        code { background: #333; padding: 2px 6px; border-radius: 3px; }
      </style></head>
      <body>
        <h1>Google Calendar Conectado!</h1>
        <div class="success">
          <p><strong>Autorização bem-sucedida.</strong></p>
          <p>Agora copia o refresh_token abaixo e adiciona como variável de ambiente no Vercel.</p>
        </div>

        <h3>Refresh Token:</h3>
        <div class="token">${tokens.refresh_token || 'N/A (já existia — usa o que já tens)'}</div>

        <h3>Próximos passos:</h3>
        <div class="step">
          <p>1. Corre este comando no terminal:</p>
          <code>vercel env add GOOGLE_REFRESH_TOKEN</code>
          <p>2. Cola o refresh token acima</p>
          <p>3. Redeploy: <code>vercel --prod</code></p>
        </div>

        <p style="color:#666; margin-top:30px;">Access Token (temporário, expira em ${tokens.expires_in}s): <span style="font-size:10px">${tokens.access_token?.substring(0, 30)}...</span></p>
      </body></html>
    `);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
