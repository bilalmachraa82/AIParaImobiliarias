# AUDITORIA CRÍTICA — CB SouthBay Lead Recovery System
### AiParaTi × Coldwell Banker SouthBay | Março 2026

---

## 1. O QUE TEMOS (Estado Actual)

### Componentes Operacionais ✅
| Componente | Estado | Observação |
|---|---|---|
| SMS dual (Zadarma + Telnyx) | ✅ Funcional | Routing inteligente: text→Zadarma, links→Telnyx |
| SmartLink (callback page) | ✅ Funcional | Landing page para agendamento |
| HubSpot CRM integration | ✅ Funcional | Find-or-create por phone/email |
| Email notifications (Resend) | ✅ Funcional | Alertas bonitos para consultor |
| Portal email parser (5 portais) | ✅ Funcional | Idealista, Imovirtual, Green-Acres, Properstar, JamesEdition |
| After-hours detection | ✅ Funcional | Mensagens diferentes fora de horário |
| Dashboard analytics | ✅ Básico | In-memory, perde dados ao redeploy |
| Vercel deployment | ✅ Funcional | Serverless, auto-scale |

### Fluxo Actual
```
Portal Email → parse-email → detect portal → extract data
  ├── Chamada atendida → Log HubSpot (sem SMS)
  ├── Tem telefone → SMS text (Zadarma) + SMS link (Telnyx) + HubSpot + Notificação
  ├── Só email → HubSpot por email + Notificação
  └── Sem contacto → Erro
```

---

## 2. BUGS & VULNERABILIDADES TÉCNICAS

### 🔴 CRÍTICO

**2.1 — Sem automação de email forwarding**
O endpoint `parse-email` existe mas **NINGUÉM o chama automaticamente**. Depende de acção manual ou de um intermediário (Zapier, Make.com, Resend Inbound) para capturar emails de `geral@cbsouthbay.pt` e POST ao endpoint. **Este é o gap nº1 — sem isto, o parser é inútil em produção.**

**2.2 — Analytics in-memory (eventStore)**
```javascript
const eventStore = []; // Perde TUDO quando Vercel faz cold start
```
Vercel serverless functions têm lifecycle efémero. O `eventStore` perde dados a cada cold start (~5-15 min de inactividade). **Não há persistência.** Dashboard mostra dados fantasma.

**2.3 — Sem retry/dead-letter para SMS falhados**
Se Zadarma E Telnyx falharem simultaneamente (ex: saldo zero em ambos), o lead é processado mas **nunca recebe SMS**. Sem queue de retry, sem alerta ao sistema.

**2.4 — Sem rate limiting no endpoint**
Qualquer bot pode bombardear `/api/cb-southbay?action=missed-call` sem autenticação. Potencial para:
- Spam de SMS (gasto de saldo)
- Spam de HubSpot contacts
- Spam de emails de notificação

### 🟡 IMPORTANTE

**2.5 — HubSpot duplicate detection limitada**
Busca apenas por `phone` OU `email` exacto. Se lead já existe com phone diferente mas mesmo email (ou vice-versa), cria duplicado.

**2.6 — Sem validação de phone format**
`normalizePhone()` assume que qualquer string numérica é válida. Não valida se é número real, se país é válido, se é mobile vs landline.

**2.7 — Propriedade `property_interest` não é standard HubSpot**
Campos como `property_interest`, `lead_source`, `lead_source_detail` são propriedades custom que podem não existir no HubSpot da CB. Se não existirem, o create/update falha silenciosamente.

**2.8 — Sem deduplicação de emails processados**
Se o mesmo email for enviado 2x ao endpoint (ex: retry do webhook), processa 2x, envia 2x SMS, cria 2x no HubSpot.

### 🟢 MENOR

**2.9 — `sendSMSGate` não utilizado**
Função órfã (linhas 137-147), nunca chamada. Dead code.

**2.10 — Regex do parser pode quebrar com formato diferente**
Os parsers dependem de padrões muito específicos dos emails. Se Idealista, Imovirtual etc. mudarem o template dos emails (acontece 1-2x por ano), os parsers deixam de funcionar sem aviso.

---

## 3. O QUE FALTA (Gap Analysis vs Best Practices 2026)

