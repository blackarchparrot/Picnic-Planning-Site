export type FoodCategory =
  | 'breakfast'
  | 'lunch_base'
  | 'lunch_protein'
  | 'lunch_extra'
  | 'drinks'
  | 'evening'
  | 'dessert';

export type SuggestionCategory = 'breakfast' | 'lunch' | 'evening' | 'drinks' | 'dessert' | 'other';
export type SuggestionStatus = 'pending' | 'approved' | 'rejected';
export type VoteDirection = 'up' | 'down';

export interface FoodItem {
  item_id: string;
  name: string;
  category: FoodCategory;
  price: number;
  description: string;
  image_url: string;
  max_qty: number;
  is_shared: boolean;
  active: boolean;
  sort_order: number;
  planned_qty?: number;
  emoji?: string;
}

export interface CombinationImage {
  combo_id: string;
  name: string;
  category: 'lunch' | 'breakfast' | 'evening' | 'platter';
  ingredient_ids: string[];
  image_url: string;
  fallback_image_url: string;
  priority: number;
}

export interface PredefinedPlatter {
  platter_id: string;
  name: string;
  description: string;
  ingredient_ids: string[];
  image_url: string;
  price_override: number | null;
  active: boolean;
  sort_order: number;
}

export interface ResponseRecord {
  uid: string;
  items: Record<string, number>;
  selected_platter_id: string | null;
  estimated_cost: number;
  submitted_at: string;
  updated_at: string;
  edit_count: number;
}

export interface Suggestion {
  suggestion_id: string;
  uid: string;
  name: string;
  category: SuggestionCategory;
  estimated_price: number;
  description: string;
  status: SuggestionStatus;
  created_at: string;
  upvotes: number;
  downvotes: number;
  net_votes: number;
  my_vote: VoteDirection | null;
}

export interface PollSettings {
  voting_open: boolean;
  menu_finalized: boolean;
  allow_multiple_lunch_bases: boolean;
  water_budget: number;
  water_litres: number;
  group_size: number;
  recommended_collection_per_person: number;
  updated_at: string;
}

export interface FoodStat {
  item_id: string;
  name: string;
  category: FoodCategory;
  price: number;
  image_url: string;
  is_shared: boolean;
  votes: number;
  total_qty: number;
  percentage: number;
  projected_cost: number;
}

export interface PlatterStat {
  platter_id: string;
  name: string;
  image_url: string;
  votes: number;
  percentage: number;
}

export interface BudgetSummary {
  water_budget: number;
  water_share_per_person: number;
  group_size: number;
  recommended_collection_per_person: number;
  total_collection: number;
  projected_grand_total: number;
  projected_per_person: number;
  average_meal_cost: number;
  projected_remaining_balance: number;
}

export interface AnonymousSubmissionView {
  short_id: string;
  status: 'submitted' | 'updated';
  items: Record<string, number>;
  selected_platter_id: string | null;
  estimated_cost: number;
  submitted_at: string;
  updated_at: string;
  edit_count: number;
}

export interface LiveStatePayload {
  version: number;
  settings: PollSettings;
  food_items: FoodItem[];
  combination_images: CombinationImage[];
  platters: PredefinedPlatter[];
  total_participants: number;
  response_count: number;
  food_stats: FoodStat[];
  platter_stats: PlatterStat[];
  budget: BudgetSummary;
  suggestions: Suggestion[];
  my_response: ResponseRecord | null;
  server_time: string;
}

export interface AdminOverviewPayload {
  admin_authenticated: boolean;
  admin_configured: boolean;
  food_items: FoodItem[];
  combination_images: CombinationImage[];
  platters: PredefinedPlatter[];
  submissions: AnonymousSubmissionView[];
  settings: PollSettings;
  suggestions: Suggestion[];
  food_stats: FoodStat[];
  platter_stats: PlatterStat[];
  budget: BudgetSummary;
  response_count: number;
}

