/** Readable, product-aware fallback for devices without the original package photo. */
export function productArtwork(item = {}) {
  const name = String(item.product || '').toLowerCase();
  const category = String(item.category || '').toLowerCase();
  const match = (pattern) => pattern.test(name);
  if (match(/peanut\s*butter|almond\s*butter|nut\s*butter/)) return {emoji:'🥜',label:'Nut butter',tone:'warm'};
  if (match(/milk|cream|yogurt/)) return {emoji:'🥛',label:'Dairy',tone:'blue'};
  if (match(/sweet\s*tea|iced\s*tea|green\s*tea|tea\b/)) return {emoji:'🧋',label:'Tea',tone:'amber'};
  if (match(/bread|bagel|bun\b|roll\b|tortilla/)) return {emoji:'🍞',label:'Bread',tone:'warm'};
  if (match(/orange\s*juice|apple\s*juice|juice|lemonade/)) return {emoji:'🧃',label:'Juice',tone:'amber'};
  if (match(/soda|\bcola\b|sprite|pepsi|\bcoke\b|soft\s*drink/)) return {emoji:'🥤',label:'Soft drink',tone:'blue'};
  if (match(/chips|crisps|doritos|lays\b|pringles|pretzel/)) return {emoji:'🥨',label:'Snack',tone:'warm'};
  if (match(/chocolate|snickers|kitkat|reese|hershey/)) return {emoji:'🍫',label:'Chocolate',tone:'warm'};
  if (match(/candy|gummy|skittle|lollipop|sour\s*patch/)) return {emoji:'🍬',label:'Candy',tone:'pink'};
  if (match(/apple/)) return {emoji:'🍎',label:'Apple',tone:'green'};
  if (match(/banana/)) return {emoji:'🍌',label:'Banana',tone:'amber'};
  if (match(/lettuce|spinach|salad/)) return {emoji:'🥬',label:'Greens',tone:'green'};
  if (match(/tomato/)) return {emoji:'🍅',label:'Tomato',tone:'pink'};
  if (match(/carrot/)) return {emoji:'🥕',label:'Vegetable',tone:'warm'};
  if (match(/egg/)) return {emoji:'🥚',label:'Eggs',tone:'warm'};
  if (match(/rice|pasta|noodle/)) return {emoji:'🍝',label:'Pasta & grains',tone:'warm'};
  if (match(/chicken|beef|steak|meat|pork|turkey/)) return {emoji:'🍗',label:'Meat',tone:'pink'};
  if (match(/water/)) return {emoji:'💧',label:'Water',tone:'blue'};
  if (/dairy/.test(category)) return {emoji:'🥛',label:'Dairy',tone:'blue'};
  if (/beverage|drink/.test(category)) return {emoji:'🥤',label:'Beverage',tone:'blue'};
  if (/bakery|bread/.test(category)) return {emoji:'🍞',label:'Bakery',tone:'warm'};
  if (/snack/.test(category)) return {emoji:'🥨',label:'Snack',tone:'warm'};
  if (/fruit|produce/.test(category)) return {emoji:'🍎',label:'Produce',tone:'green'};
  if (/vegetable/.test(category)) return {emoji:'🥦',label:'Vegetables',tone:'green'};
  if (/frozen/.test(category)) return {emoji:'🧊',label:'Frozen food',tone:'blue'};
  if (/spread/.test(category)) return {emoji:'🥜',label:'Spread',tone:'warm'};
  return {emoji:'🛒',label:'Grocery item',tone:'green'};
}
