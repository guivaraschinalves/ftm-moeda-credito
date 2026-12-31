/* Contas do site: alinhamento de meses, transformações e fórmulas.
   Sem nada de tela, para rodar também no node (testes/testa.js). */
const Calc = (() => {
  "use strict";
  // Série = { i: período inicial (inteiro), p: períodos por ano (12, 4 ou 1), v: [...], tipo, unid }
  const idx = (s) => +s.slice(0, 4) * 12 + +s.slice(5, 7) - 1;
  const mes = (k) => `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`;
  const em = (s, k) => { const x = s.v[k - s.i]; return x === undefined ? null : x; };
  const fimDe = (s) => s.i + s.v.length - 1;
  const mapa = (s, f, extra) => ({ ...s, v: s.v.map((x, j) => f(x, s.i + j)), ...extra });
  const varp = (a, b) => (a === null || b === null || !(b > 0) ? null : (a / b - 1) * 100);
  const dif = (a, b) => (a === null || b === null ? null : a - b);

  function somaAte(s, k, n) {
    let t = 0;
    for (let j = 0; j < n; j++) { const x = em(s, k - j); if (x === null) return null; t += x; }
    return t;
  }
  const noAno = (s, k) => (((k % s.p) + s.p) % s.p) + 1;       // quantos períodos do ano até k
  function comporAte(s, k, n) {
    let t = 1;
    for (let j = 0; j < n; j++) { const x = em(s, k - j); if (x === null) return null; t *= 1 + x / 100; }
    return (t - 1) * 100;
  }

  const FLUXO = (t) => t === "fluxo" || t === "liquido";
  const T3 = (s) => (s.p === 12 ? 3 : 1);

  /* tipos: em que contas vale. un: unidade do resultado ("=" mantém a da conta). */
  const TRANSF = {
    nivel: { un: "=", f: (s) => (x) => x },
    v1: { un: "%", tipos: "estoque fluxo num", f: (s) => (x, k) => varp(x, em(s, k - 1)) },
    v3: { un: "%", tipos: "estoque fluxo num", freq: "12",
      f: (s) => FLUXO(s.tipo) ? (x, k) => varp(somaAte(s, k, 3), somaAte(s, k - 3, 3)) : (x, k) => varp(x, em(s, k - 3)) },
    vano: { un: "%", tipos: "estoque fluxo num", freq: "12 4",
      f: (s) => FLUXO(s.tipo) ? (x, k) => { const n = noAno(s, k); return varp(somaAte(s, k, n), somaAte(s, k - s.p, n)); }
        : (x, k) => varp(x, em(s, k - noAno(s, k))) },
    v12: { un: "%", tipos: "estoque fluxo num", freq: "12 4",
      f: (s) => FLUXO(s.tipo) ? (x, k) => varp(somaAte(s, k, s.p), somaAte(s, k - s.p, s.p)) : (x, k) => varp(x, em(s, k - s.p)) },
    a12: { un: "%", tipos: "fluxo", freq: "12 4", f: (s) => (x, k) => varp(x, em(s, k - s.p)) },
    a3: { un: "%", tipos: "estoque fluxo", freq: "12",
      f: (s) => (x, k) => {
        const a = FLUXO(s.tipo) ? somaAte(s, k, 3) : x, b = FLUXO(s.tipo) ? somaAte(s, k - 3, 3) : em(s, k - 3);
        return a === null || b === null || !(b > 0) || a < 0 ? null : ((a / b) ** 4 - 1) * 100;
      } },
    c3: { un: "%", tipos: "varmensal", freq: "12", f: (s) => (x, k) => comporAte(s, k, 3) },
    cano: { un: "%", tipos: "varmensal", freq: "12 4", f: (s) => (x, k) => comporAte(s, k, noAno(s, k)) },
    c12: { un: "%", tipos: "varmensal", freq: "12 4", f: (s) => (x, k) => comporAte(s, k, s.p) },
    s3: { un: "=", tipos: "fluxo liquido", freq: "12", f: (s) => (x, k) => somaAte(s, k, 3) },
    sano: { un: "=", tipos: "fluxo liquido", freq: "12 4", f: (s) => (x, k) => somaAte(s, k, noAno(s, k)) },
    s12: { un: "=", tipos: "fluxo liquido", freq: "12 4", f: (s) => (x, k) => somaAte(s, k, s.p) },
    d1: { un: "d", tipos: "estoque fluxo liquido taxa num", f: (s) => (x, k) => dif(x, em(s, k - 1)) },
    d3: { un: "d", tipos: "estoque taxa num", freq: "12", f: (s) => (x, k) => dif(x, em(s, k - 3)) },
    dano: { un: "d", tipos: "estoque taxa num", freq: "12 4", f: (s) => (x, k) => dif(x, em(s, k - noAno(s, k))) },
    d12: { un: "d", tipos: "estoque fluxo liquido taxa num", freq: "12 4", f: (s) => (x, k) => dif(x, em(s, k - s.p)) },
    m3: { un: "=", freq: "12", f: (s) => (x, k) => { const t = somaAte(s, k, 3); return t === null ? null : t / 3; } },
    m12: { un: "=", freq: "12 4", f: (s) => (x, k) => { const t = somaAte(s, k, s.p); return t === null ? null : t / s.p; } },
    pib: { un: "% do PIB", tipos: "estoque fluxo liquido",
      f: (s, c) => (x, k) => {
        const a = FLUXO(s.tipo) ? somaAte(s, k, s.p) : x, b = c.pib ? em(c.pib, k) : null;
        return a === null || b === null ? null : (a / b) * 100;
      } },
    idx: { un: "índice", tipos: "estoque fluxo num",
      f: (s, c) => {
        let k = Math.max(c.base ?? s.i, s.i), b = null;
        while (k <= fimDe(s) && !(b = em(s, k))) k++;
        return (x) => (x === null || !(b > 0) ? null : (x / b) * 100);
      } },
  };
  const ORDEM = "nivel v1 v3 vano v12 a12 a3 c3 cano c12 s3 sano s12 d1 d3 dano d12 m3 m12 pib idx".split(" ");
  const TAXA = { v1: "d1", v3: "d3", vano: "dano", v12: "d12", a12: "d12", a3: "d3" };
  const SOBRA = { a12: "v12", a3: "v3", s3: "nivel", sano: "nivel", s12: "nivel", c3: "v3", cano: "vano", c12: "v12", d3: "d1", dano: "d1", v3: "v1", vano: "v1", v12: "v1", d12: "d1" };

  const serve = (t, tipo, p, unid) => {
    const T = TRANSF[t];
    return !!T && (!T.tipos || T.tipos.split(" ").includes(tipo)) && (!T.freq || T.freq.split(" ").includes(String(p))) &&
      (t !== "pib" || unid === "R$");
  };
  const lista = (tipo, p, unid) => ORDEM.filter((t) => serve(t, tipo, p, unid));
  /* a transformação mais próxima que serve para a conta (juro não tem var. %, tem diferença) */
  function ajusta(t, tipo, p, unid) {
    if (serve(t, tipo, p, unid)) return t;
    if (tipo === "taxa" && TAXA[t]) return ajusta(TAXA[t], tipo, p, unid);
    if (tipo === "varmensal" && { v3: 1, vano: 1, v12: 1, a12: 1 }[t]) return ajusta({ v3: "c3", vano: "cano", v12: "c12", a12: "c12" }[t], tipo, p, unid);
    if (tipo === "liquido" && { v3: 1, vano: 1, v12: 1, a12: 1 }[t]) return ajusta({ v3: "s3", vano: "sano", v12: "s12", a12: "s12" }[t], tipo, p, unid);
    if (SOBRA[t] && SOBRA[t] !== t) return ajusta(SOBRA[t], tipo, p, unid);
    return "nivel";
  }

  function transforma(s, t, ctx = {}) {
    const T = TRANSF[t];
    const pct = s.unid === "%" || s.unid === "% a.a." || s.unid === "p.p." || s.unid === "% do PIB";
    const un = T.un === "=" ? s.unid : T.un === "d" ? (pct ? "p.p." : s.unid) : T.un;
    return mapa(s, T.f(s, ctx), { unid: un });
  }

  /* para frequência menor: trimestral ou anual. Só entra período com o que a conta exige. */
  function agrega(s, p, modo = "auto") {
    if (p === s.p) return s;
    const n = s.p / p, i = Math.floor(s.i / n), f = Math.floor(fimDe(s) / n), v = [];
    const m = modo !== "auto" ? modo : FLUXO(s.tipo) ? "soma" : s.tipo === "varmensal" ? "comp" : "fim";
    for (let k = i; k <= f; k++) {
      const u = k * n + n - 1;
      if (m === "fim") v.push(em(s, u));
      else if (m === "comp") v.push(comporAte(s, u, n));
      else { const t = somaAte(s, u, n); v.push(t === null ? null : m === "media" ? t / n : t); }
    }
    return { ...s, i, p, v };
  }

  /* preços do último mês do IPCA */
  function indiceIpca(ipca) {
    let a = 1;
    return { ...ipca, v: ipca.v.map((x) => (a *= 1 + x / 100)) };
  }
  function real(s, ind) {
    if (s.unid !== "R$") return s;
    const u = ind.v[ind.v.length - 1];
    if (s.p !== ind.p) ind = agrega(ind, s.p, FLUXO(s.tipo) ? "media" : "fim");
    return mapa(s, (x, k) => { const d = em(ind, k); return x === null || d === null ? null : (x * u) / d; });
  }

  // ---------- fórmulas ----------
  const FUNCOES = {
    var1: "v1", var3: "v3", varano: "vano", var12: "v12", varmesmomes: "a12", soma3: "s3", somaano: "sano", soma12: "s12",
    media3: "m3", media12: "m12", dif1: "d1", dif3: "d3", dif12: "d12", pib: "pib", acum12: "c12", acumano: "cano",
  };
  class ErroFormula extends Error {}
  function tokens(txt) {
    const r = [], re = /\s*(?:(\d+(?:[.,]\d+)?)|([A-Za-z][A-Za-z0-9]*)|([-+*/^()]))/y;
    const t = txt.trim();
    re.lastIndex = 0;
    while (re.lastIndex < t.length) {
      const de = re.lastIndex, m = re.exec(t);
      if (!m) throw new ErroFormula(`Não entendi "${t.slice(de, de + 12)}"`);
      r.push(m[1] ? { n: +m[1].replace(",", ".") } : m[2] ? { id: m[2] } : { op: m[3] });
    }
    return r;
  }
  const escalar = (x) => typeof x === "number";
  const PCT = ["%", "% a.a.", "p.p.", "% do PIB"];
  function combina(a, b, op) {
    if (escalar(a) && escalar(b)) return op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : op === "/" ? a / b : a ** b;
    const f = (x, y) => {
      if (x === null || y === null) return null;
      const r = op === "+" ? x + y : op === "-" ? x - y : op === "*" ? x * y : op === "/" ? (y === 0 ? null : x / y) : x ** y;
      return r === null || !Number.isFinite(r) ? null : r;
    };
    let unid, tipo;
    const s = escalar(a) ? b : a, c = escalar(a) ? a : escalar(b) ? b : null;
    if (c !== null) {
      ({ unid, tipo } = s);
      if (op === "*" && s.unid === "razão" && c === 100) { unid = "%"; tipo = "taxa"; }
      else if (op === "^" || (op === "/" && escalar(a))) { unid = "razão"; tipo = "num"; }
      return mapa(s, (x) => (escalar(a) ? f(a, x) : f(x, b)), { unid, tipo });
    }
    const pa = PCT.includes(a.unid), pb = PCT.includes(b.unid);
    if (op === "+" || op === "-") {
      if (a.unid !== b.unid && !(pa && pb)) throw new ErroFormula(`Unidades diferentes: ${a.unid} e ${b.unid}`);
      unid = pa && pb ? (op === "-" ? "p.p." : a.unid) : a.unid;
      tipo = a.tipo === b.tipo ? (a.tipo === "varmensal" ? "taxa" : a.tipo) : pa ? "taxa" : "liquido";
      if (op === "-" && tipo === "fluxo") tipo = "liquido";
    } else if (op === "*" && (a.unid === "razão" || b.unid === "razão")) ({ unid, tipo } = a.unid === "razão" ? b : a);
    else { unid = "razão"; tipo = "num"; }
    const i = Math.min(a.i, b.i), n = Math.max(fimDe(a), fimDe(b)) - i + 1, v = [];
    for (let k = i; k < i + n; k++) v.push(f(em(a, k), em(b, k)));
    return { i, p: a.p, v, unid, tipo };
  }

  /* busca(nome) devolve a série de uma letra (A) ou de um código (S20542, T14E) */
  function formula(txt, busca, ctx = {}) {
    const tk = tokens(txt);
    let j = 0;
    const op = (...o) => tk[j] && o.includes(tk[j].op);
    function soma() { let a = prod(); while (op("+", "-")) { const o = tk[j++].op; a = combina(a, prod(), o); } return a; }
    function prod() { let a = unario(); while (op("*", "/")) { const o = tk[j++].op; a = combina(a, unario(), o); } return a; }
    function unario() { if (op("-")) { j++; const x = unario(); return escalar(x) ? -x : mapa(x, (y) => (y === null ? null : -y), { tipo: x.tipo === "taxa" || x.tipo === "num" ? x.tipo : "liquido" }); } return pot(); }
    function pot() { const a = atomo(); if (op("^")) { j++; return combina(a, unario(), "^"); } return a; }
    function fecha() { if (!op(")")) throw new ErroFormula("Falta fechar um parêntese"); j++; }
    function atomo() {
      const t = tk[j++];
      if (!t) throw new ErroFormula("Fórmula incompleta");
      if (t.n !== undefined) return t.n;
      if (t.op === "(") { const x = soma(); fecha(); return x; }
      if (t.op) throw new ErroFormula(`"${t.op}" fora do lugar`);
      if (op("(")) {
        const nome = t.id.toLowerCase();
        j++;
        const x = soma();
        fecha();
        if (escalar(x)) throw new ErroFormula(`${t.id}() precisa de uma série`);
        if (nome === "abs") return mapa(x, (y) => (y === null ? null : Math.abs(y)));
        const lag = /^lag(\d{1,2})$/.exec(nome);
        if (lag) return { ...x, i: x.i + +lag[1] };
        const f = FUNCOES[nome];
        if (!f) throw new ErroFormula(`Não conheço a função ${t.id}`);
        if (!serve(f, x.tipo, x.p, x.unid)) throw new ErroFormula(`${t.id}() não se aplica a essa série`);
        const r = transforma(x, f, ctx);
        const tipo = TRANSF[f].un === "=" ? (f.startsWith("s") ? "liquido" : x.tipo) : TRANSF[f].un === "d" && !PCT.includes(r.unid) ? "liquido" : "taxa";
        return { ...r, tipo };
      }
      const s = busca(t.id.toUpperCase());
      if (!s) throw new ErroFormula(`Não encontrei ${t.id}`);
      return s;
    }
    if (!tk.length) throw new ErroFormula("Fórmula vazia");
    const r = soma();
    if (j < tk.length) throw new ErroFormula(`Sobrou "${tk[j].op || tk[j].id || tk[j].n}"`);
    if (escalar(r)) throw new ErroFormula("A fórmula precisa de ao menos uma série");
    return apara(r);
  }
  function apara(s) {
    let a = 0, b = s.v.length;
    while (a < b && s.v[a] === null) a++;
    while (b > a && s.v[b - 1] === null) b--;
    return { ...s, i: s.i + a, v: s.v.slice(a, b) };
  }

  return { idx, mes, em, fimDe, TRANSF, ORDEM, FUNCOES, lista, ajusta, serve, transforma, agrega, indiceIpca, real, formula, apara, ErroFormula, FLUXO };
})();
if (typeof module !== "undefined") module.exports = Calc;
