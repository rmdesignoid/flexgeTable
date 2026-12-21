# Kit de Cenários Padrões (Sem Pontes) + Pack de Props do Professor

Todos os assets abaixo compartilham a **mesma linha artística 3D *Toy Diorama*** (argila fosca, madeira pintada, luz quente e câmera isométrica 3/4), com **estradas planas contínuas** (sem pontes ou degraus no caminho) e **áreas gramadas abertas** pensadas para o professor personalizar o mapa com elementos extras.

---

## 1. Cenário Padrão A — Vila Costeira & Farol *(Travel & Conversation)*

![Vila Costeira Sem Ponte](C:/Users/admin/.gemini/antigravity/brain/3a4a0022-794d-411d-8a06-61c8d38d57ba/sunny_coastal_village_diorama_1797779239510.jpg)

---

## 2. Cenário Padrão B — Rua de Londres & Parque *(Everyday English & City)*

![Rua de Londres e Parque](C:/Users/admin/.gemini/antigravity/brain/3a4a0022-794d-411d-8a06-61c8d38d57ba/cozy_london_street_park_diorama_1797779247770.jpg)

---

## 3. Cenário Padrão C — Acampamento no Bosque *(Storytelling & Adventure)*

![Acampamento no Bosque](C:/Users/admin/.gemini/antigravity/brain/3a4a0022-794d-411d-8a06-61c8d38d57ba/sunny_woodland_camp_diorama_1797779239530.jpg)

---

## 4. Pack de 9 Elementos/Props para o Professor *(Mesma Linha Artística)*

![Pack de 9 Props 3D Diorama](C:/Users/admin/.gemini/antigravity/brain/3a4a0022-794d-411d-8a06-61c8d38d57ba/diorama_prop_pack_3x3_1797779241185.jpg)

**Itens incluídos (grid 3×3 pronto para recorte em PNG transparente):**
1. Cabine Telefônica Britânica (`uk-booth.png`)
2. Placa de Direção de Madeira (`signpost.png`)
3. Carrinho de Café (`coffee-cart.png`)
4. Baú do Tesouro (`treasure-chest.png`)
5. Mala Vintage de Viagem (`suitcase.png`)
6. Fogueira de Pedra (`campfire.png`)
7. Troféu Dourado (`trophy.png`)
8. Barraca / Tenda de Feira (`market-stall.png`)
9. Conjunto de Árvores & Flores (`tree-cluster.png`)

---

## 5. Markdown para enviar à IA (Seletor de Cenários + Editor de Props)

````markdown
# Feature: Seletor de Cenários Padrões + Editor de Elementos (Props) do Professor

## 1. Objetivo
Permitir que o professor escolha entre **3 cenários padrões limpos (sem pontes)** no mesmo estilo 3D *toy diorama* e **adicione, mova, redimensione e remova elementos decorativos (props)** diretamente no cenário no **Modo Editar**, mantendo 100% de consistência visual.

---

## 2. Catálogo de Cenários Padrões (`src/config/boardMaps.ts`)
Cadastre os 3 mapas limpos (estrada horizontal plana sem pontes), cada um com sua imagem base, seus marcos de minimapa e as coordenadas `(x%, y%)` das casas acompanhando a estrada:
1. **`coastal-village`** (`/public/maps/coastal-village.jpg`) — Marcos: `Porto → Vila → Praia → Farol`
2. **`london-street`** (`/public/maps/london-street.jpg`) — Marcos: `Café → Livraria → Coreto → Relógio`
3. **`woodland-camp`** (`/public/maps/woodland-camp.jpg`) — Marcos: `Trilha → Barraca → Lagoa → Cabana`

- No **Modo Editar**, adicione um botão compacto **"Cenário"** na barra superior/dock que abre um popover com miniaturas dos 3 cenários para troca instantânea (preservando os desafios das casas).

---

## 3. Editor de Elementos/Props do Professor (`PlacedProp[]`)
No **Modo Editar**, adicione uma gaveta flutuante discreta **"Elementos"** (no dock inferior) contendo a biblioteca de props recortados em PNG transparente (`/public/props/*.png`):
- `uk-booth`, `signpost`, `coffee-cart`, `treasure-chest`, `suitcase`, `campfire`, `trophy`, `market-stall`, `tree-cluster`.

### Interação no Modo Editar
- **Adicionar:** Clicar (ou arrastar) um prop da gaveta adiciona o objeto no centro visível do mapa (com leve animação de *pop/bounce*).
- **Mover:** Arrastar livremente pelo mapa usando coordenadas percentuais `(x%, y%)` para manter responsividade em qualquer tela.
- **Controles ao selecionar um prop:** Mini barra flutuante acima do prop selecionado com:
  - Escala (`P / M / G` ou slider compacto `0.7x – 1.4x`)
  - Espelhar horizontalmente (`Flip`)
  - Opcional: **Rótulo/Nota rápida** (ex.: o professor pode colocar uma placa ou café com uma palavra-chave de inglês em destaque no hover)
  - Excluir (`🗑️`)
- **Profundidade (Y-Sorting):** Todos os props colocados e os peões compartilham `zIndex = Math.round(yPercent * 10)` com `transform-origin: bottom center` e sombra suave no chão (`drop-shadow`).
- **Modo Aula:** No modo aula, os props ficam **travados** (`pointer-events: none`, salvo se tiverem uma nota/vocabulário clicável), para o aluno nunca arrastar o cenário por acidente.

---

## 4. Persistência
Salve `selectedMapId` e `placedProps: Array<{ id, propType, x, y, scale, flipX, label? }>` no estado da aula (e sincronize em tempo real no Modo Aula para que os alunos vejam o cenário exatamente como o professor montou).
````
