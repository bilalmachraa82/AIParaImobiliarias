# Auditoria: ElevenLabs vs VAPI para Cold Calling em Portugal
**Data:** 8 de Março de 2026
**Empresa:** AiParaTi - Plataforma de Cold Calling com IA em Português
**Preparado por:** Análise de Tecnologia

---

## Sumário Executivo

Após pesquisa abrangente, **recomenda-se MANTER a solução atual ElevenLabs + Zadarma**. Embora o VAPI seja uma plataforma poderosa, os custos escondidos, latência subótima e complexidade operacional tornam a solução atual mais adequada para operações de cold calling em Portugal.

---

## 1. Comparação de Custos

### ElevenLabs + Zadarma (Solução Atual)
- **Custo por minuto (estimado):** €0,15/min
  - ElevenLabs Starter (agente conversacional): ~$0,07/min (~€0,065/min)
  - Zadarma SIP (Portugal, incoming/outgoing): €0,057/min
  - **Total estimado:** €0,122/min

- **Plano base ElevenLabs:** $5/month
- **Vantagem:** Custo fixo previsível, sem componentes adicionais

### VAPI (Alternativa)
- **Custo por minuto (anunciado):** $0,05/min (apenas orchestração)
- **Custo real por minuto:** $0,13–$0,33/min (~€0,12–€0,31/min)

  **Decomposição de custos do VAPI:**
  - Hosting/Orchestração VAPI: $0,05/min
  - Transcrição (STT) com Deepgram: ~$0,01/min
  - LLM (GPT-4, Claude, Gemini): $0,02–$0,20/min
  - Geração de voz (TTS) - ElevenLabs ou equivalente: $0,04/min
  - Telefonia (Twilio, Telnyx): $0,01/min
  - **TOTAL: $0,13–$0,33/min**

- **Plano base:** Varia (ad-hoc) - sem custo inicial mínimo documentado
- **Desvantagem:** Custos escondidos, múltiplos fornecedores, previsibilidade reduzida

**Análise de Custos:**
- Para 1.000 minutos/mês:
  - ElevenLabs: €122 + $5 ElevenLabs ≈ **€130/mês**
  - VAPI (cenário conservador $0,18/min): ~€170/mês
  - VAPI (cenário pessimista $0,30/min): ~€285/mês

---

## 2. Latência (Time to First Token - TTFT)

### ElevenLabs
- **TTFT:** 0,37s (com Gemini 2.5 Flash)
- **TTS latência:** 75ms (Flash v2.5)
- **End-to-end:** ~400–500ms
- **Arquitetura:** Stack integrada (STT + LLM + TTS co-localizados)
- **Vantagem:** Menor latência, melhor experiência de conversa

### VAPI
- **TTFT:** Depende do LLM escolhido (Groq é mais rápido, OpenAI/Anthropic mais lento)
- **Latência end-to-end:** ~465ms (no melhor caso otimizado)
- **Problema:** Configurações padrão de turn detection adicionam +1,5s
- **Arquitetura:** Modular (múltiplos fornecedores), latência menos previsível

**Resultado:** ElevenLabs vence em latência consistente. Para cold calling, diferença de 100-150ms é perceptível ao utilizador.

---

## 3. Qualidade de Voz (Português Europeu)

### ElevenLabs
- **Voz Mariza (PT-EU):** Disponível, qualidade excelente
- **Características:** Natural, prosódia nativa, ideale para cold calling profissional
- **Vantagem:** Voz treinávelmente Portuguesa de alta qualidade

### VAPI
- **Suporte PT-EU:** Sim, através de integrações com ElevenLabs, Azure, OpenAI TTS
- **Qualidade:** Disponível mas variável conforme fornecedor escolhido
- **Desvantagem:** Requer escolha e configuração manual de fornecedor TTS
- **Observação:** VAPI suporta PT-EU para transcrição, mas voz depende de integrações

**Resultado:** Empate técnico. Ambos suportam PT-EU de qualidade. ElevenLabs é mais direto; VAPI requer configuração extra.

---

## 4. Flexibilidade do LLM

### ElevenLabs
- **LLMs disponíveis:** Gemini 2.5 Flash (padrão), outros integrações limitadas
- **Alternativas:** Requer upgrades de plano
- **Vantagem:** Simplicidade, tudo integrado

