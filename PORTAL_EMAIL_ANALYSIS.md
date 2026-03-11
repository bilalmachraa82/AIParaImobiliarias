# CB SouthBay — Portal Email Analysis
> 11 emails reais analisados | 5 portais | 10 cenarios distintos
> Atualizado: 2026-03-10

---

## RESUMO: 5 Portais, 10 Cenarios

| # | Portal | Tipo | From | Acao Requerida |
|---|--------|------|------|----------------|
| 1 | Idealista | Chamada nao respondida | forward@egorealestate.com | SMS + HubSpot + Notif |
| 2 | Idealista | Chamada a comunicar (busy) | forward@egorealestate.com | SMS + HubSpot + Notif |
| 3 | Idealista | Chamada atendida | forward@egorealestate.com | HubSpot only (log) |
| 4 | Idealista | Nova mensagem (lead) | reply@idealista.pt | SMS + HubSpot + Notif |
| 5 | Idealista | Resposta chat (follow-up) | reply@idealista.pt | SMS + HubSpot + Notif |
| 6 | Imovirtual | Chamada nao atendida | profissional@imovirtual.com | SMS + HubSpot + Notif |
| 7 | Imovirtual | Nova mensagem | noreply@imovirtual.com | SMS + HubSpot + Notif |
| 8 | Green-Acres | Chamada (call) | no-reply-pt@email.green-acres.com | SMS + HubSpot + Notif |
| 9 | Green-Acres | Mensagem | no-reply-pt@email.green-acres.com | SMS + HubSpot + Notif |
| 10 | Properstar | Pedido de visita | noreply@properstar.com | SMS + HubSpot + Notif |
| 11 | JamesEdition | New Lead (buyer) | contact@account.jamesedition.com | SMS + HubSpot + Notif |

---

## PORTAL 1: IDEALISTA (via eGO Real Estate)

### 1a. Chamadas (Call Tracking)
**From:** `forward@egorealestate.com`
**Original Sender:** `idealista naoresponder@idealista.pt`
**Subject patterns:**
- "Chamada nao respondida de um interessado nos teus anuncios"
- "Chamada a comunicar de um interessado nos teus anuncios"
- "Chamada atendida de um interessado nos teus anuncios"

**Campos extraiveis:**
```
phone:          "O seu número de telefone é: 351938015569"
datetime:       "Data e hora: 07/03/2026 16:53:06"
status:         "Estado: nao respondida" | "a comunicar" | "atendida"
duration:       "Duração em segundos: 0" | "140"
tracking_num:   "Recebida neste nº de telefone de controlo de chamadas: 265145434"
ad_code:        "Código do anúncio contactado: 34757830"
ref:            "Ref. CB07-0099"
ad_url:         "https://www.idealista.pt/34757830"
```

**Regex patterns:**
```
phone:        /telefone é:\s*(\d+)/
datetime:     /Data e hora:\s*([\d/]+ [\d:]+)/
status:       /Estado:\s*(.+)/
duration:     /Duração em segundos:\s*(\d+)/
tracking:     /controlo de chamadas:\s*(\d+)/
ad_code:      /Código do anúncio contactado:\s*(\d+)/
ref:          /Ref\.\s*(CB[\w-]+)/
```

**Decisao logica:**
- `status = "nao respondida"` → ACAO: SMS + HubSpot + Notificacao
- `status = "a comunicar"` → ACAO: SMS + HubSpot + Notificacao (estava busy)
- `status = "atendida"` → ACAO: Apenas log no HubSpot (sem SMS)

**Exemplo real (nao respondida):**
- Phone: 351938015569 → normalizar para +351938015569
- Anuncio: 34757830 (Ref. CB07-0099)
- URL: https://www.idealista.pt/34757830

**Exemplo real (a comunicar):**
- Phone: 351918256953
- Anuncio: 34757830 (Ref. CB07-0099)

**Exemplo real (atendida):**
- Phone: 351934130736
- Duration: 140s
- Anuncio: 34757830 (Ref. CB07-0099)

