# Moeda e crédito

Site para analisar as Estatísticas Monetárias e de Crédito do Banco Central: todas as contas das 30 tabelas da planilha mensal, cada uma com seu código.

**Site:** https://guivaraschinalves.github.io/ftm-moeda-credito/

## O que faz

- **Contas:** busca por nome, código, tabela ou medida.
- **Transformações:** nível, variação no mês, no trimestre, no ano e em 12 meses, acumulados, diferença, média móvel, % do PIB e índice base 100. Só aparecem as que valem para o tipo da conta.
- **Combinação:** até 20 séries, com dois eixos, linhas, barras ou áreas, empilhadas ou não.
- **Fórmulas:** entre séries do gráfico (`A/B*100`) ou pelo código (`S20542/S20539*100`, `S20714-acum12(S433)`).
- **Frequência:** mensal, trimestral ou anual.
- **Inflação:** valores em reais do último mês do IPCA.
- **Saída:** PNG, SVG, CSV e link que guarda o gráfico montado.
- **Tabelas:** as 30 tabelas em qualquer mês, com as variações e CSV completo.

## Códigos

O código é o do SGS (`20539`; em fórmula, `S20539`). Colunas da planilha sem código no SGS têm código próprio: `T`, número da tabela e letra da coluna (`T29G`). Os códigos próprios ficam congelados em `dados/codigos-proprios.json`: não mudam se o BC inserir colunas.

## Dados

- **Fonte:** SGS, com a planilha mensal como conferência e para completar os meses que o SGS não tem.
- **Divergência:** se SGS e planilha discordam em mais de 6 meses, a versão da planilha vira uma conta separada ("Versão da planilha"). Todas as divergências ficam em `dados/catalogo.json`.
- **Unidade:** valores em R$ milhões nos arquivos. Moedas anteriores ao Real convertidas para reais.
- **% do PIB:** PIB acumulado em 12 meses a valores correntes (SGS 4382), a partir de jul/1995. Antes disso a soma mistura meses de hiperinflação e a razão perde o sentido.
- **Variações:** estoque, ponto a ponto; fluxo, soma do período contra a soma anterior; taxa, diferença em pontos percentuais. É a regra da própria planilha.
- **Lacunas** continuam lacunas; nenhum acumulado atravessa mês sem dado.

## Atualização

`.github/workflows/atualizar.yml` roda duas vezes por dia e publica só quando há dado novo. À mão:

```
pip install openpyxl
python3 scripts/atualizar.py
node testes/testa.js
```

O script aborta se o formato da planilha mudar ou se SGS e planilha se afastarem demais. O teste refaz com `calc.js` as variações que o BC publica na planilha.

## Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Tela |
| `calc.js` | Transformações e fórmulas |
| `scripts/atualizar.py` | Coleta e conferência |
| `testes/testa.js` | Teste do cálculo contra a planilha |
| `dados/` | Catálogo, séries e códigos próprios |

Para ver no computador: `python3 -m http.server` na pasta e abrir `http://localhost:8000`.
