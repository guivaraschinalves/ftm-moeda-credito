"""Baixa as Estatísticas monetárias e de crédito do BC e grava os dados do site.

Fontes: a planilha mensal do BC (30 tabelas) dá o catálogo de contas e as
colunas sem código; o SGS dá as séries completas, que começam antes da planilha.

    python scripts/atualizar.py                    # baixa tudo
    python scripts/atualizar.py --cache PASTA      # usa PASTA/x.xlsx e PASTA/sgs/COD.json

As contas de dinheiro em espécie vêm de especie.py.

Para e não grava nada se a planilha mudar de formato ou se os números do SGS
deixarem de bater com os dela.
"""
import argparse, datetime as dt, io, json, re, statistics, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import openpyxl
from openpyxl.utils import get_column_letter as letra

import especie

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "dados"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36"}
PLANILHA = ("https://www.bcb.gov.br/content/estatisticas/hist_estatisticasmonetariascredito/"
            "{}_Tabelas_de_estatisticas_monetarias_e_de_credito.xlsx")
SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{}/dados?formato=json&dataInicial=01/01/1940"
IPCA, PIB = 433, 4382
MES = {m: i + 1 for i, m in enumerate("jan fev mar abr mai jun jul ago set out nov dez".split())}

# Séries que o SGS publica na moeda de cada época (as demais já vêm em reais).
MOEDA_ANTIGA = {1786, 1787, 1788, 1809, 1810, 1811, 1815, 1818, 1835, 1839}
REFORMAS = [("1967-02", 1000), ("1986-03", 1000), ("1989-01", 1000), ("1993-08", 1000), ("1994-07", 2750)]


def baixa(url, tentativas=5):
    for n in range(tentativas):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except Exception as e:
            if getattr(e, "code", None) == 404 or n == tentativas - 1:
                raise
            time.sleep(2 + 3 * n)


def baixa_planilha():
    hoje = dt.date.today()
    a, m = hoje.year, hoje.month
    for _ in range(4):
        try:
            b = baixa(PLANILHA.format(f"{a}{m:02d}"))
            if b[:2] == b"PK":
                return b, f"{a}-{m:02d}"
        except Exception as e:
            print(f"planilha {a}-{m:02d}: {e}")
        a, m = (a, m - 1) if m > 1 else (a - 1, 12)
    sys.exit("Nenhuma planilha dos últimos 4 meses foi encontrada.")


def baixa_sgs(cod, cache):
    if cache:
        d = json.loads((cache / "sgs" / f"{cod}.json").read_text())
    else:
        for n in range(4):
            d = json.loads(baixa(SGS.format(cod)))
            if isinstance(d, list):
                break
            time.sleep(3 + 3 * n)
        else:
            raise RuntimeError(f"SGS {cod}: {str(d)[:120]}")
    r = {}
    for x in d:
        _, m, a = x["data"].split("/")
        if x["valor"] not in (None, ""):
            assert f"{a}-{m}" not in r, f"SGS {cod}: mês repetido {a}-{m}"
            r[f"{a}-{m}"] = float(x["valor"])
    return r


# ---------- meses ----------
def idx(p): return int(p[:4]) * 12 + int(p[5:]) - 1
def per(i): return f"{i // 12}-{i % 12 + 1:02d}"


def mes_do_rotulo(v):
    if isinstance(v, (dt.datetime, dt.date)):
        return f"{v.year}-{v.month:02d}"
    m = re.match(r"([a-z]{3})-(\d{4})", str(v or "").strip().lower())
    return f"{m[2]}-{MES[m[1]]:02d}" if m and m[1] in MES else None


def numero(v):
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(str(v).strip().replace(",", "."))
    except ValueError:
        return None


def limpa(s):
    s = " ".join(str(s or "").split())
    s = re.sub(r"(?<=[^\W\d_])\s?\d{1,2}/(?:\s?\d{1,2}/)*", "", s)   # chamada de nota: "Total 8/"
    s = re.sub(r"\)\s?\d{1,2}/", ")", s)
    s = s.replace("–", "-")
    return " ".join(s.split()).strip(" -")


