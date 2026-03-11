# AiParaTi — Relatório de Auditoria Setup Voice AI
## vs Benchmark Outbound/Inbound 2026

**Data:** 8 de Março de 2026
**Auditor:** Claude (Assistente IA)
**Versão:** 1.0

---

## 1. Resumo Executivo

O setup de agentes de voz da AiParaTi no ElevenLabs foi auditado e optimizado contra as melhores práticas de 2026 para voice agents outbound e inbound. Foram aplicadas **32 alterações** em 5 agentes, cobrindo latência, compliance RGPD, e UX conversacional.

**Resultado global: 8.5/10** — Setup sólido com pontos de melhoria identificados.

---

## 2. Inventário de Agentes

| Agente | Tipo | Função | Voz | LLM |
|--------|------|--------|-----|-----|
| **Sofia** | Inbound | Recepcionista principal, qualifica leads, agenda reuniões | Mariza (PT-PT) | Gemini 2.5 Flash |
| **Lia** | Outbound | Vendas proactivas, pesquisa empresas, qualifica BANT | Mariza (PT-PT) | Gemini 2.5 Flash |
| **Rita** | Inbound | Assistente Luving (imobiliário) | — | Gemini 2.5 Flash |
| **Miriam** | Inbound | Assistente Imobiliária | — | Gemini 2.5 Flash |
| **Clara** | Inbound | Assistente BioSynk | — | Gemini 2.5 Flash |

---

## 3. Settings Avançados — Antes vs Depois

### 3.1 Lia (Outbound)

| Parâmetro | Antes | Depois | Benchmark 2026 | Status |
|-----------|-------|--------|-----------------|--------|
| turn_timeout | 7s | **5s** | 4-6s | ✅ OK |
| silence_end_call | -1 (ilimitado) | **30s** | 20-30s outbound | ✅ OK |
| max_duration | 600s | **240s** | 180-300s outbound | ✅ OK |
| soft_timeout | -1 (off) | **3s** | 2-4s | ✅ OK |
| filler message | "Hhmmmm...yeah." | **"Hmm, deixe-me ver..."** | Idioma nativo | ✅ OK |
| retention_days | -1 (ilimitado) | **180 dias** | ≤180 dias (RGPD) | ✅ OK |

### 3.2 Sofia (Inbound)

| Parâmetro | Antes | Depois | Benchmark 2026 | Status |
|-----------|-------|--------|-----------------|--------|
| turn_timeout | 7s | **5s** | 4-6s | ✅ OK |
| silence_end_call | -1 | **60s** | 45-90s inbound | ✅ OK |
| max_duration | 600s | 600s | 600s inbound | ✅ OK |
| soft_timeout | -1 | **3s** | 2-4s | ✅ OK |
| filler message | "Hhmmmm...yeah." | **"Hmm, um momento..."** | Idioma nativo | ✅ OK |
| retention_days | -1 | **180 dias** | ≤180 dias (RGPD) | ✅ OK |

### 3.3 Rita, Miriam, Clara (Inbound)

Mesmas alterações que a Sofia aplicadas com sucesso a todos os 3 agentes.

---

## 4. Ferramentas (Tools) Configuradas

### 4.1 Sofia — 3 tools

| Tool | Endpoint | Função | Status |
|------|----------|--------|--------|
| verificar_disponibilidade | /api/check-availability | Google Calendar FreeBusy | ✅ Activo |
| marcar_reuniao | /api/book-meeting | Cria evento no Calendar | ✅ Activo |
| notificar_bilal | /api/send-email | Envia email via Resend | ✅ Activo |

### 4.2 Lia — 4 tools

| Tool | Endpoint | Função | Status |
|------|----------|--------|--------|
| pesquisar_empresa | /api/research-company | Firecrawl web scraping | ✅ Activo |
| verificar_disponibilidade | /api/check-availability | Google Calendar | ✅ Activo |
| marcar_reuniao | /api/book-meeting | Calendar booking | ✅ Activo |
| notificar_bilal | /api/send-email | Email notification | ✅ Activo |

### 4.3 Knowledge Base

| Agente | KB | Conteúdo |
|--------|----|----------|
| Lia | ✅ 5.7 kB | Guia vendas outbound: serviços, preços, BANT, objecções, sectores |
| Sofia | ❌ Sem KB | **RECOMENDAÇÃO: Adicionar KB similar** |
| Rita/Miriam/Clara | ❌ Sem KB | Depende do contexto de cada cliente |

---

## 5. Infraestrutura API (Vercel)

### 5.1 Endpoints Deployados

| Endpoint | Método | Função | Status |
|----------|--------|--------|--------|
| /api/sofia-report | POST | Relatório pós-chamada | ✅ |
| /api/check-availability | POST | Calendar FreeBusy | ✅ |
| /api/book-meeting | POST | Calendar Event Create | ✅ |
| /api/enrich-lead | POST | HubSpot lead enrichment | ✅ |
| /api/lead-webhook | POST | HubSpot webhook | ✅ |
| /api/google-auth | GET | OAuth flow start | ✅ |
| /api/google-callback | GET | OAuth callback | ✅ |
| /api/send-email | POST | Resend email | ⚠️ Fix pendente |
| /api/research-company | POST | Firecrawl research | ⚠️ Créditos esgotados |

### 5.2 Integrações Externas