### 📊 Dados da Indústria (fontes: NAR 2025, Real Trends, Inman, Zillow Group)
- **78%** dos compradores trabalham com o **primeiro agente que responde**
- **5 minutos** = janela óptima de resposta (21x mais qualificação vs 30 min)
- **917 minutos** = tempo médio de resposta de um agente (15+ horas!)
- **62%** dos inquéritos chegam fora do horário de escritório
- **89%** dos consumidores preferem **SMS/texto** a chamadas telefónicas
- **6+ tentativas** de contacto = **70% mais conversões**
- WhatsApp: **98% open rate** vs SMS (~85%) vs email (~20%)

### 🔥 GAPS PRIORITÁRIOS (ordenados por impacto)

#### GAP 1 — WhatsApp Business API ⭐⭐⭐⭐⭐
**O que é:** Canal de comunicação dominante na Europa/Portugal (98% open rate).
**O que falta:** Nenhuma integração WhatsApp. Estamos a enviar SMS quando 90%+ dos portugueses usam WhatsApp diariamente.
**Impacto:** Game-changer. WhatsApp permite:
- Mensagens ricas (imagens do imóvel, PDFs, localização)
- Botões de resposta rápida ("Agendar visita", "Ver mais fotos", "Falar com consultor")
- Chatbot automatizado para qualificação inicial
- Media sharing (vídeos de visitas virtuais)
- Template messages aprovados (RGPD compliant)
**Esforço:** Médio (2-3 semanas). Meta Business API + BSP como 360dialog ou Twilio.
**ROI estimado:** +40-60% de engagement rate sobre SMS actual.

#### GAP 2 — Automated Follow-Up Sequences ⭐⭐⭐⭐⭐
**O que é:** Cadência automática de 14 dias com múltiplos touchpoints.
**O que falta:** Enviamos **1 SMS** e esperamos. Zero follow-up automatizado.
**Impacto:** A pesquisa mostra que 6+ tentativas = 70% mais conversões. Estamos a fazer 1.
**Framework recomendado (adaptado do 2026 Playbook):**
```
Dia 0 (0-5min): SMS + WhatsApp imediato (actual)
Dia 0 (1h):     WhatsApp com foto do imóvel + botões
Dia 1:          Email personalizado com imóveis semelhantes
Dia 3:          WhatsApp "Continua interessado?"
Dia 5:          SMS com nova oferta/descida de preço
Dia 7:          Email com market insights da zona
Dia 10:         WhatsApp final "Podemos ajudar?"
Dia 14:         Move to nurture/cold bucket
```
**Esforço:** Médio-alto. Requer job scheduler (cron/queue) — não possível em Vercel serverless puro.

#### GAP 3 — AI Voice Agent (ElevenLabs + Zadarma SIP) ⭐⭐⭐⭐
**O que é:** Agente de voz IA que atende chamadas perdidas automaticamente.
**O que falta:** Temos ElevenLabs agents (tIAgo, MarIA, Lia) configurados mas **zero integração SIP**. O voice agent não está ligado ao telefone.
**Impacto:** Resposta imediata 24/7. Zero missed calls. Qualificação automática.
**O que é preciso:**
- Zadarma SIP trunk → ElevenLabs Conversational AI
- Configurar call forwarding: se não atende em 15s → AI agent
- Agent faz qualificação: nome, imóvel de interesse, budget, timeline
- Dados estruturados → HubSpot + notificação
**Esforço:** Alto (3-4 semanas). Depende do ticket Zadarma #856583.

#### GAP 4 — Lead Scoring Automático ⭐⭐⭐⭐
**O que é:** Pontuação automática de leads baseada em sinais de intenção.
**O que falta:** Todos os leads são tratados igual. Um lead que pede planta de um T5 a 1.2M€ e deixa telefone é tratado igual a um que só pergunta "quanto custa?".
**Framework de scoring:**
| Sinal | Pontos |
|---|---|
| Tem telefone | +20 |
| Responde ao 1º SMS | +25 |
| Abre SmartLink | +15 |
| Preenche callback form | +30 |
| Pede visita | +30 |
| Budget declarado | +15 |
| Timeline < 3 meses | +20 |
| Repeat visitor | +10 |
| Sem telefone/email genérico | -10 |

**Categorias:** HOT (≥70), WARM (40-69), COLD (<40)
**Esforço:** Baixo-médio. Pode ser implementado no handler existente.

