# Gap Analysis — Lia Agent vs Comunidade ElevenLabs (Março 2026)

## Estado Atual: O que JÁ está Premium

| Feature | Valor | Status |
|---------|-------|--------|
| Prompt V3.2 | 887 tokens, estrutura oficial ElevenLabs | ✅ |
| LLM | gemini-2.5-flash @ temp 0.5 | ✅ |
| TTS Model | eleven_turbo_v2_5 (melhor para real-time) | ✅ |
| Voice | Mariza PT-PT (stability 0.35, speed 1.15) | ✅ |
| Text Normalization | elevenlabs (recomendado oficial) | ✅ |
| Soft Timeout | LLM-generated (contextual) | ✅ |
| ASR Quality | High + 16 keywords PT | ✅ |
| Voicemail Detection | Ativo (deteta voicemail, evita gastar minutos) | ✅ |
| Skip Turn | Ativo (espera quando lead fala) | ✅ |
| End Call | Ativo (termina quando apropriado) | ✅ |
| Evaluation Criteria | 4 métricas automáticas pós-chamada | ✅ |
| Data Collection | 7 campos extraídos de cada conversa | ✅ |
| Webhook Tools | notificar_bilal, verificar_disponibilidade, marcar_reuniao, pesquisar_empresa | ✅ |

**Veredicto: ~80% premium.** Faltam 5 itens para 100%.

---

## O que FALTA — 5 Itens para Ação

### 1. ⚠️ Voicemail Message (Prioridade: ALTA)
**O quê:** Quando a Lia deteta voicemail, devia deixar mensagem. O campo `voicemail_message` está vazio.
**Porquê:** Cada chamada para voicemail sem mensagem = oportunidade perdida.
**Como resolver:** No dashboard ElevenLabs → Agent Lia → Tools → Voicemail Detection → preencher:
> "Olá, aqui é a Lia da AiParaTi. Ajudamos empresas portuguesas a crescer com inteligência artificial. Pode ligar-nos para o 308 800 522 ou visite aiparati.pt. Até breve!"

### 2. ⚠️ Post-Call Webhook (Prioridade: ALTA)
**O quê:** Código pronto (`api/post-call-webhook.js`) mas não está deployed no Vercel.
**O que faz:**
- Envia SMS confirmação ao lead (via Zadarma)
- Envia email confirmação ao lead (via Resend)
- Notifica Bilal por email com resumo da chamada
**Como resolver:**
1. `cd aiparati-playbook && vercel deploy --prod` (ou push para git com integration)
2. Adicionar env vars no Vercel: `ZADARMA_API_KEY`, `ZADARMA_API_SECRET`
3. No ElevenLabs: Settings → Post-call webhook URL → `https://aiparati-api.vercel.app/api/post-call-webhook`

### 3. ⚠️ Transfer to Number — Warm Transfer (Prioridade: MÉDIA)
**O quê:** Transferir chamada diretamente para o Bilal quando lead pede para falar com humano.
**Porquê:** Leads quentes que pedem "quero falar com alguém" perdem-se se têm de esperar callback.
**Como resolver:** No dashboard ElevenLabs → Tools → Add System Tool → Transfer to Number → +351918911308
**Nota:** Pode exigir plano Scale. Se a API não aceita, configurar no UI.

### 4. ⚠️ Batch Calling (Prioridade: ALTA para escalar)
**O quê:** ElevenLabs suporta chamadas em lote — enviar CSV com 100+ contactos e ligar a todos em paralelo.
**Porquê:** Fazer cold calls um a um não escala. Batch calling = centenas de chamadas simultâneas.
**Como usar:**
1. Preparar CSV: `phone_number, user_name, business_area`
2. ElevenLabs Dashboard → Phone → Batch Calls → Upload CSV → Select Agent Lia
3. Ou via API: `POST /v1/convai/sip-trunk/batch-call`
**Dynamic Variables:** O CSV pode incluir `{{user_name}}` e `{{business_area}}` que a Lia usa no prompt.

### 5. ⚠️ Agent Testing Automático (Prioridade: MÉDIA)
**O quê:** ElevenLabs tem framework de testes que simula chamadas automaticamente.
**Porquê:** Cada vez que mudas o prompt, podes testar 10 cenários sem gastar créditos de telefone.
**Como usar:**
1. Dashboard → Agent → Testing
2. Criar test cases: "Lead interessado", "Lead que recusa 3x", "Email inválido", "Pede para falar com humano"
3. Ou via CLI: `elevenlabs agents test agent_9701kk5bypjgeha85hseehjh64zg`
4. Converter conversas reais em test cases com um clique

---

## O que a Comunidade Usa que AINDA Não Usas

### 🔥 Top 5 — Maior Impacto

| # | Feature | O que faz | Impacto | Esforço |
|---|---------|-----------|---------|---------|
| 1 | **Batch Calling** | Ligar a 100+ leads em paralelo via CSV | 🔴 Muito Alto | 🟢 Baixo |
| 2 | **Post-call Webhook + CRM** | Auto-criar contacto no HubSpot após chamada | 🔴 Muito Alto | 🟡 Médio |
| 3 | **Agent Workflows** | Fluxos multi-step: qualificar → agendar → confirmar | 🟡 Alto | 🟡 Médio |
| 4 | **A/B Testing de Prompts** | Testar V3.2 vs V3.3 com métricas reais | 🟡 Alto | 🟢 Baixo |
| 5 | **Knowledge Base / RAG** | Lia consulta base de dados de casos de sucesso AiParaTi | 🟡 Alto | 🟡 Médio |

### 🧪 Avançado — Para Quando Escalares

| # | Feature | O que faz |
|---|---------|-----------|
| 6 | **Multi-Agent Transfer** | Lia → Sofia (suporte) → Bilal (demo) |
| 7 | **Multimodal** | Lia envia imagens/docs durante a chamada |
| 8 | **Language Detection** | Auto-switch PT/EN/FR se lead fala outra língua |
| 9 | **DTMF/IVR Navigation** | Lia navega menus telefónicos ("Prima 1 para...") |
| 10 | **Real-time Monitoring** | Dashboard em tempo real das chamadas ativas |

---

## Próximos Passos Recomendados (Sprint Semanal)

### Semana 1 (Esta semana)
- [ ] Deploy post-call-webhook.js no Vercel
- [ ] Configurar voicemail message no UI
- [ ] Configurar post-call webhook URL no ElevenLabs
- [ ] Fazer chamada teste V3.2 completa
- [ ] Adicionar ZADARMA_API_KEY e ZADARMA_API_SECRET ao Vercel

### Semana 2
- [ ] Preparar CSV com 20 leads para primeiro batch calling
- [ ] Criar 5 test cases automáticos
- [ ] Configurar auto-create HubSpot contact no webhook
- [ ] Testar warm transfer para Bilal

### Semana 3
- [ ] Primeiro batch call real (50 leads)
- [ ] Analisar métricas: taxa de demo agendada, taxa de email recolhido
- [ ] A/B test: prompt V3.2 vs V3.3 (variação)
- [ ] Knowledge base com 5 casos de sucesso AiParaTi

### Semana 4
- [ ] Escalar batch calling (200+ leads)
- [ ] Agent workflow multi-step
- [ ] Dashboard de métricas em tempo real
- [ ] Review mensal: ROI das chamadas vs custo ElevenLabs + Zadarma
