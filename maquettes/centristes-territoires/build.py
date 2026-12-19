"""Construit index.html + data/*.js + wix-cms/videos.csv à partir des contenus repris du site actuel.

Entrées : data.json (élus, séances à la une, contributions), sources/videos.json, sources/media.json
Usage   : python3 build.py   (dans ce dossier)
"""
import json, re, csv, os
from html import escape as e

D = json.load(open("data.json", encoding="utf-8"))
INVISIBLES = re.compile("[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad]")  # caractères invisibles collés depuis le site
VD = json.loads(INVISIBLES.sub("", open("sources/videos.json", encoding="utf-8").read()))
MD = json.load(open("sources/media.json", encoding="utf-8"))
ELUS = {x["slug"]: x for x in D["elus"]}
SE, VI = VD["seances"], VD["videos"]
LOCAL = {614, 615, 617, 618, 622, 623, 624, 625}  # extraits hébergés dans la maquette
MOIS = "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.".split()


def datefr(d):
    y, m, j = d.split("-")
    return f"{int(j)} {MOIS[int(m) - 1]} {y}"


def para(lines):
    return "".join(f"<blockquote>{e(l)}</blockquote>" if re.match(r'^[«"]', l) else f"<p>{e(l)}</p>" for l in lines)


def sujet(titre, el=None):
    s = re.sub(r"^(Intervention d['’e] ?|Propos liminaire de |Présentation de )", "", titre.strip())
    if el:
        nom = el["nom"]
        s = re.sub(r"^" + re.escape(nom) + r",?\s*", "", s, flags=re.I)
        s = re.sub(r"^" + re.escape(nom.split()[0]) + r"\s+\S+,?\s*", "", s, flags=re.I) if s.lower().startswith(nom.split()[0].lower()) else s
    s = s.strip(" -:")
    return (s[0].upper() + s[1:]) if s else titre


# ---------- Vidéothèque (données) ----------
vids = []
for i, v in enumerate(VI):
    s = SE[v["s"]]
    el = ELUS.get(v["e"])
    vids.append({
        "i": i, "t": sujet(v["t"], el) if el else v["t"], "x": v["x"][:420], "e": v["e"], "s": v["s"],
        "v": v["v"], "p": ("img/posters/" + v["p"][:12] + ".webp") if v["p"] else "",
        "l": (f"video/extrait-{i}.mp4" if i in LOCAL else ""),
    })
seances = [{"t": s["titre"], "d": s["date"], "k": "P" if s["type"].startswith("S") else "C", "n": s["n"], "l": s["lien"]} for s in SE]
os.makedirs("data", exist_ok=True)

