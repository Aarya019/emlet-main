import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { editEmailWithInstruction } from '@/lib/ai/claude';
import { getEmailGeneration, getBrandProfile, updateEmailGeneration, getOrCreateProfile, deductCredits } from '@/lib/db/queries';
import { generateEmailHtml } from '@/lib/email/renderer';
import { batchFetchPexelsImages, styleImageConfig } from '@/lib/images/pexels';
import { checkRateLimit, rateLimitResponse } from '@/lib/rateLimit';
import { keepLockedLayout } from '@/lib/email/locked';
import type { GeneratedEmail, EmailSection } from '@/lib/ai/claude';

export const maxDuration = 120;

export async function POST(request: NextRequest) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await checkRateLimit(user.id, 'edit-email', 60, 6))) {
    return rateLimitResponse();
  }

  try {
    const body = await request.json();
    const { emailGenerationId, instruction, currentContent } = body;

    if (!emailGenerationId || typeof emailGenerationId !== 'string') {
      return NextResponse.json({ error: 'emailGenerationId is required' }, { status: 400 });
    }
    if (!instruction || typeof instruction !== 'string' || !instruction.trim()) {
      return NextResponse.json({ error: 'instruction is required' }, { status: 400 });
    }

    // AI edit draws from the same pooled monthly allowance as email
    // generation and block regeneration (see credits_remaining) — checked
    // up front, deducted only once the edit actually succeeds, same pattern
    // as generate-email.
    const profile = await getOrCreateProfile(user.id);
    const isPro = profile?.plan_type === 'pro';
    if (!isPro && (!profile || profile.credits_remaining < 1)) {
      return NextResponse.json(
        { error: "You've used all your free AI actions this month — upgrade to Professional for unlimited use." },
        { status: 402 }
      );
    }

    // Fetch email + brand profile
    const generation = await getEmailGeneration(emailGenerationId, user.id);
    if (!generation) {
      return NextResponse.json({ error: 'Email not found' }, { status: 404 });
    }

    // Prefer the editor's current in-memory content over the last-saved DB row —
    // otherwise any unsaved edits (to this or any other section) get silently
    // overwritten by the AI result, which is always persisted back afterward.
    const emailContent = (currentContent?.sections?.length ? currentContent : generation.content_json) as GeneratedEmail;
    if (!emailContent?.sections?.length) {
      return NextResponse.json({ error: 'Email has no sections' }, { status: 400 });
    }

    const effectiveDesignStyle = generation.design_style || 'minimalist';

    let brandProfile = null;
    if (generation.brand_profile_id) {
      brandProfile = await getBrandProfile(generation.brand_profile_id, user.id);
    }

    // The model never sees image addresses (it would mangle or invent them), only keywords. A photo with no
    // keyword (one the user uploaded, or from a template) gets a stand-in keyword so the model can keep it;
    // without one the edit dropped it, and gallery photos came back with no address at all.
    const KEEP = 'keep-image-';
    const keptImages = new Map<string, string>();
    const keepRef = (url: string) => {
      const ref = `${KEEP}${keptImages.size + 1}`;
      keptImages.set(ref, url);
      return ref;
    };
    const forModel: GeneratedEmail = {
      ...emailContent,
      sections: emailContent.sections.map((section) => {
        const s: EmailSection = { ...section };
        if (s.imageUrl && !s.imageKeyword) s.imageKeyword = keepRef(s.imageUrl);
        if (s.backgroundImageUrl && !s.backgroundImageKeyword) s.backgroundImageKeyword = keepRef(s.backgroundImageUrl);
        if (s.images) s.images = s.images.map((img) => (img.url && !img.keyword ? { ...img, keyword: keepRef(img.url) } : img));
        return s;
      }),
    };

    // Call Claude — full edit, anything can change
    // A locked layout: tell the model, and put any layout change it makes back afterwards.
    const lockNote = emailContent.locked
      ? '\n\n(This email\'s layout is locked. Change only wording, links, photos and colours. Keep every block, its order, its type, its layout and its spacing as they are.)'
      : '';
    const { email: aiResult, summary } = await editEmailWithInstruction(
      instruction.trim() + lockNote,
      forModel,
      brandProfile,
      effectiveDesignStyle,
    );

    // Gradients are no longer an option for blocks. Keep one only where the email already had that exact
    // gradient (so an edit doesn't silently restyle an older email); drop any the model added.
    const existingGradients = new Set(emailContent.sections.map(s => s.backgroundGradient).filter(Boolean));
    for (const section of aiResult.sections) {
      if (section.backgroundGradient && !existingGradients.has(section.backgroundGradient)) delete section.backgroundGradient;
    }

    // ── Image resolution ─────────────────────────────────────────────────────
    // Build rawKeyword → resolvedUrl cache from the ORIGINAL email so unchanged
    // images don't burn Pexels API quota.
    const imageCache = new Map<string, string>();
    for (const [ref, url] of keptImages) {
      imageCache.set(`img:${ref}`, url);
      imageCache.set(`bg:${ref}`, url);
    }
    for (const section of emailContent.sections) {
      if (section.imageKeyword && section.imageUrl)
        imageCache.set(`img:${section.imageKeyword}`, section.imageUrl);
      if (section.backgroundImageKeyword && section.backgroundImageUrl)
        imageCache.set(`bg:${section.backgroundImageKeyword}`, section.backgroundImageUrl);
      if (section.images) {
        for (const img of section.images) {
          if (img.keyword && img.url)
            imageCache.set(`img:${img.keyword}`, img.url);
        }
      }
    }

    const styleImg = styleImageConfig[effectiveDesignStyle] ?? styleImageConfig['minimalist'];
    const enrichKw = (kw: string) => `${kw} ${styleImg.modifier}`.trim();

    // Collect unique keywords that need a fresh Pexels fetch
    type FetchItem = { keyword: string; orientation: 'landscape' | 'portrait' | 'square'; color?: string; preferPanoramic?: boolean };
    const fetchBatch: FetchItem[] = [];
    const fetchSet = new Set<string>();
    const queueFetch = (key: string, opts: Omit<FetchItem, 'keyword'>) => {
      if (key.includes(KEEP)) return; // a stand-in the model made up: there's no photo to search for
      if (!fetchSet.has(key)) { fetchSet.add(key); fetchBatch.push({ keyword: key, ...opts }); }
    };

    for (const section of aiResult.sections) {
      if (section.imageKeyword && !imageCache.has(`img:${section.imageKeyword}`))
        queueFetch(enrichKw(section.imageKeyword), { orientation: 'landscape', color: styleImg.color });
      if (section.backgroundImageKeyword && !imageCache.has(`bg:${section.backgroundImageKeyword}`))
        queueFetch(section.backgroundImageKeyword, { orientation: 'landscape', preferPanoramic: true });
      if (section.images) {
        for (const img of section.images) {
          if (img.keyword && !imageCache.has(`img:${img.keyword}`))
            queueFetch(enrichKw(img.keyword), { orientation: 'landscape', color: styleImg.color });
        }
      }
    }

    const fetchedMap = fetchBatch.length > 0
      ? await batchFetchPexelsImages(fetchBatch)
      : {} as Record<string, string>;

    // Apply resolved image URLs to AI result sections
    const finalSections: EmailSection[] = aiResult.sections.map(section => {
      const s: EmailSection = { ...section };
      // Strip any CDN URLs the AI may have copied — we always re-resolve
      delete s.imageUrl;
      delete s.backgroundImageUrl;

      if (s.imageKeyword) {
        const url = imageCache.get(`img:${s.imageKeyword}`) ?? fetchedMap[enrichKw(s.imageKeyword)];
        if (url) s.imageUrl = url;
      }
      if (s.backgroundImageKeyword) {
        const url = imageCache.get(`bg:${s.backgroundImageKeyword}`) ?? fetchedMap[s.backgroundImageKeyword];
        if (url) s.backgroundImageUrl = url;
      }
      if (s.images) {
        s.images = s.images.map(img => {
          if (!img.keyword) return img;
          const url = imageCache.get(`img:${img.keyword}`) ?? fetchedMap[enrichKw(img.keyword)];
          return url ? { ...img, url } : img;
        });
        // A gallery photo with no address would render as a broken image.
        s.images = s.images.filter(img => img.url);
      }
      // Stand-in keywords are only for the model.
      if (s.imageKeyword?.startsWith(KEEP)) delete s.imageKeyword;
      if (s.backgroundImageKeyword?.startsWith(KEEP)) delete s.backgroundImageKeyword;
      if (s.images) s.images = s.images.map(({ keyword, ...img }) => (keyword?.startsWith(KEEP) ? img : { ...img, keyword }));
      return s;
    });

    // A poll's ids tie its answer links to the saved results: keep them even if the model dropped them.
    const pollIds = emailContent.sections.filter(s => s.type === 'poll' && s.pollId);
    finalSections.filter(s => s.type === 'poll').forEach((s, i) => {
      if (!s.pollId && pollIds[i]) { s.pollId = pollIds[i].pollId; s.pollEmailId = pollIds[i].pollEmailId; }
    });

    const builtEmail: GeneratedEmail = {
      // Start from the email as it was so fields the edit doesn't return (the chosen fonts) aren't lost.
      ...emailContent,
      fontPairing: aiResult.fontPairing ?? emailContent.fontPairing,
      fontVariant: aiResult.fontVariant ?? emailContent.fontVariant,
      subject: aiResult.subject || emailContent.subject,
      previewText: aiResult.previewText || emailContent.previewText,
      emailType: aiResult.emailType || emailContent.emailType,
      frame: aiResult.frame ?? emailContent.frame,
      sections: finalSections,
    };
    const finalEmail: GeneratedEmail = emailContent.locked
      ? keepLockedLayout(emailContent, { ...builtEmail, locked: true })
      : builtEmail;

    // Re-render HTML
    const { html: htmlCode, reactCode } = await generateEmailHtml(
      finalEmail,
      effectiveDesignStyle,
      brandProfile,
    );

    // Persist
    await updateEmailGeneration(emailGenerationId, user.id, {
      content_json: finalEmail as never,
      html_code: htmlCode,
      react_code: reactCode,
    });

    // Deduct only on success — a failed edit shouldn't burn the user's
    // allowance, so there's nothing to claim/release around the work above.
    if (!isPro) await deductCredits(user.id, 1);

    return NextResponse.json({
      success: true,
      content_json: finalEmail,
      html_code: htmlCode,
      summary,
    });

  } catch (error) {
    console.error('Edit email error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to edit email' },
      { status: 500 },
    );
  }
}
