# Setup Completo — AiParaTi Sales Pipeline

## 1. HubSpot CRM

### 1.1 Criar conta e pipeline
1. Registar em hubspot.com (plano gratuito)
2. CRM → Deals → criar pipeline personalizado:
   - Lead
   - Qualificacao
   - Demo/Reuniao
   - Proposta Enviada
   - Negociacao
   - Fechado-Ganho
   - Fechado-Perdido

### 1.2 Gerar Private App Token
1. Settings → Integrations → Private Apps → Create
2. Scopes necessarios:
   - `crm.objects.deals.read`
   - `crm.objects.deals.write`
   - `crm.objects.contacts.read`
   - `crm.objects.contacts.write`
3. Guardar token: `pat-na2-xxxxx`

### 1.3 Obter Stage IDs
```bash
curl -s "https://api.hubapi.com/crm/v3/pipelines/deals" \
  -H "Authorization: Bearer pat-na2-xxxxx" | python3 -m json.tool
```
Anotar os `stageId` de cada etapa para configurar no `sofia-report.js`.

---

## 2. ElevenLabs ConvAI (Voice Agent)

### 2.1 Criar agente
1. elevenlabs.io → Conversational AI → Create Agent
2. Configurar:
   - **Nome**: Sofia (ou nome do agente)
   - **Voz**: Marta (bBNhdwrIjl4fcVYiRbT2) — PT natural
   - **Language**: Portuguese
   - **Model**: Claude / GPT-4o (conforme plano)
   - **Turn mode**: Turn-based
   - **First message**: mensagem de arranque directa

### 2.2 Configurar Prompt
Copiar de `prompts/sales-agent-v4.txt` e adaptar:
- Nome do cliente
- Problemas identificados
- Solucoes e precos
- Cenarios reais

### 2.3 Adicionar Webhook Tools
Cada tool precisa de:
- `name`: identificador unico
- `description`: quando usar (quanto mais detalhada melhor)
- `api_schema.url`: URL do endpoint Vercel
- `api_schema.method`: POST
- `api_schema.request_body_schema`: campos que o agente preenche

**Tools obrigatorios:**

1. `notificar_bilal` → POST /api/sofia-report
2. `verificar_disponibilidade` → POST /api/check-availability
3. `marcar_reuniao` → POST /api/book-meeting

### 2.4 Widget para proposta
```html
<script>
  !function(){const e="cvtkn_XXXXXXX";
  // ... ver docs ElevenLabs para widget embed
  }();
</script>
```

---

## 3. Telnyx SMS

### 3.1 Setup inicial
1. Registar em telnyx.com
2. Criar Messaging Profile
3. Adicionar pais de destino (ex: Portugal) na whitelist

### 3.2 Sender alfanumerico (PT)
Para enviar SMS com nome da empresa (ex: "AiParaTi") em vez de numero:
```javascript
const body = {
  from: 'AiParaTi',  // max 11 chars, alfanumerico
  to: '+351XXXXXXXXX',
  text: 'Mensagem aqui',
  messaging_profile_id: 'xxxxx-xxxx-xxxx-xxxx'
};
```
**Nota**: Alphanumeric sender funciona para PT. Nao funciona para US.

### 3.3 Custo
- SMS para PT: $0.037/SMS outbound
- Numero US para SMS: $1/mes

---

## 4. SendSMSGate (Alternativa SMS mais barata)

### 4.1 Setup
1. Registar em sendsmsgate.com
2. Obter API Key + Secret
3. API: `GET https://cloud.sendsmsgate.com/sendsms.php?user=KEY&pwd=SECRET&sadr=SENDER&dadr=DEST&text=MSG`

### 4.2 Custo
- EUR 0.012/SMS (3x mais barato que Telnyx)
- **Problema**: DNS pode nao resolver de alguns servidores cloud

### 4.3 Fallback automatico
O `sofia-report.js` ja tem fallback: tenta SendSMSGate primeiro, se falhar usa Telnyx.

---

## 5. Vercel (API Backend)

### 5.1 Deploy
```bash
npm install -g vercel
cd api/
vercel link
vercel deploy --prod
```

### 5.2 Variaveis de ambiente
```bash
vercel env add HUBSPOT_TOKEN        # pat-na2-xxxxx
vercel env add TELNYX_API_KEY       # KEY0xxxxx
vercel env add GOOGLE_CLIENT_ID     # xxxxx.apps.googleusercontent.com
vercel env add GOOGLE_CLIENT_SECRET # GOCSPx-xxxxx
vercel env add GOOGLE_REFRESH_TOKEN # 1//xxxxx
vercel env add GOOGLE_CALENDAR_ID   # email@gmail.com (ou 'primary')
```

### 5.3 Re-deploy apos env vars
```bash
vercel --prod
```

---

## 6. Google Calendar (Agendamento)

### 6.1 Criar projecto Google Cloud
1. console.cloud.google.com → New Project
2. APIs & Services → Enable APIs → Google Calendar API
3. Credentials → Create OAuth 2.0 Client ID:
   - Application type: Web application
   - Authorized redirect URIs: `https://SEU-DOMINIO.vercel.app/api/google-callback`
4. Guardar Client ID + Client Secret

### 6.2 Obter Refresh Token
1. Adicionar env vars GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no Vercel
2. Re-deploy: `vercel --prod`
3. Visitar: `https://SEU-DOMINIO.vercel.app/api/google-auth`
4. Autorizar com a conta Google do calendario
5. Copiar o refresh_token mostrado na pagina
6. Adicionar como env var: `vercel env add GOOGLE_REFRESH_TOKEN`
7. Re-deploy final: `vercel --prod`

### 6.3 Testar
```bash
curl -X POST https://SEU-DOMINIO.vercel.app/api/check-availability \
  -H 'Content-Type: application/json' \
  -d '{"num_slots": 4}'
```

---

## 7. Proposta / Landing Page

### 7.1 Estrutura
- `index.html` — Landing page com cards para cada proposta
- `cliente.html` — Proposta personalizada com widget Sofia

### 7.2 Deploy
```bash
cd propostas/
vercel deploy --prod
```

### 7.3 Widget Sofia
Adicionar no HTML da proposta:
```html
<elevenlabs-convai agent-id="agent_XXXXX"></elevenlabs-convai>
<script src="https://elevenlabs.io/convai-widget/index.js" async></script>
```

---

## Fluxo Completo (Resumo)

1. Lead recebe link da proposta
2. Abre pagina → ve proposta + widget Sofia
3. Fala com Sofia (voice AI)
4. Sofia apresenta solucoes, responde objecoes
5. Lead quer marcar demo → Sofia chama `verificar_disponibilidade`
6. Sofia propoe horarios → Lead escolhe
7. Sofia chama `marcar_reuniao` → calendario + SMS + HubSpot
8. Sofia chama `notificar_bilal` → relatorio completo
9. Bilal recebe SMS com tudo + deal atualizado no HubSpot
10. Bilal faz demo → fecha negocio
