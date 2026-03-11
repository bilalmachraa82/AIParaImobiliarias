// /api/lead-webhook.js
// MASTER WEBHOOK — Pipeline completa de entrada de lead
// Recebe form submissions (Tally, Typeform, Webflow, custom) e orquestra tudo
//
// Fluxo: Form → Enrich (Apollo) → Score → CRM (HubSpot) → Notify (SMS) → Action

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = req.body;

    // Detectar formato do form (Tally, Typeform, Webflow, ou generico)
    const leadData = parseFormData(body);

    if (!leadData.email && !leadData.first_name) {
      return res.status(400).json({ error: 'No lead data found', received: Object.keys(body) });
    }

    // Chamar o endpoint de enriquecimento (que faz Apollo + HubSpot + Score)
    const enrichResp = await fetch(`https://${req.headers.host}/api/enrich-lead`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...leadData,
        source: leadData.source || detectSource(req.headers)
      })
    });

    const enrichResult = await enrichResp.json();

    // Log para debug
    console.log('Lead webhook processed:', {
      name: leadData.first_name + ' ' + leadData.last_name,
      email: leadData.email,
      score: enrichResult.results?.score?.total,
      priority: enrichResult.results?.score?.priority,
      action: enrichResult.results?.action?.type
    });

    return res.status(200).json({
      success: true,
      lead: leadData,
      enrichment: enrichResult.results,
      message: `Lead ${leadData.first_name || leadData.email} processado. Score: ${enrichResult.results?.score?.total}/100 (${enrichResult.results?.score?.priority})`
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

// Parsear dados de diferentes form providers
function parseFormData(body) {
  // Tally.so format
  if (body.data?.fields) {
    const fields = {};
    for (const f of body.data.fields) {
      const label = (f.label || f.key || '').toLowerCase();
      const value = f.value || '';
      if (label.includes('email')) fields.email = value;
      else if (label.includes('nome') || label.includes('name')) {
        if (label.includes('first') || label.includes('primeiro')) fields.first_name = value;
        else if (label.includes('last') || label.includes('apelido')) fields.last_name = value;
        else {
          const parts = value.split(' ');
          fields.first_name = parts[0];
          fields.last_name = parts.slice(1).join(' ');
        }
      }
      else if (label.includes('empresa') || label.includes('company')) fields.company = value;
      else if (label.includes('telefone') || label.includes('phone')) fields.phone = value;
      else if (label.includes('linkedin')) fields.linkedin_url = value;
    }
    return { ...fields, source: 'tally_form' };
  }

  // Typeform format
  if (body.form_response?.answers) {
    const fields = {};
    for (const a of body.form_response.answers) {
      const type = a.type;
      const fieldTitle = (a.field?.title || '').toLowerCase();
      if (type === 'email' || fieldTitle.includes('email')) fields.email = a.email || a.text;
      else if (fieldTitle.includes('name') || fieldTitle.includes('nome')) {
        const parts = (a.text || '').split(' ');
        fields.first_name = parts[0];
        fields.last_name = parts.slice(1).join(' ');
      }
      else if (fieldTitle.includes('company') || fieldTitle.includes('empresa')) fields.company = a.text;
      else if (type === 'phone_number') fields.phone = a.phone_number;
    }
    return { ...fields, source: 'typeform' };
  }

  // Webflow format
  if (body.data && body._id) {
    return {
      email: body.data.email || body.data.Email || '',
      first_name: body.data.name?.split(' ')[0] || body.data.Name?.split(' ')[0] || '',
      last_name: body.data.name?.split(' ').slice(1).join(' ') || '',
      company: body.data.company || body.data.Company || '',
      phone: body.data.phone || body.data.Phone || '',
      source: 'webflow'
    };
  }

  // HubSpot form webhook
  if (body.properties) {
    return {
      email: body.properties.email?.value || '',
      first_name: body.properties.firstname?.value || '',
      last_name: body.properties.lastname?.value || '',
      company: body.properties.company?.value || '',
      phone: body.properties.phone?.value || '',
      source: 'hubspot_form'
    };
  }

  // Generic / Custom format
  return {
    email: body.email || body.Email || body.e_mail || '',
    first_name: body.first_name || body.firstName || body.nome || body.name?.split(' ')[0] || '',
    last_name: body.last_name || body.lastName || body.apelido || body.name?.split(' ').slice(1).join(' ') || '',
    company: body.company || body.empresa || body.organization || '',
    domain: body.domain || body.website || '',
    phone: body.phone || body.telefone || body.tel || '',
    linkedin_url: body.linkedin || body.linkedin_url || '',
    source: body.source || body.utm_source || 'direct'
  };
}

function detectSource(headers) {
  const referer = (headers.referer || headers.origin || '').toLowerCase();
  if (referer.includes('tally')) return 'tally_form';
  if (referer.includes('typeform')) return 'typeform';
  if (referer.includes('webflow')) return 'webflow';
  if (referer.includes('hubspot')) return 'hubspot_form';
  return 'webhook';
}