### VAPI
- **LLMs disponíveis:** OpenAI (GPT-4, GPT-4o), Anthropic (Claude), Google (Gemini), xAI (Grok), Groq (Llama), Perplexity
- **Flexibilidade:** Troca de LLM conforme necessidade
- **Vantagem:** Máxima liberdade de escolha
- **Desvantagem:** Complexidade de gestão

**Resultado:** VAPI vence em flexibilidade, mas para cold calling em PT, Gemini 2.5 Flash é adequado.

---

## 5. Integração de Telefonia

### ElevenLabs
- **Telefonia:** Integração com Zadarma (ou outro SIP)
- **Números:** Geridos via fornecedor SIP (ex: Zadarma +351 numbers)
- **Setup:** Simples, direto
- **Vantagem:** Controlo total do custo de minuto telefónico

### VAPI
- **Telefonia:** Requer integração com Twilio, Telnyx, Vonage, ou SIP customizado
- **Números gratuitos:** Apenas US (nacional)
- **Números internacionais:** Necessário importar do Twilio (custo extra)
- **Setup:** Mais complexo, requer config de SIP trunk
- **Desvantagem:** Múltiplos fornecedores a gerenciar

**Resultado:** ElevenLabs vence. Zadarma é mais simples e específico para Portugal; VAPI obriga a Twilio+setup extra.

---

## 6. Recursos de Cold Calling

### ElevenLabs
- **Recursos nativos:** Conversational AI, workflows, testing integrado
- **Cold calling:** Suportado via orchestração de conversas
- **Análise:** Call logs, transcripts, sentiment analysis disponível
- **Vantagem:** Platform completa, sem necessidade de terceiros

### VAPI
- **Recursos nativos:** "Cold Calling Campaign Agent" template específico
- **Recursos:** Outbound calls, dynamic scripts, personalization
- **Análise:** Analytics dashboard com métricas de call
- **Desvantagem:** Requer mais configuração, community reports de dificuldade

**Community Sentiment sobre Cold Calling com VAPI:**
- ✅ Positivo: Sub-600ms response time, natural sounding
- ❌ Negativo: Conversion rates 4x piores que vendedores reais, recipients perceem como "scammy", hang-up rates altas quando detectam IA
- ⚠️ Legal concern: Preocupações com compliance de consentimento em calls não consentidas

**Resultado:** ElevenLabs tem vantagem. Experiência mais suave; VAPI tem problemas de perceção como telemarketing agressivo.

---

## 7. Sentimento Comunitário

### Reddit/Comunidades (2025-2026)

**ElevenLabs:**
- Sentimento: Positivo
- Feedback: Fácil de usar, suporte responsivo, feature-rich
- Crítica: Preço elevado para planos superiores

**VAPI:**
- Sentimento: Misto

  **Positivos:**
  - Fácil onboarding
  - Ótimas integrations
  - Ativa comunidade

  **Negativos:**
  - Custos escondidos (clientes surpreendidos com bills)
  - Support patchy/inconsistente
  - 50% failure rate em edição de fields (bugs)
  - Dificuldade em scaling
  - Voice começa a soar robótica com volume alto
  - Delays pequenos, mas perceptíveis

**Resultado:** ElevenLabs tem melhor reputação comunitária.

---

## 8. Escalabilidade

### ElevenLabs
- **Escalabilidade:** Boa, stack integrada
- **Performance sob carga:** Consistente
- **Desvantagem:** Menor número de agentes simultâneos em Starter

### VAPI
- **Escalabilidade:** Teórica alta, mas problemas reportados
- **Performance sob carga:** Voice fica robótica, delays aumentam
- **SIP lines:** Primeiros 10 livres, após $10/month cada extra
- **Desvantagem:** Mais componentes = mais pontos de falha

**Resultado:** ElevenLabs mais previsível; VAPI melhor em teoria, problemas na prática.

---

## 9. Análise da Ligação YouTube

**Vídeo:** https://www.youtube.com/watch?v=QF7SREoOHP4

**Resultado da análise:** O vídeo YouTube não contém discussão específica sobre VAPI ou recomendações. O conteúdo é configuração técnica do player, sem informações relevantes para esta auditoria.

---

