/* Tela do site. As contas ficam em calc.js; os dados, em dados/*.json. */
(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...f) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
  }
  e.append(...f.filter((x) => x !== null && x !== undefined));
  return e;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sem = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const MESES = "jan fev mar abr mai jun jul ago set out nov dez".split(" ");
const IPCA = "433", PIB = "4382";
const MAX = 20;
const EMC = "Estatísticas Monetárias e de Crédito";

/* Paleta da casa. A ordem muda com o tema: os tons escuros somem no fundo preto e o amarelo, no branco. */
const CORES = {
  dark: ["#4F81BD", "#C0504D", "#9BBB59", "#8EB4E3", "#FFFF00", "#1F497D", "#632523"],
  light: ["#4F81BD", "#C0504D", "#9BBB59", "#1F497D", "#8EB4E3", "#632523", "#FFFF00"],
};
const CINZA = "#8a8a86";
const tema = () => document.documentElement.getAttribute("data-theme");

let cat, brutas, ctxIpca, ctxPib, LOGO = "";
const guarda = {};
const contaDe = (c) => cat.contas[c];
const pDe = (c) => contaDe(c).p || 12;        // períodos por ano da conta
function serieDe(c) {
  if (!brutas[c]) return null;
  const p = pDe(c);
  return guarda[c] ||= { i: Math.floor(Calc.idx(brutas[c].i) / (12 / p)), p, v: brutas[c].v, tipo: contaDe(c).tipo, unid: contaDe(c).unid };
}

// ---------- rótulos ----------
const PER = { 12: ["mês", "mensal"], 4: ["trimestre", "trimestral"], 1: ["ano", "anual"] };
function rotulo(t, tipo, p) {
  const n = p === 1 ? "" : " em 12 meses", f = tipo === "fluxo" || tipo === "liquido", u = PER[p][0];
  return {
    nivel: "Nível",
    v1: `Var. % no ${u}`,
    v3: "Var. % no trimestre",
    vano: "Var. % no ano",
    v12: f ? "Var. % do acumulado em 12 meses" : "Var. % em 12 meses",
    a12: `Var. % ante o mesmo ${u} do ano anterior`,
    a3: "Var. % em 3 meses, anualizada",
    c3: "Acumulado em 3 meses", cano: "Acumulado no ano", c12: "Acumulado em 12 meses",
    s3: "Soma em 3 meses", sano: "Soma no ano", s12: "Soma em 12 meses",
    d1: `Diferença no ${u}`, d3: "Diferença no trimestre", dano: "Diferença no ano", d12: "Diferença em 12 meses",
    m3: "Média móvel de 3 meses", m12: "Média móvel de 12 meses",
    pib: f ? "% do PIB, em 12 meses" : "% do PIB", idx: "Índice (base 100)",
  }[t];
}
const nomePer = (k, p) => p === 12 ? `${MESES[((k % 12) + 12) % 12]}/${Math.floor(k / 12)}` : p === 4 ? `${(k % 4) + 1}º tri/${Math.floor(k / 4)}` : String(k);
const fimMes = (k, p) => k * (12 / p) + 12 / p - 1;            // último mês do período
const casas = (m) => (m >= 1000 ? 0 : m >= 100 ? 1 : m >= 10 ? 1 : m >= 1 ? 2 : m >= .01 ? 3 : 6);
const fmt = (x, c) => x === null || x === undefined ? "" : (Object.is(+x.toFixed(c), -0) ? 0 : x).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const PCT = ["%", "% a.a.", "p.p.", "% do PIB"];
const familia = (u) => (PCT.includes(u) ? "pct" : u);
const vaiDe = (i, m) => nomePer(Math.floor(Calc.idx(i[m]) / (12 / (i.p || 12))), i.p || 12);   // "ini" ou "fim" da conta
const lerMes = (s) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(s || "") ? Calc.idx(s) : null);

// ---------- estado ----------
const novo = () => ({ linhas: [], freq: 12, agrega: "auto", periodo: "10", de: "", ate: "", real: false, empilha: false, log: false, base: "", titulo: "" });
let est = novo(), aba = "grafico", tab = { n: 1, mes: "" };
const linha = (o) => ({ cod: "", f: null, nome: "", t: "nivel", eixo: "", marca: "linha", cor: "", oculta: false, ...o });
function poe(o) {
  const usadas = est.linhas.map((l) => l.letra);
  const letra = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find((c) => !usadas.includes(c));
  if (!letra || est.linhas.length >= MAX) return avisa(`Limite de ${MAX} séries por gráfico`);
  const ks = est.linhas.map((l) => l.k);
  let k = 0;
  while (ks.includes(k)) k++;
  est.linhas.push({ ...linha(o), letra, k });       // k: posição na paleta, presa à série
}
const cor = (l) => l.cor || CORES[tema()][l.k] || CINZA;

const PRONTOS = [
  ["Crédito total, livre e direcionado", { s: [["20539", "v12"], ["20542", "v12"], ["20593", "v12"]] }],
  ["Crédito a empresas e famílias, % do PIB", { s: [["20540", "pib"], ["20541", "pib"]], per: "max" }],
  ["Crédito ampliado por setor, % do PIB", { s: [["28846", "pib"], ["28858", "pib"], ["28196", "pib"]], per: "max" }],
  ["Concessões a empresas e famílias, dessazonalizadas", { s: [["24440", "nivel"], ["24441", "nivel"]], real: true }],
  ["Participação dos recursos livres no crédito", { s: [["20542", "nivel", { oculta: true }], ["20539", "nivel", { oculta: true }], ["=A/B*100", "nivel", { nome: "Recursos livres no saldo total", cor: "#4F81BD" }]], titulo: "Participação dos recursos livres no saldo de crédito", per: "max" }],
  ["Taxas de juros dos recursos livres", { s: [["20718", "nivel"], ["20740", "nivel"]], per: "max" }],
  ["Taxa de juros do crédito descontado o IPCA", { s: [["=S20714-acum12(S433)", "nivel", { nome: "Taxa média menos IPCA em 12 meses" }], ["20714", "nivel"]], per: "max", titulo: "Taxa média de juros do crédito e taxa descontado o IPCA em 12 meses" }],
  ["Inadimplência de empresas e famílias", { s: [["21083", "nivel"], ["21084", "nivel"]], per: "max" }],
  ["Endividamento e comprometimento de renda das famílias", { s: [["29037", "nivel"], ["29034", "nivel"]], per: "max" }],
  ["Agregados monetários", { s: [["27791", "v12"], ["27810", "v12"], ["27813", "v12"], ["27815", "v12"]], titulo: "Agregados monetários" }],
  ["Base monetária descontada a inflação", { s: [["1788", "nivel"]], real: true, per: "max", de: "1995-01" }],
  ["Dinheiro em circulação por cédula e moeda", { s: [...["CED200", "CED100", "CED50", "CED20", "CED10"].map((c) => [c, "nivel", { marca: "area" }]), ["=CED5+CED2+CED1", "nivel", { marca: "area", nome: "Cédulas de R$ 5, R$ 2 e R$ 1" }], ["MOE", "nivel", { marca: "area" }]], empilha: true, de: "2002-01", titulo: "Dinheiro em circulação por cédula e moeda" }],
  ["Saques em dinheiro, valor e quantidade", { s: [["SAQ", "s12"], ["SAQQ", "s12"]], per: "max", titulo: "Saques em dinheiro, valor e quantidade" }],
  ["Fatores condicionantes da base monetária", { s: [["1810", "s12", { marca: "barra" }], ["1809", "s12", { marca: "barra" }], ["1811", "s12", { marca: "barra" }], ["1815", "s12", { marca: "barra" }], ["T29G", "s12", { marca: "barra" }], ["12487", "s12", { marca: "barra" }], ["1818", "s12", { marca: "barra" }], ["T29K", "s12", { cor: "tinta" }]], empilha: true }],
];
function abrePronto(j) {
  const m = PRONTOS[j][1];
  est = { ...novo(), real: !!m.real, empilha: !!m.empilha, titulo: m.titulo || "", periodo: m.per || "10", de: m.de || "" };
  if (m.de) est.periodo = "";
  for (const [c, t, x] of m.s) poe({ ...(c[0] === "=" ? { f: c.slice(1) } : { cod: c }), t, ...x });
}

