export type CategoryId = 'All' | 'Burger' | 'Pizza' | 'Chicken' | 'Fries' | 'Drinks';
export type TagFilterId = 'All' | 'Spicy' | 'Veg' | 'Bestseller';
export type OrderType = 'Delivery' | 'Dine-In' | 'Pickup';

export interface Dish {
  id: string;
  name: string;
  category: Exclude<CategoryId, 'All'>;
  price: number;
  description: string;
  tag: string;
  rating: number;
  reviews: number;
  popular: boolean;
  spicy: boolean;
  veg: boolean;
  inStock: boolean;
  image?: string;
  svgVariant: string;
}

export interface SizeOption {
  id: string;
  label: string;
  delta: number;
}

export interface AddonOption {
  id: string;
  label: string;
  delta: number;
}

export interface CartItem {
  key: string;
  dishId: string;
  name: string;
  basePrice: number;
  sizeId: string;
  sizeLabel: string;
  sizeDelta: number;
  addonIds: string[];
  addonLabels: string[];
  addonsDelta: number;
  quantity: number;
}

export interface PromoOffer {
  code: string;
  discountPercent: number;
  title: string;
  description: string;
  minSubtotal?: number;
}

export const PROMO_OFFERS: PromoOffer[] = [
  {
    code: 'MOOD20',
    discountPercent: 20,
    title: '20% Off Good Mood Special',
    description: 'Flat 20% off your entire order with no minimum spend.',
  },
  {
    code: 'FIRST20',
    discountPercent: 20,
    title: '20% Off First Order',
    description: 'Welcome perk for new guests ordering online.',
  },
  {
    code: 'COMBO15',
    discountPercent: 15,
    title: '15% Off Feast & Combos',
    description: 'Save 15% on burgers, pizzas, and sides.',
  },
];

export function formatCurrency(amount: number, currency = '₹'): string {
  const safeAmount = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return `${currency}${safeAmount}`;
}

export function calculateCustomizationUnitPrice(
  basePrice: number,
  sizeDelta: number,
  addonDeltas: number[],
): number {
  const addonsSum = addonDeltas.reduce((acc, d) => acc + d, 0);
  return Math.max(0, basePrice + sizeDelta + addonsSum);
}

export function calculateCustomizationTotal(
  basePrice: number,
  sizeDelta: number,
  addonDeltas: number[],
  quantity: number,
): number {
  const unit = calculateCustomizationUnitPrice(basePrice, sizeDelta, addonDeltas);
  return unit * Math.max(1, Math.floor(quantity));
}

export function buildCartItemKey(dishId: string, sizeId: string, addonIds: string[]): string {
  const sortedAddons = [...addonIds].sort().join(',');
  return `${dishId}::${sizeId}::${sortedAddons}`;
}

export function upsertCartItem(cart: CartItem[], incoming: CartItem): CartItem[] {
  const normalizedKey = buildCartItemKey(incoming.dishId, incoming.sizeId, incoming.addonIds);
  const existingIdx = cart.findIndex((item) => item.key === normalizedKey);
  if (existingIdx >= 0) {
    return cart.map((item, idx) =>
      idx === existingIdx
        ? { ...item, quantity: item.quantity + Math.max(1, incoming.quantity) }
        : item,
    );
  }
  return [...cart, { ...incoming, key: normalizedKey, quantity: Math.max(1, incoming.quantity) }];
}

export function updateCartItemQuantity(cart: CartItem[], key: string, delta: number): CartItem[] {
  return cart
    .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
    .filter((item) => item.quantity > 0);
}

export function validatePromoCode(rawCode: string): {
  valid: boolean;
  code: string;
  discountPercent: number;
  message: string;
} {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) {
    return { valid: false, code: '', discountPercent: 0, message: 'Enter a promo code to apply.' };
  }
  const match = PROMO_OFFERS.find((p) => p.code === clean);
  if (!match) {
    return {
      valid: false,
      code: clean,
      discountPercent: 0,
      message: `Code "${clean}" is not valid. Try MOOD20 or FIRST20.`,
    };
  }
  return {
    valid: true,
    code: match.code,
    discountPercent: match.discountPercent,
    message: `${match.code} applied — ${match.discountPercent}% off!`,
  };
}

