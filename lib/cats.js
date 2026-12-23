// Expense categories, and a guess from the text (bank merchant names included).
// A guess is never saved by itself: only what someone picks is stored.
export const CATS = ['food', 'groceries', 'transport', 'shopping', 'bills', 'home', 'health', 'fun', 'travel', 'education', 'other'];

// First match wins, so the more specific groups come first.
const RULES = [
  ['groceries', /grocer|super ?(market|shop)|shwapno|agora|meena ?bazar|unimart|chaldal|minimart|indomaret|alfamart|circle ?k|7-?eleven|family ?mart|fresh ?mart/],
  ['food', /food|breakfast|lunch|dinner|snack|coffee|cafe|café|\btea\b|\bcha\b|restau|resto|kitchen|warung|burger|pizza|\bkfc\b|mcdonald|starbucks|bakery|sweets|biryani|grill|chicken|roaster|biriyani|kacchi|kebab|sushi|ramen|noodle|\bbbq\b|\bwater\b|juice|ice ?cream|bistro|\beat|brunch/],
  ['transport', /grab|uber|pathao|gojek|taxi|\bcab\b|\bcng\b|rickshaw|\bbus\b|train|metro|\bmrt\b|fuel|petrol|octane|diesel|parking|\btoll\b|\bride|scooter/],
  ['travel', /flight|airline|airways|airport|biman|us-?bangla|novoair|hotel|hostel|resort|villa|airbnb|booking\.|agoda|trip\.com|visa fee|\btours?\b|\bmas\b/],
  ['bills', /electric|desco|dpdc|\bgas bill|\bwasa\b|internet|wifi|broadband|recharge|mobile|grameen|robi|banglalink|airtel|teletalk|roaming|\bbill\b|subscription|netflix|spotify|youtube|icloud|google|chatgpt|openai|claude|anthropic|insurance|\btax\b/],
  ['health', /pharma|\bdrugs?\b|medicine|doctor|hospital|clinic|dental|dentist|\blab\b|diagnostic|\bgym\b|fitness|spa\b|massage/],
  ['education', /school|college|universit|tuition|course|udemy|coursera|\bbooks?\b|exam/],
  ['home', /\brent\b|furniture|ikea|repair|plumber|cleaning|laundry|\bmaid\b|household/],
  ['fun', /movie|cinema|cineplex|concert|ticket|beach|club|\bbar\b|game|steam|party|museum|\bpark\b|surf|snorkel/],
  ['shopping', /shop|store|mall|cloth|shirt|shoe|daraz|amazon|aliexpress|uniqlo|zara|h&m|\baarong\b|gift|souvenir|electronics|gadget|computer|\btech\b|jewel|cosmetic|fashion|boutique|tailor|\bbata\b|\bapex\b|\blotto\b|lubnan|richman|ecstasy|\bsailor\b|le ?reve|cats ?eye|\brang\b|star ?tech|\bryans\b|\bbazar\b|market/],
];

export function guessCat(what) {
  const s = String(what || '').toLowerCase();
  for (const [cat, re] of RULES) if (re.test(s)) return cat;
  return 'other';
}
