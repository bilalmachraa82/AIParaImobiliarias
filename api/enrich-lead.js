// /api/enrich-lead.js
// Enriquece lead via Apollo.io + actualiza HubSpot + calcula lead score
// Pode ser chamado via webhook (form submission) ou manualmente

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const APOLLO_KEY = process.env.APOLLO_API_KEY;
  const HS_TOKEN = process.env.HUBSPOT_TOKEN;

  try {
    const {
      first_name = '',
      last_name = '',
      email = '',
      company = '',
      domain = '',
      phone = '',
      linkedin_url = '',
      source = 'manual', // form, landing_page, referral, etc.
      hubspot_contact_id = null,
      hubspot_deal_id = null
    } = req.body;

    if (!email && !first_name) {
      return res.status(400).json({ error: 'Preciso de pelo menos email ou first_name + company' });
    }

    const results = { apollo: null, score: null, hubspot: null, action: null };

    // ============================================
    // 1. APOLLO.IO ENRICHMENT
    // ============================================
    let enrichedData = null;

    if (APOLLO_KEY) {
      try {
        const params = new URLSearchParams();
        if (first_name) params.append('first_name', first_name);
        if (last_name) params.append('last_name', last_name);
        if (email) params.append('email', email);
        if (domain) params.append('domain', domain);
        else if (company) params.append('organization_name', company);
        if (linkedin_url) params.append('linkedin_url', linkedin_url);
        params.append('reveal_personal_emails', 'true');

        const apolloResp = await fetch(`https://api.apollo.io/api/v1/people/match?${params}`, {
          method: 'POST',
          headers: {
            'x-api-key': APOLLO_KEY,
            'Content-Type': 'application/json'
          },
          signal: AbortSignal.timeout(10000)
        });

        const apolloData = await apolloResp.json();

        if (apolloData.person) {
          const p = apolloData.person;
          enrichedData = {
            name: p.name || `${first_name} ${last_name}`.trim(),
            title: p.title || '',
            email: p.email || email,
            phone: p.phone_numbers?.[0]?.sanitized_number || phone,
            linkedin: p.linkedin_url || linkedin_url,
            photo: p.photo_url || '',
            city: p.city || '',
            country: p.country || '',
            company_name: p.organization?.name || company,
            company_domain: p.organization?.primary_domain || domain,
            company_industry: p.organization?.industry || '',
            company_size: p.organization?.estimated_num_employees || 0,
            company_revenue: p.organization?.annual_revenue || 0,
            company_founded: p.organization?.founded_year || 0,
            company_linkedin: p.organization?.linkedin_url || '',
            seniority: p.seniority || '',
            departments: p.departments || [],
            technologies: p.organization?.current_technologies?.map(t => t.name)?.slice(0, 10) || []
          };

          results.apollo = { status: 'enriched', fields_found: Object.keys(enrichedData).filter(k => enrichedData[k]).length };
        } else {
          results.apollo = { status: 'not_found', detail: apolloData.error || 'No match' };
          enrichedData = { name: `${first_name} ${last_name}`.trim(), email, phone, company_name: company };
        }
      } catch (apolloErr) {
        results.apollo = { status: 'error', detail: apolloErr.message };
        enrichedData = { name: `${first_name} ${last_name}`.trim(), email, phone, company_name: company };
      }
    } else {
      results.apollo = { status: 'no_api_key', note: 'Add APOLLO_API_KEY env var' };
      enrichedData = { name: `${first_name} ${last_name}`.trim(), email, phone, company_name: company };
    }

    // ============================================
    // 2. LEAD SCORING
    // ============================================
    const score = calculateLeadScore(enrichedData, source);
    results.score = score;

    // ============================================
    // 3. HUBSPOT CRM UPDATE
    // ============================================
    if (HS_TOKEN) {
      try {
        // Criar ou actualizar contacto
        let contactId = hubspot_contact_id;

        if (!contactId && email) {
          // Procurar contacto existente por email
          const searchResp = await fetch('https://api.hubapi.com/crm/v3/objects/contacts/search', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${HS_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filterGroups: [{
                filters: [{ propertyName: 'email', operator: 'EQ', value: email }]
              }]
            })
          });
          const searchData = await searchResp.json();
          contactId = searchData.results?.[0]?.id || null;
        }

        const contactProps = {
          email: enrichedData.email || email,
          firstname: first_name || enrichedData.name?.split(' ')[0] || '',
          lastname: last_name || enrichedData.name?.split(' ').slice(1).join(' ') || '',
          phone: enrichedData.phone || phone,
          company: enrichedData.company_name || company,
          jobtitle: enrichedData.title || '',
          city: enrichedData.city || '',
          country: enrichedData.country || '',
          linkedin_url: enrichedData.linkedin || '',
          hs_lead_status: score.priority === 'HOT' ? 'OPEN' : score.priority === 'WARM' ? 'IN_PROGRESS' : 'NEW',
          // Custom properties (se existirem no HubSpot)
          // industry: enrichedData.company_industry || '',
          // company_size: String(enrichedData.company_size || ''),
        };

        // Remover campos vazios
        Object.keys(contactProps).forEach(k => { if (!contactProps[k]) delete contactProps[k]; });

        if (contactId) {
          // Actualizar
          await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${contactId}`, {
            method: 'PATCH',
            headers: { 'Authorization': `Bearer ${HS_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ properties: contactProps })
          });
          results.hubspot = { status: 'updated', contact_id: contactId };
        } else {
          // Criar novo
          const createResp = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${HS_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ properties: contactProps })
          });
          const createData = await createResp.json();
          contactId = createData.id;
          results.hubspot = { status: 'created', contact_id: contactId };
        }

        // Adicionar nota com dados Apollo
        if (contactId && enrichedData.title) {
          await fetch('https://api.hubapi.com/crm/v3/objects/notes', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${HS_TOKEN}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              properties: {
                hs_note_body: `<h3>🔍 Enriquecimento Apollo.io</h3>
                  <table border="1" cellpadding="5" style="border-collapse:collapse">
                  <tr><td><b>Cargo</b></td><td>${enrichedData.title}</td></tr>
                  <tr><td><b>Empresa</b></td><td>${enrichedData.company_name}</td></tr>
                  <tr><td><b>Industria</b></td><td>${enrichedData.company_industry}</td></tr>
                  <tr><td><b>Tamanho</b></td><td>${enrichedData.company_size} employees</td></tr>
                  <tr><td><b>Cidade</b></td><td>${enrichedData.city}, ${enrichedData.country}</td></tr>
                  <tr><td><b>LinkedIn</b></td><td><a href="${enrichedData.linkedin}">${enrichedData.linkedin}</a></td></tr>
                  <tr><td><b>Tecnologias</b></td><td>${enrichedData.technologies?.join(', ') || 'N/A'}</td></tr>
                  <tr><td><b>Score</b></td><td>${score.total}/100 (${score.priority})</td></tr>
                  <tr><td><b>Fonte</b></td><td>${source}</td></tr>
                  <tr><td><b>Data</b></td><td>${new Date().toLocaleString('pt-PT')}</td></tr>
                  </table>`,
                hs_timestamp: Date.now()
              },
              associations: [{
                to: { id: contactId },
                types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }] // 202 = note-to-contact
              }]
            })
          });
        }

        // Associar a deal se fornecido
        if (contactId && hubspot_deal_id) {
          await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${contactId}/associations/deals/${hubspot_deal_id}/contact_to_deal`, {
            method: 'PUT',
            headers: { 'Authorization': `Bearer ${HS_TOKEN}` }
          });
        }

      } catch (hsErr) {
        results.hubspot = { status: 'error', detail: hsErr.message };
      }
    }

    // ============================================
    // 4. ACCAO RECOMENDADA
    // ============================================
    if (score.priority === 'HOT') {
      results.action = {
        type: 'outbound_call',
        message: `Lead HOT (${score.total}/100) — Ligar em 5 minutos ou enviar para Sofia AI`,
        urgency: 'immediate'
      };

      // SMS ao Bilal para leads HOT
      try {
        const smsText = `🔥 LEAD HOT | ${enrichedData.name} | ${enrichedData.title} @ ${enrichedData.company_name} | Score: ${score.total}/100 | ${email}`.substring(0, 160);
        await fetch('https://api.telnyx.com/v2/messages', {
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
        results.action.sms = 'sent';
      } catch { results.action.sms = 'failed'; }

    } else if (score.priority === 'WARM') {
      results.action = {
        type: 'email_sequence',
        message: `Lead WARM (${score.total}/100) — Enviar proposta + follow-up em 3 dias`,
        urgency: '24h'
      };
    } else {
      results.action = {
        type: 'nurture',
        message: `Lead COLD (${score.total}/100) — Adicionar a newsletter + acompanhar`,
        urgency: 'low'
      };
    }

    return res.status(200).json({
      success: true,
      enriched: enrichedData,
      results
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

// ============================================
// LEAD SCORING ENGINE
// ============================================
function calculateLeadScore(data, source) {
  let total = 0;
  const breakdown = {};

  // 1. CARGO / SENIORITY (0-25 pontos)
  const title = (data.title || '').toLowerCase();
  const seniority = (data.seniority || '').toLowerCase();
  if (['ceo', 'cto', 'cfo', 'coo', 'founder', 'owner', 'director', 'vp', 'administrador'].some(t => title.includes(t)) || seniority === 'c_suite') {
    breakdown.title = 25;
  } else if (['manager', 'head', 'gerente', 'responsavel', 'lead'].some(t => title.includes(t)) || seniority === 'manager') {
    breakdown.title = 18;
  } else if (['senior', 'specialist', 'coordinator', 'coordenador'].some(t => title.includes(t))) {
    breakdown.title = 12;
  } else if (title) {
    breakdown.title = 5;
  } else {
    breakdown.title = 0;
  }

  // 2. TAMANHO DA EMPRESA (0-20 pontos)
  const size = data.company_size || 0;
  if (size >= 50 && size <= 500) {
    breakdown.company_size = 20; // Sweet spot para AiParaTi
  } else if (size >= 10 && size < 50) {
    breakdown.company_size = 15;
  } else if (size > 500 && size <= 2000) {
    breakdown.company_size = 12;
  } else if (size > 2000) {
    breakdown.company_size = 8;
  } else {
    breakdown.company_size = 3;
  }

  // 3. INDUSTRIA (0-15 pontos)
  const industry = (data.company_industry || '').toLowerCase();
  const hotIndustries = ['real estate', 'property', 'gestao', 'imobili', 'condomini', 'healthcare', 'saude', 'insurance', 'legal', 'consulting'];
  const warmIndustries = ['financial', 'technology', 'software', 'education', 'retail', 'hospitality', 'tourism'];
  if (hotIndustries.some(i => industry.includes(i))) {
    breakdown.industry = 15;
  } else if (warmIndustries.some(i => industry.includes(i))) {
    breakdown.industry = 10;
  } else if (industry) {
    breakdown.industry = 5;
  } else {
    breakdown.industry = 2;
  }

  // 4. DADOS DE CONTACTO (0-15 pontos)
  let contactScore = 0;
  if (data.email) contactScore += 5;
  if (data.phone) contactScore += 5;
  if (data.linkedin) contactScore += 5;
  breakdown.contact_info = contactScore;

  // 5. LOCALIZACAO (0-10 pontos)
  const country = (data.country || '').toLowerCase();
  if (country.includes('portugal') || country.includes('pt')) {
    breakdown.location = 10; // Mercado principal
  } else if (country.includes('brazil') || country.includes('brasil') || country.includes('br')) {
    breakdown.location = 8; // Mercado lusofono
  } else if (country.includes('spain') || country.includes('espanha') || country.includes('es')) {
    breakdown.location = 6; // Mercado iberico
  } else if (country) {
    breakdown.location = 3;
  } else {
    breakdown.location = 1;
  }

  // 6. FONTE (0-15 pontos)
  switch (source) {
    case 'referral': breakdown.source = 15; break;
    case 'demo_request': breakdown.source = 15; break;
    case 'landing_page': breakdown.source = 12; break;
    case 'form': breakdown.source = 10; break;
    case 'linkedin': breakdown.source = 8; break;
    case 'cold_outreach': breakdown.source = 5; break;
    default: breakdown.source = 3;
  }

  // Total
  total = Object.values(breakdown).reduce((a, b) => a + b, 0);

  // Priority
  let priority;
  if (total >= 70) priority = 'HOT';
  else if (total >= 45) priority = 'WARM';
  else priority = 'COLD';

  return { total, max: 100, priority, breakdown };
}
