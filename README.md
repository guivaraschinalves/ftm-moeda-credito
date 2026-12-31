# Moeda e crédito

Site para analisar as Estatísticas Monetárias e de Crédito do Banco Central: todas as contas das 30 tabelas da planilha mensal, cada uma com seu código. Inclui o dinheiro em espécie: cédulas e moedas em circulação e saques.

**Site:** https://guivaraschinalves.github.io/ftm-moeda-credito/

## O que faz

- **Contas:** busca por nome, código, tabela ou medida.
- **Transformações:** nível, variação no mês, no trimestre, no ano e em 12 meses, acumulados, diferença, média móvel, % do PIB e índice base 100. Só aparecem as que valem para o tipo da conta.
- **Combinação:** até 20 séries, com dois eixos, linhas, barras ou áreas, empilhadas ou não.
- **Fórmulas:** entre séries do gráfico (`A/B*100`) ou pelo código (`S20542/S20539*100`, `S20714-acum12(S433)`).
- **Frequência:** mensal, trimestral ou anual. Com conta trimestral no gráfico, as mensais passam a trimestrais.
- **Inflação:** valores em reais do último mês do IPCA.
- **Saída:** PNG, SVG, CSV e link que guarda o gráfico montado.
- **Tabelas:** as 30 da planilha e as 4 de dinheiro em espécie, em qualquer mês, com as variações e CSV completo.

## Códigos

O código é o do SGS (`20539`; em fórmula, `S20539`). Colunas da planilha sem código no SGS têm código próprio: `T`, número da tabela e letra da coluna (`T29G`). Os códigos próprios ficam congelados em `dados/codigos-proprios.json`: não mudam se o BC inserir colunas.

O dinheiro em espécie também tem código próprio. Com `Q` no fim, é a quantidade em milhões (`CED100Q`); sem `Q`, o valor.

| Código | Conta | Tabela |
| --- | --- | --- |
| `CED200` a `CED1` | Cédula, pelo valor em reais | 31 e 32 |
| `MOE100` a `MOE1` | Moeda, pelo valor em centavos (`MOE100` é a de R$ 1) | 31 e 32 |
| `CED`, `MOE` | Soma das cédulas e soma das moedas | 31 e 32 |
| `SAQ` | Saques em dinheiro, exceto Saque Pix | 33 e 34 |
| `SAQATM`, `SAQAGE`, `SAQCOR`, `SAQCOOP` | Saques por canal: caixa eletrônico, agência, correspondente, posto de cooperativa | 33 e 34 |
| `SAQPIX` | Saque Pix | 33 e 34 |

## Dados

- **Fonte:** SGS, com a planilha mensal como conferência e para completar os meses que o SGS não tem.
- **Cédulas e moedas:** [Meio Circulante](https://dadosabertos.bcb.gov.br/dataset/dinheiro-em-circulao), diário desde out/1994. Fica o último dia útil de cada mês encerrado. A soma é conferida com o SGS 1786; só mai/1995 difere (R$ 147 milhões, 1,9%).
- **Saques:** Estatísticas de Meios de Pagamentos, trimestral desde 2005. Como publicado: a fonte tem saltos de nível, como em 2011 e 2012.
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

O script aborta se o formato da planilha mudar ou se SGS e planilha se afastarem demais. O teste refaz com `calc.js` as variações que o BC publica na planilha. Se só a coleta de dinheiro em espécie falhar, ficam os últimos dados bons e a rodada mostra um aviso.

## Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Tela |
| `calc.js` | Transformações e fórmulas |
| `scripts/atualizar.py` | Coleta e conferência |
| `scripts/especie.py` | Coleta das cédulas, moedas e saques |
| `testes/testa.js` | Teste do cálculo contra a planilha |
| `dados/` | Catálogo, séries e códigos próprios |

Para ver no computador: `python3 -m http.server` na pasta e abrir `http://localhost:8000`.
