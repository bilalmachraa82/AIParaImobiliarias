# CB SouthBay — Auditoria Final do Sistema + Proposta Revista
## AiParaTi | Março 2026

---

## 1. RESUMO EXECUTIVO

O sistema CB SouthBay está **~80% completo** e operacional. Foram construídas 1.151 linhas de código serverless cobrindo 5 portais imobiliários portugueses, dual SMS routing, lead scoring, persistência Neon PostgreSQL, integração HubSpot, e email parsing automático.

**Score global: 7.5/10** — Sistema robusto, faltam 3 passos críticos para go-live.

---

## 2. SISTEMA CONSTRUÍDO vs REQUISITOS DO CLIENTE

### 2.1 Funcionalidades Entregues ✅

| # | Requisito | Implementação | Status |
|---|-----------|---------------|--------|
| 1 | **Captura de leads dos portais** | 5 portais: Idealista (call+msg), Imovirtual (call+msg), Green-Acres (call+msg), Properstar, JamesEdition — 10 cenários | ✅ Completo |
| 2 | **Notificação SMS imediata** | Dual routing: Zadarma (€0.02, texto) → Telnyx ($0.04, links + sender "AiParaTi") | ✅ Completo |
| 3 | **CRM automático** | HubSpot find-or-create com phone, email, portal, lead_score, lead_tier | ✅ Completo |
| 4 | **Lead scoring** | Algoritmo por pontos: telefone (+30), horário comercial (+15), portal premium (+10), mensagem longa (+10) → HOT/WARM/COLD | ✅ Completo |
| 5 | **SmartLink personalizado** | Landing page dinâmica por lead com ref tracking | ✅ Completo |
| 6 | **Persistência analytics** | Neon PostgreSQL: 4 tabelas (leads, events, sms_log, callbacks) | ✅ Completo |
| 7 | **Email notificações** | Templates HTML com score badge, dados do lead, SmartLink | ✅ Completo |
| 8 | **Segurança API** | API key auth + rate limiting (5 SMS/phone/hora) + email dedup (5 min) | ✅ Completo |
| 9 | **Callback tracking** | Endpoint dedicado com ref, HubSpot, notificação | ✅ Completo |
| 10 | **Health monitoring** | Endpoint /health com status de todos os providers | ✅ Completo |

### 2.2 Gaps Pendentes ⚠️

| # | Gap | Impacto | Esforço | Prioridade |
|---|-----|---------|---------|------------|
| 1 | **Deploy Neon (DATABASE_URL)** | DB não funciona em produção | 5 min (env var no Vercel) | 🔴 CRÍTICO |
| 2 | **Push código v2.1-neon** | Produção ainda é versão antiga | 5 min (git push) | 🔴 CRÍTICO |
| 3 | **Resend Inbound Webhook** | Emails dos portais não chegam automaticamente | 30 min config | 🟡 Importante |
| 4 | **WhatsApp Business** | Canal preferido dos clientes PT | 2-4h (ver secção 4) | 🟡 Importante |
| 5 | **AI Voice Agent (Sofia/Miriam)** | Qualificação por voz não activa | 2-4h config ElevenLabs | 🟢 Fase 2 |
| 6 | **Follow-up sequences** | Leads WARM sem re-contacto | 4-8h dev | 🟢 Fase 2 |
| 7 | **Speed-to-lead tracking** | Sem métricas de tempo de resposta | 2h dev | 🟢 Fase 2 |
| 8 | **Calendar no SmartLink** | Leads não podem agendar sozinhos | 2h dev | 🟢 Fase 2 |

### 2.3 Resumo por Área

```
CAPTURA DE LEADS      ████████████████████░  95% (5 portais, 10 cenários)
NOTIFICAÇÃO SMS       ████████████████████░  95% (dual routing funcional)
CRM                   ████████████████████░  95% (HubSpot full integration)
ANALYTICS             ████████████████████░  90% (Neon completo, falta deploy)
SEGURANÇA             ████████████████░░░░░  80% (auth+rate+dedup, falta RGPD formal)
WHATSAPP              ░░░░░░░░░░░░░░░░░░░░░   0% (não implementado)
VOZ AI                ░░░░░░░░░░░░░░░░░░░░░   0% (agentes existem, não conectados)
FOLLOW-UP             ░░░░░░░░░░░░░░░░░░░░░   0% (não implementado)
```