---

### 1b. Mensagens (Chat/Lead)
**From:** `reply@idealista.pt`
**Subject patterns:**
- "Nova mensagem de {nome} sobre o teu imóvel, com ref: {ref}, {propriedade}"
- "Resposta de {nome} sobre o teu imóvel, {propriedade}"

**Campos extraiveis:**
```
name:           Nome visivel no corpo (ex: "vanessa sousa", "Constanca Nuno")
phone:          Link tel: (ex: "+351967916450", "+351914861232")
email:          Link mailto: (ex: "vlsa1291@gmail.com")
message:        Texto da mensagem (ex: "Bom dia, Está disponível para visita?")
property:       Titulo do imovel (ex: "Apartamento T2 na Rua de Diu, 47, Baixa da Banheira")
price:          Preco (ex: "195.000 €", "798.000 €")
ref:            Referencia (ex: "CB07-0099", "CB07-0071")
ad_code:        Codigo anuncio (ex: "34757830", "34422666")
```

**Regex patterns:**
```
name (subject):  /(?:Nova mensagem de|Resposta de)\s+(.+?)\s+sobre/
name (body):     Texto isolado antes do telefone
phone:           /tel:\+?(\d+)/
email:           /mailto:([^\s?"]+@[^\s?"]+)/  (excluir @idealista.pt)
ref:             /Ref\.\s*(CB[\w-]+)/
ad_code:         /Código do anúncio:\s*(\d+)/
price:           /([\d.,]+)\s*€/
```

**Tipo de lead:**
- "Nova mensagem" = Primeiro contacto (lead novo)
- "Resposta" = Follow-up de conversa existente (lead quente)

**Exemplo real (nova mensagem):**
- Name: vanessa sousa
- Phone: +351967916450
- Email: vlsa1291@gmail.com
- Message: "Bom dia, Está disponível para visita?"
- Property: Apartamento T2 na Rua de Diu, 47, Baixa da Banheira
- Price: 195.000 €
- Ref: CB07-0099

**Exemplo real (resposta/follow-up):**
- Name: Constanca Nuno
- Phone: +351914861232
- Email: (nao fornecido neste tipo)
- Message: "Ainda está disponível?"
- Property: Apartamento T3 na Rua do Viveiro, 537, Monte Estoril
- Price: 798.000 €
- Ref: CB07-0071

---

## PORTAL 2: IMOVIRTUAL

### 2a. Chamada nao atendida
**From:** `profissional@imovirtual.com`
**Subject:** "Temos um interessado no seu anúncio no Imovirtual"

**Campos extraiveis:**
```
caller_phone:   "contactar o interessado é o +351913509231"
tracking_num:   "reencaminhada para o número +351212743022"
```

**Regex patterns:**
```
caller_phone:   /interessado é o \+?(\d+)/
tracking_num:   /para o número \+?(\d+)/
```

**NOTA:** Imovirtual chamadas NAO fornecem nome, email, nem referencia do imovel.
Cenario mais limitado — apenas telefone do interessado.

**Exemplo real:**
- Caller: +351913509231
- Tracking: +351212743022

---

### 2b. Nova mensagem
**From:** `noreply@imovirtual.com`
**Subject:** "Tem uma nova mensagem do Imovirtual"

**Campos extraiveis:**
```
name:           "Rute Cruz"
email:          "ruthcruzf5@gmail.com"
phone:          "+351961487050"
property:       "Apartamento T2 na Baixa da Banheira – Excelente Oportunidade de Invest"
price:          "195000 EUR"
address:        "Praceta Fernão Lopes, Baixa da Banheira e Vale da Amoreira, Moita, Setúbal"
listing_id:     "19010696"
ref:            "CB07-0099"
message:        "Tenho interesse em comprar este apartamento..."
also_sent_to:   "amaia@cbsouthbay.pt"
```