// ---------- link ----------
const enc = encodeURIComponent;
function paraLink() {
  if (aba === "tabelas") return `#tabela=${tab.n}` + (tab.mes ? `&mes=${tab.mes}` : "");
  const s = est.linhas.map((l) => [l.letra, l.f !== null ? "=" + l.f : l.cod, l.t, l.eixo, l.marca, l.cor.replace("#", ""), l.oculta ? 1 : "", l.nome, l.k].map(enc).join("~")).join("|");
  const p = [`s=${s}`];
  if (est.freq !== 12) p.push(`f=${est.freq}`);
  if (est.agrega !== "auto") p.push(`ag=${est.agrega}`);
  if (est.periodo) p.push(`p=${est.periodo}`); else { if (est.de) p.push(`de=${est.de}`); if (est.ate) p.push(`ate=${est.ate}`); }
  for (const [k, v] of [["real", est.real], ["emp", est.empilha], ["log", est.log]]) if (v) p.push(k + "=1");
  if (est.base) p.push(`b=${est.base}`);
  if (est.titulo) p.push(`t=${enc(est.titulo)}`);
  return "#" + p.join("&");
}
function doLink() {
  const q = Object.fromEntries(location.hash.slice(1).split("&").filter(Boolean).map((x) => { const j = x.indexOf("="); return j < 0 ? [x, ""] : [x.slice(0, j), x.slice(j + 1)]; }));
  const dec = (x) => { try { return decodeURIComponent(x || ""); } catch { return ""; } };
  if (q.tabela) {
    aba = "tabelas";
    tab = { n: cat.tabelas.some((t) => t.n === +q.tabela) ? +q.tabela : 1, mes: lerMes(q.mes) !== null ? q.mes : "" };
    return false;
  }
  if (q.s === undefined) return false;
  aba = "grafico";
  est = { ...novo(), freq: [12, 4, 1].includes(+q.f) ? +q.f : 12, agrega: ["fim", "media", "soma"].includes(q.ag) ? q.ag : "auto",
    periodo: ["1", "3", "5", "10", "15", "max"].includes(q.p) ? q.p : "", de: lerMes(q.de) !== null ? q.de : "", ate: lerMes(q.ate) !== null ? q.ate : "",
    real: q.real === "1", empilha: q.emp === "1", log: q.log === "1", base: lerMes(q.b) !== null ? q.b : "", titulo: dec(q.t) };
  if (!est.periodo && !est.de && !est.ate) est.periodo = "max";
  for (const x of q.s.split(/\||%7C/i).filter(Boolean).slice(0, MAX)) {
    const [letra, c, t, eixo, marca, co, oculta, nome, k] = x.split("~").map(dec);
    if (!/^[A-Z]$/.test(letra) || est.linhas.some((l) => l.letra === letra) || (c[0] !== "=" && !cat.contas[c])) continue;
    est.linhas.push({ ...linha({ t: Calc.TRANSF[t] ? t : "nivel", eixo: ["E", "D"].includes(eixo) ? eixo : "", marca: ["barra", "area"].includes(marca) ? marca : "linha",
      cor: /^[0-9a-f]{6}$/i.test(co) ? "#" + co : co === "tinta" ? "tinta" : "", oculta: oculta === "1", nome: nome || "" }), ...(c[0] === "=" ? { f: c.slice(1) } : { cod: c }), letra, k: /^\d+$/.test(k) ? +k : est.linhas.length });
  }
  return true;
}

// ---------- cálculo das linhas do gráfico ----------
/* contas que entram na linha, também por dentro das fórmulas */
function contasDe(l, vistas = []) {
  if (l.f === null) return [l.cod];
  if (vistas.includes(l.letra)) return [];
  return (l.f.toUpperCase().match(/[A-Z][A-Z0-9]*/g) || []).flatMap((x) => {
    const o = /^[A-Z]$/.test(x) && est.linhas.find((y) => y.letra === x), c = /^S\d+$/.test(x) ? x.slice(1) : x;
    return o ? contasDe(o, [...vistas, l.letra]) : cat.contas[c] ? [c] : [];
  });
}
const pLinha = (l) => Math.min(12, ...contasDe(l).map(pDe));
let freq = 12;       // a escolhida ou, se houver conta trimestral no gráfico, a dela
function nivelDe(l, pilha = [], p = pLinha(l)) {
  const pronta = (s) => s && Calc.agrega(est.real ? Calc.real(s, ctxIpca) : s, p);
  if (l.f === null) return pronta(serieDe(l.cod));
  if (pilha.includes(l.letra)) throw new Calc.ErroFormula(`${l.letra} depende dela mesma`);
  const ctx = { pib: Calc.agrega(est.real ? Calc.real(ctxPib, ctxIpca) : ctxPib, p, "fim") };
  return Calc.formula(l.f, (nome) => {
    if (/^[A-Z]$/.test(nome)) { const o = est.linhas.find((x) => x.letra === nome); return o ? nivelDe(o, [...pilha, l.letra], p) : null; }
    const c = /^S\d+$/.test(nome) ? nome.slice(1) : nome;
    return pronta(serieDe(c));
  }, ctx);
}
const ultimo = (s) => { let j = s.v.length - 1; while (j > 0 && s.v[j] === null) j--; return s.i + j; };
let calc = [];       // [{l, s, erro, t, base}]
let janela = [0, 0];
function calcula() {
  freq = Math.min(est.freq, ...est.linhas.map(pLinha));
  calc = est.linhas.map((l) => {
    try {
      const b = nivelDe(l), a = Calc.agrega(b, freq, est.agrega);
      return { l, a, t: Calc.ajusta(l.t, a.tipo, a.p, a.unid) };
    } catch (e) {
      if (!(e instanceof Calc.ErroFormula) && !(e instanceof RangeError)) throw e;
      return { l, erro: e.message };
    }
  });
  const boas = calc.filter((c) => c.a), vis = boas.filter((c) => !c.l.oculta);
  const p = freq, n = 12 / p;
  const ref = vis.length ? vis : boas;
  const fim = ref.length ? Math.max(...ref.map((c) => ultimo(c.a))) : 0, ini = ref.length ? Math.min(...ref.map((c) => c.a.i)) : 0;
  const ctx = { pib: Calc.agrega(est.real ? Calc.real(ctxPib, ctxIpca) : ctxPib, p, "fim") };
  let a, b;
  if (est.periodo) { b = fim; a = est.periodo === "max" ? ini : Math.max(ini, fim - +est.periodo * p); }
  else {
    a = est.de ? Math.max(ini, Math.floor(lerMes(est.de) / n)) : ini;
    b = est.ate ? Math.min(fim, Math.floor(lerMes(est.ate) / n)) : fim;
    if (a >= b) { a = ini; b = fim; }
  }
  ctx.base = est.base ? Math.floor(lerMes(est.base) / n) : a;
  if (!est.base) {                  // sem base escolhida, o começo do gráfico em que todas as séries já existem
    const ix = vis.filter((c) => c.t === "idx");
    if (ix.length) ctx.base = Math.max(a, ...ix.map((c) => c.a.i));
  }
  for (const c of boas) c.s = Calc.transforma(c.a, c.t, ctx);
  baseIdx = ctx.base;
  // "máx" começa no primeiro ponto que existe depois da transformação
  if (ref.length && (est.periodo === "max" || (!est.periodo && !est.de))) {
    const pri = ref.map((c) => c.s.v.findIndex((x) => x !== null)).map((j, q) => (j < 0 ? Infinity : ref[q].s.i + j));
    if (Math.min(...pri) < Infinity) a = Math.max(a, Math.min(...pri));
  }
  janela = [a, b];
  let e1 = null;
  for (const c of vis) {            // eixo automático: unidade diferente da primeira vai para a direita
    const f = familia(c.s.unid);
    if (!c.l.eixo && e1 === null) e1 = f;
  }
  for (const c of boas) c.eixo = c.l.eixo || (e1 === null || familia(c.s.unid) === e1 ? "E" : "D");
}
let baseIdx = 0;