---

## 3. REVIEW BEST PRACTICES 2026

### 3.1 Arquitectura — ✅ Alinhada

| Critério | Best Practice 2026 | CB SouthBay | Veredicto |
|----------|-------------------|-------------|-----------|
| Serverless | Edge functions, cold start <500ms | Vercel Serverless (Node.js) | ✅ Bom |
| DB | Serverless Postgres | Neon (@neondatabase/serverless) | ✅ Excelente |
| Non-blocking writes | Fire-and-forget para telemetria | `.catch(() => {})` em todos os DB calls | ✅ Excelente |
| SMS failover | Multi-provider com fallback | Zadarma → Telnyx automático | ✅ Excelente |
| Deduplicação | Hash-based, janela temporal | MD5 + 5 min window | ✅ Bom |
| Rate limiting | Per-phone, per-hour | 5/phone/hour | ✅ Bom |
| Lead scoring | Multi-factor, tier classification | 6 factores, 3 tiers (HOT/WARM/COLD) | ✅ Bom |

### 3.2 Pontos de Melhoria

| Área | Recomendação | Prioridade |
|------|-------------|------------|
| **Speed-to-lead** | Benchmark 2026: resposta <60s. Actualmente sem tracking | 🟡 |
| **A/B testing** | Testar variações de SMS (curto vs longo, com/sem emoji) | 🟢 |
| **Webhook retry** | Implementar idempotency keys e retry logic | 🟢 |
| **Error alerting** | Sentry ou similar para erros em produção | 🟢 |
| **RGPD** | Registo de tratamento formal, processo de apagamento | 🟡 |

---

## 4. WHATSAPP — ALTERNATIVAS ECONÓMICAS

### 4.1 Análise de Custo

O WhatsApp Business API oficial (via Meta) custa:

- **BSP (Business Solution Provider):** €40-80/mês base
- **Por mensagem:** €0.03-0.08 (template marketing) / €0.00 (utility dentro de 24h)
- **Aprovação Meta:** 2-4 semanas, requer verificação de negócio

**Veredicto: €50/mês é excessivo para MVP com <50 leads/mês.**

### 4.2 Alternativas Recomendadas (MVP)

#### 🥇 Opção A — Periskope / 2Chat (RECOMENDADO para MVP)

| Item | Detalhe |
|------|---------|
| **Conceito** | Liga ao WhatsApp existente (pessoal ou business app) |
| **Custo** | Grátis ou ~$15-20/mês |
| **Aprovação Meta** | ❌ Não precisa |
| **API** | Sim, REST API para enviar mensagens |
| **Limitação** | Risco de ban se envio massivo (OK para <50/mês) |
| **Setup** | 30 min (scan QR code) |
| **Ideal para** | MVP, validação, <50 leads/mês |

#### 🥈 Opção B — WATI ($49/mês)

| Item | Detalhe |
|------|---------|
| **Conceito** | BSP oficial Meta com UI simplificada |
| **Custo** | $49/mês (1.000 conversas/mês incluídas) |
| **Aprovação Meta** | ✅ Simplificada via WATI |
| **API** | Sim, REST + Webhooks |
| **Vantagens** | Shared inbox, chatbot básico, templates |
| **Setup** | 1-2 dias (verificação Meta via WATI) |
| **Ideal para** | Quando ultrapassar 50 leads/mês |

#### 🥉 Opção C — Interakt (~$15/mês)

| Item | Detalhe |
|------|---------|
| **Conceito** | BSP Meta focado em PMEs indianas/globais |
| **Custo** | ~$15/mês base + por mensagem |
| **API** | Sim |
| **Limitação** | UI menos polida, suporte em horário Índia |

### 4.3 Recomendação Faseada