**Regex patterns:**
```
name:           Texto antes do email (nome isolado)
email:          /mailto:([^\s]+@(?!cbsouthbay)[^\s]+)/
phone:          /tel:\+?(\d+)/
price:          /([\d]+)\s*EUR/
listing_id:     /ID:\s*(\d+)/
ref:            /Referência interna:\s*(CB[\w-]+)/
also_sent_to:   /enviada também para\s+(\S+@\S+)/
```

**Exemplo real:**
- Name: Rute Cruz
- Email: ruthcruzf5@gmail.com
- Phone: +351961487050
- Property: Apartamento T2 na Baixa da Banheira
- Price: 195000 EUR
- Ref: CB07-0099
- Also sent to: amaia@cbsouthbay.pt

---

## PORTAL 3: GREEN-ACRES

### 3a. Chamada
**From:** `no-reply-pt@email.green-acres.com`
**Subject:** "Pedido de informação - {tipo} - Compra - {local} {area} {preco}"
**Indicador:** Texto "ligou-lhe" no corpo

**Campos extraiveis:**
```
phone:          "00 972 54-533-3123" (formato com espacos e hifens)
name:           "não informado" (para chamadas)
property_ref:   "_cb07-0090"
property_type:  "Vivenda" | "Apartamento" (do subject)
location:       "Cascais e Estoril" (do subject)
area:           "270m²" (do subject)
price:          "1.190.000 €" (do subject e corpo)
description:    Texto descritivo do imovel
```

**Regex patterns:**
```
phone:          /Telefone\s*\n\s*\n\s*(.+?)[\s\r\n]*<tel:/ ou /tel:\+?(\d+)/
name:           /Nome do contacto\s*\n\s*\n\s*(.+)/
ref:            /Ref\.\s*(_?cb[\w-]+)/i
subject_parse:  /Pedido de informação - (.+?) - Compra - (.+?) (\d+)m² ([\d.,]+) €/
```

**NOTA:** Green-Acres chamadas geralmente NAO fornecem nome ("não informado").
Telefone vem em formato internacional com espacos (ex: "00 972 54-533-3123" → +972545333123).

**Exemplo real:**
- Phone: +972545333123 (Israel)
- Name: não informado
- Property: Moradia, Cascais e Estoril, 270m², 1.190.000 €
- Ref: _cb07-0090

---

### 3b. Mensagem
**From:** `no-reply-pt@email.green-acres.com`
**Subject:** "Pedido de informação - {tipo} - Compra - {local} {area} {preco}"
**Indicador:** Texto "enviou-lhe a mensagem seguinte" no corpo

**Campos extraiveis:**
```
name:           "Maroilson correia"
email:          "correiamaroilson@gmail.com"
country:        "Portugal"
message:        "Bom dia, Desejo ser contactado novamente Obrigado."
property_ref:   "_cb07-0099"
property_type:  "Apartamento" (do subject)
location:       "Moita" (do subject)
area:           "56m²" (do subject)
price:          "195.000 €"
```

**Regex patterns:**
```
name:           /Nome do contacto\s*\n\s*\n\s*(.+)/
email:          /Email\s*\n\s*\n\s*(\S+@\S+)/
message:        /Mensagem\s*\n\s*\n\s*(.+?)(?:\n\n|\r\n\r\n)/s
ref:            /Ref\.\s*(_?cb[\w-]+)/i
```

**Exemplo real:**
- Name: Maroilson correia
- Email: correiamaroilson@gmail.com
- Country: Portugal
- Message: "Bom dia, Desejo ser contactado novamente Obrigado."
- Property: Apartamento T2 na Baixa da Banheira, 56m², 195.000 €
- Ref: _cb07-0099

---

## PORTAL 4: PROPERSTAR

### 4a. Pedido de visita (Visit Request)
**From:** `noreply@properstar.com`
**Subject:** "Confirme o agendamento do pedido de visita de {nome} (#{code})"