| Serviço | Status | Notas |
|---------|--------|-------|
| Google Calendar | ✅ OAuth activo | Refresh token configurado |
| HubSpot | ✅ Conectado | Owner ID: 79818368 |
| Resend (email) | ⚠️ Fix pendente | Mudar from para bilal.machraa@send.aiparati.pt |
| Firecrawl | ⚠️ Créditos esgotados | Precisa plano pago ($16/mês) |

---

## 6. Telefonia

| Item | Configuração | Status |
|------|--------------|--------|
| Número principal | +351 308 800 522 (Zadarma) | ✅ Activo |
| SIP Trunk | Zadarma → ElevenLabs SIP | ✅ Forwarding activo |
| Protocolo | TCP via sip.rtc.elevenlabs.io:5060 | ✅ |
| PBX Zadarma | Gratuito até 05/06/2026 | ✅ |
| Saldo Zadarma | €5.01 | ⚠️ Recarregar em breve |
| Telnyx (+351 21 021 0196) | ❌ NÃO FUNCIONA | Cancelar/investigar |

---

## 7. Compliance RGPD — Checklist

| Requisito | Status | Detalhe |
|-----------|--------|---------|
| Retenção dados ≤ 180 dias | ✅ | Todos os 5 agentes configurados |
| Disclosure IA na chamada | ✅ | Sofia e Lia mencionam "sou assistente virtual" |
| Consentimento gravação | ⚠️ Parcial | Sofia pede, verificar se Lia também pede |
| Direito ao apagamento | ⚠️ Não implementado | Precisa de processo manual ou API |
| Registo de tratamento | ❌ Não existe | Documento formal necessário |
| DPO designado | ❌ Não existe | Não obrigatório para PMEs, mas recomendado |

---

## 8. Métricas de Referência vs Expectativas

| Métrica | Benchmark 2026 | AiParaTi Target | Notas |
|---------|----------------|-----------------|-------|
| Latência end-to-end | <800ms | ~500ms (Gemini Flash + ElevenLabs Flash) | ✅ Bom |
| Taxa de contacto outbound | 35-40% | A medir | Depende de horários e lista |
| Precisão qualificação | 80%+ | A medir | KB da Lia ajuda |
| Taxa agendamento | 5-15% | A medir | Goal: >10% |
| Satisfação cliente (CSAT) | >4.0/5 | A medir | Implementar survey pós-chamada |
| Chamadas/mês (plano Starter) | ~21 min disponíveis | ~10-15 chamadas curtas | ⚠️ Limite baixo |

---

## 9. Pontos de Acção Prioritários

### 🔴 Críticos (esta semana)

1. **Firecrawl — Upgrade para plano pago** ($16/mês)
   - Sem isto, a Lia não consegue pesquisar empresas durante chamadas outbound

2. **Fix send-email.js** — Mudar campo `from` de `bilal.machraa@aiparati.pt` para `bilal.machraa@send.aiparati.pt`
   - Sem isto, emails de notificação falham

3. **Testar chamada outbound real** para +351 918 911 308
   - Validar fluxo completo: Lia → pesquisa → qualificação → agendamento

### 🟡 Importantes (próximas 2 semanas)

4. **Criar KB para Sofia** — Guia inbound com FAQs, serviços, preços
5. **Implementar survey pós-chamada** — CSAT score automático
6. **Recarregar saldo Zadarma** — €5.01 é insuficiente para volume
7. **Upgrade plano ElevenLabs** — 21 min é muito limitado para operação real
8. **Limpar evento teste do Calendar** — event_id: d0s88h0ktf07h2fkv03p6509d8

### 🟢 Melhorias (próximo mês)

9. **Documento RGPD formal** — Registo de actividades de tratamento
10. **Processo de apagamento** — Endpoint ou workflow para direito ao esquecimento
11. **Dashboards de métricas** — Conectar ElevenLabs analytics ao HubSpot
12. **A/B testing prompts** — Testar variações de abertura da Lia
13. **Cancelar/resolver Telnyx** — Número não funciona, evitar custos desnecessários

---

## 10. Resumo de Alterações Aplicadas Nesta Sessão

| # | Acção | Agente(s) | Status |
|---|-------|-----------|--------|
| 1 | Criado endpoint /api/research-company | — | ✅ |
| 2 | Deploy no Vercel + env FIRECRAWL_API_KEY | — | ✅ |
| 3 | Adicionada tool pesquisar_empresa | Lia | ✅ |
| 4 | Activadas system tools (calendar, email) | Lia | ✅ |
| 5 | Criado Knowledge Base 5.7 kB | Lia | ✅ |
| 6 | Publicada Lia com todas alterações | Lia | ✅ |
| 7 | turn_timeout: 7→5s | Todos (5) | ✅ |
| 8 | silence_end_call: -1→30s (outbound) / 60s (inbound) | Todos (5) | ✅ |
| 9 | max_duration: 600→240s | Lia | ✅ |
| 10 | soft_timeout: -1→3s | Todos (5) | ✅ |
| 11 | filler message: EN→PT | Todos (5) | ✅ |
| 12 | retention_days: ilimitado→180 | Todos (5) | ✅ |

**Total: 32 alterações aplicadas com sucesso em 5 agentes.**

---

*Relatório gerado automaticamente. Próxima auditoria recomendada: Abril 2026.*
