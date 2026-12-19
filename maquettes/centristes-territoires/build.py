"""Construit index.html à partir de data.json (contenus repris du site actuel).

Usage : python3 build.py   (dans ce dossier)
"""
import json, re
from html import escape as e

D = json.load(open("data.json", encoding="utf-8"))
ELUS = {x["slug"]: x for x in D["elus"]}


def wix(txt):
    return f' data-wix="{e(txt)}"'


def para(lines):
    out = []
    for l in lines:
        if re.match(r"^[«\"]", l):
            out.append(f'<blockquote>{e(l)}</blockquote>')
        else:
            out.append(f"<p>{e(l)}</p>")
    return "".join(out)


# ---------- Élus ----------
cartes = []
for i, x in enumerate(D["elus"]):
    cartes.append(f'''
    <li class="elu" style="--i:{i}">
      <button class="elu-btn" data-elu="{x['slug']}" aria-haspopup="dialog">
        <span class="elu-fond" aria-hidden="true"></span>
        <img src="{x['photo']}" alt="Portrait de {e(x['nom'])}" loading="lazy" width="380" height="460">
        <span class="elu-txt">
          <span class="elu-role">{e(x['role'])}</span>
          <strong>{e(x['nom'])}</strong>
          <span class="elu-terr">{e(x['territoire'])}</span>
        </span>
      </button>
    </li>''')

# ---------- Séances ----------
onglets, panneaux = [], []
for k, s in enumerate(D["seances"]):
    court = "Séance plénière · 12-13 nov. 2026" if k == 0 else "Commission permanente · 13 nov. 2026"
    onglets.append(f'<button role="tab" id="tab{k}" aria-controls="pan{k}" aria-selected="{"true" if k == 0 else "false"}" tabindex="{0 if k == 0 else -1}">{e(court)}</button>')
    items = []
    for it in s["items"]:
        el = ELUS.get(it.get("elu", ""), None)
        sujet = re.sub(r"^(Intervention d['e] ?|Propos liminaire de )", "", it["titre"])
        if el:
            nom = el["nom"]
            sujet = re.sub(r"^" + re.escape(nom) + r",?\s*", "", sujet, flags=re.I)
            sujet = re.sub(r"^CHOSEROT,?\s*", "", re.sub(r"^Christophe\s+", "", sujet))
        sujet = sujet[0].upper() + sujet[1:] if sujet else sujet
        av = f'<img src="{el["photo"]}" alt="" loading="lazy" width="64" height="64">' if el else ""
        items.append(f'''
        <article class="interv">
          <header>{av}<div><span class="interv-nom">{e(el["nom"] if el else "")}</span><h4>{e(sujet)}</h4></div></header>
          {para(it["texte"])}
        </article>''')
    panneaux.append(f'''
    <div class="seance-pan" role="tabpanel" id="pan{k}" aria-labelledby="tab{k}" {"" if k == 0 else "hidden"}>
      <aside class="seance-col">
        <div class="seance-colle">
          <img src="{s['image']}" alt="{e(s['type'])} au Conseil régional Grand Est" loading="lazy">
          <p class="kicker">{e(s['type'])}</p>
          <h3>{e(s['titre'])}</h3>
          <p>{len(s['items'])} interventions de nos élus.</p>
          <a class="lien" href="{s['lien']}">Voir la page de la séance</a>
        </div>
      </aside>
      <div class="seance-liste">{"".join(items)}</div>
    </div>''')

# ---------- Vidéos ----------
vids = []
for i, v in enumerate(D["videos"]):
    src = "https://www.facebook.com/plugins/video.php?href=" + v.replace(":", "%3A").replace("/", "%2F") + "&show_text=false&width=560"
    vids.append(f'''
    <li class="video">
      <button class="video-btn" data-src="{e(src)}" aria-label="Lire la vidéo {i + 1} (Facebook)">
        <img src="img/commission-permanente.webp" alt="" loading="lazy">
        <span class="play" aria-hidden="true"></span>
        <span class="video-leg">Intervention {i + 1}<small>Commission permanente · 13 nov. 2026</small></span>
      </button>
    </li>''')

# ---------- Actus ----------
A = D["actus"]
une = "".join(f'''
  <article class="actu">
    <a href="{a['lien']}">
      <div class="actu-img"><img src="{a['image']}" alt="" loading="lazy"></div>
      <p class="actu-date">{e(a['date'])}</p>
      <h3>{e(a['titre'])}</h3>
      <p>{e(a['extrait'])}</p>
    </a>
  </article>''' for a in A[:3])
bref = "".join(f'<li><a href="{a["lien"]}"><img src="{a["image"]}" alt="" loading="lazy"><span>{e(a["titre"])}</span></a></li>' for a in A[3:])

# ---------- Contributions ----------
contrib = "".join(f'''
  <article class="contrib" style="--i:{i}">
    <div class="contrib-in">
      <img src="{c['image']}" alt="" loading="lazy">
      <div>
        <p class="kicker">Contribution {i + 1:02d}</p>
        <h3>{e(c['titre'])}</h3>
        <p>{e(c['texte'])}</p>
        <a class="bouton" href="{c['pdf']}">Découvrir la contribution</a>
      </div>
    </div>
  </article>''' for i, c in enumerate(D["contributions"]))

pres = ELUS["christophe-choserot"]

html = open("template.html", encoding="utf-8").read()
for k, v in {
    "{{ELUS}}": "".join(cartes),
    "{{ONGLETS}}": "".join(onglets),
    "{{PANNEAUX}}": "".join(panneaux),
    "{{VIDEOS}}": "".join(vids),
    "{{ACTUS}}": une,
    "{{BREVES}}": bref,
    "{{CONTRIB}}": contrib,
    "{{PRES_BIO}}": "".join(f"<p>{e(p)}</p>" for p in pres["bio"]),
    "{{DATA}}": json.dumps({x["slug"]: {k2: x[k2] for k2 in ("nom", "role", "territoire", "commissions", "bio", "photo", "lien")} for x in D["elus"]}, ensure_ascii=False),
}.items():
    html = html.replace(k, v)
html = html.replace("{{WIX:", "").replace(":WIX}}", "")
open("index.html", "w", encoding="utf-8").write(html)
print("index.html", len(html))