# ---------- leitura das 30 tabelas ----------
def le_tabela(ws):
    n = int(ws.title.split()[-1])
    col_a = {r: str(ws.cell(r, 1).value or "").strip() for r in range(1, ws.max_row + 1)}
    l_per = next(r for r, a in col_a.items() if a == "Período")
    l_sgs = next(r for r, a in col_a.items() if a == "SGS")
    titulo_bruto = " ".join(col_a[1].split())
    m = re.match(r"Tabela\s+(\d+)\s*[-–]\s*(.+)", titulo_bruto)
    assert m and int(m[1]) == n, f"Tab {n}: título inesperado {titulo_bruto!r}"

    # As linhas de dados são meses seguidos. O rótulo às vezes vem trocado na
    # planilha (na Tab 29 de dez/2026, dez-2025 e set-2026): manda a sequência.
    linhas = []
    for r in range(l_sgs + 1, ws.max_row + 1):
        p = mes_do_rotulo(ws.cell(r, 1).value)
        if p is None:
            if linhas:
                break
            continue
        linhas.append((p, r))
    i0 = idx(linhas[0][0])
    trocados = [(per(i0 + k), p) for k, (p, _) in enumerate(linhas) if idx(p) != i0 + k]
    assert len(trocados) <= 4 and idx(linhas[-1][0]) == i0 + len(linhas) - 1, f"Tab {n}: meses fora de ordem {trocados[:5]}"

    l_var = next((r for r, a in col_a.items() if r > linhas[-1][1] and a.startswith("Variação %")), None)
    fim_pt = next((r for r, a in col_a.items() if r > linhas[-1][1] and a.startswith("Change")), None)
    if fim_pt is None:
        # Tab 28 e 29 não têm bloco de variação; as notas em inglês repetem a numeração
        vistos = set()
        for r in range(linhas[-1][1] + 1, ws.max_row + 1):
            k = re.match(r"'?(\d{1,2})/", col_a[r])
            if k and k[1] in vistos:
                fim_pt = r
                break
            if k:
                vistos.add(k[1])
        fim_pt = fim_pt or ws.max_row + 1
    notas = []
    for r in range((l_var + 5) if l_var else linhas[-1][1] + 1, fim_pt):
        a = " ".join(col_a[r].split()).lstrip("'")
        if not a or a.startswith("*"):
            continue
        if re.match(r"\d{1,2}/", a) or not notas:
            notas.append(a)
        else:
            notas[-1] += " " + a

    unid_tabela = " ".join(re.findall(r"\((R\$ [a-zõ]+|% a\.a\.|%)\)", titulo_bruto)[-1:])
    colunas, grupo = [], ""
    for c in range(2, ws.max_column + 1):
        if n == 1 and ws.cell(l_per - 1, c).value:
            grupo = limpa(ws.cell(l_per - 1, c).value)
        rot = ws.cell(l_per, c).value
        if rot is None or "consulta" in str(rot) or "modalidades." in str(rot):
            continue
        vals = {per(i0 + k): numero(ws.cell(r, c).value) for k, (_, r) in enumerate(linhas)}
        vals = {k: v for k, v in vals.items() if v is not None}
        cod = ws.cell(l_sgs, c).value
        cod = int(cod) if str(cod).strip().isdigit() else None
        u = re.search(r"\(\s*(R\$ milhões|R\$ bilhões|% a\.a\.|p\.p\.|%)\s*\)", " ".join(str(rot).split()))
        rotulo = limpa(re.sub(r"\(\s*(R\$ milhões|R\$ bilhões|% a\.a\.|p\.p\.|%)\s*\)\s*(\d/)?", "", " ".join(str(rot).split())))
        colunas.append(dict(col=letra(c), cod=cod, grupo=grupo, rotulo=rotulo, unid=u[1] if u else unid_tabela, vals=vals,
                            var=[numero(ws.cell(l_var + k, c).value) for k in range(1, 5)] if l_var else None))
    return dict(n=n, titulo=limpa(re.sub(r"\((R\$ [a-zõ]+|%|% a\.a\.)\)", "", m[2])), notas=notas,
                colunas=colunas, trocados=trocados)


