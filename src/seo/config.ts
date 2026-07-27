/**
 * Configuration SEO centrale : domaine, pages métiers/types de travaux,
 * helpers JSON-LD. Les pages SEO sont générées statiquement depuis SEO_PAGES
 * (à terme : table Supabase `seo_pages` éditable depuis l'admin).
 */

export const SITE = {
  name: "PrixDeMesTravaux.fr",
  url: "https://www.prixdemestravaux.fr",
  description:
    "Estimez vos travaux en quelques minutes : devis instantané, gratuit et détaillé, puis mise en relation avec des artisans qualifiés près de chez vous.",
  locale: "fr_FR",
};

export interface SeoPage {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  intro: string;
  /** Scénario(s) mis en avant pour le CTA estimation. */
  scenarioIds?: string[];
  /** Métier rattaché. */
  metier?: string;
  /** Fourchettes indicatives affichées (contenu SEO). */
  priceRanges: { label: string; range: string; unit: string }[];
  faq: { question: string; answer: string }[];
}

export const SEO_PAGES: SeoPage[] = [
  {
    slug: "prix-renovation-salle-de-bain",
    title: "Prix rénovation salle de bain",
    metaTitle: "Prix rénovation salle de bain 2026 : tarifs au m² et devis instantané",
    metaDescription:
      "Combien coûte la rénovation d'une salle de bain ? Fourchettes de prix par poste (plomberie, carrelage, sanitaires) et devis instantané gratuit en ligne.",
    h1: "Prix de la rénovation d'une salle de bain",
    intro:
      "Le prix d'une rénovation de salle de bain dépend de la surface, du niveau d'équipement et de l'état de l'existant. Notre moteur de chiffrage calcule un devis détaillé à partir des dimensions réelles de votre pièce : saisissez longueur, largeur et hauteur, choisissez vos travaux, et obtenez une estimation immédiate.",
    scenarioIds: ["renovation-complete-de-salle-de-bain", "installation-de-douche", "installation-de-baignoire"],
    metier: "plomberie",
    priceRanges: [
      { label: "Rénovation complète (4-6 m²)", range: "4 500 – 12 000 €", unit: "forfait" },
      { label: "Remplacement de douche", range: "1 200 – 3 500 €", unit: "forfait" },
      { label: "Pose de carrelage mural", range: "40 – 90 €", unit: "m²" },
      { label: "Plomberie (réseaux eau)", range: "15 – 25 €", unit: "ml" },
    ],
    faq: [
      {
        question: "Quel est le prix moyen d'une rénovation complète de salle de bain ?",
        answer:
          "Comptez entre 4 500 € et 12 000 € pour une salle de bain de 4 à 6 m² en rénovation complète, selon la gamme des équipements et l'ampleur des travaux de plomberie et d'électricité. Notre estimateur calcule un prix précis à partir de vos dimensions.",
      },
      {
        question: "Quelle TVA s'applique aux travaux de salle de bain ?",
        answer:
          "Pour un particulier rénovant un logement achevé depuis plus de 2 ans, la TVA est de 10 %. Pour une construction neuve ou une extension, le taux est de 20 %.",
      },
      {
        question: "Combien de temps durent les travaux ?",
        answer:
          "Une rénovation complète de salle de bain dure généralement de 1 à 3 semaines. Notre devis intègre une estimation de durée calculée à partir des temps de pose de chaque ouvrage.",
      },
    ],
  },
  {
    slug: "prix-electricite-maison",
    title: "Prix électricité maison",
    metaTitle: "Prix d'une installation électrique : rénovation et mise aux normes 2026",
    metaDescription:
      "Tarifs d'une installation électrique complète, d'une remise aux normes ou de la création de circuits. Devis électricité instantané et gratuit.",
    h1: "Prix d'une installation électrique de maison",
    intro:
      "Rénovation complète, remise aux normes NF C 15-100, création de prises ou de circuits spécialisés : le coût dépend du nombre de pièces et de points électriques. Décrivez vos pièces et obtenez un chiffrage immédiat, conforme aux normes par type de pièce.",
    scenarioIds: ["installation-complete-electrique", "remise-aux-normes-installation", "creation-d-une-prise-electrique"],
    metier: "electricite",
    priceRanges: [
      { label: "Installation complète (au m² habitable)", range: "80 – 130 €", unit: "m²" },
      { label: "Remise aux normes tableau", range: "900 – 2 200 €", unit: "forfait" },
      { label: "Création d'une prise", range: "80 – 150 €", unit: "unité" },
      { label: "Pose de luminaires", range: "25 – 80 €", unit: "unité" },
    ],
    faq: [
      {
        question: "Quel budget pour refaire l'électricité d'une maison de 100 m² ?",
        answer:
          "Une rénovation électrique complète coûte généralement entre 8 000 € et 13 000 € pour 100 m², tableau et mise à la terre compris. Le devis instantané détaille chaque poste pièce par pièce.",
      },
      {
        question: "La mise aux normes est-elle obligatoire ?",
        answer:
          "La norme NF C 15-100 s'impose pour toute installation neuve ou rénovation lourde. Notre base intègre les exigences par type de pièce (nombre minimal de prises, circuits dédiés).",
      },
    ],
  },
  {
    slug: "prix-peinture-m2",
    title: "Prix peinture au m²",
    metaTitle: "Prix peinture au m² 2026 : murs, plafonds, boiseries — devis immédiat",
    metaDescription:
      "Prix de la peinture au m² fourniture et pose : murs, plafonds, rénovation de murs abîmés. Calculez votre devis peinture en ligne gratuitement.",
    h1: "Prix de la peinture au m²",
    intro:
      "Le prix de la peinture se calcule sur la surface réelle des murs (périmètre × hauteur, déduction des ouvertures) et des plafonds. Notre moteur applique ce métrage automatiquement à partir de vos dimensions.",
    scenarioIds: ["preparation-et-mise-en-peinture-murs-et-plafonds", "rafraichissement-d-un-mur", "peinture-plafond-simple"],
    metier: "peinture",
    priceRanges: [
      { label: "Peinture murs (2 couches)", range: "20 – 35 €", unit: "m²" },
      { label: "Peinture plafond", range: "25 – 40 €", unit: "m²" },
      { label: "Préparation murs abîmés", range: "10 – 25 €", unit: "m²" },
      { label: "Boiseries / radiateurs", range: "30 – 90 €", unit: "m²" },
    ],
    faq: [
      {
        question: "Comment calculer la surface à peindre ?",
        answer:
          "Surface des murs = périmètre de la pièce × hauteur sous plafond, moins les ouvertures (portes, fenêtres). Notre formulaire fait ce calcul automatiquement à partir de la longueur, largeur et hauteur de chaque pièce.",
      },
      {
        question: "Le prix inclut-il la peinture ?",
        answer:
          "Vous choisissez : fourniture + pose (l'artisan fournit la peinture) ou pose seule (vous fournissez). Le devis s'adapte automatiquement selon le type de forfait de chaque ouvrage.",
      },
    ],
  },
  {
    slug: "prix-carrelage-m2",
    title: "Prix carrelage au m²",
    metaTitle: "Prix pose carrelage au m² 2026 : sol, mural, faïence — devis en ligne",
    metaDescription:
      "Tarif de pose de carrelage au sol et au mur, fourniture comprise ou pose seule. Obtenez un devis carrelage instantané à partir de vos dimensions.",
    h1: "Prix de la pose de carrelage au m²",
    intro:
      "Pose collée au sol, faïence murale, remplacement d'un carreau cassé : les prix varient selon le format et le support. L'estimateur calcule les surfaces sol et murs de chaque pièce et chiffre la préparation, la pose et les finitions.",
    scenarioIds: ["pose-carrelage-sol", "pose-carrelage-mural", "remplacement-carreau-casse"],
    metier: "revetement_sols_murs",
    priceRanges: [
      { label: "Pose carrelage sol", range: "35 – 60 €", unit: "m²" },
      { label: "Pose faïence murale", range: "40 – 70 €", unit: "m²" },
      { label: "Dépose ancien revêtement", range: "15 – 25 €", unit: "m²" },
      { label: "Pose de plinthes", range: "8 – 15 €", unit: "ml" },
    ],
    faq: [
      {
        question: "Quel est le prix de pose du carrelage sans fourniture ?",
        answer:
          "En pose seule, comptez 30 à 50 €/m² selon le format des carreaux et la préparation du support. Choisissez « pose uniquement » dans l'estimateur : seuls les ouvrages compatibles sont retenus.",
      },
    ],
  },
  {
    slug: "prix-plomberie",
    title: "Prix plomberie",
    metaTitle: "Prix plomberie 2026 : installation, remplacement, dépannage — devis gratuit",
    metaDescription:
      "Tarifs plomberie : remplacement WC, installation douche, chauffe-eau, réseaux d'eau. Devis plomberie instantané calculé sur vos dimensions.",
    h1: "Prix des travaux de plomberie",
    intro:
      "Du remplacement d'un WC à la réfection complète des réseaux, notre base de prix couvre la dépose, l'installation des réseaux d'eau et d'évacuation, les équipements sanitaires et les finitions.",
    scenarioIds: ["remplacement-de-wc", "installation-de-douche", "installation-chauffe-eau"],
    metier: "plomberie",
    priceRanges: [
      { label: "Remplacement WC", range: "250 – 600 €", unit: "forfait" },
      { label: "Installation chauffe-eau", range: "600 – 1 500 €", unit: "forfait" },
      { label: "Réseaux eau froide/chaude", range: "15 – 25 €", unit: "ml" },
      { label: "Évacuations PVC", range: "18 – 30 €", unit: "ml" },
    ],
    faq: [
      {
        question: "Combien coûte le remplacement d'un WC ?",
        answer:
          "Entre 250 € et 600 € fourniture et pose, selon le modèle (WC au sol, suspendu) et l'état des évacuations. Le devis détaille dépose, pose et raccordements.",
      },
    ],
  },
  {
    slug: "devis-renovation",
    title: "Devis rénovation",
    metaTitle: "Devis rénovation en ligne : chiffrage instantané pièce par pièce",
    metaDescription:
      "Obtenez un devis de rénovation détaillé en quelques minutes : décrivez vos pièces, leurs dimensions et vos travaux, le chiffrage est immédiat et gratuit.",
    h1: "Votre devis de rénovation en ligne",
    intro:
      "Contrairement aux plateformes de mise en relation classiques, PrixDeMesTravaux.fr calcule votre devis avant tout contact : un chiffrage paramétrique fondé sur les surfaces réelles de vos pièces et une base de prix par corps d'état.",
    priceRanges: [
      { label: "Rénovation légère (rafraîchissement)", range: "200 – 450 €", unit: "m²" },
      { label: "Rénovation intermédiaire", range: "450 – 900 €", unit: "m²" },
      { label: "Rénovation lourde", range: "900 – 1 800 €", unit: "m²" },
    ],
    faq: [
      {
        question: "Le devis est-il vraiment gratuit ?",
        answer:
          "Oui. L'estimation en ligne est gratuite et sans engagement. Vous décidez ensuite de diffuser ou non votre projet aux artisans.",
      },
      {
        question: "Le devis est-il fiable ?",
        answer:
          "Le chiffrage repose sur un métrage exact (surfaces sols, murs nets des ouvertures, périmètres) et une base de prix structurée par métier. Les points nécessitant une validation humaine sont explicitement signalés.",
      },
    ],
  },
  {
    slug: "devis-travaux",
    title: "Devis travaux",
    metaTitle: "Devis travaux en ligne gratuit : estimation immédiate et artisans qualifiés",
    metaDescription:
      "Devis travaux tous corps d'état : électricité, plomberie, peinture, sols, plâtrerie, chauffage. Estimation instantanée puis mise en relation avec 3 artisans max.",
    h1: "Devis travaux tous corps d'état",
    intro:
      "Six corps d'état couverts par notre base de prix : plomberie, électricité, peinture, plâtrerie/isolation, revêtements de sols et murs, chaufferie/aération. Décrivez votre projet une seule fois, recevez un devis structuré par métier et par pièce.",
    priceRanges: [
      { label: "Électricité", range: "80 – 130 €", unit: "m²" },
      { label: "Peinture", range: "20 – 40 €", unit: "m²" },
      { label: "Plâtrerie / isolation", range: "30 – 80 €", unit: "m²" },
      { label: "Chauffage / VMC", range: "1 500 – 12 000 €", unit: "projet" },
    ],
    faq: [
      {
        question: "Comment êtes-vous différents de travaux.com ?",
        answer:
          "Sur les plateformes classiques, vous déposez une demande et attendez que chaque artisan fasse son métré et son devis. Ici, le devis est calculé immédiatement à partir de vos dimensions ; les artisans reçoivent un projet déjà chiffré et qualifié.",
      },
      {
        question: "Combien d'artisans puis-je contacter ?",
        answer:
          "Vous pouvez sélectionner jusqu'à 3 artisans parmi ceux qui ont répondu. Les coordonnées sont débloquées mutuellement à la sélection.",
      },
    ],
  },
  {
    slug: "estimation-travaux",
    title: "Estimation travaux",
    metaTitle: "Estimation de travaux en ligne : calculez le prix de vos travaux gratuitement",
    metaDescription:
      "Estimez le prix de vos travaux en ligne à partir des dimensions de vos pièces. Moteur de chiffrage paramétrique, TVA automatique, devis PDF gratuit.",
    h1: "Estimation de vos travaux en ligne",
    intro:
      "Notre moteur d'estimation calcule pour chaque pièce la surface au sol, la surface de murs nette des ouvertures, le périmètre et le volume, puis applique la base de prix de chaque métier. La TVA (10 %, 20 % ou 5,5 %) est déterminée automatiquement selon votre profil et la nature des travaux.",
    priceRanges: [
      { label: "Studio (rénovation complète)", range: "15 000 – 35 000 €", unit: "projet" },
      { label: "Appartement T3", range: "30 000 – 80 000 €", unit: "projet" },
      { label: "Maison 100 m²", range: "45 000 – 150 000 €", unit: "projet" },
    ],
    faq: [
      {
        question: "Quelles informations dois-je préparer ?",
        answer:
          "La longueur, la largeur et la hauteur de chaque pièce concernée, le nombre d'ouvertures (portes, fenêtres), et la liste des travaux souhaités. Des photos et plans peuvent affiner l'estimation.",
      },
    ],
  },
];

export function getSeoPage(slug: string): SeoPage | undefined {
  return SEO_PAGES.find((p) => p.slug === slug);
}

/* ------------------------------- JSON-LD ---------------------------------- */

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE.name,
    url: SITE.url,
    description: SITE.description,
    areaServed: "FR",
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.name,
    url: SITE.url,
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE.url}/estimation`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function faqJsonLd(faq: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}

export function serviceJsonLd(page: SeoPage) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: page.title,
    description: page.metaDescription,
    provider: { "@type": "Organization", name: SITE.name, url: SITE.url },
    areaServed: "FR",
    url: `${SITE.url}/${page.slug}`,
  };
}
