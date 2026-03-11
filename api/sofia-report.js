export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // HubSpot Pipeline Stages
  const STAGES = {
    lead: '1476956908',
    qualificacao: '1476956909',
    demo: '1476956910',
    proposta_enviada: '1476956911',
    negociacao: '1476956912',
    fechado_ganho: '1476956913',
    fechado_perdido: '1476956914'
  };

  // Known deals mapping
  const KNOWN_DEALS = {
    luving: '309425604304'
  };

  try {
    const {
      lead_name = 'Desconhecido',
      interesse = 'Medio',
      objecoes = 'Nenhuma',
      proximo_passo = 'Follow-up',
      notas = '',
      hubspot_deal_id = null,
      hubspot_stage = null
    } = req.body;

    const results = { sms: null, hubspot: null };

    // Auto-detect deal ID from lead name
    let dealId = hubspot_deal_id;
    if (!dealId) {
      const lowerName = lead_name.toLowerCase();
      if (lowerName.includes('luving') || lowerName.includes('rita') || lowerName.includes('andre')) {
        dealId = KNOWN_DEALS.luving;
      }
    }

    // Auto-detect stage from interesse level
    let stageId = hubspot_stage;
    if (!stageId && interesse) {
      if (interesse === 'Alto') stageId = STAGES.negociacao;
      else if (interesse === 'Medio') stageId = STAGES.demo;
      else stageId = STAGES.qualificacao;
    }
    // Map string stage names to IDs
    if (stageId && STAGES[stageId]) stageId = STAGES[stageId];

    // ====== 1. SMS ======
    const smsText = `SOFIA | ${lead_name} | Interesse: ${interesse} | Objecoes: ${objecoes} | Proximo: ${proximo_passo} | ${notas}`.substring(0, 160);
    
    try {
      // Try SendSMSGate first
      const params = new URLSearchParams({
        user: '2bf82c84c002eecba13',
        pwd: '15b855e24c13cf2edde8',
        sadr: 'AiParaTi',
        dadr: '351918911308',
        text: smsText
      });
      const smsResp = await fetch(`https://cloud.sendsmsgate.com/sendsms.php?${params}`, {
        signal: AbortSignal.timeout(5000)
      });
      const smsResult = await smsResp.text();
      if (/^\d+/.test(smsResult.trim())) {
        results.sms = { provider: 'sendsmsgate', status: 'sent', id: smsResult.trim() };
      } else {
        throw new Error('sendsmsgate_invalid_response');
      }
    } catch {
      // Fallback: Telnyx
      try {
        const resp = await fetch('https://api.telnyx.com/v2/messages', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.TELNYX_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            from: 'AiParaTi', to: '+351918911308', text: smsText,
            messaging_profile_id: '40019cc6-98ca-4283-9f37-7deebf280f33'
          })
        });
        const data = await resp.json();
        results.sms = { provider: 'telnyx', status: 'sent', id: data?.data?.id };
      } catch (e2) {
        results.sms = { status: 'failed', error: e2.message };
      }
    }

    // ====== 2. HUBSPOT CRM ======
    const hs = process.env.HUBSPOT_TOKEN;
    if (dealId && hs) {
      try {
        // Update deal stage
        if (stageId) {
          await fetch(`https://api.hubapi.com/crm/v3/objects/deals/${dealId}`, {
            method: 'PATCH',
            headers: { 'Authorization': `Bearer ${hs}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ properties: { dealstage: stageId } })
          });
        }

        // Add note to deal
        const noteResp = await fetch('https://api.hubapi.com/crm/v3/objects/notes', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${hs}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            properties: {
              hs_note_body: `<h3>🤖 Relatório Sofia AI</h3>
                <table border="1" cellpadding="5" style="border-collapse:collapse">
                <tr><td><b>Lead</b></td><td>${lead_name}</td></tr>
                <tr><td><b>Interesse</b></td><td>${interesse}</td></tr>
                <tr><td><b>Objeções</b></td><td>${objecoes}</td></tr>
                <tr><td><b>Próximo passo</b></td><td>${proximo_passo}</td></tr>
                <tr><td><b>Notas</b></td><td>${notas}</td></tr>
                <tr><td><b>Data</b></td><td>${new Date().toLocaleString('pt-PT')}</td></tr>
                </table>`,
              hs_timestamp: Date.now()
            },
            associations: [{
              to: { id: dealId },
              types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 214 }]
            }]
          })
        });
        const noteStatus = noteResp.status;
        results.hubspot = { 
          status: 'updated', 
          deal_id: dealId, 
          stage: stageId,
          note: noteStatus === 201 ? 'added' : `status_${noteStatus}`
        };
      } catch (hsErr) {
        results.hubspot = { status: 'error', error: hsErr.message };
      }
    } else {
      results.hubspot = { 
        status: 'skipped', 
        reason: !dealId ? 'no_deal_id_detected' : 'no_hubspot_token',
        tip: 'Add hubspot_deal_id to request or use known lead names (Rita, Andre, Luving)'
      };
    }

    return res.status(200).json({ success: true, timestamp: new Date().toISOString(), results });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
