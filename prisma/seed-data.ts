// ============================================================================
// PAGER'S COFFEE HOUSE — MASTER SEED DATASET (Authentic FB Menu + Rebrand)
// 2nd Floor, GV Square, Casa Milan Subd., Commonwealth Ave, Brgy. Lagro, QC
// ============================================================================

import { BomRecipeRule } from "../lib/bom";

export interface SeedUser {
  id: string;
  name: string;
  email: string;
  role: "OWNER_ADMIN" | "SHIFT_MANAGER" | "CASHIER" | "KDS_STAFF";
  passwordPlain: string;
  pinPlain: string;
  active: boolean;
}

export interface SeedCategory {
  id: string;
  name: string;
  slug: string;
  station: "BARISTA" | "KITCHEN";
  sortOrder: number;
  isActive: boolean;
}

export interface SeedVariant {
  id: string;
  productId: string;
  sku: string;
  label: string;
  size: "S" | "M" | "L" | "REGULAR";
  temp: "HOT" | "ICED" | "BLENDED" | "NA";
  price: number;
  prepStation: "BARISTA" | "KITCHEN";
  prepTimeMin: number;
  isAvailable: boolean;
}

export interface SeedProduct {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  imageUrl?: string;
  dietaryTags: string[];
  isFeatured: boolean;
  isAvailable: boolean;
  sortOrder: number;
  modifierGroupIds: string[];
  variants: SeedVariant[];
}

export interface SeedModifier {
  id: string;
  modifierGroupId: string;
  name: string;
  priceDelta: number;
  isAvailable: boolean;
  isMilkSwap: boolean;
  isDefault: boolean;
  allergenTag?: string;
  sortOrder: number;
}

export interface SeedModifierGroup {
  id: string;
  name: string;
  slug: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  modifiers: SeedModifier[];
}

export interface SeedIngredient {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: "ml" | "g" | "pcs";
  currentStock: number;
  reorderThreshold: number;
  unitCost: number;
  isAvailable: boolean;
}

export const SEED_USERS: SeedUser[] = [
  {
    id: "usr-owner-aria",
    name: "Aria Reyes (Owner)",
    email: "aria@pagerscoffee.ph",
    role: "OWNER_ADMIN",
    passwordPlain: "pagers2026",
    pinPlain: "1111",
    active: true,
  },
  {
    id: "usr-mgr-marco",
    name: "Marco Santos (Shift Mgr)",
    email: "marco@pagerscoffee.ph",
    role: "SHIFT_MANAGER",
    passwordPlain: "pagers2026",
    pinPlain: "2222",
    active: true,
  },
  {
    id: "usr-cashier-bea",
    name: "Bea Cruz (Cashier)",
    email: "bea@pagerscoffee.ph",
    role: "CASHIER",
    passwordPlain: "pagers2026",
    pinPlain: "3333",
    active: true,
  },
  {
    id: "usr-kds-jiro",
    name: "Jiro Tan (Barista / Kitchen)",
    email: "jiro@pagerscoffee.ph",
    role: "KDS_STAFF",
    passwordPlain: "pagers2026",
    pinPlain: "4444",
    active: true,
  },
];

export const SEED_CATEGORIES: SeedCategory[] = [
  { id: "cat-espresso", name: "Espresso", slug: "espresso", station: "BARISTA", sortOrder: 1, isActive: true },
  { id: "cat-cold-brew", name: "Cold Brew", slug: "cold-brew", station: "BARISTA", sortOrder: 2, isActive: true },
  { id: "cat-shakes", name: "Ice-Blended Shakes", slug: "ice-blended-shakes", station: "BARISTA", sortOrder: 3, isActive: true },
  { id: "cat-non-coffee", name: "Non-Coffee (Matcha/Choco)", slug: "non-coffee", station: "BARISTA", sortOrder: 4, isActive: true },
  { id: "cat-iced-tea", name: "Iced Tea & Quenchers", slug: "iced-tea-quenchers", station: "BARISTA", sortOrder: 5, isActive: true },
  { id: "cat-ayurvedic", name: "Hot Ayurvedic Teas", slug: "hot-ayurvedic-teas", station: "BARISTA", sortOrder: 6, isActive: true },
  { id: "cat-wraps", name: "Wraps", slug: "wraps", station: "KITCHEN", sortOrder: 7, isActive: true },
  { id: "cat-quesadillas", name: "Quesadillas", slug: "quesadillas", station: "KITCHEN", sortOrder: 8, isActive: true },
  { id: "cat-nachos", name: "Nachos", slug: "nachos", station: "KITCHEN", sortOrder: 9, isActive: true },
  { id: "cat-salads", name: "Salads", slug: "salads", station: "KITCHEN", sortOrder: 10, isActive: true },
  { id: "cat-cakes", name: "Cakes & Pastries", slug: "cakes", station: "KITCHEN", sortOrder: 11, isActive: true },
];