# ---------- nome, medida e tipo de cada conta ----------
MEDIDAS = [  # como a planilha chama, medida do catálogo, tipo
    ("Concessões sazonalmente ajustadas", "Concessões dessazonalizadas", "fluxo"),
    ("Concessões", "Concessões", "fluxo"), ("Saldos", "Saldo de crédito", "estoque"),
    ("Taxas de juros", "Taxa de juros", "taxa"), ("Taxa de aplicação", "Taxa de juros", "taxa"),
    ("Taxa de captação", "Taxa de captação", "taxa"), ("Spreads", "Spread", "taxa"), ("Spread", "Spread", "taxa"),
    ("ICC", "Índice de Custo do Crédito (ICC)", "taxa"), ("Inadimplência", "Inadimplência", "taxa"),
    ("% PIB", "Saldo de crédito em % do PIB", "taxa"), ("Provisões", "Provisões", "taxa"),
    ("Saldo de maior risco", "Saldo de maior risco", "taxa"),
]
TROCAS = {"PJ": "Pessoas jurídicas", "PF": "Pessoas físicas", "Pessoa jurídica": "Pessoas jurídicas",
          "Pessoa física": "Pessoas físicas", "Livre": "Recursos livres", "Direcionado": "Recursos direcionados",
          "ACC": "Adiantamento sobre contratos de câmbio (ACC)", "Dívida Ext": "Dívida externa",
          "Prazo maior 365 dias": "Prazo maior que 365 dias", "Prazo menor 365 dias": "Prazo menor que 365 dias",
          "MPMe": "MPMe", "Grande": "Grandes empresas", "Res 4.966": "Resolução 4.966", "Res CMN 4.966": "Resolução 4.966"}


def nomeia(n, titulo, col):
    p = [TROCAS.get(x.strip(), x.strip()) for x in re.split(r"\s+-\s+", col["rotulo"]) if x.strip()]
    if n == 1:
        g = {"TOTAL": "Total"}.get(col["grupo"], col["grupo"])
        if p == ["% PIB"]:
            return ["Crédito ampliado em % do PIB", g], "Crédito ampliado", "taxa"
        return ["Crédito ampliado", g] + (["Todos os instrumentos"] if p == ["Total"] else p), "Crédito ampliado", "estoque"
    if n in (24, 25):
        ini = "Atividade econômica" if n == 24 else "Tipo de cliente"
        return ["Saldo de crédito", ini] + p, "Saldo de crédito", "estoque"
    if n == 27:
        return [p[0] + " das famílias"] + p[1:], "Endividamento das famílias", "taxa"
    if n == 28:
        return [p[0]], "Base monetária", "estoque"
    if n == 29:
        return ["Fatores condicionantes da base"] + p, "Fatores condicionantes da base", "liquido"
    if n == 30:
        return (p[:1] if p[1:] == ["Total"] else p), "Meios de pagamento", "estoque"
    med = tipo = None
    if n <= 5 or n in (14, 23, 26):
        for x in list(p):
            for chave, m, t in MEDIDAS:
                if x == chave:
                    med, tipo = m, t
                    p.remove(x)
                    break
            if med:
                break
        assert med, f"Tab {n}: medida desconhecida em {col['rotulo']!r}"
    else:
        for chave, m, t in [("Saldo por modalidade", "Saldo de crédito", "estoque"), ("Concessões por", "Concessões", "fluxo"),
                            ("Taxas médias", "Taxa de juros", "taxa"), ("Inadimplência", "Inadimplência", "taxa")]:
            if chave in titulo:
                med, tipo = m, t
        assert med, f"Tab {n}: medida desconhecida em {titulo!r}"
    if n == 4 or 6 <= n <= 22 and n != 14 and "Recursos livres" in titulo:
        p.insert(0, "Recursos livres")
    if n == 5 or 6 <= n <= 22 and n != 14 and "Recursos direcionados" in titulo:
        p.insert(0, "Recursos direcionados")
    if 6 <= n <= 22 and n != 14:
        p.insert(1, "Pessoas jurídicas" if "Pessoas jurídicas" in titulo else "Pessoas físicas")
    if n == 23:
        p.insert(0, "Porte da empresa")
    recurso = [x for x in p if x in ("Recursos livres", "Recursos direcionados")]
    pessoa = [x for x in p if x in ("Pessoas jurídicas", "Pessoas físicas")]
    resto = [x for x in p if x not in recurso + pessoa]
    if resto == ["Total"] and (recurso or pessoa):
        resto = []
    return [med] + recurso + pessoa + resto, med, tipo