// Verified generated image assets
export const ASSETS = {
  hero: '/src/assets/images/hero_ramna_picnic_1798215699421.jpg',
  morogPolau: '/src/assets/images/food_morog_polau_1798215697551.jpg',
  breakfastSpread: '/src/assets/images/food_breakfast_spread_1798215700877.jpg',
  juiceDrinks: '/src/assets/images/food_juice_drinks_1798215700087.jpg',
  eveningSnacks: '/src/assets/images/food_evening_snacks_1798215700737.jpg',
  coffeeCups: '/src/assets/images/food_coffee_cups_1798215700738.jpg',
  kacchiBiriyani: '/src/assets/images/dish_kacchi_biriyani_1798216842934.jpg',
  beefKhichuri: '/src/assets/images/dish_beef_khichuri_1798216843672.jpg',
  chinesePlatter: '/src/assets/images/dish_chinese_platter_1798216844617.jpg',
  plainRiceBeef: '/src/assets/images/dish_plain_rice_beef_1798216845213.jpg',
  chickenRoastPulao: '/src/assets/images/dish_chicken_roast_pulao_1798216846903.jpg',
  extrasBoard: '/src/assets/images/dish_dessert_salad_extras_1798216846817.jpg',
} as const;

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  breakfast: 'Breakfast',
  lunch_base: 'Rice & Main Base',
  lunch_protein: 'Main Dishes & Proteins',
  lunch_extra: 'Appetizers & Extras',
  drinks: 'Drinks',
  evening: 'Evening Snacks',
  dessert: 'Desserts',
};

