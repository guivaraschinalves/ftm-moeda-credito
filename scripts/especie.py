"""Dinheiro em espécie: cédulas e moedas em circulação e saques.

Fontes (dados abertos do BC): Meio Circulante, diário, do qual fica o último dia
útil de cada mês; e Estatísticas de Meios de Pagamentos, trimestral.
"""
import json
from collections import defaultdict

OLINDA = "https://olinda.bcb.gov.br/olinda/servico"
CIRCULACAO = OLINDA + "/mecir_dinheiro_em_circulacao/versao/v1/odata/informacoes_diarias?$format=json&$top=1000000"
SAQUES = (OLINDA + "/MPV_DadosAbertos/versao/v1/odata/TRANSOPADA(trimestre=@trimestre)"
          "?@trimestre='20051'&$format=json&$top=100000")
GRUPO = "Dinheiro em espécie"
CEDULAS = [200, 100, 50, 20, 10, 5, 2, 1]      # CED + valor em reais
MOEDAS = [100, 50, 25, 10, 5, 1]               # MOE + valor em centavos
CANAIS = [("SAQATM", "Caixa eletrônico", "ATM"), ("SAQAGE", "Agência", "Agências"),
          ("SAQCOR", "Correspondente", "Correspondentes no País"),
          ("SAQCOOP", "Posto de cooperativa", "Posto de Atendimento Cooperativo")]


def circulacao(linhas):
    """{código: {mês: valor}} no último dia útil de cada mês já encerrado."""
    dias = defaultdict(dict)
    for x in linhas:
        esp, c = x["Especie"], round(float(x["Denominacao"]) * 100)
        assert esp in ("Cédulas", "Moedas"), f"espécie nova: {esp}"
        cod = f"CED{c // 100}" if esp == "Cédulas" else f"MOE{c}"
        assert (c // 100 in CEDULAS and c % 100 == 0) if esp == "Cédulas" else c in MOEDAS, f"denominação nova: {esp} {c}"
        assert cod not in dias[x["Data"]], f"{cod} repetido em {x['Data']}"
        assert abs(x["Quantidade"] * c / 100 - x["Valor"]) < 1, f"{cod} {x['Data']}: valor não bate com a quantidade"
        dias[x["Data"]][cod] = (x["Valor"] / 1e6, x["Quantidade"] / 1e6)
    fim = {d[:7]: d for d in sorted(dias)}
    fim.pop(max(fim))      # o mês só fecha quando sai um dia do mês seguinte
    r = defaultdict(dict)
    for mes, d in fim.items():
        for cod, (v, q) in dias[d].items():
            tot = cod[:3]
            for c, x in ((cod, v), (cod + "Q", q), (tot, v), (tot + "Q", q)):
                r[c][mes] = r[c].get(mes, 0) + x
    return r


def saques(linhas):
    """{código: {último mês do trimestre: valor}}"""
    canal = {api: cod for cod, _, api in CANAIS}
    r = defaultdict(dict)
    for x in linhas:
        if x["produto"] not in ("Saque", "Saques via Pix"):
            continue
        t = str(x["trimestre"])
        mes = f"{t[:4]}-{int(t[4]) * 3:02d}"
        cods = ["SAQPIX"] if x["produto"] != "Saque" else ["SAQ"] + [canal[c] for c in [x["canalAcesso"]] if c in canal]
        for c in cods:
            for k, campo in ((c, "valorTransacoes"), (c + "Q", "qtdTransacoes")):
                r[k][mes] = r[k].get(mes, 0) + (x[campo] or 0) / 1e6
    for c, s in r.items():      # zeros antes do primeiro saque do canal não são dado
        while s and not s[min(s)]:
            del s[min(s)]
    ms = sorted(r["SAQ"])
    n = [int(m[:4]) * 4 + int(m[5:]) // 3 for m in ms]
    assert n == list(range(n[0], n[0] + len(n))), "saques: falta trimestre"
    return r


def coleta(baixa, total):
    """total: série do SGS 1786, para conferir a soma das cédulas e moedas."""
    circ = circulacao(json.loads(baixa(CIRCULACAO))["value"])
    comum = [m for m in circ["CED"] if m in total]
    fora = [m for m in comum if abs(circ["CED"][m] + circ["MOE"][m] - total[m]) > .001 * total[m]]
    assert len(comum) > 380 and len(fora) <= 2, f"cédulas e moedas não somam o papel-moeda em circulação: {fora[:10]}"
    saq = saques(json.loads(baixa(SAQUES))["value"])

    contas, tabelas = {}, []
    def tabela(n, titulo, inicio, medida, tipo, unid, pesq, itens, **extra):
        cols = []
        for cod, rot, calc in itens:
            if cod != "1786":
                contas[cod] = dict(nome=f"{inicio} - {rot}", medida=medida, tipo=tipo, unid=unid, fonte="BCB",
                                   pesq=pesq, tabs=[str(n)], **({"calc": 1} if calc else {}), **extra)
            cols.append(dict(c=cod, r=rot))
        tabelas.append(dict(n=n, titulo=titulo, grupo=GRUPO, notas=[], colunas=cols))

    def denominacoes(q=""):
        ced = [(f"CED{v}{q}", f"Cédula de R$ {v}", 0) for v in CEDULAS]
        moe = [(f"MOE{c}{q}", "Moeda de " + ("R$ 1" if c == 100 else f"{c} centavo" + "s" * (c > 1)), 0) for c in MOEDAS]
        return [("CED" + q, "Cédulas", 1), *ced, ("MOE" + q, "Moedas", 1), *moe]

    mc, mp = "Meio Circulante", "Estatísticas de Meios de Pagamentos"
    tabela(31, "Dinheiro em circulação por cédula e moeda - Valor", "Dinheiro em circulação", "Dinheiro em circulação",
           "estoque", "R$", mc, [("1786", "Total", 0), *denominacoes()])
    tabela(32, "Dinheiro em circulação por cédula e moeda - Quantidade", "Quantidade em circulação",
           "Quantidade de cédulas e moedas", "estoque", "milhões", mc, denominacoes("Q"))
    for n, nome, unid, q in ((33, "Valor", "R$", ""), (34, "Quantidade", "milhões", "Q")):
        tabela(n, f"Saques em dinheiro por canal - {nome}", f"Saques em dinheiro - {nome}", "Saques em dinheiro", "fluxo", unid, mp,
               [("SAQ" + q, "Total, exceto Saque Pix", 1), *((c + q, r, 1) for c, r, _ in CANAIS), ("SAQPIX" + q, "Saque Pix", 1)], p=4)
    series = {c: (circ if c in circ else saq)[c] for c in contas}
    return contas, series, tabelas, fora