UNID = {"R$ milhões": ("R$", 1), "R$ bilhões": ("R$", 1000)}


def para_reais(serie):
    out = {}
    for p, v in serie.items():
        for quando, div in REFORMAS:
            if p < quando:
                v /= div
        out[p] = v
    return out


def compacta(serie, p=12):
    """p: períodos por ano; o trimestre fica no último mês dele"""
    ks = sorted(serie)
    i0, i1 = idx(ks[0]), idx(ks[-1])
    def arred(v):
        if v is None:
            return None
        v = round(v, 4) if abs(v) >= 1 or v == 0 else float(f"{v:.5g}")
        return int(v) if v == int(v) else v
    return {"i": ks[0], "v": [arred(serie.get(per(i))) for i in range(i0, i1 + 1, 12 // p)]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", type=Path)
    cache = ap.parse_args().cache
    if cache:
        xlsx, edicao = (cache / "x.xlsx").read_bytes(), "2026-12"
    else:
        xlsx, edicao = baixa_planilha()
    wb = openpyxl.load_workbook(io.BytesIO(xlsx), data_only=True)
    abas = [w for w in wb.worksheets if re.match(r"Tab \d+$", w.title)]
    assert len(abas) == 30, f"esperava 30 tabelas, vieram {len(abas)}"
    tabs = [le_tabela(w) for w in abas]

    codigos = sorted({c["cod"] for t in tabs for c in t["colunas"] if c["cod"]} | {IPCA, PIB})
    antes = {}
    if (DADOS / "series.json").exists():
        antes = json.loads((DADOS / "series.json").read_text())["series"]
    bruto, falhas = {}, []
    with ThreadPoolExecutor(8) as ex:
        for cod, f in [(c, ex.submit(baixa_sgs, c, cache)) for c in codigos]:
            try:
                bruto[cod] = f.result()
            except Exception as e:
                falhas.append(cod)
                print(f"SGS {cod} falhou: {e}")
    assert len(falhas) <= 20 and all(str(c) in antes for c in falhas), f"SGS falhou em {len(falhas)} séries: {falhas[:10]}"

    # códigos próprios das colunas sem SGS: a letra fica congelada pelo rótulo
    arq_cod = DADOS / "codigos-proprios.json"
    proprios = json.loads(arq_cod.read_text()) if arq_cod.exists() else {}

    def codigo_proprio(n, col):
        chave = f"{n}|{col['grupo']}|{col['rotulo']}"
        if chave not in proprios:
            c = f"T{n}{col['col']}"
            while c in proprios.values():
                c += "2"
            proprios[chave] = c
        return proprios[chave]

    contas, series, fatores = {}, {}, {}
    comparados = 0
    divergencias, so_planilha, completados = [], [], []
    teste = []
    for t in tabs:
        n = t["n"]
        for col in t["colunas"]:
            derivada = n == 28 and "Variação" in col["rotulo"]
            if derivada or not col["vals"]:
                col["conta"] = None
                continue
            partes, medida, tipo = nomeia(n, t["titulo"], col)
            unid = col["unid"]
            if medida == "Spread":
                unid = "p.p."
            if "% PIB" in col["rotulo"]:
                unid = "%"
            base, mult = UNID.get(unid, (unid or "%", 1))
            if tipo == "taxa" and base == "R$":
                sys.exit(f"Tab {n} {col['col']}: taxa em reais?")
            vals = {k: v * mult for k, v in col["vals"].items()}      # R$ milhões
            info = dict(nome=" - ".join(partes), medida=medida, tipo=tipo, unid=base)

            if col["cod"] is None or col["cod"] in falhas:
                if col["cod"] in falhas:
                    conta = str(col["cod"])
                    series.setdefault(conta, antes[conta])
                else:
                    conta = codigo_proprio(n, col)
                    series[conta] = vals
                    so_planilha.append(conta)
                contas.setdefault(conta, info | dict(fonte="planilha" if col["cod"] is None else "SGS", tabs=[]))
            else:
                cod, conta = col["cod"], str(col["cod"])
                g = bruto[cod]
                comum = [k for k in vals if k in g and vals[k]]
                grandes = [k for k in comum if abs(col["vals"][k]) > 5] or comum
                razao = statistics.median(g[k] / vals[k] for k in grandes) if grandes else 1
                f = min((1, 1000, 1e6), key=lambda z: abs(razao / z - 1)) if base == "R$" else 1
                assert base != "R$" or not grandes or abs(razao / f - 1) < .2, f"Tab {n} SGS {cod}: escala {razao}"
                assert fatores.setdefault(cod, f) == f, f"SGS {cod}: escala diferente entre tabelas"
                dif = []
                for k in vals:
                    if k not in g:
                        continue
                    comparados += 1
                    tol = max(.0055 * abs(vals[k]), 1.01 * mult if n == 1 else .101 * mult if base == "R$" and mult > 1 else 1.01 if base == "R$" else .1001)
                    if abs(g[k] / f - vals[k]) > tol:
                        dif.append(k)
                if dif:
                    divergencias.append(dict(cod=conta, tab=n, col=col["col"], meses=len(dif), de=dif[0], ate=dif[-1],
                                             exemplo=dict(mes=dif[-1], sgs=round(g[dif[-1]] / f, 4), planilha=round(vals[dif[-1]], 4))))
                if conta not in series:
                    s = para_reais({k: v / f for k, v in g.items()}) if cod in MOEDA_ANTIGA else {k: v / f for k, v in g.items()}
                    falta = [k for k in vals if k not in s]
                    if falta:
                        completados.append((conta, len(falta), falta[0]))
                        s |= {k: vals[k] for k in falta}
                    series[conta] = s
                    contas[conta] = info | dict(fonte="SGS", tabs=[])
                if len(dif) > 6:      # o SGS e a planilha contam histórias diferentes: guarda as duas
                    extra = codigo_proprio(n, col)
                    series[extra] = vals
                    contas[extra] = info | dict(nome=info["nome"] + " - Versão da planilha", fonte="planilha", tabs=[f"{n}"])
                    so_planilha.append(extra)
            col["conta"] = conta
            if str(n) not in contas[conta]["tabs"]:
                contas[conta]["tabs"].append(str(n))
            if col["var"] and any(v is not None for v in col["var"]):
                ks = sorted(col["vals"])
                if idx(ks[-1]) - idx(ks[0]) >= 35:
                    ini = idx(ks[-1]) - 35
                    teste.append(dict(tab=n, col=col["col"], conta=conta, tipo=tipo, i=per(ini),
                                      v=[col["vals"].get(per(i)) for i in range(ini, ini + 36)], var=col["var"]))
        if n == 28:     # as colunas de variação da planilha viram teste das transformações
            alvo = None
            for col in t["colunas"]:
                if col["conta"]:
                    alvo = col
                else:
                    teste.append(dict(tab=28, col=col["col"], conta=alvo["conta"], tipo="estoque",
                                      serie12=" 12 " in col["rotulo"], i=min(alvo["vals"]),
                                      v=[alvo["vals"][k] for k in sorted(alvo["vals"])],
                                      esperado={k: v for k, v in col["vals"].items()}))

    assert comparados > 60000, f"só {comparados} valores comparados"
    n_div = sum(d["meses"] for d in divergencias)
    assert n_div < .005 * comparados, f"{n_div} de {comparados} valores do SGS não batem com a planilha: {divergencias[:5]}"

    for cod in MOEDA_ANTIGA & {1786, 1788, 1835}:      # a troca de moeda não pode deixar degrau
        s = series[str(cod)]
        for quando, _ in REFORMAS:
            a = per(idx(quando) - 1)
            if a in s and quando in s:
                assert 1 / 3 < s[quando] / s[a] < 3, f"SGS {cod}: degrau em {quando}"

    for cod, info in ((IPCA, dict(nome="IPCA - Variação mensal", medida="Apoio", tipo="varmensal", unid="%")),
                      (PIB, dict(nome="PIB acumulado em 12 meses - Valores correntes", medida="Apoio", tipo="estoque", unid="R$"))):
        series[str(cod)] = antes[str(cod)] if cod in falhas else bruto[cod]
        contas[str(cod)] = info | dict(fonte="SGS", tabs=[])

    try:
        c_esp, s_esp, t_esp, fora = especie.coleta(baixa, series["1786"])
        print("cédulas e moedas x SGS 1786, meses que não batem:", fora)
    except Exception as e:      # fica a última coleta boa, sem travar o resto
        velho = json.loads((DADOS / "catalogo.json").read_text())
        c_esp = {c: i for c, i in velho["contas"].items() if "pesq" in i}
        s_esp = {c: antes[c] for c in c_esp}
        t_esp = [t for t in velho["tabelas"] if t.get("grupo") == especie.GRUPO]
        assert c_esp and t_esp, f"dinheiro em espécie falhou sem coleta anterior: {e!r}"
        print(f"::warning::Dinheiro em espécie não atualizou: {e!r}")
    assert not set(c_esp) & set(contas), "código repetido"
    contas |= c_esp
    series |= s_esp
    contas["1786"]["tabs"].append("31")

    nomes = {}
    for c, i in contas.items():
        nomes.setdefault(i["nome"], []).append(c)
    rep = {k: v for k, v in nomes.items() if len(v) > 1}
    for nome, cs in rep.items():
        print("nome repetido:", nome, cs)

    final = {c: (s if set(s) == {"i", "v"} else compacta(s, contas[c].get("p", 12))) for c, s in series.items()}
    for c, s in final.items():
        contas[c]["ini"], contas[c]["fim"] = s["i"], per(idx(s["i"]) + (len(s["v"]) - 1) * (12 // contas[c].get("p", 12)))
    catalogo = dict(
        edicao=edicao, ultimo=max(contas[c]["fim"] for c in contas if c not in (str(IPCA), str(PIB)) and "pesq" not in contas[c]),
        contas=contas, tabelas=[dict(n=t["n"], titulo=t["titulo"], notas=t["notas"],
                                     colunas=[dict(c=c["conta"], r=(c["grupo"].capitalize() + " - " if c["grupo"] else "") + c["rotulo"])
                                              for c in t["colunas"] if c["conta"]]) for t in tabs] + t_esp,
        divergencias=divergencias)
    grava = lambda arq, o, **k: arq.write_text(json.dumps(o, ensure_ascii=False, allow_nan=False, **k) + "\n")
    grava(DADOS / "catalogo.json", catalogo, separators=(",", ":"))
    linhas = ",\n".join(f'"{c}":' + json.dumps(final[c], separators=(",", ":"), allow_nan=False) for c in sorted(final))
    (DADOS / "series.json").write_text('{"series":{\n' + linhas + "\n}}\n")
    grava(arq_cod, dict(sorted(proprios.items())), indent=1)
    grava(RAIZ / "testes" / "planilha.json", teste, separators=(",", ":"))

    print(f"planilha {edicao}; {len(contas)} contas ({len(so_planilha)} só da planilha); {sum(len(s['v']) for s in final.values())} valores")
    print(f"{comparados} valores do SGS comparados com a planilha; {n_div} divergem:")
    for d in divergencias:
        print("  ", d)
    print("meses completados pela planilha:", completados)
    print("rótulos de mês corrigidos:", {t["n"]: t["trocados"] for t in tabs if t["trocados"]})
    print("último ponto:", catalogo["ultimo"], "| crédito total:", final["20539"]["v"][-1], "| IPCA até", contas[str(IPCA)]["fim"])


if __name__ == "__main__":
    main()
