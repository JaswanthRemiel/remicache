// Hand-written word lists for the guards, from general knowledge (not from any benchmark data).
// Group syntax: "canonical|alias|alias; canonical2|alias". Entries may be multi-word phrases;
// the tokenizer merges known phrases into one token before the guards run.

/** Parses "a|b|c; d|e" into alias -> canonical (the first entry of each group). */
export function groups(spec: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const g of spec.split(';')) {
    const names = g
      .split('|')
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    const canon = names[0];
    if (canon === undefined) continue;
    for (const n of names) m.set(n, canon);
  }
  return m;
}

const words = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

export const STOPWORDS = words(`
  a an the and or but if then else so of to in on at by for with about against between into
  through during before after above below from up down out off over under again further once
  here there when where why how all any both each few more most other some such only own same
  than too very can will just should would could may might must shall do does did doing done
  have has had having be is am are was were been being i me my mine myself we us our ours you
  your yours he him his she her hers it its they them their theirs what which who whom whose
  this that these those as until while also please thanks thank hi hey hello ok okay kindly
  get got give tell show let need want like know find make use using one ones way thing things
  something anything everything someone anyone much many really actually right yes yeah
`);

/**
 * Chat shorthand -> full form. Applied before every guard, so "tmrw" reaches the temporal guard
 * as "tomorrow". An empty string drops the token. Ambiguous short forms (r, k, min, cos, def, la)
 * are left alone.
 */
export const SHORTHAND: Record<string, string> = {
  rn: 'right now',
  tmrw: 'tomorrow',
  tmr: 'tomorrow',
  tmrrw: 'tomorrow',
  tomorow: 'tomorrow',
  '2moro': 'tomorrow',
  '2mrw': 'tomorrow',
  tdy: 'today',
  '2day': 'today',
  yday: 'yesterday',
  ystrdy: 'yesterday',
  tonite: 'tonight',
  '2nite': 'tonight',
  wknd: 'weekend',
  ppl: 'people',
  u: 'you',
  ur: 'your',
  pls: 'please',
  plz: 'please',
  plss: 'please',
  thx: 'thanks',
  thnx: 'thanks',
  thanx: 'thanks',
  ty: 'thank you',
  tysm: 'thank you',
  'b/w': 'between',
  btwn: 'between',
  'w/o': 'without',
  'w/': 'with',
  asap: 'as soon as possible',
  approx: 'approximately',
  abt: 'about',
  bc: 'because',
  'b/c': 'because',
  cuz: 'because',
  coz: 'because',
  bcoz: 'because',
  bcz: 'because',
  btw: 'by the way',
  imo: 'in my opinion',
  imho: 'in my opinion',
  idk: 'i do not know',
  dunno: 'do not know',
  tbh: 'to be honest',
  fyi: 'for your information',
  afaik: 'as far as i know',
  iirc: 'if i remember correctly',
  aka: 'also known as',
  'e.g': 'for example',
  eg: 'for example',
  'i.e': 'that is',
  ie: 'that is',
  etc: 'and so on',
  wrt: 'with respect to',
  'w.r.t': 'with respect to',
  thru: 'through',
  tho: 'though',
  altho: 'although',
  gonna: 'going to',
  wanna: 'want to',
  gotta: 'got to',
  gimme: 'give me',
  lemme: 'let me',
  kinda: 'kind of',
  sorta: 'sort of',
  nvm: '',
  lol: '',
  lmao: '',
  msg: 'message',
  pic: 'picture',
  pics: 'pictures',
  yr: 'year',
  yrs: 'years',
  wk: 'week',
  wks: 'weeks',
  hr: 'hour',
  hrs: 'hours',
  b4: 'before',
  diff: 'difference',
  avg: 'average',
  qty: 'quantity',
  amt: 'amount',
  govt: 'government',
  dept: 'department',
  acct: 'account',
  pwd: 'password',
  pkg: 'package',
  repo: 'repository',
  env: 'environment',
  db: 'database',
  sth: 'something',
  smth: 'something',
  ofc: 'of course',
  obv: 'obviously',
  prob: 'probably',
  rly: 'really',
  hlo: 'hello',
  hii: 'hi',
  helo: 'hello',
  wat: 'what',
  wut: 'what',
  bday: 'birthday',
  xmas: 'christmas',
  luv: 'love',
  // Contractions typed without an apostrophe.
  dont: 'do not',
  doesnt: 'does not',
  didnt: 'did not',
  isnt: 'is not',
  arent: 'are not',
  wasnt: 'was not',
  werent: 'were not',
  havent: 'have not',
  hasnt: 'has not',
  hadnt: 'had not',
  couldnt: 'could not',
  shouldnt: 'should not',
  wouldnt: 'would not',
  mustnt: 'must not',
  neednt: 'need not',
  cant: 'can not',
  wont: 'will not',
  aint: 'is not',
  im: 'i am',
  ive: 'i have',
  youre: 'you are',
  whats: 'what is',
  thats: 'that is',
  hows: 'how is',
};