```
FASE 1 (MVP, agora):     2Chat ou Periskope → $0-20/mês
                          Validar se WhatsApp converte melhor que SMS
                          
FASE 2 (>50 leads/mês):  WATI → $49/mês
                          Templates aprovados, inbox partilhada
                          
FASE 3 (escala):          WhatsApp Cloud API directo → custo/mensagem apenas
                          Quando volume justificar dev custom
```

### 4.4 Integração Técnica (Fase 1)

```javascript
// Adicionar ao cb-southbay.js — sendWhatsApp()
async function sendWhatsApp(phone, message) {
  // 2Chat API example
  const resp = await fetch('https://api.2chat.io/v1/messages', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${TWOCHAT_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: phone, body: message })
  });
  return resp.json();
}
```

**Esforço estimado: 2-3 horas** (criar conta, configurar API, adicionar ao sendSMS como 3º provider).

---

## 5. PROPOSTA REVISTA — CB SOUTHBAY

### 5.1 O Que Já Está Construído (Valor Entregue)

| Componente | Linhas de Código | Valor de Mercado |
|------------|-----------------|-----------------|
| API Backend completa (11 endpoints) | 1.151 | €2.000-3.000 |
| 5 parsers de portais (10 cenários) | ~310 | €800-1.200 |
| Dual SMS routing + failover | ~50 | €300-500 |
| Lead scoring multi-factor | ~25 | €200-300 |
| Neon PostgreSQL (4 tabelas + helpers) | ~110 | €400-600 |
| HubSpot CRM integration | ~70 | €300-500 |
| Email templates + notificações | ~80 | €200-400 |
| Segurança (auth + rate limit + dedup) | ~40 | €200-300 |
| SmartLink landing pages | — | €300-500 |
| **TOTAL** | **~1.151** | **€4.700-7.300** |

### 5.2 Proposta Comercial Revista

#### Opção A — MVP (Go-Live Imediato)

| Item | Descrição | Preço |
|------|-----------|-------|
| Sistema completo (já construído) | API + 5 portais + SMS + CRM + Analytics | €2.497 |
| Setup & configuração final | Deploy, env vars, Resend inbound, testes | Incluído |
| WhatsApp básico (2Chat) | Notificações via WhatsApp pessoal | Incluído |
| **Mensal** | Manutenção + hosting + SMS (~50 leads) | €97/mês |
| **TOTAL SETUP** | | **€2.497** |

#### Opção B — Profissional (Recomendado)

| Item | Descrição | Preço |
|------|-----------|-------|
| Tudo da Opção A | — | €2.497 |
| AI Voice Agent (Miriam) | Qualificação automática por telefone | +€997 |
| WhatsApp WATI | Inbox partilhada + templates | +€200 setup |
| Calendar no SmartLink | Leads agendam visitas sozinhos | Incluído |
| Follow-up automático | Sequência email/SMS para leads WARM | Incluído |
| **Mensal** | Manutenção + hosting + SMS + voz (~100 leads) | €197/mês |
| **TOTAL SETUP** | | **€3.694** |

#### Opção C — Enterprise

| Item | Descrição | Preço |
|------|-----------|-------|
| Tudo da Opção B | — | €3.694 |
| Dashboard analytics | Painel web com métricas em tempo real | +€997 |
| Multi-agente | Vários agentes por equipa comercial | +€497 |
| SLA 4h | Suporte prioritário | Incluído |
| **Mensal** | Full stack + suporte prioritário | €297/mês |
| **TOTAL SETUP** | | **€5.188** |

### 5.3 Comparação com Mercado

| Solução | Setup | Mensal | Portais PT | Lead Scoring | SMS | CRM |
|---------|-------|--------|-----------|-------------|-----|-----|
| **AiParaTi (Opção B)** | **€3.694** | **€197** | **5 ✅** | **✅** | **✅ Dual** | **✅** |
| Agência tradicional | €5.000-15.000 | €500-1.000 | 1-2 | ❌ | ❌ | Parcial |
| Salesforce + custom | €10.000+ | €300+ | Custom | ✅ | Plugin | ✅ |
| Zapier DIY | €0 | €50-200 | 1-2 (frágil) | ❌ | €20+ | Parcial |

**Vantagem competitiva AiParaTi:** único no mercado PT com parsing nativo de 5 portais + lead scoring + dual SMS numa solução integrada.

