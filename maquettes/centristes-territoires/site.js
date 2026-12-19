/* Centristes & Territoires — maquette scroll v2
   Chaque animation correspond à un effet natif de Wix Studio (voir GUIDE-WIX.md). */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var V = window.CT_VIDEOS || [], S = window.CT_SEANCES || [], ELUS = window.ELUS || {};
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var anime = !calme && window.gsap && window.ScrollTrigger;
  var lenis = null;

  function datefr(d) { var p = d.split('-'); return (+p[2]) + ' ' + MOIS[+p[1] - 1] + ' ' + p[0]; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rafraichir() { if (anime) ScrollTrigger.refresh(); }
  function allerA(cible, decal) {
    var el = typeof cible === 'string' ? $(cible) : cible;
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: decal || 0 });
    else window.scrollTo({ top: el.getBoundingClientRect().top + scrollY + (decal || 0), behavior: calme ? 'auto' : 'smooth' });
  }

  /* ---------- Défilement doux ---------- */
  if (anime && window.Lenis) {
    gsap.registerPlugin(ScrollTrigger);
    lenis = new Lenis({ lerp: 0.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    window.__lenis = lenis;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    var c = $(a.getAttribute('href'));
    if (!c) return;
    e.preventDefault();
    var burger = $('.nav-burger');
    if (burger) burger.open = false;
    allerA(c);
  });

  /* ---------- Navigation : fond après le héros, masquée en descente ---------- */
  var nav = $('.nav'), dernier = 0;
  function majNav() {
    var y = scrollY, seuil = innerHeight * 0.9;
    nav.classList.toggle('plein', y > seuil);
    nav.classList.toggle('cache', y > seuil && y > dernier + 4 && !$('.nav-burger').open);
    if (y < dernier - 4 || y <= seuil) nav.classList.remove('cache');
    dernier = y;
  }
  addEventListener('scroll', majNav, { passive: true });
  majNav();

  /* ---------- Fenêtres ---------- */
  var fiche = $('#fiche'), lecteur = $('#lecteur'), visio = $('#visionneuse');
  var media = $('.lecteur-media');
  [fiche, lecteur, visio].forEach(function (d) {
    d.setAttribute('data-lenis-prevent', '');
    $('.fermer', d).addEventListener('click', function () { d.close(); });
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    d.addEventListener('close', function () {
      if (d === lecteur) media.innerHTML = '';
      if (lenis) lenis.start();
    });
  });
  function ouvrir(d) { if (lenis) lenis.stop(); if (!d.open) d.showModal(); }

  /* Fiche élu */
  var eluCourant = '';
  function ouvrirFiche(slug) {
    var x = ELUS[slug];
    if (!x) return;
    eluCourant = slug;
    var img = $('.fiche-photo img', fiche);
    img.src = x.photo; img.alt = 'Portrait de ' + x.nom;
    $('.fiche-role', fiche).textContent = x.role;
    $('#fiche-nom').textContent = x.nom;
    $('.terr', fiche).textContent = x.territoire;
    var com = $('.com', fiche);
    com.textContent = x.commissions || ''; com.hidden = !x.commissions;
    $('.fiche-bio', fiche).innerHTML = (x.bio || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    var b = $('.fiche-vids', fiche);
    b.textContent = x.nb > 1 ? 'Voir ses ' + x.nb + ' interventions' : 'Voir son intervention';
    b.hidden = !x.nb;
    $('.fiche-lien', fiche).href = x.lien;
    $('.fiche-txt', fiche).scrollTop = 0;
    ouvrir(fiche);
  }
  $('.fiche-vids', fiche).addEventListener('click', function () { fiche.close(); filtrerElu(eluCourant); });

  /* Lecteur vidéo */
  var lienLec = document.createElement('a');
  lienLec.className = 'lien'; lienLec.target = '_blank'; lienLec.rel = 'noopener';
  $('.lecteur-txt').appendChild(lienLec);
  function repli(v, fb) {
    var d = document.createElement('div');
    d.className = 'lecteur-repli';
    d.innerHTML = '<p>' + (fb ? 'Cette intervention est publiée sur la page Facebook du groupe.' :
      'Cette vidéo est hébergée sur le site actuel du groupe. Dans Wix, elle se lit directement dans la page.') + '</p>' +
      '<a class="bouton" target="_blank" rel="noopener" href="' + esc(v.v) + '">' + (fb ? 'Voir la vidéo sur Facebook' : 'Ouvrir la vidéo') + '</a>';
    var vid = $('video', media);
    if (vid) vid.remove();
    media.appendChild(d);
  }
  function ouvrirVideo(i) {
    var v = V[i];
    if (!v) return;
    var s = S[v.s], el = ELUS[v.e], fb = /facebook|fb\.watch/.test(v.v);
    var affiche = v.l ? v.l.replace('.mp4', '.webp') : (el ? el.photo : 'img/groupe.webp');
    media.innerHTML = '';
    media.className = 'lecteur-media' + (v.l ? '' : v.k >= 0 ? ' planche' : el ? ' portrait' : '');
    media.style.cssText = v.k >= 0 && !v.l ? planche(v.k) : 'background-image:url("' + affiche + '")';
    $('#lec-sur').textContent = (el ? el.nom + ' · ' : '') + s.t;
    $('#lec-titre').textContent = v.t;
    $('#lec-txt').textContent = v.x || '';
    lienLec.hidden = true;
    if (fb) repli(v, true);
    else {
      var vid = document.createElement('video');
      vid.controls = true; vid.playsInline = true; vid.autoplay = true;
      if (v.l) vid.poster = affiche; else vid.style.background = 'none';
      vid.addEventListener('error', function () { if (!v.l) repli(v, false); });
      vid.src = v.l || v.v;
      media.appendChild(vid);
      if (v.l) {
        var b = document.createElement('span');
        b.className = 'badge'; b.textContent = 'Extrait de 30 secondes';
        media.appendChild(b);
        lienLec.hidden = false; lienLec.href = v.v; lienLec.textContent = 'Voir l\'intervention complète →';
      }
      var p = vid.play();
      if (p && p.catch) p.catch(function () {});
    }
    $('.lecteur-txt').scrollTop = 0;
    ouvrir(lecteur);
  }

  /* Photo agrandie */
  function ouvrirPhoto(src, alt) {
    var img = $('img', visio);
    img.src = src; img.alt = alt || '';
    ouvrir(visio);
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-elu],[data-video],[data-photo],[data-filtre-elu],[data-filtre-seance]');
    if (!b) return;
    if (b.dataset.elu) ouvrirFiche(b.dataset.elu);
    else if (b.dataset.video) ouvrirVideo(+b.dataset.video);
    else if (b.dataset.photo) ouvrirPhoto(b.dataset.photo, ($('img', b) || {}).alt);
    else if (b.dataset.filtreElu) filtrerElu(b.dataset.filtreElu);
    else if (b.dataset.filtreSeance) { etat = { an: '', type: '', elu: '', seance: +b.dataset.filtreSeance, n: PAS }; majFiltres(); rendre(); allerA('.filtres', -90); }
  });

  /* ---------- Onglets des séances ---------- */
  var tabs = $$('.onglets [role=tab]');
  function choisirOnglet(t) {
    tabs.forEach(function (o) {
      var actif = o === t;
      o.setAttribute('aria-selected', actif); o.tabIndex = actif ? 0 : -1;
      $('#' + o.getAttribute('aria-controls')).hidden = !actif;
    });
    if (anime) gsap.fromTo('#' + t.getAttribute('aria-controls') + ' .interv', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.06, ease: 'power3.out', overwrite: true });
    rafraichir();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { choisirOnglet(t); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); choisirOnglet(n);
    });
  });

  /* ---------- Vidéothèque ---------- */
  var PAS = 24, etat = { an: '', type: '', elu: '', seance: null, n: PAS };
  var grille = $('#grille'), plus = $('#plus'), sortie = $('#f-nb'), fType = $('#f-type'), fElu = $('#f-elu');
  var ordre = V.slice().sort(function (a, b) { return S[b.s].d < S[a.s].d ? -1 : S[b.s].d > S[a.s].d ? 1 : a.i - b.i; });
  var puceSeance = document.createElement('button');
  puceSeance.className = 'puce'; puceSeance.setAttribute('aria-pressed', 'true'); puceSeance.hidden = true;
  $('.filtres').insertBefore(puceSeance, sortie);
  puceSeance.addEventListener('click', function () { etat.seance = null; etat.n = PAS; majFiltres(); rendre(); });

  function selection() {
    return ordre.filter(function (v) {
      var s = S[v.s];
      return (etat.seance === null || v.s === etat.seance) && (!etat.an || s.d.slice(0, 4) === etat.an) &&
        (!etat.type || s.k === etat.type) && (!etat.elu || v.e === etat.elu);
    });
  }
  /* Vignettes regroupées par planches de 8 x 6 */
  function planche(k) {
    var c = k % 48;
    return 'background-image:url(img/planches/p' + Math.floor(k / 48) + '.webp);background-position:' + (c % 8) / 7 * 100 + '% ' + Math.floor(c / 8) / 5 * 100 + '%';
  }
  function carte(v) {
    var s = S[v.s], el = ELUS[v.e];
    var img = v.l ? '<img src="' + v.l.replace('.mp4', '.webp') + '" alt="" loading="lazy">' :
      v.k >= 0 ? '<span class="aff" style="' + planche(v.k) + '"></span>' :
      el ? '<img class="portrait" src="' + el.photo + '" alt="" loading="lazy">' : '';
    return '<li class="vig"><button data-video="' + v.i + '">' +
      '<span class="vig-img">' + img + '<span class="play" aria-hidden="true"></span><span class="vig-date">' + datefr(s.d) + '</span></span>' +
      '<small>' + esc(el ? el.nom : (s.k === 'P' ? 'Séance plénière' : 'Commission permanente')) + '</small>' +
      '<strong>' + esc(v.t) + '</strong></button></li>';
  }
  var liste = [];
  function rendre(ajout) {
    liste = selection();
    var avant = ajout ? grille.children.length : 0;
    var lot = liste.slice(avant, etat.n).map(carte).join('');
    if (ajout) grille.insertAdjacentHTML('beforeend', lot); else grille.innerHTML = lot;
    plus.parentNode.hidden = liste.length <= etat.n;
    sortie.textContent = liste.length + (liste.length > 1 ? ' vidéos' : ' vidéo');
    if (!liste.length) grille.innerHTML = '<li style="grid-column:1/-1;color:#b9c7ea">Aucune vidéo pour ces critères.</li>';
    if (anime) gsap.fromTo($$('.vig', grille).slice(avant), { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.03, ease: 'power3.out', overwrite: true });
    rafraichir();
  }
  function majFiltres() {
    $$('.puce[data-an]').forEach(function (p) { p.setAttribute('aria-pressed', p.dataset.an === etat.an); });
    fType.value = etat.type; fElu.value = etat.elu;
    puceSeance.hidden = etat.seance === null;
    if (etat.seance !== null) puceSeance.textContent = S[etat.seance].t + '  ×';
  }
  function filtrerElu(slug) { etat = { an: '', type: '', elu: slug, seance: null, n: PAS }; majFiltres(); rendre(); allerA('.filtres', -90); }
  $$('.puce[data-an]').forEach(function (p) {
    p.addEventListener('click', function () { etat.an = p.dataset.an; etat.n = PAS; majFiltres(); rendre(); });
  });
  fType.addEventListener('change', function () { etat.type = fType.value; etat.n = PAS; rendre(); });
  fElu.addEventListener('change', function () { etat.elu = fElu.value; etat.n = PAS; rendre(); });
  plus.addEventListener('click', function () { etat.n += PAS; rendre(true); });
  /* Export de la page : toute la sélection, pas seulement les cartes affichées */
  addEventListener('claude:export', function (e) {
    e.detail.setRows('#grille', liste.map(function (v) {
      var s = S[v.s], el = ELUS[v.e];
      return { 'Titre': v.t, 'Élu': el ? el.nom : '', 'Séance': s.t, 'Date': datefr(s.d), 'Résumé': v.x || '', 'Lien': v.v };
    }));
  });
  rendre();

  /* ---------- Formulaire (démonstration) ---------- */
  $('#formulaire').addEventListener('submit', function (e) {
    e.preventDefault();
    $('#c-retour').textContent = 'Formulaire de démonstration : aucun message n\'est envoyé. Dans Wix, il sera relié au formulaire existant.';
    e.target.reset();
  });

  /* ---------- Calque Wix ---------- */
  var wix = $('.wix-toggle');
  wix.addEventListener('click', function () {
    var on = document.body.classList.toggle('wix-on');
    wix.setAttribute('aria-pressed', on);
    wix.textContent = on ? 'Masquer les équivalences Wix' : 'Voir les équivalences Wix';
  });

  /* ---------- Animations au scroll ---------- */
  if (!anime) { window.__pret = true; return; }
  var mm = gsap.matchMedia();

  gsap.to('.progress', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });

  /* 1. Héros : le fond vidéo se resserre en carte, les deux lignes du titre s'écartent */
  var th = gsap.timeline({ scrollTrigger: { trigger: '.hero-zone', start: 'top top', end: 'bottom bottom', scrub: 0.6 } });
  th.to('.hero-cadre', { scale: 0.84, borderRadius: 36, ease: 'none' }, 0)
    .to('.hero-cadre video', { scale: 1.25, ease: 'none' }, 0)
    .to('.hero .l1', { xPercent: -22, ease: 'none' }, 0)
    .to('.hero .l2', { xPercent: 22, ease: 'none' }, 0)
    .to('.hero-sous,.defile', { opacity: 0, y: -30, ease: 'none', duration: 0.35 }, 0)
    .to('.hero-txt', { opacity: 0, ease: 'none', duration: 0.3 }, 0.7);
  gsap.from('.hero h1 span.l1, .hero h1 span.l2', { yPercent: 60, opacity: 0, duration: 1.1, stagger: 0.12, ease: 'power4.out', delay: 0.15 });
  gsap.from('.hero-sous', { y: 24, opacity: 0, duration: 0.8, delay: 0.7, ease: 'power3.out' });

  /* Bandeau : avance avec le scroll */
  gsap.fromTo('.ruban-piste', { xPercent: 0 }, { xPercent: -33.33, ease: 'none', scrollTrigger: { trigger: '.ruban', start: 'top bottom', end: 'bottom top', scrub: 0.4 } });

  /* 2. Valeurs : une photo et un mot par tranche de scroll */
  var mots = $$('.valeurs span'), photos = $$('.manif-photos img'), compteur = $('#val-n');
  var tv = gsap.timeline({ scrollTrigger: { trigger: '.manif', start: 'top top', end: 'bottom bottom', scrub: 0.5,
    onUpdate: function (st) { compteur.textContent = Math.min(4, Math.floor(st.progress * 4) + 1); } } });
  mots.forEach(function (m, i) {
    if (i) tv.to(photos[i], { clipPath: 'inset(0% 0 0 0)', ease: 'power2.inOut', duration: 0.6 }, i - 0.3);
    tv.to(m, { opacity: 1, x: 18, ease: 'power2.out', duration: 0.4 }, i === 0 ? 0 : i);
    if (i < mots.length - 1) tv.to(m, { opacity: 0.22, x: 0, ease: 'power2.in', duration: 0.3 }, i + 0.7);
  });
  tv.to({}, { duration: 0.3 });

  /* Titres : chaque ligne monte derrière son cache */
  $$('.masque').forEach(function (m) {
    gsap.from(m.firstElementChild, { yPercent: 105, duration: 0.9, ease: 'power4.out',
      scrollTrigger: { trigger: m, start: 'top 90%', toggleActions: 'play none none reverse' } });
  });
  /* Blocs : fondu vers le haut */
  $$('.rev').forEach(function (r, i) {
    gsap.from(r, { y: 50, opacity: 0, duration: 0.8, ease: 'power3.out', delay: r.matches('.chiffres li') ? (i % 3) * 0.08 : 0,
      scrollTrigger: { trigger: r, start: 'top 88%', toggleActions: 'play none none reverse' } });
  });
  $$('.chiffres b i').forEach(function (c) {
    gsap.from(c, { yPercent: 110, duration: 0.9, ease: 'power4.out', scrollTrigger: { trigger: c.parentNode, start: 'top 88%', toggleActions: 'play none none reverse' } });
  });

  /* 4. Président : l'esperluette dérive et tourne, le portrait monte */
  gsap.fromTo('.esperluette', { yPercent: -15, rotate: -10 }, { yPercent: 40, rotate: 14, ease: 'none', scrollTrigger: { trigger: '.pres', start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
  gsap.from('.pres-photo img', { yPercent: 14, scale: 1.08, ease: 'none', scrollTrigger: { trigger: '.pres', start: 'top bottom', end: 'top 20%', scrub: 0.6 } });

  /* 5. Élus : défilement horizontal épinglé (ordinateur) */
  mm.add('(min-width: 901px)', function () {
    var piste = $('.piste'), scene = $('.elus-scene');
    var dist = function () { return Math.max(0, piste.scrollWidth - innerWidth); };
    var pan = gsap.to(piste, { x: function () { return -dist(); }, ease: 'none',
      scrollTrigger: { trigger: scene, start: 'top top', end: function () { return '+=' + dist(); }, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1 } });
    gsap.to('.elus-barre i', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: scene, start: 'top top', end: function () { return '+=' + dist(); }, scrub: 0.3, invalidateOnRefresh: true } });
    $$('.elu').forEach(function (c, i) {
      if (i < 4) gsap.from(c, { y: 90, opacity: 0, rotateY: -28, duration: 0.9, delay: i * 0.08, ease: 'power3.out', scrollTrigger: { trigger: scene, start: 'top 75%', toggleActions: 'play none none reverse' } });
      else gsap.from($('.elu-btn', c), { rotateY: -32, opacity: 0.2, scale: 0.9, transformOrigin: '0% 50%', ease: 'none',
        scrollTrigger: { trigger: c, containerAnimation: pan, start: 'left 100%', end: 'left 72%', scrub: true } });
    });
  });
  mm.add('(max-width: 900px)', function () {
    gsap.utils.toArray('.elu').forEach(function (c, i) {
      gsap.from(c, { y: 50, opacity: 0, duration: 0.6, delay: (i % 2) * 0.08, ease: 'power3.out', scrollTrigger: { trigger: c, start: 'top 92%', toggleActions: 'play none none reverse' } });
    });
  });

  /* 6. En séance : les interventions entrent une à une */
  $$('.interv').forEach(function (a) {
    gsap.from(a, { y: 46, opacity: 0, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: a, start: 'top 90%', toggleActions: 'play none none reverse' } });
  });

  /* 7. Vidéothèque : la section s'élargit en arrivant, les extraits se posent */
  gsap.from('.videos', { scale: 0.9, ease: 'none', scrollTrigger: { trigger: '.videos', start: 'top bottom', end: 'top 25%', scrub: 0.5 } });
  gsap.from('.extrait', { y: 70, opacity: 0, scale: 0.94, duration: 0.8, stagger: 0.07, ease: 'power3.out', scrollTrigger: { trigger: '.extraits', start: 'top 82%', toggleActions: 'play none none reverse' } });

  /* 8. Galerie : deux rangs en sens opposés */
  $$('.rang').forEach(function (r, i) {
    var d = function () { return Math.min(r.scrollWidth / 2, innerWidth * 1.5); };
    gsap.fromTo(r, { x: function () { return i ? -d() : 0; } }, { x: function () { return i ? 0 : -d(); }, ease: 'none',
      scrollTrigger: { trigger: '.galerie', start: 'top bottom', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true } });
  });

  /* 9. Actualités : parallaxe dans le cadre */
  $$('.actu-img img').forEach(function (im) {
    gsap.fromTo(im, { yPercent: -13 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: im.parentNode, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  gsap.from('.actu', { y: 60, opacity: 0, duration: 0.8, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: '.actus-grille', start: 'top 85%', toggleActions: 'play none none reverse' } });
  gsap.from('.autres li', { x: 80, opacity: 0, duration: 0.7, stagger: 0.05, ease: 'power3.out', scrollTrigger: { trigger: '.autres', start: 'top 92%', toggleActions: 'play none none reverse' } });

  /* 10. Contributions : la carte recouverte se rétracte */
  mm.add('(min-width: 901px)', function () {
    var cs = $$('.contrib');
    cs.forEach(function (c, i) {
      if (i === cs.length - 1) return;
      gsap.to($('.contrib-in', c), { scale: 0.93, ease: 'none',
        scrollTrigger: { trigger: cs[i + 1], start: 'top bottom', end: 'top 20%', scrub: true } });
    });
  });

  /* 11. Presse : l'éventail glisse */
  gsap.fromTo('.eventail', { x: function () { return innerWidth * 0.25; } }, { x: function () { return -Math.max(0, $('.eventail').scrollWidth - innerWidth * 0.9); }, ease: 'none',
    scrollTrigger: { trigger: '.eventail', start: 'top bottom', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true } });

  /* 12. Agenda : le trait jaune se dessine */
  $$('.agenda li').forEach(function (l, i) {
    gsap.fromTo(l, { '--trait': '0%' }, { '--trait': '100%', duration: 0.9, delay: i * 0.15, ease: 'power2.out', scrollTrigger: { trigger: '.agenda ol', start: 'top 85%', toggleActions: 'play none none reverse' } });
    gsap.from(l.children, { y: 40, opacity: 0, duration: 0.7, delay: i * 0.15, stagger: 0.06, ease: 'power3.out', scrollTrigger: { trigger: '.agenda ol', start: 'top 85%', toggleActions: 'play none none reverse' } });
  });

  /* 13. Lettre : zoom arrière de l'image */
  gsap.fromTo('.lettre-carte img', { scale: 1.25 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.lettre-carte', start: 'top bottom', end: 'top 25%', scrub: 0.5 } });

  /* 14. Contact : la grande esperluette tourne */
  gsap.fromTo('.contact-amp', { rotate: -18, yPercent: 12 }, { rotate: 8, yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom bottom', scrub: 0.6 } });

  addEventListener('load', function () { ScrollTrigger.refresh(); window.__pret = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