// ---------- numbers ----------

export const SMALL_NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  dozen: 12,
};

export const ORDINAL_WORDS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
  eleventh: 11,
  twelfth: 12,
  thirteenth: 13,
  fourteenth: 14,
  fifteenth: 15,
  sixteenth: 16,
  seventeenth: 17,
  eighteenth: 18,
  nineteenth: 19,
  twentieth: 20,
  thirtieth: 30,
  fortieth: 40,
  fiftieth: 50,
  hundredth: 100,
  thousandth: 1000,
};

export const SCALE_WORDS: Record<string, number> = {
  hundred: 100,
  thousand: 1e3,
  lakh: 1e5,
  lakhs: 1e5,
  lac: 1e5,
  lacs: 1e5,
  million: 1e6,
  millions: 1e6,
  crore: 1e7,
  crores: 1e7,
  billion: 1e9,
  billions: 1e9,
  trillion: 1e12,
};

/** Suffixes glued to digits: 50k, 2.5m (million only with a currency), 3bn, 1.2cr, 5l is litres. */
export const NUMBER_SUFFIXES: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  mn: 1e6,
  bn: 1e9,
  b: 1e9,
  cr: 1e7,
  lakh: 1e5,
  lac: 1e5,
};

// ---------- units and currencies ----------

/** Units that count anywhere in the text. */
export const UNITS = groups(`
  mm|millimeter|millimetre|millimeters|millimetres; cm|centimeter|centimetre|centimeters|centimetres;
  m|meter|metre|meters|metres; km|kms|kilometer|kilometre|kilometers|kilometres;
  inch|inches; ft|foot|feet; yard|yards|yd|yds; mile|miles; nautical mile|nautical miles;
  mg|milligram|milligrams|milligramme; g|gram|grams|gm|gms|gramme|grammes;
  kg|kgs|kilo|kilos|kilogram|kilograms|kilogramme; lb|lbs|pound|pounds; oz|ounce|ounces;
  ton|tons|tonne|tonnes|metric ton; ml|milliliter|millilitre|milliliters|millilitres;
  l|liter|litre|liters|litres|ltr|ltrs; gallon|gallons|gal; cup|cups; tbsp|tablespoon|tablespoons;
  tsp|teaspoon|teaspoons; pint|pints; quart|quarts;
  celsius|°c|centigrade|degrees celsius|degree celsius; fahrenheit|°f|degrees fahrenheit|degree fahrenheit;
  kelvin; kb|kilobyte|kilobytes; mb|megabyte|megabytes; gb|gigabyte|gigabytes|gigs;
  tb|terabyte|terabytes; kbps; mbps; gbps; km/h|kmph|kph|kmh|kilometers per hour|kilometres per hour;
  mph|miles per hour; m/s|meters per second|metres per second; knot|knots;
  sqft|sq ft|square foot|square feet; sqm|sq m|square meter|square metre|square meters|square metres;
  sq km|square kilometer|square kilometre|square kilometers|square kilometres; acre|acres;
  hectare|hectares; kwh|kilowatt hour|kilowatt hours; watt|watts|w; kw|kilowatt|kilowatts;
  hp|horsepower; kcal|calorie|calories|cal; mah; volt|volts|v; amp|amps|ampere|amperes;
  mcg|µg|μg|microgram|micrograms; ms|millisecond|milliseconds; μs|µs|microsecond|microseconds;
  ns|nanosecond|nanoseconds;
  rpm; psi; dpi; ppm
`);

