# Template de Credenciais — Novo Cliente

**IMPORTANTE**: Nunca commitar credenciais reais no git. Este ficheiro e um template.

## Variaveis de Ambiente (Vercel)

```env
# HubSpot CRM
HUBSPOT_TOKEN=pat-na2-xxxxx

# Telnyx SMS
TELNYX_API_KEY=KEYxxxxx
TELNYX_MESSAGING_PROFILE=xxxxx-xxxx-xxxx-xxxx

# SendSMSGate (backup SMS)
SENDSMSGATE_KEY=xxxxx
SENDSMSGATE_SECRET=xxxxx

# Google Calendar
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPx-xxxxx
GOOGLE_REFRESH_TOKEN=1//xxxxx
GOOGLE_CALENDAR_ID=email@gmail.com

# ElevenLabs
ELEVENLABS_API_KEY=xxxxx
```

## IDs Importantes

```
# ElevenLabs Agent
AGENT_ID=agent_xxxxx
AGENT_PUBLIC_TOKEN=cvtkn_xxxxx

# HubSpot Pipeline Stages
STAGE_LEAD=xxxxx
STAGE_QUALIFICACAO=xxxxx
STAGE_DEMO=xxxxx
STAGE_PROPOSTA=xxxxx
STAGE_NEGOCIACAO=xxxxx
STAGE_GANHO=xxxxx
STAGE_PERDIDO=xxxxx

# HubSpot Deal IDs (clientes conhecidos)
DEAL_CLIENTE1=xxxxx

# Telnyx
TELNYX_PT_NUMBER=+351xxxxx
TELNYX_US_NUMBER=+1xxxxx
TELNYX_SIP_USER=xxxxx
TELNYX_SIP_PASS=xxxxx

# Marta Voice (PT natural)
VOICE_ID=bBNhdwrIjl4fcVYiRbT2

# URLs
PROPOSALS_URL=https://propostas-xxxxx.vercel.app
API_URL=https://xxxxx-api.vercel.app
SOFIA_DEMO=https://elevenlabs.io/app/talk-to?agent_id=agent_xxxxx
```

## Checklist de Setup

- [ ] HubSpot: conta criada, pipeline configurado, token gerado
- [ ] ElevenLabs: agente criado, prompt configurado, tools adicionados
- [ ] Telnyx: conta criada, messaging profile, pais whitelisted
- [ ] Vercel: API deployed, env vars configuradas
- [ ] Google Calendar: OAuth configurado, refresh token obtido
- [ ] Proposta: landing page criada e deployed
- [ ] Teste: SMS recebida, HubSpot atualizado, calendario marcado
