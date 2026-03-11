# AUDITORIA COMPLETA — Chamada Outbound Lia (8 Mar 2026)

## 1. DADOS DA CHAMADA TESTE

| Campo | Valor |
|---|---|
| **Data/Hora** | 8/03/2026, 16:54 |
| **Agente** | Lia - Vendas AiParaTi |
| **Duração** | 0:48 (47 seg. facturados) |
| **Mensagens** | 7 |
| **CallerID configurado** | +351 308 800 522 (Zadarma) |
| **CallerID real recebido** | +1 718 831 7156 (Twilio US) ❌ |
| **Destino** | +351 918 911 308 (Vodafone PT) |
| **Conversation ID** | conv_2301kk75xbg1f519c1wmd5x5wja9 |

---

## 2. TRANSCRIÇÃO COMPLETA (com problemas assinalados)

| # | Quem | Texto | Problema? |
|---|---|---|---|
| 1 | **Lia** | "Olá! Aqui é a Lia da AiParaTi. Estou a ligar porque acreditamos que a inteligência artificial pode fazer uma diferença..." | ⚠️ Abertura genérica, sem personalização |
| 2 | **Bilal** | "Obrigado." | — |
| 3 | **Lia** | "De nada! Fico feliz em ajudar. Há algo mais em que eu possa ser útil hoje?" | ❌ **FALHA CRÍTICA** — Interpretou "Obrigado" como fim de conversa e respondeu "De nada" |
| 4 | **Bilal** | "De nada, estou com graça." | — |
| 5 | **Lia** | "Compreendo. Se precisar de algo no futuro, já sabe. Tenha um excelente dia!" | ❌ **DESISTIU do pitch** — abandonou a venda completamente |
| 6 | **Bilal** | "..." (silêncio) | — |
| 7 | **Lia** | "Parece que a chamada pode ter terminado. Se precisar de algo mais, estou por aqui." | ❌ Despediu-se sem sequer mencionar IA/serviços |

### Diagnóstico do Prompt:
- A Lia comporta-se como **assistente de suporte** e não como **vendedora outbound**
- Ao ouvir "Obrigado", deveria ter dito: "De nada! Mas antes de desligar, posso perguntar — que desafios tem actualmente no seu negócio que poderiam beneficiar de automação?"
- Não há **resiliência a objecções/respostas curtas** no prompt
- Não há **fluxo de qualificação BANT** (Budget, Authority, Need, Timeline)
- A primeira mensagem é muito longa e genérica

---

## 3. CUSTOS REAIS POR CHAMADA (47 segundos)

### A) Zadarma (Telefonia SIP)

| Item | Valor |
|---|---|
| Tarifa por minuto | **€0.502/min** |
| Duração facturada | 00:00:47 |
| Custo desta chamada | **€0.3932** |
| Saldo antes | €5.01 |
| Saldo depois | €4.61 |

> ⚠️ **ANOMALIA GRAVE**: A tarifa pública da Zadarma para PT Vodafone mobile é €0.057/min (Plano Standard). Mas estão a cobrar **€0.502/min** — quase **9x mais**. Possível causa: O FROM header SIP contém o número Twilio US (17188317156), e a Zadarma pode estar a aplicar tarifas de "chamada de número não-EU" ou routing premium.

### B) ElevenLabs (IA Conversacional)

| Item | Valor |
|---|---|
| Créditos consumidos | 478 créditos |
| Créditos LLM | 5 créditos |
| Custo LLM (Gemini 2.5 Flash) | $0.00081 total |
| Plano actual | Starter ($5/mês) |
| Créditos incluídos | ~100.000/mês |
| Equivalência | ~10 min conversa = 10.000 créditos |
| **Custo estimado/min** | **~$0.10/min** (≈ €0.09/min) |

### C) CUSTO TOTAL POR MINUTO DE CHAMADA OUTBOUND

| Componente | Custo/min | % do Total |
|---|---|---|
| Zadarma SIP (actual) | €0.502 | **84%** |
| ElevenLabs Conversational AI | €0.09 | 15% |
| LLM (Gemini Flash) | €0.001 | 1% |
| **TOTAL ACTUAL** | **€0.593/min** | 100% |

### D) CUSTO POR CHAMADA MÉDIA (estimativa 3 min)

| Cenário | Custo/chamada | Custo/100 chamadas |
|---|---|---|
| **Actual (€0.593/min)** | €1.78 | **€178** |
| **Optimizado (€0.15/min)** | €0.45 | **€45** |
| **Benchmark mercado** | €0.12-0.18/min | €36-54 |

---

## 4. PROBLEMA DO CallerID AMERICANO

### Causa Raiz:
O ElevenLabs usa Twilio internamente para outbound calls via SIP trunk. O SIP INVITE enviado à Zadarma contém:
- **FROM**: `sip:17188317156@...` (número Twilio US)
- A Zadarma **não** sobrepõe este FROM com o CallerID local (+351 308 800 522)

### Impacto:
- O destinatário vê um **número americano** (+1 718 831 7156) → taxa de atendimento muito baixa
- Potencial bloqueio por spam/fraude
- Zero confiança por parte do lead português

### Soluções:

| Opção | Descrição | Complexidade |
|---|---|---|
| **A) Configurar CallerID na Zadarma** | Nas definições outgoing do PBX, forçar CallerID para +351308800522 independente do FROM SIP | Baixa |
| **B) Usar Twilio directo** | Comprar número PT no Twilio ($1/mês), usar integração nativa ElevenLabs-Twilio. CallerID correcto garantido | Média |
| **C) Telnyx** | SIP trunk alternativo com rates PT mais baratos | Média |

---

## 5. ALTERNATIVAS DE TELEFONIA — COMPARAÇÃO DE CUSTOS

| Provider | Rate PT Mobile/min | CallerID PT | Integração ElevenLabs | Custo número/mês |
|---|---|---|---|---|
| **Zadarma (actual)** | €0.502 ❌ | Não funciona ❌ | SIP Trunk | €1.80 |
| **Zadarma (se corrigido)** | €0.057 ✅ | A verificar | SIP Trunk | €1.80 |
| **Twilio (PT number)** | $0.0495/min (~€0.046) ✅ | Sim ✅ | Nativo ✅ | ~$1/mês |
| **Telnyx** | ~$0.02-0.05/min | Sim | SIP Trunk | ~$1/mês |
| **Vonage** | ~$0.04/min | Sim | SIP Trunk | ~$1/mês |

### 🏆 RECOMENDAÇÃO: **Twilio directo com número PT**

**Porquê:**
1. **CallerID PT garantido** — integração nativa, sem problemas de SIP FROM
2. **Custo ~€0.046/min** — 10x mais barato que o actual (€0.502)
3. **Sem intermediário** — ElevenLabs → Twilio → PSTN (sem Zadarma no meio)
4. **Custo total/min com ElevenLabs**: €0.046 + €0.09 = **€0.136/min**

### Poupança estimada (100 chamadas × 3 min):

| Cenário | Custo total | Poupança vs actual |
|---|---|---|
| Actual (Zadarma €0.502 + EL) | €178 | — |
| Twilio directo + EL | **€41** | **-77% (€137 poupados)** |

---

## 6. PROBLEMAS DO PROMPT DA LIA — DIAGNÓSTICO

### Problema 1: Mentalidade de Suporte em vez de Vendas
O prompt actual faz a Lia comportar-se como assistente reactiva. Numa cold call outbound, ela deveria ser **proactiva e persistente** (sem ser agressiva).

### Problema 2: Sem Resiliência a Respostas Curtas
"Obrigado", "Ok", "Sim" — estas respostas curtas são normalíssimas numa cold call. A Lia deveria interpretar qualquer resposta como **abertura para continuar**, não como sinal de fim.

### Problema 3: Primeira Mensagem Demasiado Longa e Genérica
A abertura actual menciona "inteligência artificial pode fazer uma diferença real no seu negócio" — é vago. Deveria ser curta, específica e provocar curiosidade.

### Problema 4: Sem Fluxo de Qualificação
Não existe um roteiro estruturado: Abertura → Gancho → Qualificação → Proposta de Valor → CTA.

### Problema 5: LLM usado (Gemini 2.5 Flash)
O Gemini Flash é rápido e barato mas **menos capaz** em conversação subtil. Para vendas, GPT-4o-mini ou Claude 3.5 Haiku seriam melhores opções.

---

## 7. PLANO DE ACÇÃO IMEDIATO

| # | Acção | Prioridade | Esforço | Impacto |
|---|---|---|---|---|
| 1 | **Criar conta Twilio + comprar nº PT** | 🔴 URGENTE | 30 min | Resolve CallerID + reduz custo 10x |
| 2 | **Reescrever prompt Lia para cold calling** | 🔴 URGENTE | 1-2h | Resolve qualidade de conversa |
| 3 | **Testar LLM alternativo** (GPT-4o-mini ou Claude Haiku) | 🟡 ALTO | 30 min | Melhora qualidade diálogo |
| 4 | **Configurar CallerID Zadarma** (fix temporário) | 🟡 ALTO | 15 min | Corrige CallerID enquanto não migra |
| 5 | **Migrar de Zadarma para Twilio** no ElevenLabs | 🟡 ALTO | 1h | Elimina intermediário |
| 6 | **Adicionar critérios de avaliação** no ElevenLabs | 🟢 MÉDIO | 30 min | Medir qualidade chamadas |
| 7 | **Recarregar Zadarma ou cancelar** | 🟢 MÉDIO | 5 min | Depende de decisão Twilio |

---

## 8. CONCLUSÃO

A situação actual tem **três problemas graves** que tornam o produto invendável:

1. **CallerID americano** → ninguém atende chamadas de números US desconhecidos
2. **Custo €0.50+/min** → insustentável para cold calling em volume
3. **Prompt fraco** → a Lia desiste ao primeiro "Obrigado"

A boa notícia: **tudo tem solução** e com investimento mínimo:
- Twilio + número PT = **€0.046/min** (vs €0.502 actual) com CallerID correcto
- Reescrita do prompt = conversas 5-10x mais longas e produtivas
- LLM upgrade = diálogo mais natural e persistente

**Custo total optimizado: ~€0.14/min** — viável para operação comercial.

---

*Relatório gerado em 8 de Março de 2026*
*AiParaTi — Auditoria de Infraestrutura de Chamadas*