/** Time units: counted only right after a number ("5 days"), so "weekly" vs "every week" passes. */
export const TIME_UNITS = groups(`
  s|sec|secs|second|seconds; min|mins|minute|minutes;
  h|hour|hours; day|days; week|weeks; month|months; year|years; decade|decades; century|centuries
`);

/** Unit spellings that are also ordinary words or letters: counted only right after a number. */
export const SHORT_UNITS = words('m g l w v h s c f in cup cups ton tons gal cal amp amps');

export const CURRENCIES = groups(`
  usd|$|us$|dollar|dollars|us dollar|us dollars|buck|bucks; inr|₹|rs|rupee|rupees|indian rupee|indian rupees;
  eur|€|euro|euros; gbp|£|pound sterling|pounds sterling|sterling|quid; jpy|¥|yen;
  cny|yuan|rmb|renminbi; aud|australian dollar|australian dollars|a$; cad|canadian dollar|canadian dollars|c$;
  sgd|singapore dollar|singapore dollars|s$; aed|dirham|dirhams; chf|swiss franc|swiss francs;
  rub|ruble|rubles|rouble|roubles; paise|paisa; cent|cents|¢
`);

// ---------- negation ----------

export const NEGATORS = groups(`
  not|never|no|none|nobody|nothing|nowhere|neither|nor|cannot|without|w/o|non;
  except|excluding|exclude|excludes|excluded|unless|apart from|other than
`);

/** Phrases that contain a negator but don't negate the content. */
/** Phrases that contain a negator but don't negate the content (bounds like "no more than" are quantifiers). */
export const NEGATION_EXCEPTION_PHRASES = [
  'not only',
  'no doubt',
  'no matter',
  'not sure',
  'no idea',
  'do not know',
  'or not',
  'if not',
  'no worries',
  'no problem',
  'never mind',
];

// ---------- quantifiers ----------

export const QUANTIFIERS = groups(`
  all|every|each|everything|everyone|everybody|entire|whole;
  some|any|anything|anyone|someone|something|a few|a couple of|a couple;
  few|very few; several; many|lots|a lot|lots of|a lot of|plenty|plenty of|numerous; most|majority|most of;
  both; either; only|solely|exclusively; exactly|precisely;
  at least|minimum|no less than|not less than|no fewer than|or more|or above|and above|more than|greater than|over|above|exceeding;
  at most|maximum|no more than|not more than|or less|or fewer|or below|and below|less than|fewer than|under|below|up to|upto|within
`);

/** Bound words that are prepositions too: they count only right before a number or currency. */
export const NUMERIC_ONLY_QUANTIFIERS = new Set([
  ...'over above under below within exceeding'.split(' '),
  'more than',
  'less than',
  'greater than',
  'fewer than',
]);

// ---------- comparatives ----------

/** Irregular comparative forms -> [base, degree]. */
export const IRREGULAR_COMPARATIVES: Record<string, [string, 'comp' | 'sup']> = {
  better: ['good', 'comp'],
  best: ['good', 'sup'],
  worse: ['bad', 'comp'],
  worst: ['bad', 'sup'],
  further: ['far', 'comp'],
  farther: ['far', 'comp'],
  furthest: ['far', 'sup'],
  farthest: ['far', 'sup'],
  latest: ['new', 'sup'],
  elder: ['old', 'comp'],
  eldest: ['old', 'sup'],
};

