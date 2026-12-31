# Regras do projeto

- Site estático, sem build e sem biblioteca. Contas em `calc.js`, tela em `app.js`.
- Nunca editar `dados/*.json` à mão: rodar `scripts/atualizar.py`.
- Código de conta não muda. Conta nova sem código no SGS recebe `T{tabela}{coluna}` e fica congelada em `dados/codigos-proprios.json`. Dinheiro em espécie: códigos `CED`, `MOE` e `SAQ`, fixos em `scripts/especie.py`; `Q` no fim é quantidade.
- Mudou `calc.js`: rodar `node testes/testa.js`. Mudou js ou css: subir o `?v=` no `index.html`.
- Títulos descritivos, nunca interpretativos. Subtítulos concisos. Sem texto didático nem instrução de botão.
- Sem travessão em texto visível.
- Fonte em todo gráfico, com "e FtM" quando há cálculo nosso.
- Paleta na ordem: `#4F81BD`, `#C0504D`, `#9BBB59`, `#1F497D`, `#8EB4E3`, `#632523`, `#FFFF00`; cinza para o resto. A cor segue a série.
- Olhar no navegador, nos dois temas e no celular, antes de publicar.
