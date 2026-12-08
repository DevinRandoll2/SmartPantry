// Local OCR parser. Only text actually found in the image is used for recognition.
// Yearless month/day dates may use the current year as an EXPLICITLY marked draft; user confirmation is mandatory.
const CATALOG = [
  // Explicit package text beats generic categories. Brand alone is not enough:
  // require the actual drink descriptor to avoid labeling unrelated products.
  { match: /\bMILO['’]?S\b[\s\S]{0,140}\b(?:FAMOUS\s+)?SWEET\s+TEA\b|\b(?:FAMOUS\s+)?SWEET\s+TEA\b[\s\S]{0,140}\bMILO['’]?S\b/i,
    product:"Milo's Famous Sweet Tea", category:'Beverage', location:'Fridge', priority:125 },
  { match: /\bSWEET\s+TEA\b/i, product:'Sweet Tea', category:'Beverage', location:'Fridge', priority:75 },
  { match: /\b(?:ICED\s+TEA|ICE\s+TEA)\b/i, product:'Iced Tea', category:'Beverage', location:'Fridge', priority:73 },
  { match: /\b(?:ORANGE|APPLE|GRAPE|CRANBERRY)\s+JUICE\b/i, product:'Fruit Juice', category:'Beverage', location:'Fridge', priority:72 },
  { match: /\bLEMONADE\b/i, product:'Lemonade', category:'Beverage', location:'Fridge', priority:70 },
  { match: /\bCHIKY\b|\bCHIKY\s+STRAWBERRY\b/i, product:'Chiky Strawberry Cookies', category:'Snacks', location:'Pantry', priority:110 },
  { match: /\bKNOPPERS?\b|\bKN0PPERS?\b|\bKROPPERS?\b|\bKR0PPERS?\b|\bKNOPP\w{2,5}\b/i, product:'Knoppers Hazelnut Wafer', category:'Snacks', location:'Pantry', priority:110 },
  { match: /\bOREO\b/i, product:'Oreo Cookies', category:'Snacks', location:'Pantry', priority:110 },
  { match: /\b(?:MILD\s+|SHARP\s+|SHREDDED\s+|FANCY\s+)?CHEDDAR\b/i, product:'Cheddar Cheese', category:'Dairy', location:'Fridge', priority:100 },
  { match: /\bYOG(?:H)?URT\b/i, product:'Yogurt', category:'Dairy', location:'Fridge', priority:52 },
  { match: /\bCHEESE\b/i, product:'Cheese', category:'Dairy', location:'Fridge', priority:52 },
  { match: /\b(?:WHOLE\s+|LOW\s*FAT\s+|SKIM\s+)?MILK\b/i, product:'Milk', category:'Dairy', location:'Fridge', priority:52 },
  { match: /\bBREAD\b|\bLOAF\b|\bSANDWICH\s+BREAD\b/i, product:'Bread', category:'Bakery', location:'Pantry', priority:52 },
  { match: /\b(?:COOKIE|COOKIES|BISCUIT|BISCUITS)\b/i, product:'Cookies', category:'Snacks', location:'Pantry', priority:34 },
  { match: /\bWAFER\b|\bHAZELNUT\s+WAFER\b/i, product:'Wafer Snack', category:'Snacks', location:'Pantry', priority:30 },
  { match: /\bAPPLES?\b/i, product:'Apples', category:'Produce', location:'Fridge', priority:48 },
  { match: /\bBANANAS?\b/i, product:'Bananas', category:'Produce', location:'Counter', priority:48 },
  { match: /\bORANGES?\b/i, product:'Oranges', category:'Produce', location:'Fridge', priority:48 },
  { match: /\bEGGS?\b/i, product:'Eggs', category:'Dairy', location:'Fridge', priority:48 },
  { match: /\bCHICKEN\b/i, product:'Chicken', category:'Meat', location:'Fridge', priority:48 },
  { match: /\bBEEF\b/i, product:'Beef', category:'Meat', location:'Fridge', priority:48 }
];

// Specific package descriptions must outrank generic category words.
// Require both brand and distinctive product wording; never infer the full
// name from a brand or the word BREAD alone.

