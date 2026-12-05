import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { anthropic } from '@/lib/ai/claude';
import type Anthropic from '@anthropic-ai/sdk';
import { fetchSitePage, readSiteColors, extractLogo } from '@/lib/brand/site-scrape';
import { colorDistance, lightness, type SiteColors } from '@/lib/brand/site-colors';
import { INDUSTRY_VALUES, normalizeIndustry } from '@/lib/brand/industries';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { DEFAULT_PRIMARY_COLOR } from '@/lib/colors/defaults';

interface BrandAnalysisResult {
  brandName: string;
  industry: string;
  brandVoice: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  logoUrl?: string;
  brandDescription: string;
}

export async function POST(request: NextRequest) {
  try {
    // Verify authentication
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    if (!(await checkRateLimit(user.id, 'analyze-brand', 60, 5))) {
      return rateLimitResponse();
    }

    const body = await request.json();
    const { websiteUrl } = body;

    if (!websiteUrl) {
      return NextResponse.json(
        { error: 'Website URL is required' },
        { status: 400 }
      );
    }

    // Clean the URL (remove protocol if present)
    const domain = websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '').split('/')[0];
    // Remove www. prefix
    const cleanDomain = domain.replace(/^www\./, '');

    console.log('Analyzing brand for domain:', cleanDomain);

    // Step 1: read the home page once: its colours, its logo.
    const page = await fetchSitePage(websiteUrl);
    const { css: websiteCSS, colors } = page ? await readSiteColors(page) : { css: '', colors: { reasons: [] } as SiteColors };
    if (colors.reasons.length) console.log('Brand colours for', cleanDomain, colors.reasons);

    // The logo in the site's header when it has one Gmail and Outlook can show (PNG/JPG), else Google's icon service.
    const logoUrl = (page && extractLogo(page.html, page.base))
      || `https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=http://${cleanDomain}&size=256`;

    // Step 2: Call Jina AI Reader to get clean website content for text analysis
    const websiteContent = await fetchWebsiteContent(websiteUrl);

    // Step 3: Use Claude for the name, voice, industry and description (and colours only when the page gave none)
    const brandAnalysis = await analyzeBrandWithClaude(websiteContent, websiteCSS.slice(0, 12_000), cleanDomain);

    // Combine all data
    const result: BrandAnalysisResult = {
      brandName: brandAnalysis.brandName || extractDomainName(cleanDomain),
      industry: brandAnalysis.industry,
      brandVoice: brandAnalysis.brandVoice,
      ...pickColors(colors, brandAnalysis),
      logoUrl,
      brandDescription: brandAnalysis.description,
    };

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error analyzing brand:', error);
    return NextResponse.json(
      { 
        error: 'Failed to analyze brand',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * Fetch clean website content using Jina AI Reader
 */
async function fetchWebsiteContent(url: string): Promise<string> {
  try {
    const jinaUrl = `https://r.jina.ai/${url}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let response: Response;
    try {
      response = await fetch(jinaUrl, {
        headers: { 'Accept': 'text/plain' },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      console.warn('Jina AI Reader failed:', response.status);
      return '';
    }

    const content = await response.text();
    
    // Limit content to first 4000 characters to avoid token limits
    return content.substring(0, 4000);
  } catch (error) {
    console.warn('Jina AI fetch failed:', error);
    return '';
  }
}

/**
 * Analyze brand using Claude - extracts all brand information
 */
async function analyzeBrandWithClaude(
  websiteContent: string,
  websiteCSS: string,
  domain: string
): Promise<{
  brandName: string;
  brandVoice: 'professional' | 'friendly' | 'casual' | 'formal';
  industry: string;
  description: string;
  primaryColor: string;
  secondaryColor?: string;
}> {
  const cssSection = websiteCSS
    ? `\nWEBSITE CSS (first 12,000 chars — use this to identify real brand colors):\n${websiteCSS}\n`
    : '';

  const prompt = `Analyze the following website content and CSS to extract comprehensive brand information.

WEBSITE DOMAIN: ${domain}
WEBSITE CONTENT:
${websiteContent}
${cssSection}
Analyze and return ONLY a JSON object with this exact structure:
{
  "brandName": "The official brand/company name (extract from content or use domain)",
  "brandVoice": "Describe brand voice in 2-4 words (e.g., 'Professional and trustworthy', 'Casual and playful', 'Bold and innovative')",
  "industry": "Exactly one of: ${INDUSTRY_VALUES.join(', ')}. A shop selling physical goods online is Retail unless one of Fashion, Beauty, Food & Beverage or Sports fits better; a café, roastery, bakery or restaurant is Food & Beverage.",
  "description": "A concise 1-2 sentence description of what the brand does and its positioning",
  "primaryColor": "Main brand color in hex format. PRIORITY ORDER: (1) CSS custom properties like --primary, --brand-color, --color-primary in the CSS; (2) background-color or color of nav/header/button/CTA selectors; (3) most-used saturated non-gray color. Return '${DEFAULT_PRIMARY_COLOR}' if nothing identifiable.",
  "secondaryColor": "Secondary/accent brand color in hex if clearly distinct from primary (min 40 RGB distance), or empty string"
}

COLOR EXTRACTION RULES (critical):
- Look at CSS custom properties first: --primary, --secondary, --brand, --accent, --color-primary, --theme-color, etc.
- Then look at: button { background-color }, .btn { background }, a { color }, nav/header background
- Ignore pure white (#ffffff, near-whites), pure black (#000000, near-blacks), and grays (where R≈G≈B)
- The primary color should be the most distinctive, saturated brand color
- Return actual hex values found in the CSS, not guesses

Focus on:
- Brand name from headers, titles, or prominent text
- Tone and personality in the copy
- Industry/sector from products/services mentioned
- Value proposition and positioning

Return ONLY valid JSON, no markdown formatting or explanations.`;

  try {
    const response = await anthropic.messages.create({
      model: 'claude-haiku-4-5',
      max_tokens: 1024,
      thinking: { type: 'disabled' },
      messages: [{ role: 'user', content: prompt }],
    });
    const textBlock = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text');
    const text = textBlock?.text ?? '';

    // Extract JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in response');
    }

    const analysis = JSON.parse(jsonMatch[0]);
    
    // Map brand voice to valid database values
    const brandVoiceText = (analysis.brandVoice || '').toLowerCase();
    let mappedBrandVoice: 'professional' | 'friendly' | 'casual' | 'formal' = 'professional';
    
    if (brandVoiceText.includes('friendly') || brandVoiceText.includes('warm')) {
      mappedBrandVoice = 'friendly';
    } else if (brandVoiceText.includes('casual') || brandVoiceText.includes('playful') || brandVoiceText.includes('relaxed')) {
      mappedBrandVoice = 'casual';
    } else if (brandVoiceText.includes('formal') || brandVoiceText.includes('serious') || brandVoiceText.includes('corporate')) {
      mappedBrandVoice = 'formal';
    }
    
    return {
      brandName: analysis.brandName || extractDomainName(domain),
      brandVoice: mappedBrandVoice,
      industry: normalizeIndustry(analysis.industry, `${analysis.description ?? ''} ${websiteContent.slice(0, 1500)}`),
      description: analysis.description || 'Brand description not available',
      primaryColor: analysis.primaryColor || DEFAULT_PRIMARY_COLOR,
      secondaryColor: analysis.secondaryColor || undefined,
    };
  } catch (error) {
    console.warn('Claude analysis failed:', error);
    return {
      brandName: extractDomainName(domain),
      brandVoice: 'professional',
      industry: normalizeIndustry('', websiteContent.slice(0, 1500)),
      description: 'Brand description not available',
      primaryColor: DEFAULT_PRIMARY_COLOR,
    };
  }
}

const HEX = /^#[0-9a-f]{6}$/i;
const hexOrUndefined = (v?: string) => (v && HEX.test(v.trim()) ? v.trim().toLowerCase() : undefined);

/**
 * The colours saved on the new brand. What the page itself says wins; the model's reading of the CSS only fills
 * a gap. Every field comes back filled so the form never keeps a colour from a different brand or the defaults.
 */
function pickColors(
  colors: SiteColors,
  claude: { primaryColor?: string; secondaryColor?: string },
): { primaryColor: string; secondaryColor: string; backgroundColor: string } {
  const claudePrimary = hexOrUndefined(claude.primaryColor);
  const claudeSecondary = hexOrUndefined(claude.secondaryColor);
  const primary = colors.primary
    ?? (claudePrimary && claudePrimary !== DEFAULT_PRIMARY_COLOR ? claudePrimary : undefined)
    ?? DEFAULT_PRIMARY_COLOR;
  const distinct = (c?: string) => (c && colorDistance(c, primary) > 50 ? c : undefined);
  const secondary = colors.secondary
    ?? distinct(claudeSecondary)
    ?? distinct(colors.text)
    // Last resort: a deep shade of the primary, so the pair still belongs together.
    ?? (lightness(primary) > 0.3 ? shade(primary, 0.45) : '#1f2937');
  return { primaryColor: primary, secondaryColor: secondary, backgroundColor: colors.background ?? '#ffffff' };
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * (1 - amount)).toString(16).padStart(2, '0');
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/**
 * Extract a readable name from domain
 */
function extractDomainName(domain: string): string {
  const name = domain.split('.')[0];
  return name.charAt(0).toUpperCase() + name.slice(1);
}