export function formatBDT(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  if (Number.isInteger(rounded)) {
    return `৳${rounded.toLocaleString('en-US')}`;
  }
  return `৳${rounded.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function findBestCombinationImage(
  selectedIngredientIds: string[],
  combos: CombinationImage[],
): CombinationImage | null {
  if (selectedIngredientIds.length === 0 || combos.length === 0) return null;
  const selectedSet = new Set(selectedIngredientIds);
  const lunchCombos = combos.filter((c) => c.category === 'lunch' || c.category === 'platter');

  let best: CombinationImage | null = null;
  let bestScore = -1;

  for (const combo of lunchCombos) {
    if (combo.ingredient_ids.length === 0) continue;
    const matchedCount = combo.ingredient_ids.filter((id) => selectedSet.has(id)).length;
    if (matchedCount === 0) continue;

    const isExact = matchedCount === combo.ingredient_ids.length && matchedCount === selectedIngredientIds.length;
    const allComboIngredientsPresent = matchedCount === combo.ingredient_ids.length;
    const ratio = matchedCount / combo.ingredient_ids.length;

    let score = 0;
    if (isExact) {
      score = 10000 + combo.ingredient_ids.length * 100 + combo.priority;
    } else if (allComboIngredientsPresent) {
      score = 5000 + matchedCount * 100 + combo.priority;
    } else if (ratio >= 0.5 && matchedCount >= 2) {
      score = 1000 + matchedCount * 100 + Math.round(ratio * 50) + combo.priority;
    } else if (combo.ingredient_ids.length === 1 && matchedCount === 1) {
      score = 500 + combo.priority;
    }

    if (score > bestScore && score > 0) {
      bestScore = score;
      best = combo;
    }
  }

  return best;
}

export function computePlatterPrice(platter: PredefinedPlatter, items: FoodItem[]): number {
  if (platter.price_override !== null && platter.price_override >= 0) return platter.price_override;
  const map = new Map(items.map((i) => [i.item_id, i]));
  return platter.ingredient_ids.reduce((acc, id) => acc + (map.get(id)?.price || 0), 0);
}

export function computePersonalCost(
  selectedQtyMap: Record<string, number>,
  items: FoodItem[],
  groupSize: number,
): number {
  const safeSize = Math.max(1, groupSize);
  const map = new Map(items.map((i) => [i.item_id, i]));
  let total = 0;
  for (const [id, qty] of Object.entries(selectedQtyMap)) {
    if (!qty || qty <= 0) continue;
    const item = map.get(id);
    if (!item || !item.active) continue;
    if (item.is_shared) {
      total += (item.price * (item.planned_qty || 1)) / safeSize;
    } else {
      total += item.price * qty;
    }
  }
  return Math.round(total * 100) / 100;
}

export const INITIAL_FOOD_ITEMS: FoodItem[] = [
  // Breakfast (interactive bucket)
  { item_id: 'bread-loaf', name: 'Bread Loaf', category: 'breakfast', price: 50, description: 'Soft sliced milk bread loaf', image_url: ASSETS.breakfastSpread, max_qty: 2, is_shared: false, active: true, sort_order: 1, planned_qty: 4, emoji: '🍞' },
  { item_id: 'egg', name: 'Egg', category: 'breakfast', price: 20, description: 'Fresh boiled picnic egg', image_url: ASSETS.breakfastSpread, max_qty: 2, is_shared: false, active: true, sort_order: 2, planned_qty: 9, emoji: '🥚' },
  { item_id: 'banana', name: 'Banana', category: 'breakfast', price: 10, description: 'Ripe sweet yellow banana', image_url: ASSETS.breakfastSpread, max_qty: 2, is_shared: false, active: true, sort_order: 3, planned_qty: 9, emoji: '🍌' },
  { item_id: 'jam', name: 'Jam Jar', category: 'breakfast', price: 250, description: 'Shared fruit jam jar for bread', image_url: ASSETS.breakfastSpread, max_qty: 1, is_shared: true, active: true, sort_order: 4, planned_qty: 1, emoji: '🍓' },
  { item_id: 'juice', name: 'Juice', category: 'breakfast', price: 30, description: 'Chilled fruit juice pack', image_url: ASSETS.juiceDrinks, max_qty: 1, is_shared: false, active: true, sort_order: 5, planned_qty: 9, emoji: '🧃' },

  // Lunch Category A: Rice & Main Base
  { item_id: 'base-plain-rice', name: 'Plain Rice', category: 'lunch_base', price: 40, description: 'Steamed fluffy white rice', image_url: ASSETS.plainRiceBeef, max_qty: 1, is_shared: false, active: true, sort_order: 10, emoji: '🍚' },
  { item_id: 'base-pulao', name: 'Pulao', category: 'lunch_base', price: 80, description: 'Fragrant chinigura ghee pulao', image_url: ASSETS.chickenRoastPulao, max_qty: 1, is_shared: false, active: true, sort_order: 11, emoji: '🍛' },
  { item_id: 'base-fried-rice', name: 'Fried Rice', category: 'lunch_base', price: 90, description: 'Golden egg & veggie fried rice', image_url: ASSETS.chinesePlatter, max_qty: 1, is_shared: false, active: true, sort_order: 12, emoji: '🍳' },
  { item_id: 'base-khichuri', name: 'Khichuri', category: 'lunch_base', price: 90, description: 'Spiced Bengali bhuna khichuri', image_url: ASSETS.beefKhichuri, max_qty: 1, is_shared: false, active: true, sort_order: 13, emoji: '🥘' },
  { item_id: 'base-kacchi', name: 'Kacchi Biriyani', category: 'lunch_base', price: 220, description: 'Classic Dhaka saffron kacchi', image_url: ASSETS.kacchiBiriyani, max_qty: 1, is_shared: false, active: true, sort_order: 14, emoji: '🍲' },
  { item_id: 'base-chinese-rice', name: 'Chinese Fried Rice', category: 'lunch_base', price: 110, description: 'Wok-tossed Chinese fried rice', image_url: ASSETS.chinesePlatter, max_qty: 1, is_shared: false, active: true, sort_order: 15, emoji: '🥢' },

  // Lunch Category B: Main Dishes / Proteins
  { item_id: 'prot-chicken', name: 'Chicken', category: 'lunch_protein', price: 70, description: 'Homestyle spiced chicken curry', image_url: ASSETS.morogPolau, max_qty: 2, is_shared: false, active: true, sort_order: 20, emoji: '🍗' },
  { item_id: 'prot-beef', name: 'Beef', category: 'lunch_protein', price: 110, description: 'Tender slow-cooked beef pieces', image_url: ASSETS.beefKhichuri, max_qty: 2, is_shared: false, active: true, sort_order: 21, emoji: '🥩' },
  { item_id: 'prot-egg', name: 'Egg', category: 'lunch_protein', price: 25, description: 'Boiled or fried picnic egg', image_url: ASSETS.plainRiceBeef, max_qty: 2, is_shared: false, active: true, sort_order: 22, emoji: '🥚' },
  { item_id: 'prot-chicken-roast', name: 'Chicken Roast', category: 'lunch_protein', price: 95, description: 'Glossy biye-bari chicken roast', image_url: ASSETS.chickenRoastPulao, max_qty: 2, is_shared: false, active: true, sort_order: 23, emoji: '🍗' },
  { item_id: 'prot-chicken-fry', name: 'Chicken Fry', category: 'lunch_protein', price: 75, description: 'Crispy golden fried chicken', image_url: ASSETS.chinesePlatter, max_qty: 2, is_shared: false, active: true, sort_order: 24, emoji: '🍗' },
  { item_id: 'prot-beef-curry', name: 'Beef Curry', category: 'lunch_protein', price: 120, description: 'Rich Dhaka-style beef bhuna', image_url: ASSETS.plainRiceBeef, max_qty: 2, is_shared: false, active: true, sort_order: 25, emoji: '🥘' },
  { item_id: 'prot-grilled-chicken', name: 'Grilled Chicken', category: 'lunch_protein', price: 110, description: 'Smoky spiced grilled quarter', image_url: ASSETS.chickenRoastPulao, max_qty: 2, is_shared: false, active: true, sort_order: 26, emoji: '🔥' },

  // Lunch Category C: Appetizers & Extras
  { item_id: 'ext-salad', name: 'Salad', category: 'lunch_extra', price: 20, description: 'Fresh cucumber, tomato & lime', image_url: ASSETS.extrasBoard, max_qty: 2, is_shared: false, active: true, sort_order: 30, emoji: '🥗' },
  { item_id: 'ext-fries', name: 'French Fries', category: 'lunch_extra', price: 40, description: 'Crispy salted potato fries', image_url: ASSETS.extrasBoard, max_qty: 2, is_shared: false, active: true, sort_order: 31, emoji: '🍟' },
  { item_id: 'ext-chicken-wings', name: 'Crispy Wings', category: 'lunch_extra', price: 60, description: 'Crunchy spiced appetizer bites', image_url: ASSETS.chinesePlatter, max_qty: 2, is_shared: false, active: true, sort_order: 32, emoji: '🍗' },
  { item_id: 'ext-vegetable', name: 'Vegetable', category: 'lunch_extra', price: 30, description: 'Lightly sautéed mixed veggies', image_url: ASSETS.extrasBoard, max_qty: 2, is_shared: false, active: true, sort_order: 33, emoji: '🥦' },
  { item_id: 'ext-pickles', name: 'Pickles', category: 'lunch_extra', price: 15, description: 'Tangy mango achar side', image_url: ASSETS.extrasBoard, max_qty: 2, is_shared: false, active: true, sort_order: 34, emoji: '🫙' },
  { item_id: 'ext-sauce', name: 'Sauce', category: 'lunch_extra', price: 10, description: 'Sweet chili & garlic dip', image_url: ASSETS.extrasBoard, max_qty: 2, is_shared: false, active: true, sort_order: 35, emoji: '🌶️' },

  // Lunch Category D: Drinks
  { item_id: 'drk-soft', name: 'Soft Drinks', category: 'drinks', price: 25, description: 'Chilled sparkling cola or citrus', image_url: ASSETS.juiceDrinks, max_qty: 2, is_shared: false, active: true, sort_order: 40, emoji: '🥤' },
  { item_id: 'drk-water', name: 'Water Bottle', category: 'drinks', price: 20, description: 'Extra chilled personal water bottle', image_url: ASSETS.juiceDrinks, max_qty: 2, is_shared: false, active: true, sort_order: 41, emoji: '💧' },
  { item_id: 'drk-juice', name: 'Mango Juice', category: 'drinks', price: 30, description: 'Cold mango nectar drink', image_url: ASSETS.juiceDrinks, max_qty: 2, is_shared: false, active: true, sort_order: 42, emoji: '🥭' },

  // Evening refreshments
  { item_id: 'snacks', name: 'Snacks', category: 'evening', price: 50, description: 'Crispy singara, samosa & chutney box', image_url: ASSETS.eveningSnacks, max_qty: 2, is_shared: false, active: true, sort_order: 50, planned_qty: 9, emoji: '🥟' },
  { item_id: 'coffee', name: 'Coffee', category: 'evening', price: 20, description: 'Hot creamy milk coffee cup', image_url: ASSETS.coffeeCups, max_qty: 2, is_shared: false, active: true, sort_order: 51, planned_qty: 9, emoji: '☕' },
];

export const INITIAL_COMBINATION_IMAGES: CombinationImage[] = [
  {
    combo_id: 'combo-pulao-roast-egg',
    name: 'Pulao + Chicken Roast + Egg',
    category: 'lunch',
    ingredient_ids: ['base-pulao', 'prot-chicken-roast', 'prot-egg'],
    image_url: ASSETS.chickenRoastPulao,
    fallback_image_url: ASSETS.morogPolau,
    priority: 10,
  },
  {
    combo_id: 'combo-pulao-chicken',
    name: 'Pulao + Chicken',
    category: 'lunch',
    ingredient_ids: ['base-pulao', 'prot-chicken'],
    image_url: ASSETS.morogPolau,
    fallback_image_url: ASSETS.chickenRoastPulao,
    priority: 9,
  },
  {
    combo_id: 'combo-khichuri-beef',
    name: 'Khichuri + Beef',
    category: 'lunch',
    ingredient_ids: ['base-khichuri', 'prot-beef'],
    image_url: ASSETS.beefKhichuri,
    fallback_image_url: ASSETS.beefKhichuri,
    priority: 10,
  },
  {
    combo_id: 'combo-khichuri-beef-curry',
    name: 'Khichuri + Beef Curry',
    category: 'lunch',
    ingredient_ids: ['base-khichuri', 'prot-beef-curry'],
    image_url: ASSETS.beefKhichuri,
    fallback_image_url: ASSETS.beefKhichuri,
    priority: 10,
  },
  {
    combo_id: 'combo-kacchi',
    name: 'Kacchi Biriyani',
    category: 'lunch',
    ingredient_ids: ['base-kacchi'],
    image_url: ASSETS.kacchiBiriyani,
    fallback_image_url: ASSETS.kacchiBiriyani,
    priority: 8,
  },
  {
    combo_id: 'combo-rice-beef-egg',
    name: 'Plain Rice + Beef Curry + Egg',
    category: 'lunch',
    ingredient_ids: ['base-plain-rice', 'prot-beef-curry', 'prot-egg'],
    image_url: ASSETS.plainRiceBeef,
    fallback_image_url: ASSETS.plainRiceBeef,
    priority: 10,
  },
  {
    combo_id: 'combo-chinese-chicken',
    name: 'Chinese Fried Rice + Chicken Fry',
    category: 'lunch',
    ingredient_ids: ['base-chinese-rice', 'prot-chicken-fry'],
    image_url: ASSETS.chinesePlatter,
    fallback_image_url: ASSETS.chinesePlatter,
    priority: 10,
  },
  {
    combo_id: 'combo-fried-rice-chicken',
    name: 'Fried Rice + Chicken Fry',
    category: 'lunch',
    ingredient_ids: ['base-fried-rice', 'prot-chicken-fry'],
    image_url: ASSETS.chinesePlatter,
    fallback_image_url: ASSETS.chinesePlatter,
    priority: 9,
  },
];

export const INITIAL_PLATTERS: PredefinedPlatter[] = [
  {
    platter_id: 'platter-morog-pulao',
    name: 'Morog Pulao Platter',
    description: 'Fragrant ghee pulao crowned with chicken roast, egg, salad, and a chilled soft drink.',
    ingredient_ids: ['base-pulao', 'prot-chicken-roast', 'prot-egg', 'ext-salad', 'drk-soft'],
    image_url: ASSETS.morogPolau,
    price_override: 185,
    active: true,
    sort_order: 1,
  },
  {
    platter_id: 'platter-beef-khichuri',
    name: 'Beef Khichuri Platter',
    description: 'Comforting bhuna khichuri paired with rich beef curry, tangy pickles, and salad.',
    ingredient_ids: ['base-khichuri', 'prot-beef-curry', 'ext-pickles', 'ext-salad'],
    image_url: ASSETS.beefKhichuri,
    price_override: 220,
    active: true,
    sort_order: 2,
  },
  {
    platter_id: 'platter-kacchi',
    name: 'Kacchi Biriyani Platter',
    description: 'Classic Dhaka kacchi biriyani served with egg, cucumber salad, and cold drink.',
    ingredient_ids: ['base-kacchi', 'prot-egg', 'ext-salad', 'drk-soft'],
    image_url: ASSETS.kacchiBiriyani,
    price_override: 260,
    active: true,
    sort_order: 3,
  },
  {
    platter_id: 'platter-chinese',
    name: 'Chinese Platter',
    description: 'Chinese fried rice, crispy chicken fry, golden fries, vegetable, and chili sauce.',
    ingredient_ids: ['base-chinese-rice', 'prot-chicken-fry', 'ext-fries', 'ext-vegetable', 'ext-sauce'],
    image_url: ASSETS.chinesePlatter,
    price_override: 240,
    active: true,
    sort_order: 4,
  },
  {
    platter_id: 'platter-chicken-rice',
    name: 'Chicken Rice Platter',
    description: 'Fluffy plain rice, spiced chicken curry, egg, fresh salad, and pickle.',
    ingredient_ids: ['base-plain-rice', 'prot-chicken', 'prot-egg', 'ext-salad', 'ext-pickles'],
    image_url: ASSETS.plainRiceBeef,
    price_override: 155,
    active: true,
    sort_order: 5,
  },
  {
    platter_id: 'platter-special-mixed',
    name: 'Special Mixed Platter',
    description: 'Festive feast with pulao, chicken roast, beef curry, egg, fries, salad, and drink.',
    ingredient_ids: ['base-pulao', 'prot-chicken-roast', 'prot-beef-curry', 'prot-egg', 'ext-fries', 'ext-salad', 'drk-soft'],
    image_url: ASSETS.chickenRoastPulao,
    price_override: 320,
    active: true,
    sort_order: 6,
  },
];
