# Auditoria Chamada Lia V3.1 — 2026-03-08

**Conversation ID:** conv_1301kk7asm9qe6pty6yktan1780k
**Duração:** 241s (4 min) | **Mensagens:** 39 | **Custo:** 2432 credits

---

## Problemas Identificados (por ordem de gravidade)

### 🔴 CRÍTICO — "None" aparece 8 vezes na conversa
**[msgs 5,6,9,10,24,25,30,31,37,38]** — Cada vez que uma tool é chamada, aparece "None" como mensagem da Lia. O lead não ouve isto (é texto interno), MAS o modelo vê "None" no contexto e pode ficar confuso.

**Causa:** As tools devolvem resposta vazia ou None, e o modelo gera "None" como mensagem.
**Fix:** Reforçar no prompt: "When a tool returns None or empty, say NOTHING — proceed directly with your next message."

### 🔴 CRÍTICO — Email mal capturado
**[msg 36]** Bilal disse "bilal.machraa.com" (faltou @gmail) e a Lia aceitou sem validar.
**[msg 39]** "Receberá a confirmação no seu email bilal.machraa.com" — email claramente inválido, Lia não questionou.

**Fix:** Adicionar validação: "If the email doesn't contain @, ask the prospect to repeat. Say: 'Desculpe, não apanhei bem — pode soletrar o email com o arroba?'"

### 🔴 CRÍTICO — Terminou com "Alguma questão adicional?"
**[msg 39]** Lia terminou com "Alguma questão adicional?" — isto é linguagem de SUPORTE, não vendas. Contradiz directamente os guardrails.

**Fix:** Reforçar proibição. Alternativa de fecho: "Excelente, [nome]! Vai receber o convite por email. Obrigada e até breve!"

### 🟡 GRAVE — Repetiu a mesma pergunta
**[msg 12]** Depois de o Bilal pedir 1 minuto e voltar, Lia perguntou "Em que área trabalha o seu negócio?" OUTRA VEZ. Bilal respondeu irritado: "Já respondi."
**[msg 14]** Lia recuperou com "a chamada falhou" — boa recuperação, mas não devia ter repetido.

**Fix:** Adicionar: "Never repeat a question the prospect already answered. If you need to resume after a pause, summarize what you know: 'Estava a dizer-me que o seu negócio é na área da saúde, certo?'"

### 🟡 GRAVE — Lia não pediu o email proativamente
**[msg 33]** Lia disse "Receberá um email de confirmação" sem ter o email. O LEAD é que teve de dizer "Mas tu não tens o meu email!"

**Fix:** No workflow de agendamento, ANTES de confirmar: "Step 6b: After booking, ALWAYS ask for email: 'Para lhe enviar a confirmação — qual é o seu email?'"

### 🟡 GRAVE — Não pediu nome do lead
Em nenhum momento da chamada Lia perguntou o nome. Usado "lead_name" desconhecido no relatório.

**Fix:** Adicionar no workflow: "After the first discovery question, ask: 'E como se chama, por favor?'"

### 🟠 MÉDIO — Mensagem [18] demasiado longa
**[msg 18]** 3 frases longas numa só intervenção. O prompt diz "máximo 2 frases por vez" mas esta tem 3.

### 🟠 MÉDIO — pesquisar_empresa chamada sem parâmetros
**[msg 5]** A tool pesquisar_empresa foi chamada com `{}` — sem dados. Provavelmente porque o modelo não sabia que parâmetros enviar.

**Fix:** Melhorar descrição da tool ou não chamar sem dados.

### 🟢 POSITIVO — Coisas que funcionaram
- ✅ "De nada" NÃO apareceu (fix V3.1 funcionou!)
- ✅ Fluxo PERGUNTA→VALOR funcionou em [7] e [22]
- ✅ Objecção "Não estou interessado" tratada correctamente [20]
- ✅ Recuperação após pausa [14] foi boa
- ✅ Agendamento com verificar_disponibilidade funcionou
- ✅ Tom mais assertivo que V2
- ✅ Conseguiu converter "não interessado" em reunião marcada!

---

## Pedidos do Utilizador para V3.2

1. **Pedir email SEMPRE** antes de confirmar reunião
2. **Enviar SMS de validação pós-chamada** com link/confirmação
3. **Melhor fecho** — despedir-se como deve ser
4. **Validar email** — se não tiver @, pedir repetição
5. **Pedir nome** do lead durante a conversa

---

## Métricas de Qualidade

| Métrica | V2 (anterior) | V3.1 (actual) | Alvo V3.2 |
|---|---|---|---|
| "De nada" | ✗ Apareceu | ✅ Eliminado | ✅ |
| Fluxo PERGUNTA→VALOR | ✗ Interrogatório | ✅ Funciona | ✅ |
| Pede email | ✗ Não | ✗ Não (lead pediu) | ✅ Proactivo |
| Pede nome | ✗ Não | ✗ Não | ✅ |
| "None" visível | ✗ Apareceu | ✗ 8 vezes | ✅ Eliminado |
| Fecho profissional | ✗ "De nada" | ✗ "Questão adicional?" | ✅ Assertivo |
| Valida email | N/A | ✗ Aceitou .com | ✅ Pede @ |
| Converte objecção | ✗ Desistiu cedo | ✅ Converteu! | ✅ |