#### GAP 5 — Agendamento de Visitas Integrado ⭐⭐⭐⭐
**O que é:** Calendário partilhado onde leads agendam visitas directamente.
**O que falta:** SmartLink tem callback form, mas sem integração calendário. Lead pede callback, consultor liga, negoceia horário, marca manualmente.
**Solução:** Integrar Calendly ou Cal.com no SmartLink:
- Lead clica "Agendar Visita"
- Vê disponibilidade real do consultor
- Marca slot → Google Calendar + HubSpot activity
- Confirmação automática por WhatsApp/SMS
**Esforço:** Baixo (1 semana). Cal.com tem API open-source.

#### GAP 6 — Speed-to-Lead Tracking ⭐⭐⭐
**O que é:** Medir tempo entre lead chegar e primeira resposta.
**O que falta:** Não medimos nada. Não sabemos se estamos nos 5 minutos ou nos 917 minutos.
**Métricas a implementar:**
- `time_to_first_sms` (automático, deve ser <30s)
- `time_to_first_human_contact` (quando consultor liga)
- `time_to_first_response_from_lead` (quando lead responde)
- `lead_to_appointment` (quanto tempo até agendar visita)
**Esforço:** Baixo. Adicionar timestamps ao eventStore + persistir.

#### GAP 7 — Persistência de Dados ⭐⭐⭐
**O que é:** Base de dados para analytics, lead history, follow-up state.
**O que falta:** eventStore é in-memory. Vercel Serverless = stateless.
**Opções:**
- **Vercel KV** (Redis) — $0, 30k requests/mês grátis. Ideal para MVP.
- **Supabase** — PostgreSQL grátis até 500MB. Melhor para analytics.
- **Upstash** — Redis serverless, pay-per-use. Bom para queues.
**Esforço:** Baixo (Vercel KV = 2-3 horas de integração).

#### GAP 8 — Segurança do Endpoint ⭐⭐⭐
**O que é:** Autenticação/autorização dos webhooks.
**O que falta:** Zero auth. Qualquer pessoa que saiba o URL pode disparar SMS.
**Mínimo recomendado:**
- API key via header `X-API-Key` para parse-email e missed-call
- Webhook signature verification para Zadarma (já têm HMAC)
- Rate limiting (ex: max 10 SMS/min por phone)
- IP allowlisting para webhooks conhecidos
**Esforço:** Baixo (meio dia).

---

## 4. GAME CHANGERS — Diferenciação Competitiva

### 🚀 GAME CHANGER 1: "Resposta < 60 Segundos" como Marca
**Conceito:** Posicionar CB SouthBay como "a imobiliária que responde em menos de 60 segundos". Zero agentes fazem isto em Portugal. O sistema actual já envia SMS em ~5-10 segundos. Com WhatsApp, pode ser <30s.
**Valor:** Marketing poderoso. Testemunhos. Diferenciação total num mercado onde a média é 15 horas.
**Métrica:** Medir e publicar o tempo médio de resposta no site/redes.

### 🚀 GAME CHANGER 2: Property Matching por IA
**Conceito:** Quando um lead pergunta sobre um imóvel, o sistema automaticamente sugere 2-3 imóveis semelhantes da carteira CB SouthBay.
**Como:** Feed de imóveis (Idealista/CasaFari API ou scraping) + embeddings → similarity search.
**Valor:** Aumenta cross-sell, mostra profundidade do portfólio, mantém lead engaged.

### 🚀 GAME CHANGER 3: Relatório Semanal Automático para Miriam
**Conceito:** Todos os domingos à noite, email automático com:
- Total leads da semana (por portal, por tipo)
- Speed-to-lead médio
- Leads HOT ainda não contactados
- Imóveis mais procurados
- Comparação semana anterior
**Valor:** Accountability, visibilidade, decisão data-driven.
**Esforço:** Baixo (cron job + template email + Vercel KV para dados).

### 🚀 GAME CHANGER 4: Video Tour Automático por WhatsApp
**Conceito:** Quando lead pergunta sobre imóvel, enviar automaticamente um video tour de 30-60s por WhatsApp.
**Como:** Pré-gravar tours dos imóveis principais. Mapear ref → video URL. WhatsApp API send video.
**Valor:** Impacto emocional massivo. Leads ficam "wow". Taxa de visita presencial aumenta.