const SPECIFIC_PRODUCTS = [
  {
    brand: /\bL['’]?\s*OVEN\b[\s\S]{0,100}\bFRESH\b/i,
    description: /\bARTISAN(?:AL|A)?\s+STYLE\s+BREAD\b/i,
    product: "L'Oven Fresh Artisanal Style Bread",
    category: 'Bakery',
    location: 'Pantry',
    priority: 135
  },
  {
    brand: /\bMILO['’]?S\b/i,
    description: /\b(?:FAMOUS\s+)?SWEET\s+TEA\b/i,
    product: "Milo's Famous Sweet Tea",
    category: 'Beverage', location: 'Fridge', priority: 145
  },
  {
    brand: /\bFRIENDLY\s+FARMS\b/i,
    description: /\bVITAMIN\s+D\b[\s\S]{0,90}\bWHOLE\s+MILK\b/i,
    product: 'Friendly Farms Vitamin D Whole Milk',
    category: 'Dairy', location: 'Fridge', priority: 140
  },
  {
    brand: /\bFRIENDLY\s+FARMS\b/i,
    description: /\bWHOLE\s+MILK\b/i,
    product: 'Friendly Farms Whole Milk',
    category: 'Dairy', location: 'Fridge', priority: 138
  },
  {
    brand: /\bBOWL\s*(?:&|AND)\s*BASKET\b/i,
    description: /\bROUND\s+TOP\s+WHITE\b[\s\S]{0,90}\bBREAD\b/i,
    product: 'Bowl & Basket Round Top White Bread',
    category: 'Bakery',
    location: 'Pantry',
    priority: 135
  }
];

function specificProductCandidate(text) {
  const normalized = normalizeTextForMatching(text);
  const existing = SPECIFIC_PRODUCTS.find(entry =>
    entry.brand.test(text) && (entry.description.test(text) || entry.description.test(normalized))
  );
  if (existing) return existing;

  // Require printed brand AND a compatible product descriptor.
  // These are OCR patterns, not a list of guaranteed retail SKUs.
  const groups = [
    { category:'Bakery', location:'Pantry', brands:[
      ["L'Oven Fresh", /\bL['’]?\s*OVEN\b[\s\S]{0,100}\bFRESH\b/i],
      ["Freihofer's", /\bFREIHOFER['’]?S\b/i], ['Heidelberg', /\bHEIDELBERG\b/i],
      ['Arnold', /\bARNOLD\b/i], ['Pepperidge Farm', /\bPEPPERIDGE\s+FARM\b/i],
      ["Nature's Own", /\bNATURE['’]?S\s+OWN\b/i], ['Sara Lee', /\bSARA\s+LEE\b/i],
      ["Dave's Killer Bread", /\bDAVE['’]?S\s+KILLER\s+BREAD\b/i],
      ["Martin's", /\bMARTIN['’]?S\b/i], ['Wonder', /\bWONDER\b/i],
      ['Country Kitchen', /\bCOUNTRY\s+KITCHEN\b/i], ['Hannaford', /\bHANNAFORD\b/i],
      ['Market 32', /\bMARKET\s*32\b/i], ['Bowl & Basket', /\bBOWL\s*(?:&|AND)\s*BASKET\b/i],
      ['Great Value', /\bGREAT\s+VALUE\b/i], ['The Rustik Oven', /\b(?:THE\s+)?RUSTIK\s+OVEN\b/i],
      ['Canyon Bakehouse', /\bCANYON\s+BAKEHOUSE\b/i], ['Oroweat', /\bOROWEAT\b/i]
    ], types:[
      ['Artisanal Style Bread', /\bARTISAN(?:AL|A)?\s+STYLE\s+BREAD\b/i],
      [null, /\b(?:100\s*%\s+WHOLE\s+WHEAT|WHOLE\s+GRAIN\s+WHITE|ITALIAN\s+SOURDOUGH|PREMIUM\s+ITALIAN|ROUND\s+TOP\s+WHITE|HONEY\s+WHEAT|CRACKED\s+WHEAT|WHOLE\s+WHEAT|WHOLE\s+GRAIN|MULTI[ -]?GRAIN|SOUR\s*DOUGH|SEEDED\s+RYE|SEEDLESS\s+RYE|RYE|POTATO|BRIOCHE(?:\s+STYLE)?|CINNAMON\s+RAISIN|ITALIAN|WHITE|WHEAT|SANDWICH|GLUTEN[ -]FREE|BUTTER)\s+BREAD\b/i],
      [null, /\b(?:HAMBURGER\s+BUNS|HOT\s+DOG\s+BUNS|ENGLISH\s+MUFFINS|BAGELS)\b/i]
    ]},
    { category:'Dairy', location:'Fridge', brands:[
      ['Friendly Farms', /\bFRIENDLY\s+FARMS\b/i], ['Hood', /\bHOOD\b/i],
      ['Lactaid', /\bLACTAID\b/i], ['Fairlife', /\bFAIRLIFE\b/i]
    ], types:[[null, /\b(?:VITAMIN\s+D\s+WHOLE|ULTRA[ -]FILTERED\s+(?:WHOLE|2\s*%|FAT[ -]FREE)|LACTOSE[ -]FREE\s+(?:WHOLE|2\s*%|1\s*%|FAT[ -]FREE)|WHOLE|2\s*%|1\s*%|REDUCED[ -]FAT|LOW[ -]FAT|FAT[ -]FREE|SKIM|CHOCOLATE|STRAWBERRY|LACTOSE[ -]FREE|ULTRA[ -]FILTERED)\s+MILK\b/i]]},
    { category:'Beverage', location:'Fridge', brands:[
      ["Milo's", /\bMILO['’]?S\b/i], ['Tropicana', /\bTROPICANA\b/i]
    ], types:[[null, /\b(?:FAMOUS\s+SWEET\s+TEA|SWEET\s+TEA|UNSWEETENED\s+TEA|ICED\s+TEA|ORANGE\s+JUICE|APPLE\s+JUICE|GRAPE\s+JUICE|LEMONADE|FRUIT\s+PUNCH)\b/i]]},
    { category:'Beverage', location:'Pantry', brands:[
      ['Pepsi', /\bPEPSI\b/i], ['Coca-Cola', /\bCOCA[ -]?COLA\b/i]
    ], types:[[null, /\b(?:ZERO\s+SUGAR|DIET|CHERRY|VANILLA|ORIGINAL\s+TASTE|COLA|SODA)\b/i]]},
    { category:'Snacks', location:'Pantry', brands:[
      ["Lay's", /\bLAY['’]?S\b/i], ['Doritos', /\bDORITOS\b/i],
      ['Pringles', /\bPRINGLES\b/i], ['Takis', /\bTAKIS\b/i]
    ], types:[[null, /\b(?:(?:CLASSIC|ORIGINAL|NACHO\s+CHEESE|COOL\s+RANCH|FUEGO|BARBECUE|BBQ|SOUR\s+CREAM\s+(?:AND|&)\s+ONION|SEA\s+SALT)\s+)?(?:POTATO|TORTILLA|CORN|ROLLED\s+TORTILLA)\s+CHIPS\b/i], [null,/\bPOTATO\s+CRISPS\b/i]]},
    { category:'Spreads', location:'Pantry', brands:[
      ['Jif', /\bJIF\b/i], ['Skippy', /\bSKIPPY\b/i],
      ['Peter Pan', /\bPETER\s+PAN\b/i], ['ALGOOD', /\bALGOOD\b/i]
    ], types:[[null, /\b(?:(?:CREAMY|CRUNCHY|EXTRA\s+CRUNCHY|CHUNKY|SMOOTH|NATURAL)\s+)?PEANUT\s+BUTTER(?:\s+(?:CREAMY|CRUNCHY|EXTRA\s+CRUNCHY|CHUNKY|SMOOTH|NATURAL)\b)?/i]]},
    { category:'Dairy', location:'Fridge', brands:[
      ['Chobani', /\bCHOBANI\b/i], ['Dannon', /\bDANNON\b/i],
      ['FAGE', /\bFAGE\b/i], ['Yoplait', /\bYOPLAIT\b/i]
    ], types:[[null, /\b(?:(?:VANILLA|STRAWBERRY|BLUEBERRY|PLAIN|NONFAT|LOW[ -]FAT)\s+)?(?:GREEK\s+)?YOG(?:H)?URT\b/i]]},
    { category:'Other', location:'Pantry', brands:[
      ['Cheerios', /\bCHEERIOS\b/i], ["Kellogg's", /\bKELLOGG['’]?S\b/i], ['Post', /\bPOST\b/i]
    ], types:[[null, /\b(?:HONEY\s+NUT\s+CHEERIOS|FROSTED\s+CHEERIOS|MULTI[ -]GRAIN\s+CHEERIOS|CORN\s+FLAKES|FROSTED\s+FLAKES|RAISIN\s+BRAN|RICE\s+KRISPIES|FROOT\s+LOOPS|APPLE\s+JACKS|HONEY\s+BUNCHES\s+OF\s+OATS|FRUITY\s+PEBBLES|COCOA\s+PEBBLES|(?:WHOLE\s+GRAIN\s+OAT|BREAKFAST|OAT)\s+CEREAL|CEREAL)\b/i]]},
    { category:'Dairy', location:'Fridge', brands:[
      ['Kraft', /\bKRAFT\b/i], ['Sargento', /\bSARGENTO\b/i], ['Cabot', /\bCABOT\b/i]
    ], types:[[null, /\b(?:(?:EXTRA\s+SHARP|SHARP|MILD|MEDIUM|WHITE|SHREDDED|SLICED)\s+){0,3}(?:CHEDDAR|MOZZARELLA|PARMESAN|COLBY\s+JACK|MONTEREY\s+JACK|SWISS|PROVOLONE|AMERICAN|PEPPER\s+JACK|CREAM)\s+CHEESE\b/i], [null,/\b(?:CHEDDAR|MOZZARELLA|PARMESAN)\b/i]]}
  ];
  const front = String(text || '').split(/\r?\n/).slice(0,20).join('\n')
    .split(/\b(?:INGREDIENTS?|NUTRITION\s+FACTS|CONTAINS|MAY\s+CONTAIN|PER\s+\d+\s+SLICE|MANUFACTURED\s+BY|DISTRIBUTED\s+BY|NET\s*WT)\b/i)[0];
  const hits = [];
  for (const group of groups) {
    const brands = group.brands.filter(([, pattern]) => pattern.test(front));
    if (brands.length !== 1) continue;
    const brand = brands[0][0];
    // Do not count a descriptor that appears only inside a brand name.
    const brandMatch = front.match(brands[0][1]);
    const type = group.types.flatMap(([name, pattern]) =>
      Array.from(front.matchAll(new RegExp(pattern.source, pattern.flags + "g")), match => [name, match])
    ).find(([, match]) => !(match.index >= brandMatch.index && match.index + match[0].length <= brandMatch.index + brandMatch[0].length));
    if (!type) continue;
    let description = type[0] || type[1][0].replace(/\s+/g,' ').toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
    if (group.category === 'Spreads') {
      const tail = description.match(/^Peanut Butter\s+(Creamy|Crunchy|Extra Crunchy|Chunky|Smooth|Natural)$/i);
      if (tail) description = `${tail[1]} Peanut Butter`;
    }
    // Avoid duplicated brand words such as Cheerios Honey Nut Cheerios.
    const product = brand === 'Cheerios' && /\bCheerios\b/i.test(description) ? description : `${brand} ${description}`;
    hits.push({product,category:group.category,location:group.location,priority:125});
  }
  return hits.length === 1 ? hits[0] : null;
}

// M12: Read the *actual product words* from the OCR instead of relying on a
// short list of prewritten brands. These patterns identify product types, not
// brands. A brand is included only if it is visibly printed on a nearby line.
// Keep patterns specific enough that ingredients and slogans do not become names.
const GENERAL_PRODUCT_TYPES = [
  {match:/\bPEANUT\s+BUTTER\b/i, name:'Peanut Butter', category:'Spreads', location:'Pantry'},
  {match:/\bALMOND\s+BUTTER\b/i, name:'Almond Butter', category:'Spreads', location:'Pantry'},
  {match:/\b(?:HAZELNUT|CHOCOLATE)\s+SPREAD\b/i, name:null, category:'Spreads', location:'Pantry'},
  {match:/\b(?:STRAWBERRY|RASPBERRY|GRAPE|APRICOT)\s+(?:JAM|JELLY|PRESERVES)\b/i, name:null, category:'Spreads', location:'Pantry'},
  {match:/\b(?:BREAKFAST\s+)?CEREAL\b/i, name:null, category:'Other', location:'Pantry'},
  {match:/\b(?:ROLLED|INSTANT|STEEL\s+CUT)\s+OATS\b|\bOATMEAL\b/i, name:null, category:'Other', location:'Pantry'},
  {match:/\b(?:WHITE|BROWN|JASMINE|BASMATI)\s+RICE\b/i, name:null, category:'Other', location:'Pantry'},
  {match:/\b(?:SPAGHETTI|MACARONI|PENNE|RIGATONI|PASTA|NOODLES)\b/i, name:null, category:'Other', location:'Pantry'},
  {match:/\b(?:TOMATO|MARINARA|PASTA|ALFREDO)\s+SAUCE\b/i, name:null, category:'Other', location:'Pantry'},
  {match:/\b(?:TOMATO|CHICKEN|VEGETABLE|MUSHROOM)\s+SOUP\b/i, name:null, category:'Other', location:'Pantry'},
  {match:/\b(?:BLACK|KIDNEY|PINTO|BAKED)\s+BEANS\b/i, name:null, category:'Other', location:'Pantry'},
  {match:/\b(?:POTATO|TORTILLA|CORN)\s+CHIPS\b/i, name:null, category:'Snacks', location:'Pantry'},
  {match:/\b(?:SALTINE|GRAHAM|CHEESE)\s+CRACKERS\b/i, name:null, category:'Snacks', location:'Pantry'},
  {match:/\b(?:GROUND|WHOLE\s+BEAN|INSTANT)\s+COFFEE\b/i, name:null, category:'Beverage', location:'Pantry'},
  {match:/\b(?:SPARKLING|SPRING|PURIFIED|DRINKING)\s+WATER\b/i, name:null, category:'Beverage', location:'Pantry'},
  {match:/\b(?:FROZEN\s+)?PIZZA\b/i, name:null, category:'Frozen', location:'Freezer'},
  {match:/\bICE\s+CREAM\b/i, name:'Ice Cream', category:'Frozen', location:'Freezer'},
  {match:/\b(?:GREEK|PLAIN|VANILLA)\s+YOG(?:H)?URT\b/i, name:null, category:'Dairy', location:'Fridge'},
  {match:/\b(?:ORANGE|APPLE|GRAPE)\s+JUICE\b/i, name:null, category:'Beverage', location:'Fridge'},
  {match:/\b(?:FLOUR|SUGAR|KETCHUP|MUSTARD|MAYONNAISE|SALSA|HUMMUS|TORTILLAS)\b/i, name:null, category:'Other', location:'Pantry'}
];
// M13: broad, evidence-based grocery labels. These are product *types*, not
// brand-to-product guesses. Prefer actual package text; do not invent dates,
// flavors or a brand from a partial OCR word. Specific phrases come first.
const WIDE_GROCERY_TYPES = [
  // Chips, snacks, crackers, candy and chocolate
  ['(?:POTATO|TORTILLA|CORN|PITA|PLANTAIN|KETTLE\\s+COOKED)\\s+CHIPS?', 'Snacks', 'Pantry'],
  ['(?:CHEESE|CORN|VEGGIE)\\s+PUFFS?', 'Snacks', 'Pantry'],
  ['(?:PRETZEL\\s+STICKS?|PRETZELS?|POPCORN|TRAIL\\s+MIX|GRANOLA\\s+BARS?|PROTEIN\\s+BARS?|SNACK\\s+BARS?)', 'Snacks', 'Pantry'],
  ['(?:CHOCOLATE\\s+(?:CANDY\\s+)?BARS?|(?:MILK|DARK|WHITE)\\s+CHOCOLATE|CHOCOLATE\\s+TRUFFLES?)', 'Snacks', 'Pantry'],
  ['(?:GUMMY\\s+(?:BEARS?|WORMS?|CANDY|CANDIES)|FRUIT\\s+SNACKS?|HARD\\s+CANDY|SOUR\\s+CANDY|CANDY\\s+BARS?|LOLLIPOPS?)', 'Snacks', 'Pantry'],
  ['(?:BUTTER|SUGAR|CHOCOLATE\\s+CHIP|OATMEAL\\s+RAISIN)\\s+COOKIES?', 'Snacks', 'Pantry'],
  ['(?:CRACKERS?|WAFERS?|COOKIES?|BISCUITS?)', 'Snacks', 'Pantry'],
  ['(?:POTATO|TORTILLA|CORN)\\s+CHIPS?', 'Snacks', 'Pantry'],
  // Soda, juices, bottled drinks and shelf-stable beverages
  ['(?:ORANGE|APPLE|GRAPE|CRANBERRY|PINEAPPLE|MANGO|TOMATO|CARROT|POMEGRANATE)\\s+JUICE', 'Beverage', 'Fridge'],
  ['(?:FRUIT\\s+PUNCH|JUICE\\s+(?:DRINK|BLEND|COCKTAIL)|LEMONADE|LIMEADE)', 'Beverage', 'Fridge'],
  ['(?:COLA|ROOT\\s+BEER|GINGER\\s+ALE|LEMON\\s+LIME\\s+SODA|CREAM\\s+SODA|ORANGE\\s+SODA|GRAPE\\s+SODA|SOFT\\s+DRINK|SODA)', 'Beverage', 'Pantry'],
  ['(?:ENERGY\\s+DRINK|SPORTS?\\s+DRINK|ELECTROLYTE\\s+DRINK|COCONUT\\s+WATER|SPARKLING\\s+WATER|MINERAL\\s+WATER)', 'Beverage', 'Pantry'],
  ['(?:CHOCOLATE\\s+MILK|STRAWBERRY\\s+MILK|OAT\\s+MILK|ALMOND\\s+MILK|SOY\\s+MILK)', 'Beverage', 'Fridge'],
  // Bread and bakery (generic bread keeps its previous M11/M12 behavior)
  ['(?:SOURDOUGH|WHOLE\\s+WHEAT|MULTIGRAIN|RYE|WHITE)\\s+BREAD', 'Bakery', 'Pantry'],
  ['(?:HAMBURGER\\s+BUNS?|HOT\\s+DOG\\s+BUNS?|BAGELS?|ENGLISH\\s+MUFFINS?|CROISSANTS?|MUFFINS?|DONUTS?|DOUGHNUTS?|PITA\\s+BREAD|NAAN|TORTILLAS?)', 'Bakery', 'Pantry'],
  // Dairy, chilled and frozen
  ['(?:GREEK|VANILLA|STRAWBERRY|PLAIN)\\s+YOG(?:H)?URT', 'Dairy', 'Fridge'],
  ['(?:COTTAGE\\s+CHEESE|CREAM\\s+CHEESE|MOZZARELLA|PARMESAN|CHEDDAR\\s+CHEESE|BUTTER|SOUR\\s+CREAM)', 'Dairy', 'Fridge'],
  ['(?:FROZEN\\s+(?:VEGETABLES?|FRUIT|BERRIES|DINNER|MEALS?|WAFFLES?|PIZZA)|ICE\\s+CREAM|FROZEN\\s+YOG(?:H)?URT|POPSICLES?|ICE\\s+POPS?)', 'Frozen', 'Freezer'],
  // Produce; requires the produce name to actually be printed or a confirmed visual suggestion
  ['(?:STRAWBERRIES|BLUEBERRIES|RASPBERRIES|BLACKBERRIES|GRAPES|WATERMELON|CANTALOUPE|HONEYDEW|PINEAPPLE|MANGOES|MANGOS|PEACHES|PEARS|KIWIS?|LEMONS?|LIMES?|AVOCADOS?)', 'Produce', 'Fridge'],
  ['(?:APPLES?|ORANGES?|BANANAS?)', 'Produce', 'Fridge'],
  ['(?:BROCCOLI|CAULIFLOWER|CARROTS?|SPINACH|LETTUCE|ROMAINE|KALE|CUCUMBERS?|TOMATOES|TOMATO|POTATOES|POTATO|ONIONS?|GARLIC|BELL\\s+PEPPERS?|ZUCCHINI|CELERY|ASPARAGUS|MUSHROOMS?|CABBAGE|GREEN\\s+BEANS?)', 'Produce', 'Fridge'],
  // Dry goods, pantry foods, protein
  ['(?:CORN\\s+FLAKES|BREAKFAST\\s+CEREAL|GRANOLA|OATMEAL|ROLLED\\s+OATS|INSTANT\\s+OATS)', 'Other', 'Pantry'],
  ['(?:JASMINE\\s+RICE|BASMATI\\s+RICE|BROWN\\s+RICE|WHITE\\s+RICE|QUINOA|COUSCOUS|SPAGHETTI|MACARONI|PENNE|PASTA|NOODLES)', 'Other', 'Pantry'],
  ['(?:TOMATO\\s+SAUCE|MARINARA\\s+SAUCE|ALFREDO\\s+SAUCE|KETCHUP|MUSTARD|MAYONNAISE|SALSA|HUMMUS)', 'Other', 'Pantry'],
  ['(?:BLACK\\s+BEANS|KIDNEY\\s+BEANS|PINTO\\s+BEANS|CHICKPEAS|LENTILS|CANNED\\s+CORN|TOMATO\\s+SOUP|CHICKEN\\s+SOUP)', 'Other', 'Pantry'],
  ['(?:CHICKEN\\s+BREAST|GROUND\\s+BEEF|GROUND\\s+TURKEY|BACON|SAUSAGE|SALMON|TUNA)', 'Meat', 'Fridge'],
  ['(?:PEANUT\\s+BUTTER|ALMOND\\s+BUTTER|SUNFLOWER\\s+BUTTER|STRAWBERRY\\s+JAM|GRAPE\\s+JELLY|HONEY)', 'Spreads', 'Pantry']
].map(([pattern,category,location]) => ({match:new RegExp(`\\b(?:${pattern})\\b`,'i'),category,location}));

const PACKAGING_NOISE = /\b(?:INGREDIENTS?|CONTAINS|MAY\s+CONTAIN|ALLERGENS?|NUTRITION|SERVING|CALORIES|DAILY\s+VALUE|NET\s*WT|MANUFACTURED|DISTRIBUTED|KEEP\s+REFRIGERATED|REFRIGERATE\s+AFTER|VITAMINS?|TOTAL\s+FAT|SODIUM|PROTEIN|CARBOHYDRATES?)\b/i;
const QUALIFIER_LINE = /^(?:CLASSIC|ORIGINAL|CREAMY|CRUNCHY|SMOOTH|CHUNKY|NATURAL|ORGANIC|SALTED|UNSALTED|REGULAR|DIET|ZERO\s+SUGAR|SUGAR\s+FREE|EXTRA\s+CRUNCHY|SOUR\s+CREAM\s*(?:&|AND)\s*ONION|BARBECUE|BBQ|CHEDDAR|SPICY|HOT|MILD|HONEY\s+BBQ|SEA\s+SALT|MILK|DARK|WHITE)$/i;
const PACKAGING_BRANDS = /^(?:LAY['’]?S|DORITOS|RUFFLES|PRINGLES|CHEETOS|FRITOS|TAKIS|HERSHEY['’]?S|CADBURY|NESTLE|KITKAT|KIT\s*KAT|SNICKERS|TWIX|M\s*&\s*M['’]?S|SKITTLES|HARIBO|REESE['’]?S|COCA\s*COLA|PEPSI|SPRITE|FANTA|DR\s*PEPPER|MOUNTAIN\s*DEW|TROPICANA|MINUTE\s*MAID|WELCH['’]?S|OCEAN\s*SPRAY|GATORADE|POWERADE|GREAT\s+VALUE|FRIENDLY\s+FARMS|ALGOOD|BOWL\s*(?:&|AND)\s*BASKET)$/i;
function titleText(s) { return String(s).toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/\bAnd\b/g,'and').replace(/['’]S\b/g,"'s"); }
function wideGroceryCandidate(rawText) {
  const lines=[];
  for (const raw of String(rawText||'').replace(/\r/g,'\n').split('\n').slice(0,24)) {
    const clean=raw.replace(/[®™©]/g,' ').replace(/[^\p{L}\p{N} &'’-]/gu,' ').replace(/\s+/g,' ').trim();
    if (!clean) continue;
    if (/^(?:INGREDIENTS?|NUTRITION\s+FACTS|SUPPLEMENT\s+FACTS)\b/i.test(clean)) break;
    if (PACKAGING_NOISE.test(clean) || /\b(?:EXP|BEST\s+BY|USE\s+BY|SELL\s+BY)\b/i.test(clean)) continue;
    if (clean.length>58 || /\d{2}\s*[./-]\s*\d{2}/.test(clean)) continue;
    lines.push(clean);
  }
  const found=[];
  for (const entry of WIDE_GROCERY_TYPES) {
    for (let i=0;i<lines.length;i++) {
      const combined=lines.slice(i,i+2).join(' ');
      const m=entry.match.exec(combined);
      if (!m) continue;
      const rawName=m[0];
      const descriptor=titleText(rawName);
      // Standalone type is sufficient; brand/variety only if actually printed
      // in the label area. A preceding flavor is not a brand.
      let brand=''; let flavor='';
      const prefix=combined.slice(0,m.index).trim();
      if (prefix && PACKAGING_BRANDS.test(prefix)) brand=titleText(prefix);
      if (prefix && QUALIFIER_LINE.test(prefix)) flavor=titleText(prefix);
      for (let j=Math.max(0,i-3);j<i;j++) {
        const candidate=lines[j];
        if (PACKAGING_BRANDS.test(candidate)) brand=titleText(candidate);
        else if (!brand && j===i-1 && !QUALIFIER_LINE.test(candidate) && !PACKAGING_NOISE.test(candidate)) {
          const plausible=probableBrand(candidate);
          if (plausible && !/^(?:FRESH|SUPER|FAMILY|LOCAL|HEALTHY|ENJOY|DELICIOUS|SWEET|TASTY|QUALITY)$/i.test(plausible)) brand=plausible;
        }
        if (QUALIFIER_LINE.test(candidate)) flavor=titleText(candidate);
      }
      const location = entry.category==='Produce' && /\bBANANAS?\b/i.test(rawName) ? 'Counter' : entry.category==='Produce' && /\b(?:POTATOES?|ONIONS?|GARLIC)\b/i.test(rawName) ? 'Pantry' : entry.location;
      const name=[brand,flavor,descriptor].filter(Boolean).filter((part,index,arr)=>!(index===arr.length-1 && brand && part.toLowerCase()===brand.toLowerCase())).join(' ');
      found.push({product:name,category:entry.category,location,priority:brand?91:82,
        specificity:rawName.length});
    }
  }
  found.sort((a,b)=>b.priority-a.priority||b.specificity-a.specificity);
  return found[0] || null;
}

function chooseBroadCandidate(rawText) {
  const general = generalProductCandidate(rawText);
  const wide = wideGroceryCandidate(rawText);
  if (!general) return wide;
  if (!wide) return general;
  // Prefer a more specific brand-supported label over a generic product type.
  // Examples: Hershey's Milk Chocolate is not dairy milk; Lay's chips are not
  // "Classic Potato Chips" with CLASSIC mistakenly interpreted as a brand.
  if (general.category==='Spreads' && /(?:Peanut|Almond) Butter/i.test(general.product)) return general;
  if (general.category==='Bakery' && /\bBread\b/i.test(general.product) && !/\b(?:Lay's|Great Value|Bowl|Friendly Farms)\b/i.test(wide.product)) return general;
  if (wide.priority > general.priority) return wide;
  if (general.category !== wide.category && wide.specificity >= 10 &&
      /(?:CHOCOLATE|CHIPS|CANDY|SODA|COLA|JUICE|BREAD)/i.test(wide.product)) return wide;
  return general;
}

const PRODUCT_ADJECTIVES = /\b(?:CREAMY|CRUNCHY|SMOOTH|CHUNKY|UNSALTED|SALTED|ORGANIC|NATURAL|EXTRA\s+CRUNCHY)\b/i;
const BRAND_EXCLUSIONS = /\b(?:NATURAL|CREAMY|CRUNCHY|SMOOTH|ORGANIC|PREMIUM|FRESH|QUALITY|ORIGINAL|ENRICHED|NET|WT|OZ|LB|BEST|BEFORE|AFTER|EXP|DATE|INGREDIENTS|NUTRITION|SERVING|CALORIES|KEEP|REFRIGERATED|MADE|SINCE|FAMILY|PRODUCT|BRAND|CONTAINS|ARTIFICIAL|NO|NON|GMO|GLUTEN|FREE|VITAMIN|WHOLE|SIMPLE|DELICIOUS|TASTE|FLAVOR|FOOD|FOODS|USA|TM)\b/i;
function displayProductWords(value) {
  return String(value).toLowerCase().replace(/\b[a-z]/g, c=>c.toUpperCase());
}
function probableBrand(line) {
  const clean = String(line || '').trim().replace(/[®™©.]/g,'').replace(/\s+/g,' ');
  if (!clean || clean.length > 28 || /\d|[:/]/.test(clean) || BRAND_EXCLUSIONS.test(clean)) return '';
  if (!/^[a-zA-Z][a-zA-Z &'’-]*$/.test(clean)) return '';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length > 3 || words.some(word => word.length < 2 && word !== '&')) return '';
  // An uppercase standalone line is a plausible brand, but never infer one
  // from a package slogan or a date-side code.
  if (clean === clean.toUpperCase()) return clean;
  if (/^(?:BOWL\s*(?:&|AND)\s*BASKET|GREAT VALUE|FRIENDLY FARMS)$/i.test(clean)) return displayProductWords(clean).replace(' & ', ' & ');
  return '';
}
function generalProductCandidate(rawText) {
  const lines = String(rawText || '').replace(/\r/g,'\n').split('\n')
    .map(line=>line.trim()).filter(Boolean);
  const labelLines=[];
  for (const line of lines.slice(0,18)) {
    if (/^\s*(?:INGREDIENTS?|NUTRITION\s+FACTS|SUPPLEMENT\s+FACTS)\b/i.test(line)) break;
    if (/\b(?:NET\s*WT|SERVING\s*SIZE|CALORIES|ALLERGENS?)\b/i.test(line)) continue;
    labelLines.push(line);
  }
  const normalized = labelLines.map(line=>line.replace(/[®™©]/g,' ').replace(/[^a-zA-Z0-9 &'-]/g,' ').replace(/\s+/g,' ').trim());
  for (const entry of GENERAL_PRODUCT_TYPES) {
    // Search within one or two adjacent label lines: PEANUT\nBUTTER is valid,
    // but words far apart in a nutrition table are not.
    for (let i=0;i<normalized.length;i++) {
      const segment = normalized.slice(i,i+2).join(' ').trim();
      const match = segment.match(entry.match);
      if (!match) continue;
      const descriptor = entry.name || displayProductWords(match[0].replace(/\s+/g,' '));
      const prior = normalized[i-1] || '';
      const prior2 = normalized[i-2] || '';
      let brand = probableBrand(prior);
      if (!brand) {
        const inlinePrefix = segment.slice(0, match.index).trim();
        if (/^(?:BOWL\s*(?:&|AND)\s*BASKET|GREAT VALUE|FRIENDLY FARMS)$/i.test(inlinePrefix)) {
          brand = displayProductWords(inlinePrefix);
        } else {
          brand = probableBrand(inlinePrefix);
        }
      }
      if (!brand && /^(?:BOWL\s*(?:&|AND))$/i.test(prior2) && /^BASKET$/i.test(prior)) brand = 'Bowl & Basket';
      // Include a qualifier only when it is separately visible next to the
      // product phrase, never from unrelated nutrition or marketing text.
      const around = normalized.slice(Math.max(0,i-1),i+3);
      const qualifierLine = around.find((line,j) => {
        const absolute = Math.max(0,i-1)+j;
        return absolute !== i && absolute !== i+1 && PRODUCT_ADJECTIVES.test(line) && line.length < 22;
      });
      const qualifier = qualifierLine?.match(PRODUCT_ADJECTIVES)?.[0];
      const name = [brand, qualifier ? displayProductWords(qualifier) : '', descriptor].filter(Boolean).join(' ');
      return {product:name, category:entry.category, location:entry.location, priority:86};
    }
  }
  return null;
}

const KNOWN_BRANDS = [
  { token: 'KNOPPERS', product:'Knoppers Hazelnut Wafer', category:'Snacks', location:'Pantry', priority:108 },
  { token: 'OREO', product:'Oreo Cookies', category:'Snacks', location:'Pantry', priority:108 },
  { token: 'CHIKY', product:'Chiky Strawberry Cookies', category:'Snacks', location:'Pantry', priority:108 }
];

const MONTHS = { JAN:1,FEB:2,MAR:3,APR:4,MAY:5,JUN:6,JUL:7,AUG:8,SEP:9,OCT:10,NOV:11,DEC:12 };
const DATE_HINT = /\b(?:EXP(?:IR(?:ATION|ES|Y)?)?|BEST\s*(?:IF\s+USED\s+BY|BY|BEFORE)?|USE\s*BY|SELL\s*BY|DISCARD|USE\s+OR\s+FREEZE\s+BY|BBE?)\b/i;
const NOT_EXPIRATION_HINT = /\b(?:MADE|MFD|MFG|MANUFACTURED|PACKED|PACKAGED|PRODUCED|PREPARED|PRINTED|TIMESTAMP|DATE\s+OF\s+PRODUCTION|LOT|BATCH|LOT\s*(?:NO|NUMBER)|BATCH\s*(?:NO|NUMBER))\b/i;
const INGREDIENT_CONTEXT = /\b(?:INGREDIENTS?|CONTAINS|MAY\s+ALSO\s+CONTAIN|ALLERGENS?|WHEAT\s+FLOUR|BUTTERFAT|WHEY|SOYBEAN|NUTRITION|SERVINGS?|DAILY\s+VALUE|VEGETABLE\s+OILS|COCOA|SODIUM|CALCIUM|CARBOHYDRATE|SUGAR)\b/i;
const NUTRITION = /\b(?:SERVING|CALORIES|PROTEIN|SODIUM|TOTAL\s+FAT|CARBOHYDRATE|VITAMIN|INGREDIENTS|DAILY\s+VALUE|NET\s+WT)\b/i;

function valid(y,m,d) {
  const t = new Date(Date.UTC(y,m-1,d));
  return y>=2000 && y<=2100 && t.getUTCFullYear()===y && t.getUTCMonth()===m-1 && t.getUTCDate()===d;
}
function iso(y,m,d) {
  return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function labelFrom(text) {
  if (/\bBEST\s*(?:IF\s+USED\s+BY|BY|BEFORE)\b|\bBBE\b/i.test(text)) return 'Best By';
  if (/\bDISCARD\b|\bUSE\s+OR\s+FREEZE\s+BY\b/i.test(text)) return 'Use By';
  if (/\bUSE\s*BY\b/i.test(text)) return 'Use By';
  if (/\bSELL\s*BY\b/i.test(text)) return 'Sell By';
  if (/\bEXP(?:IR(?:ATION|ES|Y)?)?\b/i.test(text)) return 'Expiration';
  return null;
}
/**
 * Recover an actually printed shelf-life label when OCR separates its words
 * around the date, e.g. `BEST11/03/2618\nBY`. A label must form a complete
 * printed phrase near the selected date. BEST alone is not proof of BEST BY.
 * Date digits may include an appended printing-time / batch suffix.
 */
function labelInDateWindow(lines, index) {
  const start = Math.max(0, index - 2);
  const end = Math.min(lines.length, index + 3);
  // Prefer the same and immediately neighboring lines. Do not harvest labels
  // from an unrelated ingredients panel farther down the package.
  const printed = lines.slice(start, end).join(' ')
    .replace(/\d{1,4}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{2,10}/g, ' DATE ')
    .replace(/\b(?:20\d{2}[01]\d[0-3]\d|[01]\d[0-3]\d\d{2})\b/g, ' DATE ')
    .replace(/\s+/g, ' ').toUpperCase();
  // The DATE token may occur inside the words that OCR split apart, but
  // arbitrary product text may not: BEST MILK BY is not a date label.
  const best = /\bBEST\s*(?:DATE\s*)?(?:(?:IF\s+USED\s+BY)|BY|BEFORE)\b|\bBBE\b/;
  const use = /\bUSE\s*(?:DATE\s*)?BY\b|\bUSE\s+OR\s+FREEZE\s+BY\b|\bDISCARD\b/;
  const sell = /\bSELL\s*(?:DATE\s*)?BY\b/;
  const expiry = /\bEXP(?:IR(?:ATION|ES|Y)?)?\b/;
  const labels = [
    best.test(printed) && 'Best By',
    use.test(printed) && 'Use By',
    sell.test(printed) && 'Sell By',
    expiry.test(printed) && 'Expiration'
  ].filter(Boolean);
  // Conflicting label phrases must be resolved by the user, not guessed.
  return labels.length === 1 ? labels[0] : null;
}
function normalizeTextForMatching(text) {
  return String(text || '')
    .replace(/[|!]/g, 'I')
    .replace(/0(?=[A-Z])/gi, 'O')
    .replace(/(?<=[A-Z])0/gi, 'O')
    .replace(/5(?=[A-Z])/gi, 'S')
    .replace(/(?<=[A-Z])5/gi, 'S')
    .replace(/1(?=[A-Z])/gi, 'I')
    .replace(/(?<=[A-Z])1/gi, 'I')
    .replace(/[^A-Z0-9\n ]/gi, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}
function levenshtein(a,b) {
  const s = a.toUpperCase();
  const t = b.toUpperCase();
  const dp = Array.from({length: s.length + 1}, () => Array(t.length + 1).fill(0));
  for (let i = 0; i <= s.length; i++) dp[i][0] = i;
  for (let j = 0; j <= t.length; j++) dp[0][j] = j;
  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[s.length][t.length];
}
function fuzzyCatalogCandidate(text) {
  // Fuzzy matching ordinary grocery words is unsafe: BREWED on a tea jug is
  // edit-distance 2 from BREAD. Only fuzzy-match distinctive brand tokens.

  const tokens = normalizeTextForMatching(text).split(/\s+/).filter(Boolean);
  for (const entry of KNOWN_BRANDS) {
    const direct = tokens.some(token => token === entry.token);
    if (direct) return entry;
    const fuzzy = tokens.some(token => token.length >= 4 && Math.abs(token.length - entry.token.length) <= 2 && levenshtein(token, entry.token) <= 1);
    if (fuzzy) return { ...entry, priority: entry.priority - 4 };
  }
  return null;
}
function dominantProductText(combined) {
  return combined
    .replace(/\r/g,'\n')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .filter(line => !INGREDIENT_CONTEXT.test(line))
    .filter(line => line.length <= 45)
    .slice(0, 8)
    .join('\n');
}

export function suggestYear(month, day, today = new Date()) {
  // The package does NOT establish a year. Suggest the current calendar year,
  // never roll silently to next year. The UI must visibly flag this assumption.
  const y = today.getFullYear();
  return valid(y, month, day) ? y : null;
}

// Context must be tied to the *date*, not an unrelated manufacture/lot line.
// In the absence of printed label words, a top-of-package short batch suffix
// is a useful but UNVERIFIED suggestion (never a confirmed expiration date).
function nearbyDateContext(lines, index, position=0) {
  const line = lines[index] || '';
  const prefix = line.slice(0, Math.max(0,position));
  const previous = lines.slice(Math.max(0,index-2),index).join(' ');
  const near = `${previous} ${line}`;
  const directHint = DATE_HINT.test(prefix) || /\bBEST$/i.test(prefix);
  const previousHint = DATE_HINT.test(previous);
  const negativeOnLine = NOT_EXPIRATION_HINT.test(prefix) ||
    (!directHint && NOT_EXPIRATION_HINT.test(line) && !DATE_HINT.test(line));
  const previousNegative = NOT_EXPIRATION_HINT.test(previous) && !previousHint;
  return {near, directHint, hasHint:directHint || previousHint,
    negative: negativeOnLine || (previousNegative && !directHint)};
}
function safeUnlabelledJoinedDate(value, index, suffixLength, lines, pos) {
  // OCR often runs the year together with a small production/time fragment
  // on a bottle neck. Restrict unlabelled recovery to isolated first lines;
  // 4 extra digits could just as easily be a barcode or a different date.
  if (index > 2 || suffixLength > 2) return false;
  const prefix = value.slice(0,pos).trim();
  if (prefix && !/^[^A-Z0-9]{0,5}$/i.test(prefix)) return false;
  if (NOT_EXPIRATION_HINT.test(value) || /(?:LOT|BATCH|MFD|MFG|MADE|PACKED)/i.test(lines.slice(Math.max(0,index-1),index).join(' '))) return false;
  return true;
}
function candidateScore({kind, hasHint, directHint, lineValue, ambiguous, inferredYear, y, m, d}) {
  const currentYear = new Date().getFullYear();
  const futureYears = y - currentYear;
  const candidateDate = new Date(Date.UTC(y, m - 1, d));
  const deltaDays = Math.round((candidateDate - new Date()) / 86400000);
  let score = kind === 'year-first' ? 92 : kind === 'compact-year-first' ? 89 : kind === 'month-word' ? 85 : 72;
  if (hasHint) score += 8;
  if (directHint) score += 26;
  if (NOT_EXPIRATION_HINT.test(lineValue) && !directHint) score -= 50;
  if (NUTRITION.test(lineValue)) score -= 45;
  if (ambiguous) score -= 15;
  if (inferredYear) score -= 35;
  if (futureYears > 5) score -= 20;
  if (deltaDays < -45) score -= 10;
  if (deltaDays > 365 * 6) score -= 12;
  return score;
}

function candidates(text) {
  const lines = text.replace(/\r/g,'\n').split('\n');
  const found = [];
  function add(y,m,d,match,line,kind,ambiguous=false,inferredYear=false) {
    if (!valid(y,m,d)) return;
    const position = Math.max(0, line.value.indexOf(match));
    const context = nearbyDateContext(lines, line.index, position);
    if (context.negative) return;
    const {near, directHint, hasHint} = context;
    const completePrintedLabel = labelInDateWindow(lines,line.index);
    found.push({
      date: iso(y,m,d),
      score: candidateScore({kind, hasHint, directHint, lineValue: line.value, ambiguous, inferredYear, y, m, d}) +
        (completePrintedLabel && !directHint ? 10 : 0),
      needsReview: ambiguous || !directHint || inferredYear || y > new Date().getFullYear() + 5,
      inferredYear,
      raw: match,
      dateLabel: labelFrom(line.value.slice(0, Math.max(0,position)+match.length)) || (hasHint ? labelFrom(near) : null) || labelInDateWindow(lines,line.index),
      sourceLine: line.value
    });
  }

  lines.forEach((value,index)=>{
    const line = {value,index};
    const yearFirst = /\b(20\d{2})\s*[./-]\s*(0?[1-9]|1[0-2])\s*(?:[./-]|\s+)\s*(0?[1-9]|[12]\d|3[01])(?=$|[^0-9])/g;
    for (const m of value.matchAll(yearFirst)) add(+m[1],+m[2],+m[3],m[0],line,'year-first');

    const compactYearFirst = /\b(20\d{2})\s+(0?[1-9]|1[0-2])\s+(0?[1-9]|[12]\d|3[01])\b/g;
    for (const m of value.matchAll(compactYearFirst)) add(+m[1],+m[2],+m[3],m[0],line,'compact-year-first');

    const monthWord = /\b(JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|JUL(?:Y)?|AUG(?:UST)?|SEP(?:T(?:EMBER)?)?|OCT(?:OBER)?|NOV(?:EMBER)?|DEC(?:EMBER)?)\s*[.,/\s-]*\s*(\d{1,2})(?:\s*[,./ -]\s*(20\d{2}|\d{2}))?\b/gi;
    for (const m of value.matchAll(monthWord)) {
      const month = MONTHS[m[1].slice(0,3).toUpperCase()];
      const inferred = !m[3];
      const y = inferred ? suggestYear(month,+m[2]) : (+m[3] < 100 ? 2000 + +m[3] : +m[3]);
      // Never infer a year from a random month/day in marketing, addresses,
      // ingredients, or production codes. Require nearby date-label evidence.
      const nearby = lines.slice(Math.max(0,index-3), Math.min(lines.length,index+4)).join(' ');
      const labeled = DATE_HINT.test(nearby) || /\bBEST\b[\s\S]{0,55}\b(?:USED|BY)\b/i.test(nearby);
      if (y !== null && (!inferred || labeled)) {
        const before = found.length;
        add(y,month,+m[2],m[0],line,'month-word',false,inferred);
        if (inferred && labeled && found.length > before) {
          // Strong expiry-label evidence allows an unverified yearless draft
          // through the candidate threshold; human confirmation is mandatory.
          found[found.length-1].score += 35;
          found[found.length-1].needsReview = true;
          found[found.length-1].dateLabel ||= 'Best By';
        }
      }
    }

    // Recover 2-digit years with appended time/batch digits, including
    // `11/03/2618` when the label word was missed by Google Vision. Such
    // unlabelled recovery is deliberately conservative and ALWAYS reviewed.
    const joinedBatchDate = /(^|[^0-9])(0?[1-9]|1[0-2])\s*[./-]\s*(0?[1-9]|[12]\d|3[01])\s*[./-]\s*(\d{2})(\d{1,4})(?!\d)/g;
    for (const m of value.matchAll(joinedBatchDate)) {
      const pos = m.index + m[1].length;
      const ctx = nearbyDateContext(lines,index,pos);
      const attachedLabel = /(?:^|[^A-Z])(?:BEST|EXP(?:IR(?:ATION|ES|Y)?)?|USEBY|SELLBY)(?=\d{1,2}\s*[./-])/i.test(value);
      const labeled = ctx.hasHint || attachedLabel || Boolean(labelInDateWindow(lines,index));
      if (ctx.negative) continue;
      if (!labeled && !safeUnlabelledJoinedDate(value,index,m[5].length,lines,pos)) continue;
      // 2023 is an ordinary four-digit year, not 20 + batch 23.
      if (m[4] === '20' && m[5].length === 2) continue;
      const y = 2000 + Number(m[4]);
      const before = found.length;
      const datePortion = `${m[2]}/${m[3]}/${m[4]}`;
      add(y,Number(m[2]),Number(m[3]),datePortion,line,'numeric',false);
      if (found.length > before) {
        const candidate = found[found.length-1];
        candidate.needsReview = true;
        candidate.joinedBatchCode = true;
        candidate.missingDateLabel = !labeled;
        candidate.score += labeled ? 14 : 1;
        candidate.dateLabel = (labeled ? labelFrom(ctx.near) : null) || labelInDateWindow(lines,index);
        candidate.raw = datePortion;
      }
    }

    // Compact numeric dates are inherently ambiguous. Only consider 6/8
    // digits when a nearby explicit date label is present: EXP 110326,
    // USE BY 20261103. Never mine an unlabeled barcode for a date.
    const compact = /(?:^|[^\d])((?:20\d{2}[01]\d[0-3]\d)|(?:[01]\d[0-3]\d\d{2}))(?!\d)/g;
    for (const m of value.matchAll(compact)) {
      const pos = value.indexOf(m[1]);
      const ctx = nearbyDateContext(lines,index,pos);
      if (!ctx.hasHint || ctx.negative || NUTRITION.test(value)) continue;
      const str = m[1];
      const yearFirst = str.length === 8;
      const y = yearFirst ? Number(str.slice(0,4)) : 2000 + Number(str.slice(4));
      const mo = yearFirst ? Number(str.slice(4,6)) : Number(str.slice(0,2));
      const d = yearFirst ? Number(str.slice(6)) : Number(str.slice(2,4));
      const before = found.length;
      add(y,mo,d,str,line,'compact-year-first',true);
      if (found.length > before) found[found.length-1].needsReview = true;
    }

    const numeric = /\b(0?[1-9]|[12]\d|3[01])\s*[./-]\s*(0?[1-9]|[12]\d|3[01])\s*[./-]\s*(20\d{2}|\d{2})\b/g;
    for (const m of value.matchAll(numeric)) {
      const a=+m[1], b=+m[2], y=+m[3]<100?2000 + +m[3]:+m[3];
      // Numeric package dates may be MM/DD/YYYY or DD/MM/YYYY. If either
      // component is greater than 12, the order is unambiguous. In particular,
      // "Best Before\n13/01/2023" is 13 January, not an uncertain date.
      // Mark for format review only when *both* components could be months.
      const ambiguous = a <= 12 && b <= 12 && a !== b;
      if (a <= 12) add(y, a, b, m[0], line, 'numeric', ambiguous);
      else if (b <= 12) add(y, b, a, m[0], line, 'numeric', false);
    }
  });

  const deduped = [];
  const seen = new Set();
  for (const item of found.sort((a,b)=>b.score-a.score)) {
    const key = `${item.date}|${item.raw}|${item.sourceLine}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }
  return deduped;
}

export function parseGroceryData({text='',labels=[],logos=[]}={}) {
  const rawText = String(text || '');
  const combined = [rawText,...labels.map(x=>x.description||''),...logos.map(x=>x.description||'')].join('\n');
  // Google image labels may be inaccurate (e.g. a tea jug labeled 'bread').
  // Name products from OCR printed on the package, not machine-generated labels.
  const productText = /^\s*(?:INGREDIENTS?|NUTRITION\s+FACTS|SUPPLEMENT\s+FACTS)\b/i.test(rawText) ? '' : dominantProductText(rawText);
  const normalizedProductText = normalizeTextForMatching(productText);
  const productCandidates = CATALOG
    .filter(x => x.match.test(productText) || x.match.test(normalizedProductText))
    .sort((a,b)=>b.priority-a.priority);
  const fuzzy = fuzzyCatalogCandidate(productText);
  // Reject a generic/fuzzy guess when the OCR contains a stronger, explicit
  // product phrase. Unknown products remain blank for human correction.
  const best = specificProductCandidate(rawText) || productCandidates.find(x=>x.priority >= 100) || (productCandidates.find(x=>x.product==='Bread') && !/\b(?:BOWL\s*(?:&|AND)\s*BASKET|GREAT\s+VALUE)\b/i.test(rawText) ? productCandidates.find(x=>x.product==='Bread') : null) || chooseBroadCandidate(rawText) || productCandidates[0] || fuzzy || null;

  // Printed storage directions override generic category suggestions.
  // Do not infer that all juices or sodas must be refrigerated before opening.
  const storageText = rawText.toUpperCase();
  const explicitStorage = /\b(?:KEEP|STORE)\s+REFRIGERATED\b|\bREFRIGERATE\s+(?:AT\s+ALL\s+TIMES|IMMEDIATELY)\b|\bKEEP\s+CHILLED\b/.test(storageText)
    ? 'Fridge'
    : /\bKEEP\s+FROZEN\b|\bSTORE\s+FROZEN\b|\bMAINTAIN\s+FROZEN\b/.test(storageText)
      ? 'Freezer' : null;
  const dates = candidates(rawText);
  // Printed production timestamps are not expiration dates.
  const top = dates.find(candidate => candidate.score >= 68);
  const conflictingDates = dates.some(x => x.date !== top?.date && x.score >= (top?.score || 0) - 12);
  const dateNeedsReview = Boolean(top && (top.needsReview || conflictingDates));

  return {
    product: best?.product || '',
    category: best?.category || 'Other',
    location: explicitStorage || best?.location || 'Pantry',
    storageExplicit: Boolean(explicitStorage),
    date: top?.date || '',
    dateLabel: top?.dateLabel || null,
    dateNeedsReview,
    dateYearInferred: Boolean(top?.inferredYear),
    dateInterpretationWarning: top?.joinedBatchCode ? 'A possible batch/time suffix was attached to the date. Check the package.' : (top?.needsReview ? 'Check the printed date, format, and year.' : ''),
    dateCandidates: dates.slice(0,8),
    productScore: best?.priority || 0,
    dateScore: top?.score || 0,
    quantity: 1,
    confidence: (best ? 45 : 0) + (top ? 45 : 0) + (top && !dateNeedsReview ? 10 : 0)
  };
}

export function mergeScanResults(results) {
  const scans = Object.values(results).filter(Boolean);
  const productScan = [...scans].sort((a,b)=>(b.productScore||0)-(a.productScore||0))[0];
  const allDates = scans.flatMap(s => s.dateCandidates || []).sort((a,b)=>b.score-a.score);
  const uniqueDates = [...new Map(allDates.map(c => [c.date,c])).values()];
  const chosen = allDates[0];
  const conflict = uniqueDates.some(x => x.date !== chosen?.date && x.score >= (chosen?.score || 0) - 12);
  const needsReview = Boolean(chosen && (chosen.needsReview || conflict));
  return {
    product: productScan?.product || '',
    category: productScan?.product ? productScan.category : 'Other',
    location: scans.find(s => s.storageExplicit)?.location || (productScan?.product ? productScan.location : 'Pantry'),
    storageExplicit: scans.some(s => s.storageExplicit),
    date: chosen?.date || '',
    dateLabel: chosen?.dateLabel || scans.map(s => s.dateLabel).find(Boolean) || null,
    dateNeedsReview: needsReview,
    dateYearInferred: Boolean(chosen?.inferredYear),
    dateCandidates: uniqueDates.slice(0,8),
    confidence: (productScan?.product ? 45 : 0) + (chosen ? 45 : 0) + (chosen && !needsReview ? 10 : 0)
  };
}
