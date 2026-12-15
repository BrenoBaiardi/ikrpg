# Relatório de erros do sistema ikrpg

Data: 14/12/2026. Base: versão 0.1.5 (`89ca239`), Foundry VTT 14.365.

Cada item indica a evidência que o sustenta:

- **Jogo:** observado no Foundry 14.365.
- **Teste:** reproduzido na suíte com o mock do Foundry; não observado no jogo.
- **Leitura:** visto no código; não reproduzido.

## 1. Erros confirmados no jogo

| # | Erro | Local | Efeito | Correção sugerida |
|---|---|---|---|---|
| 1 | `IKRPGSpellSheet is not defined` no `init` | `src/ikrpg.js:60` | A ficha de feitiço não é registrada; feitiços usam a ficha comum de item | Remover o registro |
| 2 | `Cannot set properties of undefined (setting 'gridDistance')` no `ready` | `src/ikrpg.js:93` | Distância do grid e fórmula de movimento (linha 94) nunca são aplicadas | Remover o bloco e declarar o grid no `system.json` |
| 3 | Ícone de exaustão não aparece | `src/logic.js:260` | O status não fica visível | Usar `actor.toggleStatusEffect` e registrar o status com `name` e `img` |

Os itens 1 e 2 também são reproduzidos pelos testes.

Correção adiada por decisão do autor: item 3.

## 2. Erros reproduzidos nos testes

| # | Erro | Local | Efeito |
|---|---|---|---|
| 4 | O efeito de exaustão é enviado sem `name`, obrigatório na v14 | `src/logic.js:265` | O efeito provavelmente não é criado; é a causa provável do item 3 |
| 5 | A verificação de duplicidade usa `e.data.flags` | `src/logic.js:262` | `TypeError` quando o ator já tem qualquer efeito |
| 6 | A rolagem de fadiga lê o valor anterior ao custo | `src/logic.js:129` | Não rola no feitiço que ultrapassa o ARC, só no seguinte, e compara com o valor antigo |
| 7 | A rolagem de fadiga usa `roll.data._actor` | `src/logic.js:168` | A mensagem sai sem o ator como autor |
| 8 | Só `character` calcula atributos derivados | `src/ikrpg.js:405` | `npc` e `steamjack` não recebem nenhum cálculo |

## 3. Problemas vistos na leitura do código

| # | Problema | Local |
|---|---|---|
| 9 | `token.toggleEffect` não foi encontrado no código de token da v14 | `src/logic.js:275` |
| 10 | `updateCombat` roda em todos os clientes, o que pode duplicar recuperação de fadiga, foco e mensagens com mais de um usuário conectado | `src/ikrpg.js:338` |
| 11 | O turno anterior fica numa variável global, que se perde ao recarregar e é compartilhada entre combates | `src/ikrpg.js:337` |
| 12 | O HUD mapeia os tipos `weapon`, `consumable` e `feat`, que o sistema não usa | `src/ikrpg.js:135` e `src/ikrpg.js:166` |
| 13 | Nomes e descrições de itens entram no HTML sem escape | `src/logic.js:439`, `src/ikrpg.js:618` |
| 14 | Falta a chave `IKRPG.Table.Header.AOE` em `en` e `pt-BR`; faltam também `ARM` e `Mod` em `pt-BR` | `lang/` |
| 15 | Há textos fixos em português e inglês no código | `src/` |
| 16 | Parte do CSS é global (`h2`, `h3`, `.card`), apesar de o README dizer que é restrito às fichas | `styles/ikrpg.css` |
| 17 | `CONFIG.Actor.typeLabels` é sobrescrito | `src/ikrpg.js:34` |
| 18 | `calculateDerivedAttributes` altera o objeto recebido | `src/logic.js:12` |

## 4. Avisos de depreciação (não são erros hoje)

O console mostra estes avisos como `Error:`. O suporte antigo está previsto para sair na v15.

- Globais `Actors`, `Items`, `ActorSheet` e `ItemSheet`.
- Hook `renderChatMessage`, substituído por `renderChatMessageHTML`.

O `template.json` também entra em depreciação na v14.

## 5. O que não foi verificado

- Fichas, HUD e setas de token não têm teste automatizado.
- O comportamento na v12 não foi testado nesta rodada.
- Aplicar dano como jogador sem permissão sobre o alvo (provável falha).
- Regras do IKRPG: `3d6kh2` no boost e HP = PHY + INT + AGL.
- Integração com o Drag Ruler.

## 6. Ordem sugerida

1. Itens 1 e 2: pequenos e confirmados no jogo.
2. Itens 3, 4, 5 e 9: exaustão, numa única correção.
3. Itens 6 e 7: fadiga.
4. Itens 10 e 11: turnos de combate.
5. Depois, a reorganização dos arquivos.

Ao corrigir um erro, atualize o teste marcado como `BUG atual` que o descreve.
