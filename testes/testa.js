// Confere as contas do site com as da planilha do BC. Uso: node testes/testa.js
const C = require("../calc.js"), fs = require("fs"), path = require("path");
const le = (a) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", a), "utf8"));
const cat = le("dados/catalogo.json"), dados = le("dados/series.json").series, plan = le("testes/planilha.json");
const serie = (c) => { const p = cat.contas[c].p || 12; return { i: Math.floor(C.idx(dados[c].i) / (12 / p)), p, v: dados[c].v, tipo: cat.contas[c].tipo, unid: cat.contas[c].unid }; };
let n = 0, artefatos = 0; const erros = [];
const confere = (nome, a, b, tol) => {
  n++;
  if ((a === null) !== (b === null) || (a !== null && Math.abs(a - b) > tol)) erros.push(`${nome}: site ${a}, planilha ${b}`);
};
// 1. bloco "Variação %": no mês, no trimestre, no ano, em 12 meses
for (const t of plan.filter((x) => x.var)) {
  const s = { i: C.idx(t.i), p: 12, v: t.v, tipo: t.tipo, unid: cat.contas[t.conta].unid }, k = C.fimDe(s);
  ["v1", "v3", "vano", "v12"].forEach((q, j) => {
    const tr = C.ajusta(q, t.tipo, 12, s.unid), x = C.em(C.transforma(s, tr), k);
    if (x === null && t.var[j] === 7) { artefatos++; return; }   // divisão por zero: a planilha traz 7, o código de erro do Excel
    confere(`Tab ${t.tab} ${t.col} ${tr}`, x, t.var[j], 1e-6 * Math.max(1, Math.abs(t.var[j] || 0)));
  });
}
const n1 = n;
// 2. colunas de variação da Tab 28, todos os meses
for (const t of plan.filter((x) => x.esperado)) {
  const s = serie(t.conta), r = C.transforma(s, t.serie12 ? "v12" : "v1");
  for (const [m, v] of Object.entries(t.esperado)) confere(`Tab 28 ${t.col} ${m}`, C.em(r, C.idx(m)), v, Number.isInteger(+(v * 10).toFixed(6)) ? 0.0501 : 0.006);
}
const n2 = n;
// 3. % do PIB calculado aqui x publicado pelo BC
const ctx = { pib: serie("4382") };
for (const [a, b] of [["20539", "20622"], ["20542", "20625"], ["20593", "20628"]]) {
  const r = C.transforma(serie(a), "pib", ctx), o = serie(b);
  for (let k = C.idx("2011-03"); k <= C.fimDe(o); k++) confere(`% do PIB ${a} ${C.mes(k)}`, C.em(r, k), C.em(o, k), 0.35);
}
// 4. fórmulas, frequência e IPCA
const busca = (x) => serie(x.replace(/^S(?=\d)/, ""));
const f = C.formula("S20542+S20593-S20539", busca);
f.v.forEach((x, j) => confere(`livre + direcionado - total ${C.mes(f.i + j)}`, x, 0, 2));
const part = C.formula("S20542/S20539*100", busca);
confere("unidade da razão x 100", part.unid === "%" ? 1 : 0, 1, 0);
const v = C.formula("var12(S20542)-var12(S20593)", busca), a = C.transforma(serie("20542"), "v12"), b = C.transforma(serie("20593"), "v12"), u = C.fimDe(a);
confere("diferença das variações", C.em(v, u), C.em(a, u) - C.em(b, u), 1e-9);
const tri = C.agrega(serie("20631"), 4), q = Math.floor(C.idx("2026-09") / 3);
confere("concessões no 3º tri", C.em(tri, q), [7, 8, 9].reduce((t, m) => t + C.em(serie("20631"), C.idx(`2026-0${m}`)), 0), 1e-6);
confere("trimestre incompleto fica vazio", C.em(C.agrega(serie("20631"), 4), Math.floor(C.idx("2026-11") / 3)), C.fimDe(serie("20631")) % 3 === 2 ? NaN : null, 0);
const ind = C.indiceIpca(serie("433")), i12 = C.transforma(serie("433"), "c12"), uu = C.fimDe(ind);
confere("IPCA em 12 meses", C.em(i12, uu), (C.em(ind, uu) / C.em(ind, uu - 12) - 1) * 100, 1e-9);
for (const e of ["A/", "S99999", "var12(3)", "(S20542", "S20542+S20714"]) {
  let ok = false;
  try { C.formula(e, (x) => (dados[x.slice(1)] ? busca(x) : null)); } catch (x) { ok = x instanceof C.ErroFormula; }
  confere(`erro em ${e}`, ok ? 1 : 0, 1, 0);
}
// 5. dinheiro em espécie: partes x total, trimestre e preços
const tot = serie("1786"), pecas = C.formula("CED+MOE", busca);
pecas.v.forEach((x, j) => { const m = C.mes(pecas.i + j); if (m !== "1995-05") confere(`cédulas + moedas ${m}`, x, C.em(tot, pecas.i + j), .001 * x); });
const saq = serie("SAQ"), canais = C.formula("SAQATM+SAQAGE+SAQCOR+SAQCOOP", busca), us = C.fimDe(saq);
confere("saques: trimestral", saq.p, 4, 0);
confere("saques: soma dos canais", C.em(canais, us), C.em(saq, us), .001 * C.em(saq, us));
confere("saques em 12 meses", C.em(C.transforma(saq, "s12"), us), [0, 1, 2, 3].reduce((t, j) => t + C.em(saq, us - j), 0), 1e-6);
confere("saques: ano incompleto fica vazio", C.em(C.agrega(serie("SAQ"), 1), 2026), us % 4 === 3 || us >= 2027 * 4 ? NaN : null, 0);
const rs = C.real(saq, ind), k0 = 2025 * 4, med = [0, 1, 2].reduce((t, j) => t + C.em(ind, k0 * 3 + j), 0) / 3;
confere("saques a preços atuais", C.em(rs, k0), C.em(saq, k0) * ind.v[ind.v.length - 1] / med, 1e-6);
console.log(`${n} conferências: ${n1} do bloco de variação, ${n2 - n1} da Tab 28, ${n - n2} de % do PIB, fórmulas, frequência e dinheiro em espécie; ${artefatos} divisões por zero da planilha puladas; ${erros.length} erros`);
if (erros.length) { console.log(erros.slice(0, 40).join("\n")); process.exit(1); }