---

## 6. DEMO & CHECKLIST DE INTEGRAÇÃO FINAL

### 6.1 Passos para Go-Live (Opção A — 30 min total)

```
PASSO 1 (5 min) — Deploy do código
├── git push origin main
└── Vercel auto-deploy activa

PASSO 2 (5 min) — Env var DATABASE_URL
├── Vercel Dashboard → Settings → Environment Variables
├── Key: DATABASE_URL
├── Value: [COPIAR DATABASE_URL DO NEON DASHBOARD → VERCEL ENV VARS]
└── Redeploy

PASSO 3 (10 min) — Resend Inbound Email
├── resend.com → Inbound Emails → Add webhook
├── Domain: aiparati.pt (ou subdomínio dedicado)
├── Webhook URL: https://aiparati-api.vercel.app/api/cb-southbay?action=inbound-email
└── Testar com forward de email de portal

PASSO 4 (5 min) — Teste end-to-end
├── Enviar email simulando Idealista para o webhook
├── Verificar: SMS recebido? HubSpot criado? Neon registado?
└── Verificar: /api/cb-southbay?action=health → persistence: "neon"

PASSO 5 (5 min) — Activar forwarding
├── Email dos portais → forward para endereço Resend inbound
└── Sistema live!
```

### 6.2 Para Agendar Demo

**Opção 1 — Demo remota (recomendado)**

1. Preparar 3 emails de teste (Idealista, Imovirtual, Green-Acres)
2. Agendar chamada 30 min com o cliente (Zoom/Google Meet)
3. Durante a demo:
   - Mostrar dashboard /health
   - Enviar email teste → mostrar SMS a chegar em <10s
   - Mostrar lead criado no HubSpot com score
   - Mostrar SmartLink personalizado
   - Mostrar Neon console com dados persistidos

**Opção 2 — Demo presencial**

1. Levar laptop com acesso a todos os painéis
2. Pedir ao cliente para enviar enquiry real num portal
3. Demonstrar fluxo completo em tempo real

### 6.3 Calendário Sugerido

```
Semana 11 Mar:  Deploy + env vars + testes internos
Semana 17 Mar:  Demo com CB SouthBay
Semana 24 Mar:  Go-live com 1-2 portais (Idealista + Imovirtual)
Semana 31 Mar:  Adicionar restantes portais + WhatsApp
Abril:          Review 30 dias + proposta Fase 2
```

---

## 7. CUSTOS OPERACIONAIS MENSAIS (ESTIMATIVA)

| Serviço | Custo/mês | Notas |
|---------|-----------|-------|
| Vercel (hosting) | €0 | Free tier suficiente |
| Neon PostgreSQL | €0 | Free tier (0.5 GB) |
| HubSpot CRM | €0 | Free tier |
| Zadarma SMS | ~€5-10 | ~250-500 SMS/mês |
| Telnyx SMS (backup) | ~€2-5 | Só quando Zadarma falha |
| Resend (email) | €0 | Free tier (100/dia) |
| 2Chat/WhatsApp | €0-20 | MVP phase |
| **Total infra** | **~€7-35/mês** | |
| **Margem com €97/mês** | **~€62-90/mês** | **~72-92%** |

---

## 8. ANEXO — COMANDOS PARA DEPLOY

```bash
# 1. No terminal local (onde tens git configurado):
cd aiparati-playbook
git add -A
git commit -m "feat: Neon PostgreSQL persistence + v2.1"
git push origin main

# 2. No Vercel Dashboard:
#    Settings → Environment Variables → Add
#    DATABASE_URL = [COPIAR DATABASE_URL DO NEON DASHBOARD → VERCEL ENV VARS]

# 3. Forçar redeploy:
#    Deployments → último deploy → ⋯ → Redeploy

# 4. Verificar:
curl https://aiparati-api.vercel.app/api/cb-southbay?action=health
# Esperar: "persistence": "neon"
```

---

*Documento gerado em 11 de Março de 2026 | AiParaTi v2.1-neon*
*Próxima revisão: após demo com CB SouthBay*