/** Adjectives on a shared scale: [scale, direction]. "cheaper" = "less expensive". */
export const SCALES: Record<string, [string, 1 | -1]> = {
  cheap: ['price', -1],
  inexpensive: ['price', -1],
  affordable: ['price', -1],
  expensive: ['price', 1],
  pricey: ['price', 1],
  costly: ['price', 1],
  big: ['size', 1],
  large: ['size', 1],
  huge: ['size', 1],
  small: ['size', -1],
  little: ['size', -1],
  tiny: ['size', -1],
  fast: ['speed', 1],
  quick: ['speed', 1],
  rapid: ['speed', 1],
  speedy: ['speed', 1],
  slow: ['speed', -1],
  good: ['quality', 1],
  bad: ['quality', -1],
  poor: ['quality', -1],
  high: ['level', 1],
  low: ['level', -1],
  long: ['length', 1],
  short: ['length', -1],
  old: ['age', 1],
  new: ['age', -1],
  easy: ['difficulty', -1],
  simple: ['difficulty', -1],
  hard: ['difficulty', 1],
  difficult: ['difficulty', 1],
  heavy: ['weight', 1],
  light: ['weight', -1],
  hot: ['temperature', 1],
  warm: ['temperature', 1],
  cold: ['temperature', -1],
  cool: ['temperature', -1],
  strong: ['strength', 1],
  weak: ['strength', -1],
  safe: ['safety', 1],
  risky: ['safety', -1],
  dangerous: ['safety', -1],
};

/** Words ending in -er/-est that aren't comparatives, even though their stem is a word. */
export const NOT_COMPARATIVES = words(`
  never ever over under after other either neither rather whether however whatever whenever
  wherever water paper offer order power tower number member computer user letter matter manner
  answer layer player owner corner border butter dinner finger flower ginger hammer hunger
  river silver summer winter sister brother mother father daughter master monster poster
  printer register router server shower sticker timer tower trader traveler wonder centre center
  interest forest request contest protest suggest honest modest harvest digest invest arrest
  rest test best west nest chest guest quest pest vest manifest
  later earlier sooner
`);

// ---------- temporal ----------

export const WEEKDAYS = groups(`
  monday|mon; tuesday|tue|tues; wednesday|wed; thursday|thu|thur|thurs; friday|fri; saturday; sunday
`);

/** "may" and "march" count only next to a number or after in/of/this/next/last/early/mid/late. */
export const MONTHS = groups(`
  january|jan; february|feb; march; april|apr; may; june|jun; july|jul; august|aug;
  september|sep|sept; october|oct; november|nov; december|dec
`);
export const AMBIGUOUS_MONTHS = words('may march');

/** Relative days. Present-time words (now, today, currently) mean the default and are ignored. */
export const RELATIVE_DAYS = groups(`
  tomorrow|day after today; yesterday; tonight|this evening|this night; day after tomorrow; day before yesterday;
  this morning; this afternoon; last night
`);
export const PRESENT_WORDS = words(
  'now today currently current presently nowadays right now at the moment these days this moment',
);
export const PRESENT_PHRASES = ['right now', 'at the moment', 'these days', 'this moment'];

export const RELATIVE_MODIFIERS = groups(`
  next|coming|upcoming|following; last|past|previous|prior; this|current; early; late; mid
`);
export const PERIOD_WORDS = groups(`
  day|days; week|weeks; weekend|weekends; month|months; year|years; quarter|quarters; decade|decades;
  century|centuries; morning; afternoon; evening; night; season; semester; financial year|fiscal year|fy
`);
export const SEASONS = words('spring summer autumn winter monsoon');
export const TEMPORAL_MARKERS = groups(`
  before|prior to|earlier than|until|till|up until|by the end of; after|since|later than;
  ago; later|from now|hence; within
`);
export const FREQUENCY_WORDS = groups(`
  hourly|every hour|per hour; daily|every day|per day|a day; weekly|every week|per week|a week;
  monthly|every month|per month|a month; yearly|annually|annual|every year|per year|a year|per annum|p.a;
  quarterly|every quarter
`);
/** Parts of the day; evening and night are one part, as in "tonight" = "this evening". */
export const DAY_PARTS = groups('noon; midnight; morning; afternoon; evening|night');

// ---------- target and format ----------