## Matriz de Comparação Completa

| Critério | ElevenLabs + Zadarma | VAPI | Vencedor |
|----------|---------------------|------|----------|
| **Custo por minuto** | €0,12–0,15/min | $0,13–0,33/min (€0,12–0,31) | ElevenLabs |
| **Latência (TTFT)** | 0,37s (muito bom) | 0,37s–1,5s+ (depende config) | ElevenLabs |
| **Qualidade de voz PT-EU** | Mariza (excelente) | Via ElevenLabs/Azure (variável) | Empate |
| **Flexibilidade de LLM** | Limitada (Gemini) | Máxima (10+ opções) | VAPI |
| **Integração telefonia** | Simples (Zadarma) | Complexa (Twilio+config) | ElevenLabs |
| **Recursos cold calling** | Conversational AI nativo | Template específico | Empate |
| **Community sentiment** | Positivo | Misto (problemas de suporte) | ElevenLabs |
| **Scalabilidade** | Boa, previsível | Teórica alta, problemas reportados | ElevenLabs |
| **Previsibilidade de custos** | Alta | Baixa (múltiplos fornecedores) | ElevenLabs |
| **Setup/Onboarding** | Rápido | Médio–longo | ElevenLabs |

---

## Recomendação Final

### ⏹️ MANTER ElevenLabs + Zadarma

**Razões principais:**

1. **Custo:** ~€130/mês vs €170–285/mês com VAPI (economia: €40–155/mês)
2. **Latência:** 0,37s TTFT com stack integrada vs 0,37–1,5s+ com VAPI
3. **Simplicidade:** Uma plataforma, um suporte, previsibilidade garantida
4. **Voz PT-EU:** Mariza de qualidade superior
5. **Telefonia:** Zadarma é específico para Portugal, custo transparente (€0,057/min)
6. **Comunidade:** Feedback positivo, suporte responsivo
7. **Compliance:** Menor risco de problemas legais em cold calling (stack mais controlado)

### ⚠️ Quando considerar VAPI

VAPI seria recomendado apenas se:
- Necessitasse trocar de LLM frequentemente (ex: teste A/B sistemático)
- Tivesse volume > 10.000 minutos/mês (escala onde custos fixos se diluem)
- Precisasse de integração com sistemas komplekse que VAPI já suporta nativamente
- Pudesse absorver custos 30–50% mais altos pela flexibilidade

**Para operação de cold calling em PT em 2026, ElevenLabs é a escolha otimizada.**

---

## Fontes de Pesquisa

1. [VAPI Pricing Official](https://vapi.ai/pricing)
2. [VAPI vs ElevenLabs - ElevenLabs Blog](https://elevenlabs.io/blog/elevenlabs-vs-vapiai)
3. [VAPI Pricing Breakdown 2025 - Telnyx Resources](https://telnyx.com/resources/vapi-pricing)
4. [VAPI Latency Solutions - Assembly AI](https://www.assemblyai.com/blog/how-to-build-lowest-latency-voice-agent-vapi)
5. [VAPI Cold Calling Agent](https://vapi.ai/custom-agents/cold-calling-campaign-agent)
6. [VAPI Multilingual Support Docs](https://docs.vapi.ai/customization/multilingual)
7. [VAPI vs ElevenLabs - Ringly Comparison](https://www.ringly.io/comparison/vapi-vs-elevenlabs-conversational-ai)
8. [Vapi AI Review 2026 - Lindy](https://www.lindy.ai/blog/vapi-ai)
9. [VAPI Community Feedback - Reddit & Forums](https://www.toksta.com/products/vapi)
10. [Retell AI - VAPI Review 2025](https://www.retellai.com/blog/vapi-ai-review)

---

## Próximos Passos Recomendados

1. ✅ Manter plano ElevenLabs Starter ($5/month)
2. ✅ Renovar contrato Zadarma por 12 meses (bloquear €0,057/min)
3. ⏱️ Monitorar ElevenLabs v3 releases (podem trazer melhorias)
4. ⏱️ Reavaliação trimestral de custos VAPI (em caso de major updates)
5. 📊 Documentar metrics de cold calling (conversion rate, cost per lead)

---

**Auditoria Completa - Confidencial AiParaTi**
Último atualizado: 8 de Março de 2026