export const SEED_MODIFIER_GROUPS: SeedModifierGroup[] = [
  {
    id: "mg-milk-swap",
    name: "Milk Choice / Swap",
    slug: "milk-swap",
    minSelect: 1,
    maxSelect: 1,
    isRequired: true,
    modifiers: [
      {
        id: "mod-milk-full",
        modifierGroupId: "mg-milk-swap",
        name: "Full-Cream Milk",
        priceDelta: 0,
        isAvailable: true,
        isMilkSwap: false,
        isDefault: true,
        allergenTag: "Dairy",
        sortOrder: 1,
      },
      {
        id: "mod-milk-nonfat",
        modifierGroupId: "mg-milk-swap",
        name: "Non-Fat Skim Milk",
        priceDelta: 20,
        isAvailable: true,
        isMilkSwap: true,
        isDefault: false,
        allergenTag: "Dairy",
        sortOrder: 2,
      },
      {
        id: "mod-milk-soy",
        modifierGroupId: "mg-milk-swap",
        name: "Japanese Barista Soy Milk",
        priceDelta: 35,
        isAvailable: true,
        isMilkSwap: true,
        isDefault: false,
        allergenTag: "Soy",
        sortOrder: 3,
      },
      {
        id: "mod-milk-oat",
        modifierGroupId: "mg-milk-swap",
        name: "Oat / Rice Milk",
        priceDelta: 35,
        isAvailable: true,
        isMilkSwap: true,
        isDefault: false,
        allergenTag: "Oat",
        sortOrder: 4,
      },
    ],
  },
  {
    id: "mg-extra-syrups",
    name: "Extra Artisanal Syrups",
    slug: "extra-syrups",
    minSelect: 0,
    maxSelect: 4,
    isRequired: false,
    modifiers: [
      { id: "mod-syr-vanilla", modifierGroupId: "mg-extra-syrups", name: "Vanilla Syrup", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 1 },
      { id: "mod-syr-hazelnut", modifierGroupId: "mg-extra-syrups", name: "Roasted Hazelnut", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 2 },
      { id: "mod-syr-caramel", modifierGroupId: "mg-extra-syrups", name: "Salted Caramel", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 3 },
      { id: "mod-syr-almond", modifierGroupId: "mg-extra-syrups", name: "Peppermint Syrup", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 4 },
      { id: "mod-syr-cinnamon", modifierGroupId: "mg-extra-syrups", name: "Pumpkin Spice", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 5 },
      { id: "mod-syr-muscovado", modifierGroupId: "mg-extra-syrups", name: "Negros Muscovado", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 6 },
      { id: "mod-syr-whitechoco", modifierGroupId: "mg-extra-syrups", name: "White Choco Drizzle", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, allergenTag: "Dairy", sortOrder: 7 },
      { id: "mod-syr-condensed", modifierGroupId: "mg-extra-syrups", name: "Extra Condensed Milk", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, allergenTag: "Dairy", sortOrder: 8 },
      { id: "mod-syr-sfvanilla", modifierGroupId: "mg-extra-syrups", name: "Simple Syrup", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 9 },
    ],
  },
  {
    id: "mg-drink-addons",
    name: "Drink Toppings & Add-Ons",
    slug: "drink-addons",
    minSelect: 0,
    maxSelect: 4,
    isRequired: false,
    modifiers: [
      { id: "mod-add-whip", modifierGroupId: "mg-drink-addons", name: "Whipped Cream", priceDelta: 30, isAvailable: true, isMilkSwap: false, isDefault: false, allergenTag: "Dairy", sortOrder: 1 },
      { id: "mod-add-caramel-driz", modifierGroupId: "mg-drink-addons", name: "Caramel Drizzle", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 2 },
      { id: "mod-add-choco-driz", modifierGroupId: "mg-drink-addons", name: "Dark Choco Drizzle", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 3 },
      { id: "mod-add-shot", modifierGroupId: "mg-drink-addons", name: "Extra Espresso Shot", priceDelta: 20, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 4 },
    ],
  },
  {
    id: "mg-food-addons",
    name: "Kitchen Savories Add-Ons",
    slug: "food-addons",
    minSelect: 0,
    maxSelect: 3,
    isRequired: false,
    modifiers: [
      { id: "mod-food-cheese", modifierGroupId: "mg-food-addons", name: "Extra Cheese", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, allergenTag: "Dairy", sortOrder: 1 },
      { id: "mod-food-bacon", modifierGroupId: "mg-food-addons", name: "Extra Bacon", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 2 },
      { id: "mod-food-jalapeno", modifierGroupId: "mg-food-addons", name: "Pickled Jalapeño & Salsa", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 3 },
      { id: "mod-food-aioli", modifierGroupId: "mg-food-addons", name: "Roasted Garlic Aioli", priceDelta: 25, isAvailable: true, isMilkSwap: false, isDefault: false, sortOrder: 4 },
    ],
  },
];