export const PROGRAMMING_LANGUAGES = groups(`
  python|py|python3; javascript|js|ecmascript; typescript|ts; java; c; c++|cpp; c#|csharp;
  go|golang; rust; ruby; php; swift; kotlin; scala; r; sql; bash|shell|sh|shell script|zsh;
  powershell; perl; haskell; lua; dart; elixir; julia; matlab; node.js|node|nodejs; html; css;
  objective-c; f#; clojure; erlang; fortran; cobol; assembly; solidity; vba; groovy
`);
/** Language names that are also ordinary words or letters: counted only in a code context. */
export const AMBIGUOUS_PROGRAMMING = words(
  'c go r swift rust java dart julia assembly node sh shell',
);

export const OUTPUT_FORMATS = groups(`
  json; yaml|yml; xml; csv; tsv; markdown|md; table|tabular|tables; bullet points|bullets|bullet list|bulleted list|bullet;
  numbered list; paragraph|paragraphs; pdf; excel|xlsx|spreadsheet; toml; plain text; latex;
  essay; email|e-mail|mail; tweet; poem; haiku; outline; slides|presentation; diagram; flowchart;
  code block; regex|regular expression; graph|chart
`);

export const NATURAL_LANGUAGES = groups(`
  english; hindi; french; spanish; german; chinese|mandarin; cantonese; japanese; korean; arabic;
  portuguese; russian; italian; tamil; telugu; bengali|bangla; marathi; gujarati; kannada; malayalam;
  punjabi; urdu; dutch; turkish; vietnamese; thai; indonesian; malay; swahili; hebrew; greek;
  polish; swedish; norwegian; danish; finnish; czech; hungarian; romanian; ukrainian; persian|farsi;
  nepali; sanskrit; latin; filipino|tagalog; odia|oriya; assamese; sinhala
`);
/** Language names that are also verbs: counted only after in/into/to/from or when capitalized. */
export const AMBIGUOUS_NATURAL = words('polish');

export const TONES = groups(`
  formal|professional|formally|professionally; casual|informal|friendly|casually|informally;
  funny|humorous|humorously; sarcastic; polite|politely; rude
`);
export const LENGTHS = groups(`
  short|brief|concise|briefly|concisely|shortly|in short|tl;dr|tldr|summary|summarize|summarise;
  detailed|long|in-depth|in depth|elaborate|thorough|thoroughly|comprehensive|in detail|step by step|step-by-step
`);
/** Words that make an ambiguous programming-language name count when adjacent. */
export const CODE_CONTEXT = words(
  'code program programs script scripts language function functions snippet implementation class library compiler syntax',
);

// ---------- entities ----------

/**
 * Names whose aliases need mapping, or that are also ordinary English words and so would be
 * missed by the "not in the word list" rule. Unknown lowercase names don't need listing.
 */
