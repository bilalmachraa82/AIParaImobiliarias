# AiParaTi — Pipeline Completa de Vendas com IA

## Visao Geral

Pipeline automatizada end-to-end para qualquer negocio:

```
Landing Page → Lead Capture → CRM → AI Voice Agent → Qualificacao
→ Agendamento Automatico → SMS/Email Notificacao → CRM Update
```

## Stack Tecnologica

| Componente | Servico | Custo |
|---|---|---|
| Voice AI Agent | ElevenLabs ConvAI | ~$0.10/min |
| CRM | HubSpot (Free tier) | $0/mes |
| SMS Notificacoes | Telnyx (alphanumeric) | $0.04/SMS |
| SMS Backup | SendSMSGate | EUR 0.012/SMS |
| API Backend | Vercel Serverless | Free tier |
| Calendario | Google Calendar API | Free |
| Voz PT | Telnyx SIP + ElevenLabs | $1/mes + minutos |
| Propostas/Landing | Vercel Static | Free |

**Custo total infraestrutura: ~$2-5/mes** (excl. minutos de voz)

## Arquitectura

```
┌─────────────┐     ┌──────────────────┐     ┌─────────────┐
│  Landing     │────→│  Lead preenche   │────→│   HubSpot   │
│  Page        │     │  formulario      │     │   CRM       │
└─────────────┘     └──────────────────┘     └──────┬──────┘
                                                      │
                    ┌──────────────────┐              │
                    │  AI Voice Agent  │←─────────────┘
                    │  (ElevenLabs)    │   Outbound call ou
                    └────────┬─────────┘   Widget na proposta
                             │
              ┌──────────────┼──────────────┐
              │              │              │
        ┌─────▼─────┐ ┌─────▼─────┐ ┌─────▼─────┐
        │ SMS Alert │ │ HubSpot   │ │ Calendar  │
        │ (Telnyx)  │ │ Update    │ │ Booking   │
        └───────────┘ └───────────┘ └───────────┘
```

## Endpoints API (Vercel)

| Endpoint | Metodo | Funcao |
|---|---|---|
| `/api/sofia-report` | POST | Relatorio conversa → SMS + HubSpot |
| `/api/check-availability` | POST | Verifica slots livres na agenda |
| `/api/book-meeting` | POST | Marca reuniao + SMS + HubSpot |
| `/api/google-auth` | GET | OAuth setup (uma vez) |
| `/api/google-callback` | GET | OAuth callback |

## Quick Start (Novo Cliente)

1. **CRM**: Criar pipeline no HubSpot → gerar Private App token
2. **Voice**: Criar agente no ElevenLabs → configurar prompt + webhook tools
3. **SMS**: Configurar Telnyx com sender alfanumerico
4. **API**: Deploy endpoints no Vercel com env vars
5. **Calendar**: Setup Google OAuth para agendamento
6. **Proposta**: Criar landing page com widget do agente

→ Ver `docs/` para guias detalhados de cada passo.

## Ficheiros

```
aiparati-playbook/
├── README.md                    # Este ficheiro
├── api/
│   ├── sofia-report.js          # Relatorio conversa → SMS + CRM
│   ├── check-availability.js    # Verificar agenda
│   ├── book-meeting.js          # Marcar reuniao
│   ├── google-auth.js           # OAuth setup
│   ├── google-callback.js       # OAuth callback
│   ├── package.json             # Dependencies
│   └── vercel.json              # Routing config
├── prompts/
│   └── sales-agent-v4.txt       # Prompt do agente comercial
├── docs/
│   ├── SETUP-COMPLETO.md        # Guia passo-a-passo
│   ├── PIPELINE-REPLICAVEL.md   # Como replicar para novo cliente
│   └── CREDENTIALS.md           # Template de credenciais
└── templates/
    └── proposal-template.html   # Template de proposta
```