### 🚀 GAME CHANGER 5: Sentiment Analysis nas Mensagens
**Conceito:** Analisar o tom/urgência das mensagens dos portais para priorizar.
**Exemplos:**
- "Preciso urgentemente de mudança" → HOT, prioridade máxima
- "Estava só a ver..." → COLD, nurture sequence
- "Quero agendar visita para amanhã" → HOT, acção imediata
**Como:** Claude API ou similar para classificar mensagens em tempo real.
**Valor:** Consultores focam-se nos leads certos.

---

## 5. ROADMAP RECOMENDADO

### Sprint 1 (Semana 1-2): Fundações
- [ ] Email forwarding automation (Resend Inbound ou Make.com)
- [ ] API key auth no endpoint
- [ ] Vercel KV para persistência de eventos
- [ ] Rate limiting básico
- [ ] Verificar/criar custom properties no HubSpot

### Sprint 2 (Semana 3-4): Canais
- [ ] WhatsApp Business API (360dialog ou Meta Cloud API)
- [ ] WhatsApp como canal primário (SMS como fallback)
- [ ] Deduplicação de leads (hash do email content)
- [ ] Speed-to-lead tracking

### Sprint 3 (Semana 5-6): Inteligência
- [ ] Lead scoring automático
- [ ] Automated follow-up sequence (dia 0 a dia 14)
- [ ] Relatório semanal automático
- [ ] Dashboard com dados persistentes

### Sprint 4 (Semana 7-8): Voz & Scale
- [ ] Zadarma SIP ↔ ElevenLabs integration
- [ ] AI voice agent para chamadas não atendidas
- [ ] Agendamento Cal.com integrado
- [ ] Property matching (se houver feed de imóveis)

---

## 6. MÉTRICAS DE SUCESSO (OKR)

### Objectivo: "Nenhum lead fica sem resposta em <60 segundos"
| Key Result | Baseline | Target 30d | Target 90d |
|---|---|---|---|
| Speed-to-first-SMS | ~5-10s | <30s | <15s |
| Speed-to-first-WhatsApp | N/A | <30s | <15s |
| Leads perdidos (sem resposta) | Desconhecido | <5% | <1% |
| Taxa de resposta do lead ao SMS | Desconhecido | >15% | >25% |
| Taxa de resposta WhatsApp | N/A | >40% | >55% |
| Lead → Visita agendada | Desconhecido | >10% | >20% |
| Lead → Transação (6 meses) | Desconhecido | >2% | >3% |
| Custo por lead processado | ~€0.06 | <€0.10 | <€0.08 |

---

## 7. CHECKLIST RGPD / COMPLIANCE

- [ ] Consentimento explícito para SMS (TCPA/RGPD) — actualmente assumido pelo portal
- [ ] Opt-out em cada SMS ("Responda STOP para cancelar")
- [ ] Política de retenção de dados (quanto tempo guardamos leads?)
- [ ] DPO contacto no SmartLink/emails
- [ ] Registo de consentimento com timestamp
- [ ] Direito ao esquecimento (processo para eliminar lead de todos os sistemas)

---

## 8. RESUMO EXECUTIVO

**O sistema actual é um MVP sólido** — resolve o problema core (chamadas perdidas → SMS automático) e cobre 5 portais. Mas tem 4 gaps críticos que impedem produção real:

1. **Email forwarding** não está automatizado (o parser não serve de nada sem trigger)
2. **Dados não persistem** (analytics são fantasma)
3. **Zero segurança** no endpoint (qualquer um pode disparar SMS)
4. **Apenas 1 contacto** por lead (indústria recomenda 6+)

Os 3 game changers com melhor ratio impacto/esforço são:
1. **WhatsApp** — canal dominante, 98% open rate, transformador
2. **Follow-up automático** — de 1 para 6+ touchpoints, +70% conversão
3. **Speed-to-lead como marca** — marketing poderoso, zero concorrência em Portugal

**Próximo passo imediato:** Resolver Gap 1 (email forwarding) + Gap 8 (segurança) esta semana. Sem isto, nada do que construímos funciona em produção.

---

*Auditoria realizada por Claude (AiParaTi) — Março 2026*
*Fontes: NAR 2025, Real Trends, Inman Technology Survey, Zillow Group, RoofAI 2026 Playbook*
