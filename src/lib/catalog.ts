export const CATEGORIES = [
  'Fruits et légumes',
  'Frais',
  'Viandes et poissons',
  'Surgelés',
  'Épicerie',
  'Boissons',
  'Hygiène',
  'Entretien',
  'Autre',
] as const

export type Category = (typeof CATEGORIES)[number]

export const UNITS = ['pièce', 'paquet', 'g', 'kg', 'ml', 'L'] as const

/** Unités « au vrac » : on suit plutôt une jauge plein / moitié / presque vide. */
export const GAUGE_UNIT = 'jauge'

export const FILL_LABELS: Record<1 | 2 | 3, string> = { 3: 'Plein', 2: 'Moitié', 1: 'Presque vide' }

/** Lieu proposé d'office pour une catégorie (par « kind » de lieu). */
export function defaultLocationKind(category: string): string {
  switch (category) {
    case 'Surgelés':
      return 'congelateur'
    case 'Frais':
    case 'Viandes et poissons':
      return 'frigo'
    case 'Hygiène':
    case 'Entretien':
      return 'menage'
    case 'Fruits et légumes':
      return 'frigo'
    default:
      return 'placards'
  }
}

/** Déduit une catégorie à partir des tags Open Food Facts. */
export function categoryFromOff(tags: string[] = [], name = ''): Category {
  const t = tags.join(' ') + ' ' + name.toLowerCase()
  const has = (...words: string[]) => words.some((w) => t.includes(w))
  if (has('frozen', 'surgel')) return 'Surgelés'
  if (has('beverages', 'boissons', 'waters', 'juices', 'sodas', 'wines', 'beers', 'coffees', 'teas')) return 'Boissons'
  if (has('meats', 'viandes', 'fishes', 'poissons', 'seafood', 'poultry', 'volaille', 'jambon', 'hams')) return 'Viandes et poissons'
  if (has('dairies', 'dairy', 'laitier', 'cheeses', 'fromages', 'yogurts', 'yaourts', 'milks', 'butters', 'eggs', 'oeufs', 'desserts-lactes', 'cremes', 'fresh-'))
    return 'Frais'
  if (has('fruits', 'vegetables', 'legumes', 'salads')) return 'Fruits et légumes'
  if (has('cleaning', 'detergent', 'lessive', 'vaisselle', 'entretien', 'household')) return 'Entretien'
  if (has('hygiene', 'shampoo', 'shampoing', 'toothpaste', 'dentifrice', 'soap', 'savon', 'cosmetic', 'deodorant'))
    return 'Hygiène'
  if (tags.length || name) return 'Épicerie'
  return 'Autre'
}

export interface StarterProduct {
  name: string
  category: Category
  unit: string
  alwaysInStock?: boolean
}

/** Produits courants proposés à l'assistant de démarrage et dans la saisie manuelle. */
export const STARTER_PRODUCTS: StarterProduct[] = [
  { name: 'Sel', category: 'Épicerie', unit: 'jauge' },
  { name: 'Poivre', category: 'Épicerie', unit: 'jauge' },
  { name: "Huile d'olive", category: 'Épicerie', unit: 'jauge', alwaysInStock: true },
  { name: 'Sucre', category: 'Épicerie', unit: 'jauge' },
  { name: 'Farine', category: 'Épicerie', unit: 'jauge' },
  { name: 'Pâtes', category: 'Épicerie', unit: 'paquet', alwaysInStock: true },
  { name: 'Riz', category: 'Épicerie', unit: 'paquet', alwaysInStock: true },
  { name: 'Café', category: 'Boissons', unit: 'paquet', alwaysInStock: true },
  { name: 'Thé', category: 'Boissons', unit: 'paquet' },
  { name: 'Lait', category: 'Frais', unit: 'pièce', alwaysInStock: true },
  { name: 'Œufs', category: 'Frais', unit: 'pièce', alwaysInStock: true },
  { name: 'Beurre', category: 'Frais', unit: 'pièce', alwaysInStock: true },
  { name: 'Yaourts nature', category: 'Frais', unit: 'pièce' },
  { name: 'Fromage râpé', category: 'Frais', unit: 'paquet' },
  { name: 'Pain de mie', category: 'Épicerie', unit: 'paquet' },
  { name: 'Conserves de tomates', category: 'Épicerie', unit: 'pièce' },
  { name: 'Oignons', category: 'Fruits et légumes', unit: 'pièce' },
  { name: 'Pommes de terre', category: 'Fruits et légumes', unit: 'kg' },
  { name: 'Légumes surgelés', category: 'Surgelés', unit: 'paquet' },
  { name: 'Papier toilette', category: 'Hygiène', unit: 'paquet', alwaysInStock: true },
  { name: 'Dentifrice', category: 'Hygiène', unit: 'pièce' },
  { name: 'Gel douche', category: 'Hygiène', unit: 'jauge' },
  { name: 'Liquide vaisselle', category: 'Entretien', unit: 'jauge', alwaysInStock: true },
  { name: 'Lessive', category: 'Entretien', unit: 'jauge', alwaysInStock: true },
  { name: 'Éponges', category: 'Entretien', unit: 'pièce' },
  { name: 'Sacs poubelle', category: 'Entretien', unit: 'paquet', alwaysInStock: true },
  { name: 'Essuie-tout', category: 'Entretien', unit: 'paquet' },
]

export const AVATAR_COLORS = ['#B69CFF', '#F4A462', '#7FE0BE', '#8FC2FF', '#FF9DB8', '#F2CF6B']
