// Product data comes from Open Food Facts, not from the OCR date parser.
export function normalizeBarcode(value) {
  const code = String(value || '').replace(/\D/g, '');
  if (!/^\d{8,14}$/.test(code)) throw new Error('Enter a valid 8–14 digit EAN/UPC barcode.');
  return code;
}
export function classifyProduct(product) {
  const words = [product.product_name, product.categories, product.categories_tags?.join(' '), product.generic_name].filter(Boolean).join(' ').toLowerCase();
  if (/frozen|ice cream/.test(words)) return {category:'Frozen',location:'Freezer'};
  if (/chocolate milk|oat milk|almond milk|soy milk/.test(words)) return {category:'Beverage',location:'Fridge'};
  if (/milk|yogurt|cheese|dairy|cream/.test(words)) return {category:'Dairy',location:'Fridge'};
  if (/peanut butter|almond butter|jam|jelly|preserves|spread/.test(words)) return {category:'Spreads',location:'Pantry'};
  if (/chocolate|wafer|biscuit|cookie|snack|candy|confection|sweet|chips|crisps|pretzel|popcorn|granola bar/.test(words)) return {category:'Snacks',location:'Pantry'};
  if (/bread|bagel|bakery/.test(words)) return {category:'Bakery',location:'Pantry'};
  if (/meat|chicken|beef|pork/.test(words)) return {category:'Meat',location:'Fridge'};
  if (/fruit|vegetable|produce|broccoli|spinach|strawberry|banana|apple|carrot/.test(words)) return {category:'Produce',location:'Fridge'};
  if (/juice|lemonade|smoothie|iced tea/.test(words)) return {category:'Beverage',location:'Fridge'};
  if (/soda|cola|soft drink|sparkling water|energy drink|beverage/.test(words)) return {category:'Beverage',location:'Pantry'};
  return {category:'Other',location:'Pantry'};
}
export async function lookupBarcode(value) {
  const barcode = normalizeBarcode(value);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const fields = 'code,product_name,product_name_en,brands,categories,categories_tags,generic_name';
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`, {signal:controller.signal});
    if (!response.ok) throw new Error(`Product service unavailable (HTTP ${response.status}).`);
    const data = await response.json();
    if (data.status !== 1 || !data.product) return null;
    const product = data.product;
    const name = (product.product_name_en || product.product_name || '').trim();
    if (!name) return null;
    const {category,location} = classifyProduct(product);
    return {barcode,product:name,brand:product.brands || '',category,location};
  } finally {clearTimeout(timer);}
}