export const NAMES = groups(`
  united states|usa|u.s.a|u.s|united states of america|america; united kingdom|uk|u.k|britain|great britain;
  england; scotland; wales; united arab emirates|uae; czechia|czech republic; netherlands|holland;
  myanmar|burma; turkey|turkiye; south korea|korea|republic of korea; north korea; new zealand;
  saudi arabia|saudi; south africa; sri lanka; costa rica; china; japan; india; jordan; chad;
  georgia; guinea; niger; china; iran; iraq; oman; peru; cuba; mali; togo; malta; panama;
  mumbai|bombay; delhi|new delhi; bengaluru|bangalore; chennai|madras; kolkata|calcutta; pune|poona;
  kochi|cochin; thiruvananthapuram|trivandrum; mysuru|mysore; vadodara|baroda; varanasi|banaras|benares;
  gurugram|gurgaon; visakhapatnam|vizag; puducherry|pondicherry; mangaluru|mangalore; odisha|orissa;
  new york|nyc|new york city; los angeles; san francisco|sf; las vegas|vegas; washington dc|washington d.c;
  philadelphia|philly; mexico city; hong kong; ho chi minh city|saigon; abu dhabi; tel aviv; cape town;
  kuala lumpur; st petersburg|saint petersburg; tamil nadu; west bengal; uttar pradesh; andhra pradesh;
  madhya pradesh; himachal pradesh; new jersey; middle east; north america; south america;
  southeast asia; latin america;
  american|americans; indian|indians; british; chinese; japanese; french; german; italian; spanish;
  canadian|canadians; australian|australians; mexican|mexicans; brazilian|brazilians; russian|russians;
  korean|koreans; pakistani|pakistanis; bangladeshi; nepali|nepalese; sri lankan; thai; vietnamese;
  indonesian; filipino; turkish; greek; dutch; swiss; swedish; norwegian; danish; finnish; irish;
  scottish; egyptian; nigerian; kenyan; israeli; iranian; saudi arabian;
  apple; amazon; google; microsoft; meta; windows; android; mac|macos|mac os|osx|os x; linux; ubuntu;
  iphone; ipad; macbook; chrome; firefox; safari; tesla; samsung; oneplus; sony; nokia; intel; nvidia;
  netflix; spotify; uber; ola; swiggy; zomato; flipkart; paytm; gpay|google pay; whatsapp; instagram;
  facebook; youtube; linkedin; github; gitlab; docker; kubernetes|k8s; aws|amazon web services;
  azure; gcp|google cloud; firebase; postgres|postgresql; mysql; mongodb|mongo; redis; sqlite;
  oracle; excel; gmail; bitcoin|btc; ethereum|eth; visa; mastercard; paypal; diwali|deepavali;
  christmas; eid; holi; easter; ramadan; thanksgiving; new year|new year's
`);
/** Aliases that are ordinary words in lowercase ("us"): only the given capitalisation counts. */
export const CASED_NAMES: Record<string, string> = { US: 'united states' };

/**
 * Words on one axis with opposite signs. A mismatch only when both messages use the axis with
 * different signs ("safe" vs "risky"); a word with no counterpart on the other side is ignored.
 * Un- words ("unsafe") are handled by the negation guard's prefix rule instead.
 */
const OPPOSITE_AXES: [axis: string, plus: string, minus: string][] = [
  ['safety', 'safe secure harmless', 'risky dangerous toxic harmful poisonous insecure'],
  ['level', 'high higher highest', 'low lower lowest'],
  ['order', 'ascending increasing', 'descending decreasing'],
  ['switch', 'enable enabled activate activated', 'disable disabled deactivate deactivated'],
  ['change', 'increase raise grow', 'decrease reduce cut shrink'],
  ['trade', 'buy buying purchase', 'sell selling'],
  ['edit', 'add insert append', 'remove delete'],
  ['transfer', 'upload import', 'download export'],
  ['crypt', 'encrypt encode', 'decrypt decode'],
  ['inclusion', 'include including included', 'exclude excluding excluded'],
  ['extreme', 'maximum max', 'minimum min'],
  ['sign', 'positive', 'negative'],
  ['flow', 'input inbound incoming', 'output outbound outgoing'],
  ['axis', 'horizontal', 'vertical'],
  ['side', 'left', 'right'],
  ['ns', 'north northern', 'south southern'],
  ['ew', 'east eastern', 'west western'],
  ['case', 'uppercase', 'lowercase'],
  ['edge', 'start beginning begin', 'end ending finish'],
  ['state', 'open opened', 'close closed'],
  ['result', 'win winning', 'lose losing'],
  ['money', 'profit gain income', 'loss expense'],
  ['account', 'credit', 'debit'],
  ['bank', 'deposit', 'withdraw withdrawal'],
  ['sex', 'male men man boys boy', 'female women woman girls girl'],
  ['wetness', 'wet', 'dry'],
  ['brightness', 'light bright', 'dark dim'],
  ['truth', 'true', 'false'],
  ['legality', 'legal', 'illegal'],
  ['pass', 'pass passed', 'fail failed'],
  ['push', 'push', 'pull'],
  ['join', 'join merge', 'split leave'],
];

export const OPPOSITES: Record<string, [string, 1 | -1]> = {};
for (const [axis, plus, minus] of OPPOSITE_AXES) {
  for (const w of plus.split(' ')) OPPOSITES[w] = [axis, 1];
  for (const w of minus.split(' ')) OPPOSITES[w] = [axis, -1];
}
