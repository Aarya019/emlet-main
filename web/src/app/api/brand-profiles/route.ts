import { NextRequest, NextResponse } from 'next/server';
import { saveBrandFonts, BRAND_FONTS_NOT_SAVED } from '@/lib/brand-fonts';
import { createClient } from '@/lib/supabase/server';
import { getBrandProfiles, createBrandProfile, claimFreeAction, releaseFreeAction } from '@/lib/db/queries';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import type { BrandProfileInsert } from '@/lib/db/types';
import { DEFAULT_PRIMARY_COLOR } from '@/lib/colors/defaults';

export async function GET() {
  const supabase = await createClient();
  
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const profiles = await getBrandProfiles(user.id);
  
  return NextResponse.json({ profiles });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await checkRateLimit(user.id, 'brand-profiles', 60, 10))) {
    return rateLimitResponse();
  }

  try {
    const body = await request.json();

    // Validate required fields
    if (!body.brand_name) {
      return NextResponse.json(
        { error: 'Brand name is required' },
        { status: 400 }
      );
    }

    if (!body.secondary_color) {
      return NextResponse.json(
        { error: 'Secondary color is required' },
        { status: 400 }
      );
    }

    if (!body.background_color) {
      return NextResponse.json(
        { error: 'Background color is required' },
        { status: 400 }
      );
    }

    const { allowed } = await claimFreeAction(user.id, 'free_brand_used');
    if (!allowed) {
      return NextResponse.json(
        { error: "You've used your free brand profile - upgrade to Professional for unlimited brands." },
        { status: 402 }
      );
    }

    const profileData: BrandProfileInsert = {
      user_id: user.id,
      brand_name: body.brand_name,
      industry: body.industry || null,
      brand_voice: body.brand_voice || 'professional',
      primary_color: body.primary_color || DEFAULT_PRIMARY_COLOR,
      secondary_color: body.secondary_color,
      background_color: body.background_color,
      brand_description: body.brand_description || null,
      logo_url: body.logo_url || null,
      website_url: body.website_url || null,
      is_default: body.is_default ?? false,
    };

    const profile = await createBrandProfile(profileData);

    if (!profile) {
      await releaseFreeAction(user.id, 'free_brand_used');
      return NextResponse.json(
        { error: 'Failed to create brand profile' },
        { status: 500 }
      );
    }

    // Brand kit fonts save on their own, so the brand still saves if the fonts can't be stored yet.
    if (body.heading_font || body.body_font) {
      const saved = await saveBrandFonts(profile.id, user.id, body.heading_font, body.body_font);
      if (!saved) return NextResponse.json({ profile, warning: BRAND_FONTS_NOT_SAVED }, { status: 201 });
      return NextResponse.json({ profile: { ...profile, heading_font: body.heading_font || null, body_font: body.body_font || null } }, { status: 201 });
    }

    return NextResponse.json({ profile }, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/brand-profiles:', error);
    return NextResponse.json(
      { error: 'Internal server error' }, 
      { status: 500 }
    );
  }
}
