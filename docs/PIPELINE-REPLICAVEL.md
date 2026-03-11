# Pipeline Replicavel — Qualquer Negocio

## Conceito

Qualquer negocio que precise de:
- Captar leads
- Qualificar automaticamente
- Agendar reunioes
- Notificar equipa comercial

## Pipeline Universal

```
1. CAPTURA      Landing Page / Form / Ads → Lead entra
2. CRM          HubSpot pipeline cria deal automaticamente
3. ENRIQUECIMENTO  Apollo.io / Clearbit para dados extra (email, cargo, empresa)
4. OUTBOUND     AI Voice Agent liga para qualificar
5. QUALIFICACAO Sofia classifica: Hot / Warm / Cold
6. AGENDAMENTO  Se Hot → marca demo na agenda automaticamente
7. NOTIFICACAO  SMS/WhatsApp/Telegram ao point of contact
8. CRM UPDATE   Deal move no pipeline, nota adicionada
9. FOLLOW-UP    Se Warm → email automatico + 2o contacto em 3 dias
```

## Adaptar para Novo Cliente

### Passo 1: Descoberta (30 min)
- Qual o negocio?
- Quais os problemas que resolvemos?
- Qual o preco / proposta?
- Quem e o decisor?
- Que canais usam? (telefone, email, whatsapp)

### Passo 2: CRM Setup (15 min)
1. Criar pipeline no HubSpot com etapas do cliente
2. Gerar Private App token
3. Anotar stage IDs

### Passo 3: Voice Agent (1-2h)
1. Criar agente ElevenLabs
2. Adaptar prompt:
   - Trocar nome do agente
   - Trocar nome do cliente/empresa
   - Trocar problemas e solucoes
   - Trocar precos
   - Trocar cenarios
   - Trocar objecoes comuns
3. Configurar webhook tools (copiar mesma estrutura)
4. Testar voz e flow

### Passo 4: API Backend (30 min)
1. Fork do `api/` folder
2. Atualizar:
   - Stage IDs do HubSpot
   - Known deals mapping
   - Numero de telefone do point of contact
   - Business hours para check-availability
3. Deploy no Vercel
4. Adicionar env vars

### Passo 5: Proposta/Landing (1-2h)
1. Adaptar template HTML
2. Inserir widget do agente
3. Deploy no Vercel

### Passo 6: Teste End-to-End (30 min)
1. Abrir proposta
2. Falar com agente
3. Pedir demo
4. Verificar: SMS recebida? HubSpot atualizado? Calendario marcado?

**Tempo total por cliente: ~4-5 horas**

---

## Verticais Testadas

### Gestao de Condominios (Luving)
- Agente: Sofia
- Problemas: chamadas perdidas, emails, migracao
- Preco: Pack 3.897€

### Imobiliaria (Coldwell Banker) [em desenvolvimento]
- Agente: Miriam
- Problemas: leads nao qualificados, follow-up lento
- Preco: a definir

### Template Generico
- **SaaS B2B**: qualificacao de trial users
- **Clinicas**: marcacao de consultas
- **Restaurantes**: reservas automaticas
- **E-commerce**: recuperacao de carrinhos abandonados
- **Formacao**: inscricoes e follow-up

---

## Expansao Futura

### Apollo.io (Enriquecimento de Leads)
```
Form submission → Webhook → Apollo API → Enrich contact
→ Add to HubSpot com: cargo, empresa, LinkedIn, revenue
→ Score lead → Trigger outbound se score > 70
```

### WhatsApp Business API
- Alternativa/complemento ao SMS
- Twilio WhatsApp ou 360dialog
- Templates aprovados para notificacoes

### Telegram Bot
- Notificacoes instantaneas gratuitas
- Bot API: enviar mensagens ao canal privado
- Custo: $0

### Outbound Automatico
```
1. Lead preenche form no site
2. Webhook → CRM → Score
3. Se score > 70 → AI Agent liga em 5 min
4. Qualifica → agenda → notifica
```
Implementacao: ElevenLabs Outbound Calls API (quando disponivel)
ou Bland.ai / Vapi.ai para outbound

### Email Automatico
- SendGrid / Resend para transactional
- Sequence: proposta → follow-up 3d → follow-up 7d → last chance 14d

---

## Pricing para Clientes AiParaTi

### Modelo de Receita
| Item | Preco ao Cliente | Custo Real | Margem |
|---|---|---|---|
| Setup agente | 1.497-2.497€ | ~5h trabalho | ~85% |
| Mensal voz | 197€/mes | ~50€/mes | ~75% |
| Setup CRM | Incluido | 30min | 100% |
| Setup agenda | Incluido | 30min | 100% |
| Pack completo | 3.897-5.997€ | ~8h + infra | ~80% |

### Meta: 200k€/ano
- 4 clientes/mes a 3.897€ = 15.588€/mes setup
- 20 clientes activos a 197€/mes = 3.940€/mes recorrente
- Total anual: ~187k€ setup + ~47k€ recorrente = **234k€/ano**