export const SEED_PRODUCTS: SeedProduct[] = [
  // 1. ESPRESSO
  {
    id: "prod-pagers-signature",
    categoryId: "cat-espresso",
    name: "Pager's Signature Latte",
    slug: "pagers-signature-latte",
    description: "Our post-rebrand house icon: double arabica espresso over velvet cream, toasted caramel-vanilla syrup, and sea-salt microfoam.",
    imageUrl: "/images/menu/pagers-signature-latte.jpg",
    dietaryTags: ["Dairy", "Soy-Option", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 0,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-pagers-sig-im", productId: "prod-pagers-signature", sku: "ESP-PGS-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 170, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-pagers-sig-il", productId: "prod-pagers-signature", sku: "ESP-PGS-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 190, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-pagers-sig-hm", productId: "prod-pagers-signature", sku: "ESP-PGS-HM", label: "Hot M (12oz)", size: "M", temp: "HOT", price: 165, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  {
    id: "prod-fairview-latte",
    categoryId: "cat-espresso",
    name: "Fairview Latte",
    slug: "fairview-latte",
    description: "Neighborhood tribute latte blending Negros muscovado, roasted hazelnut, and bold double ristretto.",
    imageUrl: "/images/menu/fairview-latte.jpg",
    dietaryTags: ["Dairy", "Soy-Option", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-fairview-im", productId: "prod-fairview-latte", sku: "ESP-FRV-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 165, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-fairview-il", productId: "prod-fairview-latte", sku: "ESP-FRV-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 185, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  {
    id: "prod-spanish-latte",
    categoryId: "cat-espresso",
    name: "Signature Spanish Latte",
    slug: "signature-spanish-latte",
    description: "Double espresso pulled over velvety textured milk and sweet condensed cream. Our #1 late-night study companion.",
    imageUrl: "/images/menu/spanish-latte.jpg",
    dietaryTags: ["Dairy", "Soy-Option", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 2,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-spanish-hot-s", productId: "prod-spanish-latte", sku: "ESP-SPN-HS", label: "Hot S (8oz)", size: "S", temp: "HOT", price: 155, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
      { id: "var-spanish-hot-m", productId: "prod-spanish-latte", sku: "ESP-SPN-HM", label: "Hot M (12oz)", size: "M", temp: "HOT", price: 170, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-spanish-iced-m", productId: "prod-spanish-latte", sku: "ESP-SPN-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 170, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-spanish-iced-l", productId: "prod-spanish-latte", sku: "ESP-SPN-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 185, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  {
    id: "prod-sea-salt-hazelnut",
    categoryId: "cat-espresso",
    name: "Sea Salt Foam Hazelnut Latte",
    slug: "sea-salt-foam-hazelnut-latte",
    description: "Nutty roasted hazelnut espresso crowned with thick salted cream foam—a fan-favorite signature.",
    imageUrl: "/images/menu/sea-salt-hazelnut.jpg",
    dietaryTags: ["Dairy", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 3,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-sshaz-im", productId: "prod-sea-salt-hazelnut", sku: "ESP-SSH-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 175, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-sshaz-il", productId: "prod-sea-salt-hazelnut", sku: "ESP-SSH-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 195, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  {
    id: "prod-caramel-macchiato",
    categoryId: "cat-espresso",
    name: "Caramel Macchiato",
    slug: "burnt-caramel-macchiato",
    description: "Vanilla-infused milk marked with rich arabica espresso and cross-hatched artisan caramel drizzle.",
    imageUrl: "/images/menu/caramel-macchiato.jpg",
    dietaryTags: ["Dairy", "Soy-Option"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 4,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-carm-hot-m", productId: "prod-caramel-macchiato", sku: "ESP-CRM-HM", label: "Hot M (12oz)", size: "M", temp: "HOT", price: 170, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-carm-iced-m", productId: "prod-caramel-macchiato", sku: "ESP-CRM-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 185, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-carm-iced-l", productId: "prod-caramel-macchiato", sku: "ESP-CRM-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 200, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  {
    id: "prod-midnight-americano",
    categoryId: "cat-espresso",
    name: "Lagro Midnight Americano",
    slug: "lagro-midnight-americano",
    description: "Clean, high-clarity double shot pulled from our medium-dark chocolatey roast over filtered water.",
    imageUrl: "/images/menu/midnight-americano.jpg",
    dietaryTags: ["Vegan", "Zero-Dairy"],
    isFeatured: false,
    isAvailable: true,
    sortOrder: 5,
    modifierGroupIds: ["mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-amer-hot-s", productId: "prod-midnight-americano", sku: "ESP-AMR-HS", label: "Hot S (8oz)", size: "S", temp: "HOT", price: 135, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
      { id: "var-amer-hot-m", productId: "prod-midnight-americano", sku: "ESP-AMR-HM", label: "Hot M (12oz)", size: "M", temp: "HOT", price: 150, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
      { id: "var-amer-iced-l", productId: "prod-midnight-americano", sku: "ESP-AMR-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 165, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
    ],
  },
  // 2. COLD BREW
  {
    id: "prod-lagro-cold-brew",
    categoryId: "cat-cold-brew",
    name: "Creamy Cold Brew",
    slug: "18-hour-cold-brew",
    description: "Slow-steeped for 18 hours in small batches for ultra-low acidity, poured smooth with sweet cream.",
    imageUrl: "/images/menu/creamy-cold-brew.jpg",
    dietaryTags: ["High-Caffeine", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-cb-iced-m", productId: "prod-lagro-cold-brew", sku: "CB-RAW-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 190, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
      { id: "var-cb-iced-l", productId: "prod-lagro-cold-brew", sku: "CB-RAW-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 205, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
    ],
  },
  {
    id: "prod-sweet-cream-cb",
    categoryId: "cat-cold-brew",
    name: "Salted Caramel Foam Cold Brew",
    slug: "sweet-cream-cold-brew",
    description: "18-hour cold brew crowned with whipped sea-salt caramel foam.",
    imageUrl: "/images/menu/salted-caramel-cold-brew.jpg",
    dietaryTags: ["Dairy", "Soy-Option", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 2,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-sccb-iced-m", productId: "prod-sweet-cream-cb", sku: "CB-SCC-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 200, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-sccb-iced-l", productId: "prod-sweet-cream-cb", sku: "CB-SCC-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 215, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  // 3. ICE-BLENDED SHAKES
  {
    id: "prod-java-chip-frappe",
    categoryId: "cat-shakes",
    name: "Yeti Java Chip Espresso Frappe",
    slug: "monster-java-chip-frappe",
    description: "A nod to our Coffee Monster heritage—double espresso blended with Belgian chocolate chips, milk, and mocha fudge.",
    imageUrl: "/images/menu/java-chip-frappe.jpg",
    dietaryTags: ["Dairy", "Soy-Option", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-java-blend-m", productId: "prod-java-chip-frappe", sku: "SHK-JVC-BM", label: "Iced Blended M (12oz)", size: "M", temp: "BLENDED", price: 185, prepStation: "BARISTA", prepTimeMin: 4, isAvailable: true },
      { id: "var-java-blend-l", productId: "prod-java-chip-frappe", sku: "SHK-JVC-BL", label: "Iced Blended L (16oz)", size: "L", temp: "BLENDED", price: 200, prepStation: "BARISTA", prepTimeMin: 4, isAvailable: true },
    ],
  },
  // 4. NON-COFFEE (MATCHA / CHOCO)
  {
    id: "prod-uji-matcha-latte",
    categoryId: "cat-non-coffee",
    name: "Uji Ceremonial Matcha Latte",
    slug: "uji-ceremonial-matcha-latte",
    description: "First-harvest Kyoto Uji matcha hand-whisked to order and poured over silky milk.",
    imageUrl: "/images/menu/uji-matcha-latte.jpg",
    dietaryTags: ["Dairy", "Soy-Option", "Antioxidant"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-matcha-hot-m", productId: "prod-uji-matcha-latte", sku: "NC-MTC-HM", label: "Hot M (12oz)", size: "M", temp: "HOT", price: 185, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-matcha-iced-m", productId: "prod-uji-matcha-latte", sku: "NC-MTC-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 185, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-matcha-iced-l", productId: "prod-uji-matcha-latte", sku: "NC-MTC-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 200, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  {
    id: "prod-belgian-dark-choco",
    categoryId: "cat-non-coffee",
    name: "Peppermint & Dark Choco",
    slug: "belgian-dark-choco",
    description: "70% Belgian couverture melted into steamed milk with cool peppermint notes.",
    imageUrl: "/images/menu/peppermint-dark-choco.jpg",
    dietaryTags: ["Dairy", "Soy-Option"],
    isFeatured: false,
    isAvailable: true,
    sortOrder: 2,
    modifierGroupIds: ["mg-milk-swap", "mg-extra-syrups", "mg-drink-addons"],
    variants: [
      { id: "var-choco-hot-m", productId: "prod-belgian-dark-choco", sku: "NC-CHC-HM", label: "Hot M (12oz)", size: "M", temp: "HOT", price: 170, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-choco-iced-l", productId: "prod-belgian-dark-choco", sku: "NC-CHC-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 185, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  // 5. ICED TEA & QUENCHERS
  {
    id: "prod-passion-hibiscus",
    categoryId: "cat-iced-tea",
    name: "Butterfly Pea Passionfruit Fizz",
    slug: "passionfruit-hibiscus-quencher",
    description: "Vibrant butterfly pea botanical infusion shaken with real passionfruit pulp and citrus zest.",
    imageUrl: "/images/menu/butterfly-pea-fizz.jpg",
    dietaryTags: ["Vegan", "Caffeine-Free", "Herbal"],
    isFeatured: false,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-extra-syrups"],
    variants: [
      { id: "var-hib-iced-m", productId: "prod-passion-hibiscus", sku: "IT-HIB-IM", label: "Iced M (12oz)", size: "M", temp: "ICED", price: 165, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
      { id: "var-hib-iced-l", productId: "prod-passion-hibiscus", sku: "IT-HIB-IL", label: "Iced L (16oz)", size: "L", temp: "ICED", price: 180, prepStation: "BARISTA", prepTimeMin: 2, isAvailable: true },
    ],
  },
  // 6. HOT AYURVEDIC TEAS
  {
    id: "prod-ashwagandha-tulsi",
    categoryId: "cat-ayurvedic",
    name: "Ayurvedic Full Leaf Tea (Calm)",
    slug: "ashwagandha-tulsi-calm",
    description: "Organic holy basil, ashwagandha root, cardamom pods, and chamomile to soothe exam & deadline stress.",
    imageUrl: "/images/menu/ayurvedic-tea.jpg",
    dietaryTags: ["Herbal", "Vegan", "Caffeine-Free"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-extra-syrups"],
    variants: [
      { id: "var-ayur-hot-m", productId: "prod-ashwagandha-tulsi", sku: "AYR-TUL-HM", label: "Hot Pot M (12oz)", size: "M", temp: "HOT", price: 120, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
      { id: "var-ayur-hot-l", productId: "prod-ashwagandha-tulsi", sku: "AYR-TUL-HL", label: "Hot Pot L (16oz)", size: "L", temp: "HOT", price: 135, prepStation: "BARISTA", prepTimeMin: 3, isAvailable: true },
    ],
  },
  // 7. WRAPS (KITCHEN STATION — 3–5 MIN PREP TIMERS)
  {
    id: "prod-chipotle-chicken-wrap",
    categoryId: "cat-wraps",
    name: "BBQ Chicken Study Wrap",
    slug: "grilled-chipotle-chicken-wrap",
    description: "Char-grilled smoky BBQ chicken breast, crisp romaine, cheddar-mozzarella, and garlic aioli in a toasted tortilla.",
    imageUrl: "/images/menu/bbq-chicken-wrap.jpg",
    dietaryTags: ["Dairy", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-food-addons"],
    variants: [
      { id: "var-wrap-chipotle", productId: "prod-chipotle-chicken-wrap", sku: "KIT-WRP-CHP", label: "Toasted Regular Wrap", size: "REGULAR", temp: "HOT", price: 165, prepStation: "KITCHEN", prepTimeMin: 4, isAvailable: true },
    ],
  },
  // 8. QUESADILLAS
  {
    id: "prod-pesto-quesadilla",
    categoryId: "cat-quesadillas",
    name: "4-Cheese & Beef Quesadilla",
    slug: "three-cheese-pesto-quesadilla",
    description: "Pressed tortilla loaded with four melted cheeses, spiced beef, and salsa.",
    imageUrl: "/images/menu/cheese-beef-quesadilla.jpg",
    dietaryTags: ["Dairy", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-food-addons"],
    variants: [
      { id: "var-ques-pesto", productId: "prod-pesto-quesadilla", sku: "KIT-QSD-PST", label: "4-Wedge Skillet Plate", size: "REGULAR", temp: "HOT", price: 175, prepStation: "KITCHEN", prepTimeMin: 5, isAvailable: true },
    ],
  },
  // 9. NACHOS
  {
    id: "prod-overloaded-nachos",
    categoryId: "cat-nachos",
    name: "Pager's Loaded Nachos w/ Queso & Salsa",
    slug: "gv-square-overloaded-nachos",
    description: "Crisp corn tortilla chips (100g) layered with spiced beef, warm queso, pico de gallo, and jalapeños.",
    imageUrl: "/images/menu/nakki-nachos.jpg",
    dietaryTags: ["Dairy", "Shareable"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-food-addons"],
    variants: [
      { id: "var-nachos-beef", productId: "prod-overloaded-nachos", sku: "KIT-NCH-BEF", label: "Shareable Platter", size: "REGULAR", temp: "HOT", price: 180, prepStation: "KITCHEN", prepTimeMin: 4, isAvailable: true },
    ],
  },
  // 10. SALADS
  {
    id: "prod-sesame-kani-salad",
    categoryId: "cat-salads",
    name: "Pager's Kani Mango Salad",
    slug: "sesame-kani-mango-salad",
    description: "Chilled hydroponic greens, kani crabstick, ripe mango, cucumber ribbons, and roasted sesame dressing.",
    imageUrl: "/images/menu/nakki-salad.jpg",
    dietaryTags: ["Fresh", "Light"],
    isFeatured: false,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: ["mg-food-addons"],
    variants: [
      { id: "var-salad-kani", productId: "prod-sesame-kani-salad", sku: "KIT-SLD-KNI", label: "Regular Bowl", size: "REGULAR", temp: "NA", price: 195, prepStation: "KITCHEN", prepTimeMin: 3, isAvailable: true },
    ],
  },
  // 11. CAKES & PASTRIES
  {
    id: "prod-basque-cheesecake",
    categoryId: "cat-cakes",
    name: "Burnt Basque Cheesecake",
    slug: "burnt-basque-cheesecake",
    description: "Caramelized top with a creamy, custardy Philadelphia cream cheese center baked fresh daily.",
    imageUrl: "/images/menu/basque-cheesecake.jpg",
    dietaryTags: ["Dairy", "Best Seller"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 1,
    modifierGroupIds: [],
    variants: [
      { id: "var-cake-basque", productId: "prod-basque-cheesecake", sku: "KIT-CAK-BSQ", label: "Artisan Slice", size: "REGULAR", temp: "NA", price: 175, prepStation: "KITCHEN", prepTimeMin: 2, isAvailable: true },
    ],
  },
  {
    id: "prod-tablea-fudge-cake",
    categoryId: "cat-cakes",
    name: "Midnight Davao Tablea Fudge Cake",
    slug: "midnight-tablea-fudge-cake",
    description: "Moist heirloom Davao cacao sponge layered with dark tablea ganache.",
    imageUrl: "/images/menu/tablea-fudge-cake.jpg",
    dietaryTags: ["Dairy"],
    isFeatured: false,
    isAvailable: true,
    sortOrder: 2,
    modifierGroupIds: [],
    variants: [
      { id: "var-cake-tablea", productId: "prod-tablea-fudge-cake", sku: "KIT-CAK-TBL", label: "Rich Slice", size: "REGULAR", temp: "NA", price: 155, prepStation: "KITCHEN", prepTimeMin: 2, isAvailable: true },
    ],
  },
  {
    id: "prod-pain-au-chocolat",
    categoryId: "cat-cakes",
    name: "Flaky Pain au Chocolat",
    slug: "pain-au-chocolat",
    description: "27-layer French butter pastry filled with dark chocolate batons, warmed to order.",
    imageUrl: "/images/menu/pain-au-chocolat.jpg",
    dietaryTags: ["Dairy", "Pastry"],
    isFeatured: true,
    isAvailable: true,
    sortOrder: 3,
    modifierGroupIds: [],
    variants: [
      { id: "var-pastry-pac", productId: "prod-pain-au-chocolat", sku: "KIT-PST-PAC", label: "Warmed Pastry", size: "REGULAR", temp: "HOT", price: 135, prepStation: "KITCHEN", prepTimeMin: 2, isAvailable: true },
    ],
  },
  {
    id: "prod-choco-cookie",
    categoryId: "cat-cakes",
    name: "Chocolate Dipped Cookie",
    slug: "chocolate-dipped-cookie",
    description: "Soft-baked brown-butter chocolate chip cookie half-dipped in 70% dark couverture.",
    imageUrl: "/images/menu/choco-cookie.jpg",
    dietaryTags: ["Dairy", "Snack"],
    isFeatured: false,
    isAvailable: true,
    sortOrder: 4,
    modifierGroupIds: [],
    variants: [
      { id: "var-pastry-cookie", productId: "prod-choco-cookie", sku: "KIT-PST-CKI", label: "Single Cookie", size: "REGULAR", temp: "NA", price: 95, prepStation: "KITCHEN", prepTimeMin: 1, isAvailable: true },
    ],
  },
];

export const SEED_INGREDIENTS: SeedIngredient[] = [
  { id: "ing-espresso-beans", name: "Mt. Apo House Espresso Beans", sku: "ING-ESP-01", category: "Coffee", unit: "g", currentStock: 8500, reorderThreshold: 2000, unitCost: 1.25, isAvailable: true },
  { id: "ing-cold-brew-conc", name: "18-Hr Cold Brew Concentrate", sku: "ING-CBW-01", category: "Coffee", unit: "ml", currentStock: 12000, reorderThreshold: 3000, unitCost: 0.18, isAvailable: true },
  { id: "ing-milk-full", name: "Full-Cream Barista Milk", sku: "ING-MLK-FC", category: "Dairy & Alt Milk", unit: "ml", currentStock: 24000, reorderThreshold: 6000, unitCost: 0.09, isAvailable: true },
  { id: "ing-milk-nonfat", name: "Non-Fat Skim Milk", sku: "ING-MLK-NF", category: "Dairy & Alt Milk", unit: "ml", currentStock: 8000, reorderThreshold: 2500, unitCost: 0.11, isAvailable: true },
  { id: "ing-milk-soy", name: "Japanese Barista Soy Milk", sku: "ING-MLK-SOY", category: "Dairy & Alt Milk", unit: "ml", currentStock: 4200, reorderThreshold: 3000, unitCost: 0.15, isAvailable: true },
  { id: "ing-condensed-milk", name: "Spanish Sweet Condensed Cream", sku: "ING-MLK-CND", category: "Dairy & Alt Milk", unit: "ml", currentStock: 6500, reorderThreshold: 1500, unitCost: 0.14, isAvailable: true },
  { id: "ing-uji-matcha", name: "Kyoto Uji Ceremonial Matcha", sku: "ING-TEA-MTC", category: "Tea & Cocoa", unit: "g", currentStock: 1400, reorderThreshold: 500, unitCost: 3.8, isAvailable: true },
  { id: "ing-belgian-choco", name: "70% Belgian Dark Couverture", sku: "ING-CHC-70", category: "Tea & Cocoa", unit: "g", currentStock: 3200, reorderThreshold: 800, unitCost: 0.95, isAvailable: true },
  { id: "ing-ayurvedic-herb", name: "Ashwagandha Tulsi Herbal Blend", sku: "ING-TEA-AYR", category: "Tea & Cocoa", unit: "g", currentStock: 950, reorderThreshold: 250, unitCost: 1.6, isAvailable: true },
  { id: "ing-syrup-vanilla", name: "Madagascar Vanilla Syrup", sku: "ING-SYR-VAN", category: "Syrups & Toppings", unit: "ml", currentStock: 3800, reorderThreshold: 1000, unitCost: 0.35, isAvailable: true },
  { id: "ing-syrup-caramel", name: "Artisan Salted Caramel Sauce", sku: "ING-SYR-CRM", category: "Syrups & Toppings", unit: "ml", currentStock: 3400, reorderThreshold: 1000, unitCost: 0.42, isAvailable: true },
  { id: "ing-whip-cream", name: "Whipped Cream Charger Mix", sku: "ING-TOP-WHP", category: "Syrups & Toppings", unit: "g", currentStock: 2600, reorderThreshold: 800, unitCost: 0.38, isAvailable: true },
  { id: "ing-tortilla-wrap", name: "10-Inch Flour Tortilla Wrap", sku: "ING-KIT-TRT", category: "Kitchen", unit: "pcs", currentStock: 64, reorderThreshold: 20, unitCost: 14.0, isAvailable: true },
  { id: "ing-three-cheese", name: "Three-Cheese Mozzarella Cheddar Blend", sku: "ING-KIT-CHS", category: "Kitchen", unit: "g", currentStock: 4800, reorderThreshold: 1500, unitCost: 0.55, isAvailable: true },
  { id: "ing-chicken-breast", name: "Herb Roasted Chicken Breast", sku: "ING-KIT-CHK", category: "Kitchen", unit: "g", currentStock: 5200, reorderThreshold: 1500, unitCost: 0.48, isAvailable: true },
  { id: "ing-spiced-beef", name: "Tex-Mex Ground Beef Picadillo", sku: "ING-KIT-BEF", category: "Kitchen", unit: "g", currentStock: 3900, reorderThreshold: 1200, unitCost: 0.58, isAvailable: true },
  { id: "ing-smoked-bacon", name: "Smoked Honeycured Bacon Bits", sku: "ING-KIT-BCN", category: "Kitchen", unit: "g", currentStock: 1100, reorderThreshold: 1200, unitCost: 0.75, isAvailable: true },
  { id: "ing-nacho-chips", name: "Crisp Corn Tortilla Chips", sku: "ING-KIT-NCH", category: "Kitchen", unit: "g", currentStock: 4500, reorderThreshold: 1200, unitCost: 0.32, isAvailable: true },
  { id: "ing-salad-greens", name: "Hydroponic Romaine & Mixed Greens", sku: "ING-KIT-GRN", category: "Kitchen", unit: "g", currentStock: 2100, reorderThreshold: 800, unitCost: 0.36, isAvailable: true },
  { id: "ing-cake-basque", name: "Burnt Basque Cheesecake Slice", sku: "ING-CAK-BSQ", category: "Bakery", unit: "pcs", currentStock: 18, reorderThreshold: 6, unitCost: 68.0, isAvailable: true },
  { id: "ing-cake-tablea", name: "Davao Tablea Fudge Cake Slice", sku: "ING-CAK-TBL", category: "Bakery", unit: "pcs", currentStock: 16, reorderThreshold: 6, unitCost: 58.0, isAvailable: true },
  { id: "ing-cup-12oz", name: "12oz Pager's Cup & Lid Set", sku: "ING-PKG-12", category: "Packaging", unit: "pcs", currentStock: 420, reorderThreshold: 100, unitCost: 4.5, isAvailable: true },
  { id: "ing-cup-16oz", name: "16oz Pager's Cup & Lid Set", sku: "ING-PKG-16", category: "Packaging", unit: "pcs", currentStock: 380, reorderThreshold: 100, unitCost: 5.2, isAvailable: true },
];

export const SEED_BOM_RECIPES: BomRecipeRule[] = [
  // Spanish Latte Iced L
  { id: "rec-spn-il-esp", variantId: "var-spanish-iced-l", ingredientId: "ing-espresso-beans", ingredientName: "Mt. Apo House Espresso Beans", unit: "g", quantity: 18, unitCost: 1.25 },
  { id: "rec-spn-il-mlk", variantId: "var-spanish-iced-l", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 220, unitCost: 0.09 },
  { id: "rec-spn-il-cnd", variantId: "var-spanish-iced-l", ingredientId: "ing-condensed-milk", ingredientName: "Spanish Sweet Condensed Cream", unit: "ml", quantity: 40, unitCost: 0.14 },
  { id: "rec-spn-il-cup", variantId: "var-spanish-iced-l", ingredientId: "ing-cup-16oz", ingredientName: "16oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 5.2 },

  // Pager's Signature Iced L
  { id: "rec-pgs-il-esp", variantId: "var-pagers-sig-il", ingredientId: "ing-espresso-beans", ingredientName: "Mt. Apo House Espresso Beans", unit: "g", quantity: 18, unitCost: 1.25 },
  { id: "rec-pgs-il-mlk", variantId: "var-pagers-sig-il", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 220, unitCost: 0.09 },
  { id: "rec-pgs-il-cup", variantId: "var-pagers-sig-il", ingredientId: "ing-cup-16oz", ingredientName: "16oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 5.2 },

  // Spanish Latte Iced M & Hot M
  { id: "rec-spn-im-esp", variantId: "var-spanish-iced-m", ingredientId: "ing-espresso-beans", ingredientName: "Mt. Apo House Espresso Beans", unit: "g", quantity: 18, unitCost: 1.25 },
  { id: "rec-spn-im-mlk", variantId: "var-spanish-iced-m", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 180, unitCost: 0.09 },
  { id: "rec-spn-im-cnd", variantId: "var-spanish-iced-m", ingredientId: "ing-condensed-milk", ingredientName: "Spanish Sweet Condensed Cream", unit: "ml", quantity: 30, unitCost: 0.14 },
  { id: "rec-spn-im-cup", variantId: "var-spanish-iced-m", ingredientId: "ing-cup-12oz", ingredientName: "12oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 4.5 },

  { id: "rec-spn-hm-esp", variantId: "var-spanish-hot-m", ingredientId: "ing-espresso-beans", ingredientName: "Mt. Apo House Espresso Beans", unit: "g", quantity: 18, unitCost: 1.25 },
  { id: "rec-spn-hm-mlk", variantId: "var-spanish-hot-m", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 180, unitCost: 0.09 },
  { id: "rec-spn-hm-cnd", variantId: "var-spanish-hot-m", ingredientId: "ing-condensed-milk", ingredientName: "Spanish Sweet Condensed Cream", unit: "ml", quantity: 30, unitCost: 0.14 },
  { id: "rec-spn-hm-cup", variantId: "var-spanish-hot-m", ingredientId: "ing-cup-12oz", ingredientName: "12oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 4.5 },

  // Caramel Macchiato Iced L
  { id: "rec-crm-il-esp", variantId: "var-carm-iced-l", ingredientId: "ing-espresso-beans", ingredientName: "Mt. Apo House Espresso Beans", unit: "g", quantity: 18, unitCost: 1.25 },
  { id: "rec-crm-il-mlk", variantId: "var-carm-iced-l", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 220, unitCost: 0.09 },
  { id: "rec-crm-il-syr", variantId: "var-carm-iced-l", ingredientId: "ing-syrup-caramel", ingredientName: "Artisan Salted Caramel Sauce", unit: "ml", quantity: 25, unitCost: 0.42 },
  { id: "rec-crm-il-cup", variantId: "var-carm-iced-l", ingredientId: "ing-cup-16oz", ingredientName: "16oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 5.2 },

  // Uji Matcha Latte Hot M, Iced M & Iced L
  { id: "rec-mtc-hm-mtc", variantId: "var-matcha-hot-m", ingredientId: "ing-uji-matcha", ingredientName: "Kyoto Uji Ceremonial Matcha", unit: "g", quantity: 4, unitCost: 3.8 },
  { id: "rec-mtc-hm-mlk", variantId: "var-matcha-hot-m", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 180, unitCost: 0.09 },
  { id: "rec-mtc-hm-cup", variantId: "var-matcha-hot-m", ingredientId: "ing-cup-12oz", ingredientName: "12oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 4.5 },

  { id: "rec-mtc-im-mtc", variantId: "var-matcha-iced-m", ingredientId: "ing-uji-matcha", ingredientName: "Kyoto Uji Ceremonial Matcha", unit: "g", quantity: 4, unitCost: 3.8 },
  { id: "rec-mtc-im-mlk", variantId: "var-matcha-iced-m", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 180, unitCost: 0.09 },
  { id: "rec-mtc-im-cup", variantId: "var-matcha-iced-m", ingredientId: "ing-cup-12oz", ingredientName: "12oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 4.5 },

  { id: "rec-mtc-il-mtc", variantId: "var-matcha-iced-l", ingredientId: "ing-uji-matcha", ingredientName: "Kyoto Uji Ceremonial Matcha", unit: "g", quantity: 6, unitCost: 3.8 },
  { id: "rec-mtc-il-mlk", variantId: "var-matcha-iced-l", ingredientId: "ing-milk-full", ingredientName: "Full-Cream Barista Milk", unit: "ml", quantity: 220, unitCost: 0.09 },
  { id: "rec-mtc-il-cup", variantId: "var-matcha-iced-l", ingredientId: "ing-cup-16oz", ingredientName: "16oz Pager's Cup & Lid Set", unit: "pcs", quantity: 1, unitCost: 5.2 },

  // BBQ Chicken Wrap
  { id: "rec-wrp-trt", variantId: "var-wrap-chipotle", ingredientId: "ing-tortilla-wrap", ingredientName: "10-Inch Flour Tortilla Wrap", unit: "pcs", quantity: 1, unitCost: 14.0 },
  { id: "rec-wrp-chk", variantId: "var-wrap-chipotle", ingredientId: "ing-chicken-breast", ingredientName: "Herb Roasted Chicken Breast", unit: "g", quantity: 90, unitCost: 0.48 },
  { id: "rec-wrp-chs", variantId: "var-wrap-chipotle", ingredientId: "ing-three-cheese", ingredientName: "Three-Cheese Mozzarella Cheddar Blend", unit: "g", quantity: 35, unitCost: 0.55 },

  // Quesadilla
  { id: "rec-qsd-trt", variantId: "var-ques-pesto", ingredientId: "ing-tortilla-wrap", ingredientName: "10-Inch Flour Tortilla Wrap", unit: "pcs", quantity: 1, unitCost: 14.0 },
  { id: "rec-qsd-chk", variantId: "var-ques-pesto", ingredientId: "ing-chicken-breast", ingredientName: "Herb Roasted Chicken Breast", unit: "g", quantity: 80, unitCost: 0.48 },
  { id: "rec-qsd-chs", variantId: "var-ques-pesto", ingredientId: "ing-three-cheese", ingredientName: "Three-Cheese Mozzarella Cheddar Blend", unit: "g", quantity: 65, unitCost: 0.55 },

  // Nachos
  { id: "rec-nch-chp", variantId: "var-nachos-beef", ingredientId: "ing-nacho-chips", ingredientName: "Crisp Corn Tortilla Chips", unit: "g", quantity: 110, unitCost: 0.32 },
  { id: "rec-nch-bef", variantId: "var-nachos-beef", ingredientId: "ing-spiced-beef", ingredientName: "Tex-Mex Ground Beef Picadillo", unit: "g", quantity: 85, unitCost: 0.58 },
  { id: "rec-nch-chs", variantId: "var-nachos-beef", ingredientId: "ing-three-cheese", ingredientName: "Three-Cheese Mozzarella Cheddar Blend", unit: "g", quantity: 50, unitCost: 0.55 },

  // Cakes
  { id: "rec-cak-bsq", variantId: "var-cake-basque", ingredientId: "ing-cake-basque", ingredientName: "Burnt Basque Cheesecake Slice", unit: "pcs", quantity: 1, unitCost: 68.0 },
  { id: "rec-cak-tbl", variantId: "var-cake-tablea", ingredientId: "ing-cake-tablea", ingredientName: "Davao Tablea Fudge Cake Slice", unit: "pcs", quantity: 1, unitCost: 58.0 },

  // MODIFIER OVERRIDES (`replacesIngredientId: "ing-milk-full"`)
  {
    id: "rec-mod-soy-override",
    modifierId: "mod-milk-soy",
    ingredientId: "ing-milk-soy",
    ingredientName: "Japanese Barista Soy Milk",
    unit: "ml",
    quantity: 200,
    unitCost: 0.15,
    replacesIngredientId: "ing-milk-full",
  },
  {
    id: "rec-mod-nonfat-override",
    modifierId: "mod-milk-nonfat",
    ingredientId: "ing-milk-nonfat",
    ingredientName: "Non-Fat Skim Milk",
    unit: "ml",
    quantity: 200,
    unitCost: 0.11,
    replacesIngredientId: "ing-milk-full",
  },
  // Extra Add-On Modifiers
  {
    id: "rec-mod-extra-shot",
    modifierId: "mod-add-shot",
    ingredientId: "ing-espresso-beans",
    ingredientName: "Mt. Apo House Espresso Beans",
    unit: "g",
    quantity: 9,
    unitCost: 1.25,
  },
  {
    id: "rec-mod-whip",
    modifierId: "mod-add-whip",
    ingredientId: "ing-whip-cream",
    ingredientName: "Whipped Cream Charger Mix",
    unit: "g",
    quantity: 30,
    unitCost: 0.38,
  },
  {
    id: "rec-mod-food-cheese",
    modifierId: "mod-food-cheese",
    ingredientId: "ing-three-cheese",
    ingredientName: "Three-Cheese Mozzarella Cheddar Blend",
    unit: "g",
    quantity: 30,
    unitCost: 0.55,
  },
  {
    id: "rec-mod-food-bacon",
    modifierId: "mod-food-bacon",
    ingredientId: "ing-smoked-bacon",
    ingredientName: "Smoked Honeycured Bacon Bits",
    unit: "g",
    quantity: 25,
    unitCost: 0.75,
  },
];

export const SEED_DINING_TABLES = [
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `tbl-indoor-${i + 1}`,
    code: `T${i + 1}`,
    name: `Indoor T${i + 1}`,
    zone: "INDOOR" as const,
    capacity: i % 2 === 0 ? 4 : 2,
    isActive: true,
  })),
  ...Array.from({ length: 5 }, (_, i) => ({
    id: `tbl-outdoor-${i + 1}`,
    code: `O${i + 1}`,
    name: `Outdoor O${i + 1}`,
    zone: "OUTDOOR" as const,
    capacity: 4,
    isActive: true,
  })),
  ...Array.from({ length: 4 }, (_, i) => ({
    id: `tbl-study-${i + 1}`,
    code: `SB${i + 1}`,
    name: `Study Bar ${i + 1}`,
    zone: "STUDY_BAR" as const,
    capacity: 1,
    isActive: true,
  })),
];

export interface SeedPromotion {
  id: string;
  name: string;
  code: string;
  description: string;
  type: "PERCENTAGE" | "FIXED_AMOUNT" | "BUNDLE_COMBO" | "PAGERS_DAY";
  discountValue: number;
  rulesJson: {
    minSpendPhp?: number;
    badgeText?: string;
    requiresFoodAndDrink?: boolean;
  };
  scheduleJson: {
    daysOfWeek?: number[];
    startHourPht?: number;
    endHourPht?: number;
    isPagersDay?: boolean;
  };
  isActive: boolean;
}

export const SEED_PROMOTIONS: SeedPromotion[] = [
  {
    id: "promo-pagers-day",
    name: "Pager's Day Anniversary Special",
    code: "PAGERSDAY",
    description: "₱35 OFF when your cart includes at least one Large Espresso or Matcha drink.",
    type: "PAGERS_DAY" as const,
    discountValue: 35,
    rulesJson: { minSpendPhp: 175, badgeText: "Pager's Day Promo" },
    scheduleJson: { daysOfWeek: [1, 2, 3, 4, 5, 6], startHourPht: 9, endHourPht: 3, isPagersDay: true },
    isActive: true,
  },
  {
    id: "promo-smile-card",
    name: "Smile Card Student Discount (₱30 OFF)",
    code: "SMILECARD30",
    description: "₱30 OFF any Large beverage — School ID or Smile Card verification required at pickup.",
    type: "FIXED_AMOUNT" as const,
    discountValue: 30,
    rulesJson: { minSpendPhp: 160, badgeText: "Smile Card Student Deal" },
    scheduleJson: { daysOfWeek: [1, 2, 3, 4, 5, 6], startHourPht: 9, endHourPht: 3 },
    isActive: true,
  },
  {
    id: "promo-late-night-bundle",
    name: "Late-Night Study Bundle (10 PM – 2 AM)",
    code: "NIGHTSTUDY",
    description: "₱40 OFF when pairing any Espresso/Cold Brew drink with a Wrap or Quesadilla between 10:00 PM and 2:00 AM.",
    type: "BUNDLE_COMBO" as const,
    discountValue: 40,
    rulesJson: { minSpendPhp: 300, requiresFoodAndDrink: true },
    scheduleJson: { daysOfWeek: [1, 2, 3, 4, 5, 6], startHourPht: 22, endHourPht: 2, isPagersDay: false },
    isActive: true,
  },
  {
    id: "promo-lagro-neighbor",
    name: "Casa Milan & Lagro Resident 10% Off",
    code: "CASAMILAN10",
    description: "10% community discount on orders ₱250 and above.",
    type: "PERCENTAGE" as const,
    discountValue: 10,
    rulesJson: { minSpendPhp: 250 },
    scheduleJson: { daysOfWeek: [1, 2, 3, 4, 5, 6], startHourPht: 9, endHourPht: 23 },
    isActive: true,
  },
];

export interface SeedCustomer {
  id: string;
  email: string;
  phone: string;
  name: string;
  passwordPlain: string;
  qrToken: string;
  pointsBalance: number;
  stampCount: number;
  lifetimeStamps: number;
  freeDrinkVouchers: number;
  studentStatus: "NONE" | "PENDING" | "STUDENT_VERIFIED" | "REJECTED";
  schoolName?: string;
  studentIdNo?: string;
  lifetimeSpend: number;
  visitCount: number;
}

export const SEED_CUSTOMERS: SeedCustomer[] = [
  {
    id: "cust-kyle",
    email: "kyle@feu.edu.ph",
    phone: "09178823410",
    name: "Kyle Mendoza",
    passwordPlain: "coffee2026",
    qrToken: "PG-LOYAL-09178823410",
    pointsBalance: 34,
    stampCount: 6,
    lifetimeStamps: 14,
    freeDrinkVouchers: 1,
    studentStatus: "STUDENT_VERIFIED",
    schoolName: "FEU NRMF / Diliman",
    studentIdNo: "FEU-2024-8821",
    lifetimeSpend: 4850,
    visitCount: 19,
  },
  {
    id: "cust-clarisse",
    email: "clarisse@pagers.ph",
    phone: "09185549012",
    name: "Clarisse Dizon",
    passwordPlain: "coffee2026",
    qrToken: "PG-LOYAL-09185549012",
    pointsBalance: 52,
    stampCount: 3,
    lifetimeStamps: 11,
    freeDrinkVouchers: 0,
    studentStatus: "NONE",
    lifetimeSpend: 7420,
    visitCount: 28,
  },
  {
    id: "cust-miguel",
    email: "miguel@pagers.ph",
    phone: "09982210443",
    name: "Miguel Soriano",
    passwordPlain: "coffee2026",
    qrToken: "PG-LOYAL-09982210443",
    pointsBalance: 18,
    stampCount: 7,
    lifetimeStamps: 7,
    freeDrinkVouchers: 0,
    studentStatus: "PENDING",
    schoolName: "UP Diliman",
    studentIdNo: "UPD-2025-4410",
    lifetimeSpend: 2910,
    visitCount: 11,
  },
];

export const SEED_WIFI_VOUCHERS = [
  { id: "wifi-01", code: "PG-STUDY-884A", durationMinutes: 120, batchName: "2-Hr Study Hub Pool", assignedOrderId: "ord-seed-001", isUsed: true },
  { id: "wifi-02", code: "PG-STUDY-921B", durationMinutes: 120, batchName: "2-Hr Study Hub Pool", assignedOrderId: "ord-seed-002", isUsed: true },
  { id: "wifi-03", code: "PG-STUDY-447C", durationMinutes: 120, batchName: "2-Hr Study Hub Pool", assignedOrderId: null, isUsed: false },
  { id: "wifi-04", code: "PG-STUDY-509D", durationMinutes: 120, batchName: "2-Hr Study Hub Pool", assignedOrderId: null, isUsed: false },
  { id: "wifi-05", code: "PG-STUDY-612E", durationMinutes: 120, batchName: "2-Hr Study Hub Pool", assignedOrderId: null, isUsed: false },
  { id: "wifi-06", code: "PG-STUDY-738F", durationMinutes: 120, batchName: "2-Hr Study Hub Pool", assignedOrderId: null, isUsed: false },
  { id: "wifi-07", code: "PG-NIGHT-994X", durationMinutes: 240, batchName: "4-Hr Midnight Crammer", assignedOrderId: null, isUsed: false },
  { id: "wifi-08", code: "PG-NIGHT-815Z", durationMinutes: 240, batchName: "4-Hr Midnight Crammer", assignedOrderId: null, isUsed: false },
];