**Campos extraiveis:**
```
name:           "Pedro fonseca da Encarnação"
email:          "pedro.fonseca.da.encarnacao-j1zptdneq0ac5qybz6ztrg@reply.properstar.com"
phone:          "+351912561944"
message:        "Olá, gostava de fazer uma visita a este imóvel. Estás disponível?"
preferred_date: "Assim que possível — Em qualquer momento"
property:       "Moradia isolada T4+1 | Cabra Figa, Rio de Mouro, Sintra"
address:        "Rua Inácio Cabra Figa"
postal_code:    "2635"
city:           "Rio de Mouro"
district:       "Sintra" / "Lisboa (Distrito)"
price:          "EUR 370 000"
ref:            "VQSD6B"
crm_id:         "c3ad5292-016e-4609-9afc-708f6b949a24"
rooms:          "6 Assoalhadas"
bedrooms:       "4 Cama."
bathrooms:      "2 Banho."
area:           "282.98 m²"
lead_code:      "GCHFZZ" (do subject)
dashboard_url:  "https://dashboard.properstar.com/messages/7174459"
```

**Regex patterns:**
```
name:           /Name:\s*(.+)/
email:          /Email:\s*(\S+@\S+)/
phone:          /Phone:\s*(\+?\d+)/
ref:            /Referência:\s*(\w+)/ ou /Número:\s*(\w+)/
crm_id:         /ID do seu CRM:\s*(\S+)/
price:          /EUR\s*([\d\s]+)/
message:        /Message:\s*\n\s*\n?([\s\S]+?)(?:\n\s*\n\s*Data pretendida|\n\s*\n\s*⚠)/
preferred_date: /Data pretendida:\s*(.+)/
lead_code:      /#(\w+)\)/  (do subject)
```

**NOTA IMPORTANTE:**
- Properstar fornece dados MUITO completos (nome, tel, email, imovel, preco, morada, CRM ID)
- Email do contacto e um relay (@reply.properstar.com) — o email real pode nao estar disponivel
- Inclui "pedido de visita" com data preferida
- Dashboard link para responder

**Exemplo real:**
- Name: Pedro fonseca da Encarnação
- Phone: +351912561944
- Property: Moradia isolada T4+1, Rio de Mouro, Sintra
- Price: EUR 370,000
- Ref: VQSD6B
- Preferred date: "Assim que possível"
- Lead code: GCHFZZ

---

## PORTAL 5: JAMESEDITION

### 5a. New Lead (Interested Buyer)
**From:** `contact@account.jamesedition.com`
**Subject:** "New Lead - Your Action Needed"

**Campos extraiveis:**
```
name:           "Avelino Marques"
email:          "avelino.mrqs@gmail.com"
phone:          (nao fornecido neste exemplo)
country:        "Portugal"
property:       "VILLA IN AN EXCLUSIVE CONDOMINIUM OVERLOOKING THE DOURO RIVER..."
ref:            "CB07-MOR_78"
message:        "Hello Coldwell, I found your listing on JamesEdition (Ref: CB07-MOR_78)..."
inbox_url:      "https://www.jamesedition.com/seller/inbox/1390770"
```

**Regex patterns:**
```
name:           /Lead name\s*\n\s*\n\s*(.+)/
email:          /Lead email\s*\n[\s\S]*?mailto:([^\s?]+@(?!jamesedition)[^\s?]+)/
phone:          /Lead phone number\s*\n\s*\n\s*(.+)/  (pode estar vazio)
country:        /Country\s*\n\s*\n\s*(.+)/
ref:            /Internal Reference\s*\n\s*\n\s*(\S+)/
message:        /Message\s*\n\s*\n([\s\S]+?)(?:\nTo see the full)/
inbox_url:      /inbox\/(\d+)/
```

**NOTA IMPORTANTE:**
- JamesEdition e um portal de LUXO (imoveis alto valor)
- Emails em INGLES
- Pode NAO ter telefone (apenas email)
- Referencia usa formato diferente: "CB07-MOR_78"
- Inclui URL para inbox do seller