with open("wix-cms/videos.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow(["Titre", "Séance", "Type", "Date", "Élu (slug)", "Résumé", "Lien vidéo", "Vignette (fichier)"])
    for v in vids:
        s = SE[v["s"]]
        w.writerow([v["t"], s["titre"], s["type"], s["date"], v["e"], VI[v["i"]]["x"], v["v"], os.path.basename(v["p"])])
nb = {k: sum(1 for v in vids if v["e"] == k) for k in ELUS}

# Planches de vignettes : 48 vignettes par image (8 x 6) pour limiter le nombre de fichiers de la page.
# Les vignettes à l'unité restent dans img/posters/ pour l'import dans Wix.
import subprocess
rang_vig, n = {}, 0
for v in vids:
    if v["p"] and not v["l"] and v["p"] not in rang_vig:
        rang_vig[v["p"]] = n
        n += 1
ordre_vig = sorted(rang_vig, key=rang_vig.get)
os.makedirs("img/planches", exist_ok=True)
for k in range(0, len(ordre_vig), 48):
    cible = f"img/planches/p{k // 48}.webp"
    if not os.path.exists(cible):
        subprocess.run(["montage", *ordre_vig[k:k + 48], "-tile", "8x6", "-geometry", "320x180!+0+0", "-quality", "72", cible], check=True)
for v in vids:
    v["k"] = rang_vig.get(v["p"], -1)

open("data/videos.js", "w", encoding="utf-8").write(
    "window.CT_SEANCES=" + json.dumps(seances, ensure_ascii=False) + ";\nwindow.CT_VIDEOS=[\n" + ",\n".join(json.dumps({c: x for c, x in v.items() if c != "p"}, ensure_ascii=False) for v in vids) + "\n];\n")

# ---------- Élus ----------
cartes = "".join(f'''
    <li class="elu">
      <button class="elu-btn" data-elu="{x['slug']}" aria-haspopup="dialog">
        <span class="elu-fond" aria-hidden="true"></span>
        <img src="{x['photo']}" alt="Portrait de {e(x['nom'])}" loading="lazy" width="380" height="460">
        <span class="elu-num" aria-hidden="true">{i + 1:02d}</span>
        <span class="elu-txt">
          <span class="elu-role">{e(x['role'])}</span>
          <strong>{e(x['nom'])}</strong>
          <span class="elu-terr">{e(x['territoire'])}</span>
        </span>
      </button>
    </li>''' for i, x in enumerate(D["elus"]))

# ---------- Séances à la une (textes + vidéo de chaque intervention) ----------
onglets, panneaux = [], []
for k, s in enumerate(D["seances"]):
    court = "Séance plénière · 12-13 nov. 2026" if k == 0 else "Commission permanente · 13 nov. 2026"
    onglets.append(f'<button role="tab" id="tab{k}" aria-controls="pan{k}" aria-selected="{"true" if k == 0 else "false"}" tabindex="{0 if k == 0 else -1}">{e(court)}</button>')
    sid = next(j for j, x in enumerate(SE) if x["lien"] == s["lien"])
    dispo = [v for v in vids if v["s"] == sid]
    items = []
    for it in s["items"]:
        el = ELUS.get(it.get("elu", ""))
        key = re.sub(r"\W+", "", it["titre"].lower())[:60]
        vid = next((v for v in dispo if re.sub(r"\W+", "", VI[v["i"]]["t"].lower())[:60] == key), None)
        av = f'<img src="{el["photo"]}" alt="" loading="lazy" width="64" height="64">' if el else ""
        btn = f'<button class="voir" data-video="{vid["i"]}">Voir la vidéo</button>' if vid else ""
        items.append(f'''
        <article class="interv">
          <header>{av}<div><span class="interv-nom">{e(el["nom"] if el else "")}</span><h4>{e(sujet(it["titre"], el))}</h4></div></header>
          {para(it["texte"])}{btn}
        </article>''')
    panneaux.append(f'''
    <div class="seance-pan" role="tabpanel" id="pan{k}" aria-labelledby="tab{k}" {"" if k == 0 else "hidden"}>
      <aside class="seance-col"><div class="seance-colle">
        <img src="{s['image']}" alt="{e(s['type'])} au Conseil régional Grand Est" loading="lazy">
        <p class="kicker">{e(s['type'])}</p>
        <h3>{e(s['titre'])}</h3>
        <p>{len(s['items'])} interventions de nos élus, {len(dispo)} vidéos.</p>
        <button class="bouton" data-filtre-seance="{sid}">Toutes les vidéos de la séance</button>
      </div></aside>
      <div class="seance-liste">{"".join(items)}</div>
    </div>''')

# ---------- Extraits à lire dans la page ----------
extraits = ""
for i in sorted(LOCAL):
    v = vids[i]
    el = ELUS[v["e"]]
    extraits += f'''
    <li class="extrait"><button data-video="{i}" aria-label="Lire l'extrait : {e(el['nom'])}, {e(v['t'])}">
      <img src="video/extrait-{i}.webp" alt="" loading="lazy"><span class="play" aria-hidden="true"></span>
      <span class="extrait-leg"><small>{e(el['nom'])}</small>{e(v['t'])}</span></button></li>'''

# ---------- Galerie ----------
VISUELS = {15, 18, 26, 28, 29, 34, 56, 57, 58, 59, 60, 63, 68, 71, 72, 73, 74, 75, 76}
ph = [p for i, p in enumerate(MD["photos"]) if i not in VISUELS and i != 17]
vis = [p for i, p in enumerate(MD["photos"]) if i in VISUELS]


def rang(lst):
    return "".join(f'<li><button data-photo="{p["f"]}" aria-label="Agrandir la photo"><img src="{p["f"]}" alt="Photo de séance du groupe Centristes et Territoires" loading="lazy" width="{p["w"]}" height="{p["h"]}"></button></li>' for p in lst)


m = len(ph) // 2
gal1, gal2 = rang(ph[:m]), rang(ph[m:])
visuels = "".join(f'<li><button data-photo="{p["f"]}" aria-label="Agrandir le visuel"><img src="{p["f"]}" alt="Visuel du groupe : amendement ou prise de position" loading="lazy"></button></li>' for p in vis)

# ---------- Actualités ----------
B = "https://www.centristes-et-territoires.fr/"
A = D["actus"]
une = "".join(f'''
  <article class="actu"><a href="{a['lien']}">
      <div class="actu-img"><img src="{a['image']}" alt="" loading="lazy"></div>
      <p class="actu-date">{e(a['date'])}</p><h3>{e(a['titre'])}</h3><p>{e(a['extrait'])}</p></a></article>''' for a in A[:3])
titres_une = {a["titre"] for a in A[:3]} | {"Hauts-fourneaux au lever du soleil – Grand Est : le soleil industriel se lève à l'Est, 22 projets, 524 millions d'euros", "Le récap de Christophe Choserot, séance plénière des 12 et 13 novembre 2026"}
vus, autres = set(), ""
for a in MD["actus"]:
    if a["titre"] in titres_une or a["titre"] in vus:
        continue
    vus.add(a["titre"])
    autres += f'<li><a href="{B}informations"><img src="{a["image"]}" alt="" loading="lazy"><span>{e(a["titre"])}</span></a></li>'

# ---------- Contributions ----------
contrib = "".join(f'''
  <article class="contrib" style="--i:{i}"><div class="contrib-in">
      <img src="{c['image']}" alt="" loading="lazy">
      <div><p class="kicker">Contribution {i + 1:02d}</p><h3>{e(c['titre'])}</h3><p>{e(c['texte'])}</p>
        <a class="bouton" href="{c['pdf']}">Découvrir la contribution</a></div></div></article>''' for i, c in enumerate(D["contributions"]))

# ---------- Presse + documents ----------
presse = "".join(f'<li style="--r:{(-1) ** i * (2 + i % 3)}deg"><button data-photo="{p["f"]}" aria-label="Lire le communiqué"><img src="{p["f"]}" alt="Communiqué de presse du groupe" loading="lazy"></button></li>' for i, p in enumerate(MD["presse"]))
docs = "".join(f'<li><button data-photo="{p["f"]}" aria-label="Lire le document"><img src="{p["f"]}" alt="Motion ou vœu déposé par le groupe" loading="lazy"></button></li>' for p in MD["docs"] + [MD["photos"][17]])

pres = ELUS["christophe-choserot"]
annees = sorted({s["d"][:4] for s in seances}, reverse=True)
html = open("gabarit.html", encoding="utf-8").read()
rep = {
    "{{ELUS}}": cartes, "{{ONGLETS}}": "".join(onglets), "{{PANNEAUX}}": "".join(panneaux), "{{EXTRAITS}}": extraits,
    "{{GAL1}}": gal1 + gal1, "{{GAL2}}": gal2 + gal2, "{{VISUELS}}": visuels, "{{ACTUS}}": une, "{{AUTRES}}": autres,
    "{{CONTRIB}}": contrib, "{{PRESSE}}": presse, "{{DOCS}}": docs,
    "{{PRES_BIO}}": "".join(f"<p>{e(p)}</p>" for p in pres["bio"][:4]),
    "{{NB_SEANCES}}": str(len(seances)), "{{NB_VIDEOS}}": str(len(vids)), "{{NB_PHOTOS}}": str(len(ph)),
    "{{ANNEES}}": "".join(f'<button class="puce" data-an="{a}" aria-pressed="false">{a}</button>' for a in annees),
    "{{OPT_ELUS}}": "".join(f'<option value="{x["slug"]}">{e(x["nom"])} ({nb[x["slug"]]})</option>' for x in D["elus"]),
    "{{DATA}}": json.dumps({x["slug"]: dict({k2: x[k2] for k2 in ("nom", "role", "territoire", "commissions", "bio", "photo", "lien")}, nb=nb[x["slug"]]) for x in D["elus"]}, ensure_ascii=False),
}
for k, v in rep.items():
    html = html.replace(k, v)
assert "{{" not in html, re.findall(r"\{\{\w+\}\}", html)
open("index.html", "w", encoding="utf-8").write(html)
print("index.html", len(html), "| vidéos", len(vids), "séances", len(seances), "photos", len(ph), "visuels", len(vis), "| sans élu", sum(1 for v in vids if not v["e"]))