export function calculateCartTotals(
  cart: CartItem[],
  promoCode: string | null,
): {
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
  itemCount: number;
} {
  const subtotal = cart.reduce((sum, item) => {
    const unit = item.basePrice + item.sizeDelta + item.addonsDelta;
    return sum + unit * item.quantity;
  }, 0);
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const promo = promoCode ? validatePromoCode(promoCode) : null;
  const discountPercent = promo && promo.valid ? promo.discountPercent : 0;
  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  const total = Math.max(0, subtotal - discountAmount);
  return { subtotal, discountPercent, discountAmount, total, itemCount };
}

export function filterDishes(
  dishes: Dish[],
  opts: {
    query: string;
    category: CategoryId;
    tagFilter: TagFilterId;
    popularOnly: boolean;
  },
): Dish[] {
  const q = opts.query.trim().toLowerCase();
  return dishes.filter((dish) => {
    if (opts.category !== 'All' && dish.category !== opts.category) {
      return false;
    }
    if (opts.tagFilter === 'Spicy' && !dish.spicy) {
      return false;
    }
    if (opts.tagFilter === 'Veg' && !dish.veg) {
      return false;
    }
    if (opts.tagFilter === 'Bestseller' && dish.tag.toLowerCase() !== 'bestseller') {
      return false;
    }
    if (opts.popularOnly && !dish.popular && opts.category === 'All' && !q && opts.tagFilter === 'All') {
      return false;
    }
    if (q) {
      const hay = `${dish.name} ${dish.description} ${dish.category} ${dish.tag}`.toLowerCase();
      if (!hay.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

export function validateCheckoutForm(input: {
  orderType: OrderType;
  customerName: string;
  customerPhone: string;
  address: string;
  tableNumber: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.customerName.trim() || input.customerName.trim().length < 2) {
    errors.customerName = 'Please enter your name (at least 2 characters).';
  }
  const digits = input.customerPhone.replace(/\D/g, '');
  if (digits.length < 7) {
    errors.customerPhone = 'Enter a valid phone number (at least 7 digits).';
  }
  if (input.orderType === 'Delivery' && (!input.address.trim() || input.address.trim().length < 5)) {
    errors.address = 'Please enter your delivery address.';
  }
  if (input.orderType === 'Dine-In' && !input.tableNumber.trim()) {
    errors.tableNumber = 'Please enter your table number.';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function buildWhatsAppOrderMessage(params: {
  restaurantName: string;
  currency: string;
  cart: CartItem[];
  promoCode: string | null;
  orderType: OrderType;
  customerName: string;
  customerPhone: string;
  address: string;
  tableNumber: string;
}): string {
  const totals = calculateCartTotals(params.cart, params.promoCode);
  const lines: string[] = [
    `*New Order — ${params.restaurantName}*`,
    `Order Type: ${params.orderType}`,
    `Customer: ${params.customerName.trim()} (${params.customerPhone.trim()})`,
  ];
  if (params.orderType === 'Delivery') {
    lines.push(`Delivery Address: ${params.address.trim()}`);
  } else if (params.orderType === 'Dine-In') {
    lines.push(`Table No: ${params.tableNumber.trim()}`);
  }
  lines.push('', '*Items:*');
  params.cart.forEach((item, idx) => {
    const unit = item.basePrice + item.sizeDelta + item.addonsDelta;
    const lineTotal = unit * item.quantity;
    const addonsText = item.addonLabels.length ? ` + ${item.addonLabels.join(', ')}` : '';
    lines.push(
      `${idx + 1}. ${item.quantity}x ${item.name} (${item.sizeLabel}${addonsText}) — ${formatCurrency(lineTotal, params.currency)}`,
    );
  });
  lines.push('');
  lines.push(`Subtotal: ${formatCurrency(totals.subtotal, params.currency)}`);
  if (totals.discountAmount > 0 && params.promoCode) {
    lines.push(
      `Discount (${params.promoCode.toUpperCase()} -${totals.discountPercent}%): -${formatCurrency(totals.discountAmount, params.currency)}`,
    );
  }
  lines.push(`*Total Payable: ${formatCurrency(totals.total, params.currency)}*`);
  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = phone.replace(/\D/g, '');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
