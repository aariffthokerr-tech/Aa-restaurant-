import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCustomizationUnitPrice,
  calculateCustomizationTotal,
  upsertCartItem,
  updateCartItemQuantity,
  validatePromoCode,
  calculateCartTotals,
  filterDishes,
  validateCheckoutForm,
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  type Dish,
  type CartItem,
} from './menuLogic';

const sampleDishes: Dish[] = [
  {
    id: 'burger-1',
    name: 'Smoky Smash Burger',
    category: 'Burger',
    price: 249,
    description: 'Double seared patties with aged cheddar.',
    tag: 'Bestseller',
    rating: 4.9,
    reviews: 214,
    popular: true,
    spicy: false,
    veg: false,
    inStock: true,
    svgVariant: 'burger',
  },
  {
    id: 'fries-1',
    name: 'Peri-Peri Fries',
    category: 'Fries',
    price: 149,
    description: 'Crispy golden fries with spicy seasoning.',
    tag: 'Veg',
    rating: 4.7,
    reviews: 198,
    popular: true,
    spicy: true,
    veg: true,
    inStock: true,
    svgVariant: 'fries',
  },
  {
    id: 'pizza-2',
    name: 'Charred Margherita',
    category: 'Pizza',
    price: 319,
    description: 'Wood-fired sourdough with fresh basil.',
    tag: 'Veg',
    rating: 4.7,
    reviews: 95,
    popular: false,
    spicy: false,
    veg: true,
    inStock: true,
    svgVariant: 'pizza',
  },
];

test('customization pricing sums base, size, addons, and quantity', () => {
  assert.equal(calculateCustomizationUnitPrice(249, 50, [30, 20]), 349);
  assert.equal(calculateCustomizationTotal(249, 50, [30, 20], 2), 698);
  assert.equal(calculateCustomizationTotal(199, 0, [], 1), 199);
});

test('cart merges identical customizations regardless of addon selection order', () => {
  const first: CartItem = {
    key: '',
    dishId: 'burger-1',
    name: 'Smoky Smash Burger',
    basePrice: 249,
    sizeId: 'large',
    sizeLabel: 'Large',
    sizeDelta: 50,
    addonIds: ['dip', 'cheese'],
    addonLabels: ['Peri-Peri Dip', 'Extra Cheese'],
    addonsDelta: 50,
    quantity: 1,
  };
  const second: CartItem = {
    ...first,
    addonIds: ['cheese', 'dip'],
    quantity: 2,
  };
  let cart = upsertCartItem([], first);
  cart = upsertCartItem(cart, second);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 3);

  const reduced = updateCartItemQuantity(cart, cart[0].key, -3);
  assert.equal(reduced.length, 0);
});

test('promo validation and cart total calculation', () => {
  const valid = validatePromoCode(' mood20 ');
  assert.equal(valid.valid, true);
  assert.equal(valid.discountPercent, 20);

  const invalid = validatePromoCode('BADCODE');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.discountPercent, 0);

  const item: CartItem = {
    key: 'burger-1::regular::',
    dishId: 'burger-1',
    name: 'Smoky Smash Burger',
    basePrice: 250,
    sizeId: 'regular',
    sizeLabel: 'Regular',
    sizeDelta: 0,
    addonIds: [],
    addonLabels: [],
    addonsDelta: 0,
    quantity: 2,
  };
  const totals = calculateCartTotals([item], 'MOOD20');
  assert.equal(totals.subtotal, 500);
  assert.equal(totals.discountAmount, 100);
  assert.equal(totals.total, 400);
  assert.equal(totals.itemCount, 2);
});

test('dish filtering handles category, tag filter, query, and popular-only toggle', () => {
  const popularOnly = filterDishes(sampleDishes, {
    query: '',
    category: 'All',
    tagFilter: 'All',
    popularOnly: true,
  });
  assert.equal(popularOnly.length, 2);

  const allVeg = filterDishes(sampleDishes, {
    query: '',
    category: 'All',
    tagFilter: 'Veg',
    popularOnly: true,
  });
  assert.equal(allVeg.length, 2);

  const searchMargherita = filterDishes(sampleDishes, {
    query: 'margherita',
    category: 'All',
    tagFilter: 'All',
    popularOnly: true,
  });
  assert.equal(searchMargherita.length, 1);
  assert.equal(searchMargherita[0].id, 'pizza-2');
});

test('checkout validation enforces required customer fields per order type', () => {
  const invalidDelivery = validateCheckoutForm({
    orderType: 'Delivery',
    customerName: 'A',
    customerPhone: '123',
    address: '',
    tableNumber: '',
  });
  assert.equal(invalidDelivery.valid, false);
  assert.ok(invalidDelivery.errors.customerName);
  assert.ok(invalidDelivery.errors.customerPhone);
  assert.ok(invalidDelivery.errors.address);

  const validDineIn = validateCheckoutForm({
    orderType: 'Dine-In',
    customerName: 'Arif',
    customerPhone: '9876543210',
    address: '',
    tableNumber: 'T-04',
  });
  assert.equal(validDineIn.valid, true);
});

test('WhatsApp order receipt formatting and URL encoding', () => {
  const item: CartItem = {
    key: 'burger-1::large::cheese',
    dishId: 'burger-1',
    name: 'Smoky Smash Burger',
    basePrice: 249,
    sizeId: 'large',
    sizeLabel: 'Large',
    sizeDelta: 50,
    addonIds: ['cheese'],
    addonLabels: ['Extra Cheese'],
    addonsDelta: 30,
    quantity: 1,
  };
  const msg = buildWhatsAppOrderMessage({
    restaurantName: 'Ember Kitchen',
    currency: '₹',
    cart: [item],
    promoCode: 'MOOD20',
    orderType: 'Delivery',
    customerName: 'Arif',
    customerPhone: '9876543210',
    address: '42 Sunset Boulevard',
    tableNumber: '',
  });
  assert.match(msg, /Ember Kitchen/);
  assert.match(msg, /1x Smoky Smash Burger \(Large \+ Extra Cheese\) — ₹329/);
  assert.match(msg, /Discount \(MOOD20 -20%\): -₹66/);
  assert.match(msg, /Total Payable: ₹263/);

  const url = buildWhatsAppUrl('+91 98765-43210', msg);
  assert.ok(url.startsWith('https://wa.me/919876543210?text='));
});