// ---------- textos do gráfico ----------
const nomeLongo = (l) => l.nome || (l.f !== null ? l.f : contaDe(l.cod).nome);
function textos() {
  const v = calc.filter((c) => c.s && !c.l.oculta);
  const contas = v.filter((c) => c.l.f === null && !c.l.nome).map((c) => contaDe(c.l.cod).nome.split(" - "));
  const comum = contas.length > 1 ? contas[0].filter((x) => contas.every((p) => p.includes(x))) : [];
  const ts = new Set(v.map((c) => rotulo(c.t, c.a.tipo, c.a.p))), us = new Set(v.map((c) => c.s.unid));
  const curto = (c) => {
    let n = nomeLongo(c.l);
    if (c.l.f === null && !c.l.nome) { const r = n.split(" - ").filter((x) => !comum.includes(x)); n = r.length ? r.join(" - ") : "Total"; }
    return n + (ts.size > 1 && v.length > 1 ? ` (${minus(rotulo(c.t, c.a.tipo, c.a.p))})` : "");
  };
  let auto;
  if (!v.length) auto = "";
  else if (v.length === 1) auto = nomeLongo(v[0].l);
  else if (comum.includes(contas[0]?.[0]) && contas.length === v.length) auto = comum.join(" - ");
  else {
    const m = [...new Set(v.map((c) => (c.l.f === null && !c.l.nome ? contaDe(c.l.cod).nome.split(" - ")[0] : nomeLongo(c.l))))].map((x, j) => (j && /^[A-ZÀ-Ú][a-zà-ú]/.test(x) ? minus(x) : x));
    auto = m.length > 1 ? m.slice(0, -1).join(", ") + " e " + m[m.length - 1] : m[0];
  }
  const sub = [];
  if (ts.size === 1 && !ts.has("Nível")) sub.push([...ts][0]);
  if (us.size === 1) {
    const u = [...us][0], uni = u === "R$" ? escalaDe("E")[1] : u;
    if (!(sub.length && (u === "%" || u === "índice" || u === "% do PIB"))) sub.push(uni === "razão" ? "Razão" : uni);
  }
  if (v.some((c) => c.t === "idx")) sub.push(`base: ${nomePer(baseIdx, freq)} = 100`);
  if (est.real) sub.push(`a preços de ${nomePer(Calc.fimDe(ctxIpca), 12)}`);
  if (freq !== 12) sub.push(PER[freq][1]);
  const usadas = v.flatMap((c) => contasDe(c.l)), doPib = v.some((c) => c.t === "pib" || /pib\(/i.test(c.l.f || ""));
  const pesq = [...new Set([...usadas.filter((c) => c !== IPCA).map((c) => contaDe(c).pesq || EMC), ...(doPib ? [EMC] : [])])];
  const mexeu = est.real || v.some((c) => c.t !== "nivel" || c.l.f !== null || freq !== pLinha(c.l)) || usadas.some((c) => contaDe(c).calc);
  const ibge = est.real || v.some((c) => c.l.cod === IPCA || /S433\b/i.test(c.l.f || ""));
  const f = [`BCB (${(pesq.length ? pesq : [EMC]).join(", ")})`, ...(ibge ? ["IBGE (IPCA)"] : [])];
  return { v, curto, auto, titulo: est.titulo || auto, sub: sub.join(", ").replace(/^./, (x) => x.toUpperCase()), fonte: "Fonte: " + (mexeu ? f.join(", ") + " e FtM" : f.join(" e ")) };
}
const minus = (s) => s[0].toLowerCase() + s.slice(1);
/* reais: milhões na base; o eixo passa a bilhões quando os números pedem */
let esc_ = {};
function escalaDe(e) { return esc_[e] || [1, "R$ milhões"]; }
function medeEscalas() {
  esc_ = {};
  for (const e of ["E", "D"]) {
    let m = 0;
    for (const c of calc) if (c.s && !c.l.oculta && c.eixo === e && c.s.unid === "R$") for (let k = janela[0]; k <= janela[1]; k++) m = Math.max(m, Math.abs(Calc.em(c.s, k) || 0));
    esc_[e] = m >= 1000 ? [1000, "R$ bilhões"] : [1, "R$ milhões"];
  }
}
const valor = (c, k) => { const x = Calc.em(c.s, k); return x === null ? null : c.s.unid === "R$" ? x / escalaDe(c.eixo)[0] : x; };
const unidade = (c) => (c.s.unid === "R$" ? escalaDe(c.eixo)[1] : c.s.unid);

// ---------- desenho ----------
function graus(a, b, n) {
  if (a === b) { a -= 1; b += 1; }
  const bruto = (b - a) / n, m = 10 ** Math.floor(Math.log10(bruto)), r = bruto / m;
  const p = (r > 5 ? 10 : r > 2.5 ? 5 : r > 2 ? 2.5 : r > 1 ? 2 : 1) * m, v = [];
  for (let x = Math.floor(a / p + 1e-9) * p; x < b + p * .999; x += p) v.push(+x.toPrecision(12));
  return { v, passo: p };
}
function ticksX(a, b, p, larg) {
  const v = [], anos = (b - a) / p;
  if (p === 12 && anos <= 3.2) {
    const cab = Math.max(2, Math.floor(larg / 70)), pas = [1, 2, 3, 6].find((x) => (b - a) / x <= cab) || 12;
    for (let k = a; k <= b; k++) if ((b - k) % pas === 0) v.push([k, `${MESES[k % 12]}/${String(Math.floor(k / 12)).slice(2)}`]);
    return v;
  }
  if (p === 4 && anos <= 3.2) { for (let k = a; k <= b; k++) if ((b - k) % (larg < 600 ? 2 : 1) === 0) v.push([k, `${(k % 4) + 1}T${String(Math.floor(k / 4)).slice(2)}`]); return v; }
  const pas = [1, 2, 3, 5, 10, 20].find((x) => anos / x <= Math.max(3, larg / 58)) || 20;
  for (let y = Math.ceil(a / p); y <= Math.floor(b / p); y++) if (y % pas === 0) v.push([y * p, String(y)]);
  return v;
}
let geo = null;
function desenha(W, H, o = {}) {
  const T = textos(), [a, b] = janela, tin = tema() === "dark" ? "#f2f2f2" : "#1b1f23", tin2 = tema() === "dark" ? "#b9b9b9" : "#5b6570";
  const grade = tema() === "dark" ? "rgba(255,255,255,.13)" : "rgba(0,0,0,.1)", fs = o.fs || 14, corDe = (l) => (l.cor === "tinta" ? tin : cor(l));
  const vis = T.v.map((c) => ({ ...c, y: Array.from({ length: b - a + 1 }, (_, j) => valor(c, a + j)) }));
  const topo = o.topo || 0, eixos = {};
  const temD = vis.some((c) => c.eixo === "D"), temE = vis.some((c) => c.eixo === "E");
  const H2 = H - (o.pe || 0), y0 = topo + fs * 1.9, y1 = H2 - fs * 1.9;
  // empilhados
  for (const e of ["E", "D"]) {
    const g = vis.filter((c) => c.eixo === e);
    if (!g.length) continue;
    let lo = Infinity, hi = -Infinity;
    const cheio = g.filter((c) => c.l.marca !== "linha");
    if (est.empilha && cheio.length > 1) {
      for (let j = 0; j <= b - a; j++) {
        let pos = 0, neg = 0;
        for (const c of cheio) { c.de ||= []; c.ate ||= []; const x = c.y[j]; if (x === null) { c.de[j] = c.ate[j] = null; continue; } if (x >= 0) { c.de[j] = pos; pos += x; c.ate[j] = pos; } else { c.de[j] = neg; neg += x; c.ate[j] = neg; } }
        lo = Math.min(lo, neg); hi = Math.max(hi, pos);
      }
    } else for (const c of cheio) { c.de = c.y.map((x) => (x === null ? null : 0)); c.ate = c.y; }
    for (const c of g) for (const x of c.y) if (x !== null && !(est.empilha && cheio.length > 1 && cheio.includes(c))) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    if (cheio.length) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (lo === Infinity) { lo = 0; hi = 1; }
    const log = est.log && lo > 0 && !cheio.length;
    let tv, passo, f;
    if (log) {
      const L0 = Math.log10(lo), L1 = Math.log10(hi), m = (L1 - L0) * .04 || .1, A = L0 - m, B = L1 + m;
      tv = [];
      const mult = B - A > 5 ? [1] : B - A > 1.2 ? [1, 2, 5] : [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9];
      const saltoLog = Math.max(1, Math.ceil((B - A) / 8));
      for (let d = Math.floor(A); d <= B; d++) if (mult.length > 1 || d % saltoLog === 0) for (const q of mult) { const x = q * 10 ** d; if (Math.log10(x) >= A && Math.log10(x) <= B) tv.push(+x.toPrecision(6)); }
      f = (x) => y1 - ((Math.log10(x) - A) / (B - A)) * (y1 - y0);
      eixos[e] = { tv, f, log, fmt: (x) => fmt(x, x >= 10 ? 0 : x >= 1 ? 1 : Math.min(12, 1 - Math.floor(Math.log10(x)))) };
    } else {
      const g2 = graus(lo, hi, Math.max(3, Math.round((y1 - y0) / (fs * 4.2))));
      tv = g2.v; passo = g2.passo;
      const A = tv[0], B = tv[tv.length - 1], cs = Math.min(12, Math.max(0, -Math.floor(Math.log10(passo) + 1e-9) + (/^(2\.5|25)/.test(String(+passo.toPrecision(3)).replace(/^0\.0*/, "")) && passo < 10 && passo !== 5 ? (passo === 2.5 ? 1 : passo < 1 ? 1 : 0) : 0)));
      f = (x) => y1 - ((x - A) / (B - A || 1)) * (y1 - y0);
      eixos[e] = { tv, f, fmt: (x) => fmt(x, cs), zero: A < 0 && B > 0 };
    }
    eixos[e].un = [...new Set(g.map(unidade))].join(" / ");
  }
  const lt = (s) => String(s).length * fs * .52;
  const mE = temE ? Math.max(28, ...eixos.E.tv.map((x) => lt(eixos.E.fmt(x)))) + 12 : 10, mD = temD ? Math.max(28, ...eixos.D.tv.map((x) => lt(eixos.D.fmt(x)))) + 12 : 6;
  const finais = [];
  for (const c of vis) {
    let j = c.y.length - 1;
    while (j >= 0 && c.y[j] === null) j--;
    if (j < 0 || (est.empilha && c.l.marca !== "linha" && vis.filter((x) => x.l.marca !== "linha").length > 1)) continue;
    const x = c.y[j];
    finais.push({ c, j, x });
  }
  for (const e of ["E", "D"]) {     // mesmo número de casas em todos os rótulos do eixo
    const g = finais.filter((f) => f.c.eixo === e), cs = Math.min(4, casas(Math.max(0, ...g.map((f) => Math.abs(f.x))) || 1));
    for (const f of g) f.txt = fmt(f.x, Math.min(cs, f.c.s.unid === "R$" || cs < 3 ? cs : 2));
  }
  const folga = finais.length ? Math.max(...finais.map((f) => lt(f.txt))) + 14 : 10;
  const x0 = mE, x1 = W - mD, xf = x1 - folga, n = b - a, banda = vis.some((c) => c.l.marca === "barra") ? (xf - x0) / (n + 1) : 0;
  const X = (k) => x0 + banda / 2 + (n ? ((k - a) / n) * (xf - x0 - banda) : 0);
  const s = [], txt = (x, y, t, at = "") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${at}>${esc(t)}</text>`;
  if (temE || temD) {
    const G = temE ? eixos.E : eixos.D;
    for (const v of G.tv) s.push(`<line x1="${x0}" x2="${x1}" y1="${G.f(v).toFixed(1)}" y2="${G.f(v).toFixed(1)}" stroke="${grade}"/>`);
    for (const [e, xt, an] of [["E", x0 - 8, "end"], ["D", x1 + 8, "start"]]) if (eixos[e]) {
      for (const v of eixos[e].tv) s.push(txt(xt, eixos[e].f(v) + fs * .33, eixos[e].fmt(v), `text-anchor="${an}" fill="${tin2}"`));
      s.push(txt(e === "E" ? 2 : W - 2, topo + fs * .95, eixos[e].un + (temE && temD ? (e === "E" ? " (esq.)" : " (dir.)") : ""), `text-anchor="${e === "E" ? "start" : "end"}" fill="${tin2}"`));
    }
    for (const [k, r] of ticksX(a, b, freq, xf - x0)) {
      s.push(`<line x1="${X(k).toFixed(1)}" x2="${X(k).toFixed(1)}" y1="${y1}" y2="${y1 + 5}" stroke="${tin2}"/>`, txt(X(k), y1 + fs * 1.5, r, `text-anchor="middle" fill="${tin2}"`));
    }
  }
  // barras e áreas embaixo, linhas em cima
  const barras = vis.filter((c) => c.l.marca === "barra"), junto = est.empilha && vis.filter((c) => c.l.marca !== "linha").length > 1;
  for (const c of vis.filter((c) => c.l.marca === "area")) {
    const f = eixos[c.eixo].f, zero = eixos[c.eixo].log ? null : f(0);
    let tr = [];
    const fecha = () => { if (tr.length > 1) s.push(`<path d="M${tr.map(([j]) => `${X(a + j).toFixed(1)},${f(c.ate[j]).toFixed(1)}`).join("L")}L${tr.slice().reverse().map(([j]) => `${X(a + j).toFixed(1)},${(c.de ? f(c.de[j]) : zero).toFixed(1)}`).join("L")}Z" fill="${corDe(c.l)}" fill-opacity="${junto ? .85 : .35}" stroke="${corDe(c.l)}" stroke-width="${junto ? .6 : 1.8}"/>`); tr = []; };
    c.y.forEach((y, j) => (y === null ? fecha() : tr.push([j])));
    fecha();
  }
  barras.forEach((c, q) => {
    const f = eixos[c.eixo].f, lb = Math.max(.6, banda * (n > 120 ? .94 : .8)), w = junto ? lb : lb / barras.length;
    const d = c.y.map((y, j) => {
      if (y === null) return "";
      const xx = X(a + j) - lb / 2 + (junto ? 0 : q * w), ya = f(c.de[j]), yb = f(c.ate[j]);
      return `M${xx.toFixed(2)},${ya.toFixed(1)}V${yb.toFixed(1)}h${w.toFixed(2)}V${ya.toFixed(1)}Z`;
    }).join("");
    s.push(`<path d="${d}" fill="${corDe(c.l)}"/>`);
  });
  for (const e of ["E", "D"]) if (eixos[e]?.zero && (e === "E" || !temE)) s.push(`<line x1="${x0}" x2="${x1}" y1="${eixos[e].f(0).toFixed(1)}" y2="${eixos[e].f(0).toFixed(1)}" stroke="${tin2}" stroke-width="1.2"/>`);
  for (const c of vis.filter((c) => c.l.marca === "linha")) {
    const f = eixos[c.eixo].f;
    let d = "", aberto = false;
    c.y.forEach((y, j) => {
      if (y === null || (eixos[c.eixo].log && y <= 0)) { aberto = false; return; }
      const so = !aberto && (c.y[j + 1] === null || c.y[j + 1] === undefined);
      d += `${aberto ? "L" : "M"}${X(a + j).toFixed(1)},${f(y).toFixed(1)}${so ? "h.01" : ""}`;
      aberto = true;
    });
    s.push(`<path d="${d}" fill="none" stroke="${corDe(c.l)}" stroke-width="${o.traco || 2.2}" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  // último valor de cada linha, sem encavalar
  finais.forEach((f) => { f.y = f.alvo = eixos[f.c.eixo].f(f.x); f.xx = X(a + f.j) + banda / 2 + 6; });
  finais.sort((p, q) => p.y - q.y);
  const pas = fs * 1.05;
  for (let j = 1; j < finais.length; j++) if (finais[j].y - finais[j - 1].y < pas) finais[j].y = finais[j - 1].y + pas;
  if (finais.length && finais[finais.length - 1].y > y1) { finais[finais.length - 1].y = y1; for (let j = finais.length - 2; j >= 0; j--) if (finais[j + 1].y - finais[j].y < pas) finais[j].y = finais[j + 1].y - pas; }
  for (const f of finais) s.push(txt(f.xx, f.y + fs * .33, f.txt, `fill="${corDe(f.c.l)}" font-weight="700" stroke="${tema() === "dark" ? "#000" : "#fff"}" stroke-width="3" paint-order="stroke" stroke-linejoin="round"`));
  if (!o.exporta) geo = { X, eixos, vis, a, b, W, H, y0, y1, corDe, xf };
  return { corpo: s.join(""), T, corDe, tin, tin2 };
}
const FONTE = `Calibri, Carlito, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif`;
function pinta() {
  const cx = $("tela"), W = cx.clientWidth, H = cx.clientHeight;
  const T = textos();
  if (document.activeElement !== $("titulo")) $("titulo").value = T.titulo;
  $("titulo").placeholder = T.auto;
  $("subtitulo").textContent = T.sub;
  $("fonte").textContent = T.v.length ? T.fonte : "";
  $("dica").hidden = true;
  if (!T.v.length || !W) { cx.innerHTML = T.v.length ? "" : `<div class="vazio">Nenhuma série no gráfico</div>`; $("legenda").replaceChildren(); geo = null; return; }
  const d = desenha(W, H);
  cx.innerHTML = `<svg viewBox="0 0 ${W} ${H}" font-family="${FONTE}" font-size="14" role="img" aria-label="${esc(T.titulo)}">${d.corpo}<g id="mira"></g></svg>`;
  $("legenda").replaceChildren(...(T.v.length === 1 && T.curto(T.v[0]) === T.titulo ? [] : T.v).map((c) => el("span", {}, el("i", { class: c.l.marca === "linha" ? "" : "bloco", style: `background:${d.corDe(c.l)}` }), d.T.curto(c))));
}
function mira(ev) {
  if (!geo) return;
  const r = $("tela").getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top, { X, a, b, vis, eixos, y0, y1, corDe } = geo;
  let k = Math.round(a + ((px - X(a)) / ((X(b) - X(a)) || 1)) * (b - a));
  k = Math.max(a, Math.min(b, k));
  const j = k - a, itens = vis.map((c) => ({ c, y: c.y[j], py: c.y[j] === null ? null : eixos[c.eixo].f(est.empilha && c.ate ? c.ate[j] : c.y[j]) }));
  let perto = null;
  for (const i of itens) if (i.py !== null && (!perto || Math.abs(i.py - py) < Math.abs(perto.py - py))) perto = i;
  const m = document.getElementById("mira");
  m.innerHTML = `<line x1="${X(k)}" x2="${X(k)}" y1="${y0}" y2="${y1}" stroke="#8a8a86" stroke-dasharray="3 3"/>` +
    itens.filter((i) => i.py !== null && i.c.l.marca === "linha").map((i) => `<circle cx="${X(k)}" cy="${i.py}" r="${i === perto ? 5.5 : 3.5}" fill="${corDe(i.c.l)}" stroke="#000" stroke-width="1"/>`).join("");
  const T = textos(), d = $("dica");
  d.innerHTML = `<b>${nomePer(k, freq)}</b>` + itens.map((i) => `<div class="${i === perto ? "perto" : ""}"><i style="background:${corDe(i.c.l)}"></i><span>${esc(T.curto(i.c))}</span><span>${i.y === null ? "sem dado" : fmt(i.y, Math.min(2, casas(Math.abs(i.y)))) + (PCT.includes(unidade(i.c)) ? (unidade(i.c) === "p.p." ? " p.p." : "%") : "")}</span></div>`).join("");
  d.hidden = false;
  const f = $("figura").getBoundingClientRect(), x = ev.clientX - f.left, y = ev.clientY - f.top;
  d.style.left = Math.max(4, x + 18 + d.offsetWidth > f.width - 4 ? x - 18 - d.offsetWidth : x + 18) + "px";
  d.style.top = Math.max(4, Math.min(y - d.offsetHeight / 2, f.height - d.offsetHeight - 4)) + "px";
}
const semMira = () => { $("dica").hidden = true; const m = document.getElementById("mira"); if (m) m.innerHTML = ""; };

// ---------- exportar ----------
function quebra(t, max) {
  const r = [""];
  for (const p of t.split(" ")) { const u = r[r.length - 1]; if (u && (u + " " + p).length > max) r.push(p); else r[r.length - 1] = u ? u + " " + p : p; }
  return r;
}
function svgCheio(transparente) {
  const W = 1600, H = 900, m = 40, fs = 24, T = textos(), dk = tema() === "dark", tin = dk ? "#f2f2f2" : "#1b1f23", tin2 = dk ? "#b9b9b9" : "#5b6570";
  const tit = quebra(T.titulo, 92).slice(0, 2);
  let y = m + 34, s = "";
  for (const l of tit) { s += `<text x="${m}" y="${y}" font-size="40" font-weight="700" fill="${tin}">${esc(l)}</text>`; y += 44; }
  s += `<text x="${m}" y="${y - 6}" font-size="26" fill="${tin2}">${esc(T.sub)}</text>`;
  y += 32;
  let x = m;
  for (const c of T.v.length === 1 && T.curto(T.v[0]) === T.titulo ? [] : T.v) {
    const n = T.curto(c), w = n.length * 11.6 + 56;
    if (x > m && x + w > W - m) { x = m; y += 32; }
    const cc = c.l.cor === "tinta" ? tin : cor(c.l);
    s += `<rect x="${x}" y="${y - (c.l.marca === "linha" ? 10 : 16)}" width="24" height="${c.l.marca === "linha" ? 6 : 16}" rx="2" fill="${cc}"/><text x="${x + 32}" y="${y}" font-size="24" fill="${tin}">${esc(n)}</text>`;
    x += w;
  }
  y += 14;
  const d = desenha(W - 2 * m, H - y - 62, { fs, traco: 3.6, exporta: true });
  s += `<g transform="translate(${m},${y})" font-size="${fs}">${d.corpo}</g>`;
  s += `<text x="${m}" y="${H - 28}" font-size="22" fill="${tin2}">${esc(T.fonte)}</text>`;
  s += `<g color="${dk ? "#b3b3b3" : "#595959"}">${LOGO.replace(/<svg /, `<svg x="${W - m - 120}" y="${H - 66}" width="120" height="50" `)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONTE}">${transparente ? "" : `<rect width="${W}" height="${H}" fill="${dk ? "#000" : "#fff"}"/>`}${s}</svg>`;
}
const arquivo = () => sem($("titulo").value || "grafico").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "grafico";
function baixa(blob, nome) {
  const u = URL.createObjectURL(blob), a = el("a", { href: u, download: nome });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}
const imagem = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function png() {
  const c = el("canvas"); c.width = 3200; c.height = 1800;
  const g = c.getContext("2d");
  if (tema() === "dark") {
    g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
    try { const f = await imagem("assets/fundo.jpg"), z = Math.max(c.width / f.width, c.height / f.height); g.drawImage(f, (c.width - f.width * z) / 2, (c.height - f.height * z) / 2, f.width * z, f.height * z); } catch {}
  } else { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
  const u = URL.createObjectURL(new Blob([svgCheio(true)], { type: "image/svg+xml" }));
  g.drawImage(await imagem(u), 0, 0, c.width, c.height);
  URL.revokeObjectURL(u);
  return new Promise((ok) => c.toBlob(ok, "image/png"));
}
const dec = (x) => (x === null || x === undefined ? "" : String(+x.toPrecision(12)).replace(".", ","));
const csv = (l) => new Blob(["\ufeff" + l.map((r) => r.map((x) => (/[;"\n]/.test(x) ? `"${String(x).replace(/"/g, '""')}"` : x)).join(";")).join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
const dataCsv = (k, p) => (p === 12 ? Calc.mes(k) : p === 4 ? `${Math.floor(k / 4)}-T${(k % 4) + 1}` : String(k));
function linhasDados() {
  const v = calc.filter((c) => c.s && !c.l.oculta), r = [];
  for (let k = janela[1]; k >= janela[0]; k--) r.push([k, ...v.map((c) => valor(c, k))]);
  return { v, r };
}
let tempo;
function avisa(t) { $("aviso").textContent = t; clearTimeout(tempo); tempo = setTimeout(() => ($("aviso").textContent = ""), 3500); }

// ---------- painéis ----------
let indice;
const rotTabela = (t) => `${t.n}. ${t.titulo.replace(/^Crédito do sistema financeiro - /, "")}`;
const grupos = () => { const g = {}; for (const t of cat.tabelas) (g[t.grupo || "Estatísticas monetárias e de crédito"] ||= []).push(t); return Object.entries(g); };
function montaBusca() {
  const ordem = [...new Set([...cat.tabelas.flatMap((t) => t.colunas.map((c) => c.c)), ...Object.keys(cat.contas)])];
  indice = ordem.map((c) => ({ c, i: contaDe(c), q: sem(`${c} S${c} ${contaDe(c).nome} ${contaDe(c).medida}`) }));
  $("f-tabela").replaceChildren(el("option", { value: "" }, "Todas as tabelas"), ...grupos().map(([g, ts]) => el("optgroup", { label: g }, ...ts.map((t) => el("option", { value: t.n }, rotTabela(t))))));
  const med = [...new Set(indice.map((x) => x.i.medida))];
  $("f-medida").replaceChildren(el("option", { value: "" }, "Todas as medidas"), ...med.map((m) => el("option", { value: m }, m)));
}
function pintaBusca() {
  const p = sem($("q").value).split(/\s+/).filter(Boolean), t = $("f-tabela").value, m = $("f-medida").value;
  let r = indice.filter((x) => p.every((w) => x.q.includes(w)) && (!m || x.i.medida === m) && (!t || x.i.tabs.includes(t)));
  if (t) { const o = cat.tabelas.find((x) => String(x.n) === t).colunas.map((c) => c.c); r.sort((a, b) => o.indexOf(a.c) - o.indexOf(b.c)); }
  else if (p.length) r.sort((a, b) => (sem(b.c) === p[0]) - (sem(a.c) === p[0]) || a.i.nome.length - b.i.nome.length);
  $("achados").textContent = `${r.length} ${r.length === 1 ? "conta" : "contas"}`;
  const no = new Set(est.linhas.map((l) => l.cod));
  $("lista").replaceChildren(...r.map(({ c, i }) => el("li", {}, el("button", { type: "button", "aria-pressed": no.has(c) ? "true" : "false", "data-c": c }, i.nome,
    el("small", {}, `${i.fonte === "SGS" ? "SGS " : ""}${c} · ${i.unid} · ${vaiDe(i, "ini")} a ${vaiDe(i, "fim")}`)))));
}
function liga(c) {
  const j = est.linhas.findIndex((l) => l.cod === c);
  if (j >= 0) est.linhas.splice(j, 1);
  else { const u = [...est.linhas].reverse().find((l) => l.f === null); poe({ cod: c, t: u ? u.t : "nivel" }); }
}
function opcoes(sel, tipo, p, unid, atual) {
  sel.replaceChildren(...Calc.lista(tipo, p, unid).map((t) => el("option", { value: t }, rotulo(t, tipo, p))));
  sel.value = atual;
}
function pintaSeries() {
  const foco = document.activeElement?.dataset?.foco;
  const ini = foco ? document.activeElement.selectionStart : 0;
  $("series").replaceChildren(...calc.map((c) => {
    const l = c.l, i = l.f === null ? contaDe(l.cod) : null;
    const nome = el("div", { class: "nome" });
    if (i) nome.append(i.nome, el("small", {}, `${i.fonte === "SGS" ? "SGS " : ""}${l.cod}${i.tabs.length ? ` · ${i.tabs.length > 1 ? "Tabelas" : "Tabela"} ${i.tabs.join(", ")}` : ""} · desde ${vaiDe(i, "ini")}`));
    else {
      nome.append(
        el("input", { type: "text", class: "mono", value: l.f, "aria-label": `Fórmula ${l.letra}`, spellcheck: "false", "data-foco": "f" + l.letra, oninput: (e) => { l.f = e.target.value; atualiza(); } }),
        el("input", { type: "text", value: l.nome, placeholder: "Nome", "aria-label": `Nome da fórmula ${l.letra}`, "data-foco": "n" + l.letra, oninput: (e) => { l.nome = e.target.value; atualiza(); } }));
      if (c.erro) nome.append(el("div", { class: "erro", role: "alert" }, c.erro));
    }
    const t = el("select", { class: "t", "aria-label": `Transformação de ${l.letra}`, disabled: !c.a, onchange: (e) => { l.t = e.target.value; atualiza(); } });
    if (c.a) opcoes(t, c.a.tipo, c.a.p, c.a.unid, c.t);
    const mk = el("select", { class: "marca-g", "aria-label": `Desenho de ${l.letra}`, onchange: (e) => { l.marca = e.target.value; atualiza(); } }, ...[["linha", "Linha"], ["barra", "Barras"], ["area", "Área"]].map(([v, r]) => el("option", { value: v }, r)));
    mk.value = l.marca;
    return el("div", { class: "serie" + (l.oculta ? " oculta" : "") },
      el("span", { class: "letra" }, l.letra),
      el("input", { type: "color", value: l.cor === "tinta" ? (tema() === "dark" ? "#f2f2f2" : "#1b1f23") : cor(l), "aria-label": `Cor de ${l.letra}`, onchange: (e) => { l.cor = e.target.value; atualiza(); } }),
      nome, t,
      el("button", { type: "button", class: "eixo", title: "Eixo", "aria-label": `Eixo de ${l.letra}`, onclick: () => { l.eixo = (c.eixo || "E") === "E" ? "D" : "E"; atualiza(); } }, (c.eixo || "E") === "E" ? "Esq." : "Dir."),
      mk,
      el("button", { type: "button", class: "olho", title: l.oculta ? "Mostrar" : "Ocultar", "aria-label": `${l.oculta ? "Mostrar" : "Ocultar"} ${l.letra}`, "aria-pressed": l.oculta ? "true" : "false", onclick: () => { l.oculta = !l.oculta; atualiza(); } }, l.oculta ? "○" : "●"),
      el("button", { type: "button", class: "tira", title: "Remover", "aria-label": `Remover ${l.letra}`, onclick: () => { est.linhas.splice(est.linhas.indexOf(l), 1); atualiza(); } }, "×"));
  }));
  if (foco) { const e = document.querySelector(`[data-foco="${foco}"]`); if (e) { e.focus(); e.setSelectionRange(ini, ini); } }
}
function pintaDados() {
  if (!$("dados").open) return;
  const { v, r } = linhasDados(), T = textos();
  const cab = `<tr><th class="esq">Período</th>${v.map((c) => `<th>${esc(T.curto(c))}<br>${esc(unidade(c))}</th>`).join("")}</tr>`;
  $("tabela-dados").innerHTML = `<table><thead>${cab}</thead><tbody>${r.map(([k, ...x]) => `<tr><td class="esq">${nomePer(k, freq)}</td>${x.map((y) => `<td>${y === null ? "" : fmt(y, Math.min(2, casas(Math.abs(y))))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function pintaControles() {
  document.querySelectorAll("#periodos button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.p === est.periodo ? "true" : "false"));
  const n = 12 / freq;
  $("freq").options[0].disabled = est.linhas.some((l) => pLinha(l) < 12);
  if (document.activeElement !== $("de")) $("de").value = est.linhas.length ? Calc.mes(janela[0] * n) : "";
  if (document.activeElement !== $("ate")) $("ate").value = est.linhas.length ? Calc.mes(janela[1] * n + n - 1) : "";
  $("freq").value = freq; $("agrega").value = est.agrega; $("l-agrega").hidden = !est.linhas.some((l) => pLinha(l) > freq);
  $("l-base").hidden = !calc.some((c) => c.t === "idx");
  if (document.activeElement !== $("base")) $("base").value = est.base || (calc.length ? Calc.mes(fimMes(baseIdx, freq)) : "");
  $("real").checked = est.real; $("empilha").checked = est.empilha; $("log").checked = est.log;
  $("empilha").disabled = calc.filter((c) => c.l.marca !== "linha").length < 2;
  $("n-series").textContent = est.linhas.length ? `(${est.linhas.length})` : "";
  const td = $("todas"), tipos = [...new Set(calc.filter((c) => c.a).map((c) => c.a.tipo))];
  const base = tipos.includes("estoque") || tipos.includes("num") ? "estoque" : tipos[0] || "estoque";
  const ops = Calc.lista(base, freq, base === "taxa" ? "%" : "R$");
  td.replaceChildren(el("option", { value: "" }, "..."), ...ops.map((t) => el("option", { value: t }, rotulo(t, base, freq))));
  const ts = new Set(calc.map((c) => c.t));
  td.value = ts.size === 1 && ops.includes([...ts][0]) ? [...ts][0] : "";
}
function pintaTabela() {
  const t = cat.tabelas.find((x) => x.n === tab.n);
  $("lista-tabelas").replaceChildren(...grupos().flatMap(([g, ts]) => [el("li", { class: "grupo" }, g), ...ts.map((x) => el("li", {}, el("button", { type: "button", "aria-current": x.n === tab.n ? "true" : "false", onclick: () => { tab.n = x.n; atualiza(); } }, rotTabela(x))))]));
  const ls = $("lista-tabelas"), at = ls.querySelector('[aria-current="true"]'), rl = ls.getBoundingClientRect(), ra = at.getBoundingClientRect();
  if (ra.top < rl.top || ra.bottom > rl.bottom) ls.scrollTop += ra.top - rl.top - rl.height / 3;
  $("t-titulo").textContent = `Tabela ${t.n} - ${t.titulo}`;
  const p = pDe(t.colunas[0].c), fim = Math.max(...t.colunas.map((c) => Calc.fimDe(serieDe(c.c))));
  const k = tab.mes ? Math.min(fim, Math.floor(lerMes(tab.mes) / (12 / p))) : fim;
  if (document.activeElement !== $("t-mes")) $("t-mes").value = Calc.mes(fimMes(k, p));
  const tipos = new Set(t.colunas.map((c) => contaDe(c.c).tipo)), liq = tipos.has("liquido");
  const cols = liq ? ["s3", "sano", "s12"] : p === 4 ? ["v1", "a12", "vano", "v12"] : ["v1", "v3", "vano", "v12"];
  const cab = liq ? ["3 meses", "No ano", "12 meses"] : p === 4 ? ["No trimestre", "Ante 1 ano", "No ano", "Em 12 meses"] : ["No mês", "No trimestre", "No ano", "Em 12 meses"];
  const no = new Set(est.linhas.map((l) => l.cod));
  const corpo = t.colunas.map((c) => {
    const s = serieDe(c.c), i = contaDe(c.c), pct = s.unid !== "R$", x = Calc.em(s, k);
    const v = cols.map((q) => { const a = Calc.ajusta(q, s.tipo, p, s.unid), y = Calc.em(Calc.transforma(s, a), k); return `<td>${y === null ? "" : fmt(liq ? y / 1000 : y, 1)}</td>`; }).join("");
    return `<tr class="${/(^|- )Total$|^Total,/.test(c.r) ? "total" : ""}"><td><input type="checkbox" data-c="${c.c}" aria-label="${esc(i.nome)} no gráfico" ${no.has(c.c) ? "checked" : ""}></td><td class="esq cod">${c.c}</td><td class="esq"><button type="button" class="abre" data-abre="${c.c}">${esc(c.r)}</button></td><td>${x === null ? "" : fmt(pct ? x : x / 1000, t.grupo && !pct && Math.abs(x) < 1000 ? 3 : 1)}</td><td class="esq">${pct ? s.unid : "R$ bi"}</td>${v}<td>${vaiDe(i, "ini")}</td></tr>`;
  }).join("");
  $("t-corpo").innerHTML = `<table><thead><tr><th></th><th class="esq">Código</th><th class="esq">Conta</th><th>${nomePer(k, p)}</th><th class="esq">Unidade</th>${cab.map((c) => `<th>${c}</th>`).join("")}<th>Desde</th></tr></thead><tbody>${corpo}</tbody></table>`;
  $("t-fonte").textContent = `Fonte: BCB (${[...new Set(t.colunas.map((c) => contaDe(c.c).pesq || EMC))].join(", ")}) e FtM. ${liq ? "Soma em R$ bilhões." : tipos.has("taxa") && tipos.size > 1 ? "Variação em % para valores em reais e em p.p. para taxas." : tipos.has("taxa") ? "Variação em p.p." : "Variação em %."}`;
  $("t-notas").replaceChildren(...t.notas.map((n) => el("li", {}, n)));
}
function csvTabela() {
  const t = cat.tabelas.find((x) => x.n === tab.n), ss = t.colunas.map((c) => serieDe(c.c));
  const a = Math.min(...ss.map((s) => s.i)), b = Math.max(...ss.map(Calc.fimDe)), l = [["Conta", ...t.colunas.map((c) => c.r)], ["Código", ...t.colunas.map((c) => c.c)], ["Unidade", ...ss.map((s) => (s.unid === "R$" ? "R$ milhões" : s.unid))]];
  for (let k = a; k <= b; k++) l.push([dataCsv(k, ss[0].p), ...ss.map((s) => dec(Calc.em(s, k)))]);
  baixa(csv(l), `tabela-${t.n}.csv`);
}

function atualiza() {
  $("grafico").hidden = aba !== "grafico"; $("tabelas").hidden = aba !== "tabelas";
  $("aba-grafico").setAttribute("aria-selected", aba === "grafico"); $("aba-tabelas").setAttribute("aria-selected", aba === "tabelas");
  calcula(); medeEscalas(); pintaControles();
  if (aba === "grafico") {
    pintaSeries(); pinta(); pintaDados();
    const no = new Set(est.linhas.map((l) => l.cod));
    document.querySelectorAll("#lista button").forEach((b) => b.setAttribute("aria-pressed", no.has(b.dataset.c) ? "true" : "false"));
  } else pintaTabela();
  history.replaceState(null, "", paraLink());
}

// ---------- partida ----------
function eventos() {
  $("aba-grafico").onclick = () => { aba = "grafico"; atualiza(); };
  $("aba-tabelas").onclick = () => { aba = "tabelas"; atualiza(); };
  $("tema").onclick = () => { const t = tema() === "dark" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", t); try { localStorage.setItem("ftm_moeda_tema", t); } catch {} atualiza(); };
  let esp;
  $("q").oninput = () => { clearTimeout(esp); esp = setTimeout(pintaBusca, 80); };
  $("f-tabela").onchange = $("f-medida").onchange = pintaBusca;
  $("lista").onclick = (e) => { const b = e.target.closest("button"); if (b) { liga(b.dataset.c); atualiza(); } };
  $("periodos").append(...[["1", "1a"], ["3", "3a"], ["5", "5a"], ["10", "10a"], ["15", "15a"], ["max", "Máx."]].map(([p, r]) => el("button", { type: "button", "data-p": p, onclick: () => { est.periodo = p; est.de = est.ate = ""; atualiza(); } }, r)));
  const datas = () => {
    const d = $("de").value, a = $("ate").value;
    if (lerMes(d) === null || lerMes(a) === null || lerMes(d) >= lerMes(a) || d < "1900") return;
    est.periodo = ""; est.de = d; est.ate = a; atualiza();
  };
  $("de").onchange = $("ate").onchange = datas;
  $("freq").onchange = (e) => { est.freq = +e.target.value; atualiza(); };
  $("agrega").onchange = (e) => { est.agrega = e.target.value; atualiza(); };
  $("base").onchange = (e) => { est.base = lerMes(e.target.value) !== null ? e.target.value : ""; atualiza(); };
  for (const k of ["real", "empilha", "log"]) $(k).onchange = (e) => { est[k] = e.target.checked; atualiza(); };
  $("titulo").oninput = (e) => { est.titulo = e.target.value; history.replaceState(null, "", paraLink()); };
  $("titulo").onchange = () => { $("titulo").blur(); atualiza(); };
  $("todas").onchange = (e) => { if (e.target.value) for (const l of est.linhas) l.t = e.target.value; atualiza(); };
  $("b-formula").onclick = () => {
    const l = est.linhas.map((x) => x.letra);
    poe({ f: l.length > 1 ? `${l[0]}/${l[1]}*100` : l.length ? l[0] : "S20542/S20539*100" });
    atualiza();
    const fs = document.querySelectorAll('[data-foco^="f"]');
    fs[fs.length - 1]?.focus();
  };
  $("b-limpa").onclick = () => { est = novo(); atualiza(); };
  $("prontos").append(el("option", { value: "" }, "Gráficos prontos"), ...PRONTOS.map(([n], j) => el("option", { value: j }, n)));
  $("prontos").onchange = (e) => { if (e.target.value !== "") { abrePronto(+e.target.value); atualiza(); } e.target.value = ""; };
  $("tela").addEventListener("pointermove", mira);
  $("tela").addEventListener("pointerdown", mira);
  $("tela").addEventListener("pointerleave", semMira);
  $("dados").ontoggle = pintaDados;
  $("b-link").onclick = async () => { try { await navigator.clipboard.writeText(location.href); avisa("Link copiado"); } catch { avisa(location.href); } };
  $("b-svg").onclick = () => geo && baixa(new Blob([svgCheio(false)], { type: "image/svg+xml" }), arquivo() + ".svg");
  $("b-png").onclick = async () => geo && baixa(await png(), arquivo() + ".png");
  $("b-csv").onclick = () => {
    const { v, r } = linhasDados(), T = textos();
    if (v.length) baixa(csv([["Período", ...v.map((c) => `${nomeLongo(c.l)} | ${c.l.cod || c.l.f} | ${rotulo(c.t, c.a.tipo, c.a.p)} | ${unidade(c)}`)], ...r.reverse().map(([k, ...x]) => [dataCsv(k, freq), ...x.map(dec)])]), arquivo() + ".csv");
  };
  $("t-mes").onchange = (e) => { tab.mes = lerMes(e.target.value) !== null && e.target.value > "1940" ? e.target.value : ""; atualiza(); };
  $("t-csv").onclick = csvTabela;
  $("t-corpo").onclick = (e) => {
    const c = e.target.dataset.c, a = e.target.dataset.abre;
    if (c) { liga(c); atualiza(); }
    if (a) { est = { ...novo(), periodo: "max" }; poe({ cod: a }); aba = "grafico"; atualiza(); scrollTo(0, 0); }
  };
  addEventListener("hashchange", () => { doLink(); atualiza(); });
  let rz;
  new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (aba === "grafico") pinta(); }); }).observe($("tela"));
  const F = { var1: "Var. % no mês", var3: "Var. % no trimestre", varano: "Var. % no ano", var12: "Var. % em 12 meses", varMesmoMes: "Var. % ante o mesmo mês do ano anterior (concessões)", soma3: "Soma em 3 meses", somaAno: "Soma no ano", soma12: "Soma em 12 meses", media3: "Média móvel de 3 meses", media12: "Média móvel de 12 meses", dif1: "Diferença no mês", dif3: "Diferença no trimestre", dif12: "Diferença em 12 meses", pib: "% do PIB", acum12: "Acumulado em 12 meses (IPCA)", acumAno: "Acumulado no ano (IPCA)", lag12: "Valor de 12 períodos antes (lag1 a lag99)", abs: "Valor absoluto" };
  $("lista-funcoes").append(el("dl", {}, el("dt", {}, "A, B, C"), el("dd", {}, "Séries do gráfico, em nível"), el("dt", {}, "S20539, T29G"), el("dd", {}, "Conta pelo código"), el("dt", {}, "+ - * / ^ ( )"), el("dd", {}, "Operações"),
    ...Object.entries(F).flatMap(([f, r]) => [el("dt", {}, `${f}(A)`), el("dd", {}, r)])));
}
async function comeca() {
  const le = async (u) => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u); return r; };
  const [c, s, l] = await Promise.all([le("dados/catalogo.json").then((r) => r.json()), le("dados/series.json").then((r) => r.json()), le("assets/logo-ftm.svg").then((r) => r.text())]);
  cat = c; brutas = s.series; LOGO = l.replace(/<\?xml[^>]*>/, "").replace(/<svg [^>]*>/, (m) => m.replace(/ (x|y|width|height)="[^"]*"/g, ""));
  $("logo").innerHTML = LOGO;
  ctxIpca = Calc.indiceIpca(serieDe(IPCA)); 
  // PIB em 12 meses soma valores correntes: com a inflação de antes do Real, a razão não tem sentido.
  // Só entra quando os 12 meses estão todos depois de jul/1994.
  const pib = serieDe(PIB), corte = Calc.idx("1995-07") - pib.i;
  ctxPib = { ...pib, i: pib.i + corte, v: pib.v.slice(corte) };
  montaBusca(); eventos();
  if (!doLink() && !est.linhas.length) abrePronto(0);
  pintaBusca(); atualiza();
}
comeca().catch((e) => { console.error(e); document.body.append(el("p", { style: "padding:20px" }, "Não foi possível carregar os dados.")); });
})();
