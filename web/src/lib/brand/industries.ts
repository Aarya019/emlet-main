/**
 * The industries a brand can pick in the brand form. The site reader must return one of these values exactly,
 * or the dropdown shows "Select industry" (that was the bug: the model answered "Home goods / E-commerce").
 */
export const INDUSTRY_GROUPS: Array<{ label: string; options: Array<{ value: string; label: string }> }> = [
  { label: 'Tech', options: [
    { value: 'Technology', label: 'Technology' },
    { value: 'SaaS', label: 'SaaS & Software' },
    { value: 'AI', label: 'AI & Machine Learning' },
    { value: 'Gaming', label: 'Gaming' },
    { value: 'Cybersecurity', label: 'Cybersecurity' },
  ] },
  { label: 'Commerce', options: [
    { value: 'E-commerce', label: 'E-commerce' },
    { value: 'Retail', label: 'Retail' },
    { value: 'Fashion', label: 'Fashion & Apparel' },
    { value: 'Food & Beverage', label: 'Food & Beverage' },
    { value: 'Real Estate', label: 'Real Estate' },
  ] },
  { label: 'Services', options: [
    { value: 'Finance', label: 'Finance & Banking' },
    { value: 'Insurance', label: 'Insurance' },
    { value: 'Legal', label: 'Legal' },
    { value: 'Consulting', label: 'Consulting' },
    { value: 'Marketing', label: 'Marketing & Advertising' },
  ] },
  { label: 'People', options: [
    { value: 'Healthcare', label: 'Healthcare' },
    { value: 'Education', label: 'Education' },
    { value: 'Non-profit', label: 'Non-profit' },
    { value: 'Government', label: 'Government' },
  ] },
  { label: 'Creative', options: [
    { value: 'Media', label: 'Media & Publishing' },
    { value: 'Entertainment', label: 'Entertainment' },
    { value: 'Travel', label: 'Travel & Hospitality' },
    { value: 'Sports', label: 'Sports & Fitness' },
    { value: 'Beauty', label: 'Beauty & Wellness' },
  ] },
];

export const INDUSTRY_VALUES: string[] = [...INDUSTRY_GROUPS.flatMap((g) => g.options.map((o) => o.value)), 'Other'];

/** Words that point to each industry, checked in order (the first match wins). */
const INDUSTRY_WORDS: Array<[string, RegExp]> = [
  ['Food & Beverage', /\b(caf[eé]s?|coffee|roaster[sy]?|bakery|bakeries|restaurant|bistro|bar|brewery|winery|wine|tea|food|beverage|drinks?|kitchen|pizza|chocolate|snacks?|deli|catering|juice|grocer(y|ies))\b/i],
  ['Beauty', /\b(beauty|skin ?care|skincare|cosmetics?|makeup|salon|spa|wellness|fragrance|perfume|hair ?care|nail|grooming)\b/i],
  ['Fashion', /\b(fashion|apparel|clothing|clothes|streetwear|footwear|shoes?|sneakers?|jewel(le)?ry|accessories|lingerie|knitwear|denim|bags?|eyewear)\b/i],
  ['Sports', /\b(sports?|fitness|gym|yoga|pilates|athletic|running|cycling|outdoor gear|supplements?)\b/i],
  ['Travel', /\b(travel|hotel|hospitality|tourism|resort|airline|holiday|vacation|hostel|tours?)\b/i],
  ['SaaS', /\b(saas|software|platform|app|api|cloud|subscription software|crm|dashboard)\b/i],
  ['AI', /\b(ai|artificial intelligence|machine learning|ml|llm)\b/i],
  ['Cybersecurity', /\b(cyber ?security|security software|infosec)\b/i],
  ['Gaming', /\b(gaming|video games?|esports)\b/i],
  ['Technology', /\b(technology|tech|electronics|hardware|gadgets?|it services)\b/i],
  ['Real Estate', /\b(real estate|property|properties|realtor|estate agents?|homes for sale)\b/i],
  ['Finance', /\b(finance|financial|bank(ing)?|fintech|payments?|invest(ing|ment)|accounting|lending)\b/i],
  ['Insurance', /\b(insurance|insurer)\b/i],
  ['Legal', /\b(legal|law firm|lawyers?|attorneys?|solicitors?)\b/i],
  ['Marketing', /\b(marketing|advertising|agency|branding|seo|social media)\b/i],
  ['Consulting', /\b(consult(ing|ancy|ants?)|advisory)\b/i],
  ['Healthcare', /\b(health ?care|medical|clinic|dental|dentist|pharmacy|therapy|hospital|physio)\b/i],
  ['Education', /\b(education|school|courses?|university|college|tutoring|learning|academy)\b/i],
  ['Non-profit', /\b(non-?profit|charity|foundation|ngo)\b/i],
  ['Government', /\b(government|council|municipal|public sector)\b/i],
  ['Media', /\b(media|publishing|publisher|magazine|news|podcast|books?)\b/i],
  ['Entertainment', /\b(entertainment|music|film|events?|theat(re|er)|concerts?|venue)\b/i],
  ['Retail', /\b(retail|store|shop|boutique|homewares?|home goods|ceramics?|pottery|mugs?|tableware|furniture|decor|gifts?|toys?|pets?|stationery|candles?|plants?|handmade)\b/i],
  ['E-commerce', /\b(e-?commerce|online store|online shop|shopify|dtc|direct to consumer)\b/i],
];

/**
 * Maps whatever the model or a user wrote ("Home goods / E-commerce", "coffee roastery") to one dropdown value.
 * `context` (the site's description) breaks ties when the label itself is vague.
 */
export function normalizeIndustry(raw: string | null | undefined, context = ''): string {
  const text = (raw ?? '').trim();
  const exact = INDUSTRY_VALUES.find((v) => v.toLowerCase() === text.toLowerCase());
  if (exact && exact !== 'Other') return exact;
  const labelMatch = INDUSTRY_GROUPS.flatMap((g) => g.options).find((o) => o.label.toLowerCase() === text.toLowerCase());
  if (labelMatch) return labelMatch.value;
  for (const source of [text, `${text} ${context}`]) {
    for (const [value, re] of INDUSTRY_WORDS) if (re.test(source)) return value;
  }
  return 'Other';
}
