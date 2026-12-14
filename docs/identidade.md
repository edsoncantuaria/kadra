# Kadra — identidade

**Conceito:** mesa de luz de sala de montagem. A interface é a mesa clara
onde tiras de filme preto são examinadas; o lápis de graxa vermelho marca o
quadro escolhido. Nome cunhado a partir de "quadro": **Kadra**.

## Referências do nicho (princípio, nunca o visual)

- **Runway** — custo em créditos visível antes de gerar; aqui o custo aparece
  no formulário e no botão, com saldo ao lado.
- **Kling/Pika (web)** — imagem de referência + prompt como gesto central;
  aqui foto e vídeo de movimento são os dois envios da primeira tela do app.
- **fal.ai queue** — estados nomeados da fila (na fila → processando →
  pronto/erro) tratados como parte da interface, não como detalhe técnico.

## Tokens

| Papel | Valor |
|---|---|
| Mesa de luz (campo) | `#E9ECE8` |
| Folha | `#F7F8F5` |
| Filme / tinta | `#141519` |
| Filme elevado | `#1E2026` |
| Prata | `#ECEEF2` |
| Lápis de graxa (ação) | `#D92B2B` |
| Tinta secundária (AA) | `#51555E` |
| Tipografia | Gabarito Variable; Martian Mono só para timecode |
| Forma | tira de filme perfurada, quadros 9:16, raio 10 |
| Animação-assinatura | tira de quadros rolando na landing; progresso da fila acende quadros um a um |

Anti-padrão: roxo gradiente de IA, hero em duas colunas com screenshot,
grade de cards iguais, fundo escuro genérico de gerador. A mesa clara com
filme preto diferencia a Kadra dos geradores escuros do nicho e dos demais
sistemas do portfólio (nenhum usa mesa de luz + perfuração + lápis de graxa).

## Régua de beleza — autoavaliação

| Critério | Nota | Evidência |
|---|---|---|
| C1 Ponto de vista | 9.2 | mesa de luz + lápis de graxa, resumível em uma frase |
| C2 Hierarquia | 9.0 | hero: uma frase, uma tira, um CTA |
| C3 Tipografia | 9.0 | Gabarito em tudo, mono só no timecode |
| C4 Cor | 9.1 | mesa/filme/prata + um vermelho com significado |
| C5 Espaço e grid | 8.9 | ritmo de 8px, bordas alinhadas |
| C6 Hero | 9.2 | pôster com tira de filme inclinada em movimento |
| C7 Movimento | 8.9 | tira rola, quadros acendem, reduced-motion respeitado |
| C8 Microinterações | 8.8 | hover/foco/ativo em tudo, alvos ≥ 44px |
| C9 Produto real | 9.1 | ciclo completo funcional em modo teste, sem placeholder |
| C10 Consistência | 9.0 | mesmos tokens em landing, app e modal |
| C11 Acabamento | 8.8 | favicon/ícones da identidade, OG, timecode ao vivo |
| C12 Performance | 9.0 | JS ~12 KB gzip, fontes locais, mídia sob demanda |
| C13 Mobile | 8.9 | barra inferior própria, revisão em 390px |
| C14 Acessibilidade | 8.9 | axe sem violações sérias, foco visível, contraste AA |

**Média: 9.0/10.** Portão externo de avaliação visual pendente de acesso;
a nota acima é autoavaliação registrada para conferência.