**Exemplo real:**
- Name: Avelino Marques
- Email: avelino.mrqs@gmail.com
- Phone: (nao fornecido)
- Country: Portugal
- Property: Villa in exclusive condominium, Douro River
- Ref: CB07-MOR_78
- Message: pedido de floor plan (PDF)

---

## MATRIZ DE DADOS POR PORTAL

| Campo | Idealista Call | Idealista Msg | Imovirtual Call | Imovirtual Msg | Green-Acres Call | Green-Acres Msg | Properstar | JamesEdition |
|-------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Phone | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ❌/⚠ |
| Name | ❌ | ✅ | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Email | ❌ | ✅ | ❌ | ✅ | ❌ | ✅ | ⚠relay | ✅ |
| Message | ❌ | ✅ | ❌ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Property | ❌ | ✅ | ❌ | ✅ | ✅subj | ✅ | ✅ | ✅ |
| Price | ❌ | ✅ | ❌ | ✅ | ✅subj | ✅ | ✅ | ❌ |
| Ref (CB) | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅own | ✅ |
| Call Status | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Duration | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Ad URL | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ | ✅dash | ✅inbox |
| Country | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ | ✅ |
| Visit Date | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |

---

## DECISAO LOGICA (FLOWCHART)

```
EMAIL RECEBIDO
  │
  ├─ Identificar PORTAL (pelo "From" original)
  │   ├─ forward@egorealestate.com → IDEALISTA CALL
  │   ├─ reply@idealista.pt → IDEALISTA MSG
  │   ├─ profissional@imovirtual.com → IMOVIRTUAL CALL
  │   ├─ noreply@imovirtual.com → IMOVIRTUAL MSG
  │   ├─ no-reply-pt@email.green-acres.com → GREEN-ACRES (check body)
  │   │   ├─ "ligou-lhe" → CALL
  │   │   └─ "mensagem seguinte" → MSG
  │   ├─ noreply@properstar.com → PROPERSTAR
  │   └─ contact@account.jamesedition.com → JAMESEDITION
  │
  ├─ Extrair DADOS (regex por portal)
  │
  ├─ Decidir ACAO
  │   ├─ Idealista atendida → Log only (HubSpot update)
  │   ├─ Sem telefone (JamesEdition s/ phone) → Email only + HubSpot
  │   └─ Todos outros → SMS + HubSpot + Notificacao
  │
  └─ Executar
      ├─ SMS personalizado (se tem nome/property)
      ├─ HubSpot create/update (com todos os dados)
      └─ Email notificacao consultor
```

---

## FROM ADDRESSES (para routing do email forwarding)

Todos os emails sao reencaminhados por Miriam/geral@cbsouthbay.pt.
O email ORIGINAL esta no corpo como "De: {sender}".

**Emails originais a detetar:**
1. `forward@egorealestate.com` — Idealista calls
2. `naoresponder@idealista.pt` — (sender real das calls, via eGO)
3. `reply@idealista.pt` — Idealista messages
4. `profissional@imovirtual.com` — Imovirtual calls
5. `noreply@imovirtual.com` — Imovirtual messages
6. `no-reply-pt@email.green-acres.com` — Green-Acres (both)
7. `noreply@properstar.com` — Properstar
8. `contact@account.jamesedition.com` — JamesEdition

---

## NORMALIZACAO DE TELEFONE

Diferentes formatos encontrados:
- `351938015569` (sem +, Idealista) → `+351938015569`
- `+351913509231` (com +, Imovirtual) → `+351913509231`
- `00 972 54-533-3123` (com espacos/hifens, Green-Acres) → `+972545333123`
- `+351912561944` (com +, Properstar) → `+351912561944`
- `967 916 450` (com espacos, Idealista msg) → `+351967916450`

**Funcao de normalizacao necessaria:**
1. Remover espacos, hifens, parenteses
2. Se comeca com "00" → substituir por "+"
3. Se comeca com "351" (sem +) → adicionar "+"
4. Se tem 9 digitos (PT mobile) → adicionar "+351"
5. Garantir formato E.164: +{country}{number}
