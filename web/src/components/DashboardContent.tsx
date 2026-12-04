'use client';

import { startTransition, useActionState, useEffect, useMemo, useState } from 'react';
import { startTemplate } from '@/app/actions/templates';
import { startBlankEmail, type StartBlankEmailState } from '@/app/actions/emails';
import SubmitButton from '@/components/SubmitButton';
import { signOut } from '@/app/actions/auth';
import type { BrandProfile, BrandVoice, EmailGeneration, DesignStyle, PlanType } from '@/lib/db/types';
import EmailGeneratingOverlay from '@/components/EmailGeneratingOverlay';
import StarField from '@/components/StarField';
import UpgradeModal from '@/components/UpgradeModal';
import ConfirmDialog from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import ThemeToggle from '@/components/ThemeToggle';
import { THEME_SWITCHING_ENABLED } from '@/lib/theme';
import EspIntegrations from '@/components/esp/EspIntegrations';
import { FONT_REGISTRY, fontFamilyCSS } from '@/lib/email/renderer';
import { useEspConnections } from '@/components/esp/useEspConnections';

/** Mirrors each design style's signature look (from renderer.tsx styleConfigs) for the picker swatches. */
const STYLE_SWATCHES: Record<DesignStyle, { style: React.CSSProperties; dot?: string }> = {
  simple:      { style: { backgroundColor: '#ffffff', border: '1px solid #e5e5e5', borderRadius: '6px' } },
  minimalist:  { style: { backgroundColor: '#f9f9f9', border: '1px solid #e8e8e8', borderRadius: '6px' } },
  editorial:   { style: { backgroundColor: '#fefefe', borderLeft: '3px solid #1a1a1a', borderRadius: '0px' } },
  retro:       { style: { backgroundColor: '#fdf6e3', border: '2px dashed #c8a96e', borderRadius: '10px' } },
  brutalist:   { style: { backgroundColor: '#ffffff', border: '3px solid #000000', borderRadius: '0px', boxShadow: '2px 2px 0px #000000' } },
  cyberpunk:   { style: { backgroundColor: '#0a0a0f', border: '1px solid #00ffff', borderRadius: '4px', boxShadow: '0 0 6px rgba(0,255,255,0.4)' } },
  handwritten: { style: { backgroundColor: '#fdfaf5', border: '1px dashed #d4c5a9', borderRadius: '10px' } },
  bauhaus:     { style: { backgroundColor: '#ffffff', border: '2px solid #000000', borderRadius: '0px' }, dot: '#cc0000' },
};

/** Options for the style picker dropdown. */
const DESIGN_STYLE_OPTIONS: { value: DesignStyle; label: string; desc: string }[] = [
  { value: 'simple', label: 'Simple', desc: 'Plain text-led design, one font, no decoration' },
  { value: 'minimalist', label: 'Minimalist', desc: 'Lots of whitespace, clean fonts, simple layout' },
  { value: 'editorial', label: 'Editorial', desc: 'Structured story layout, like a magazine article' },
  { value: 'retro', label: 'Retro', desc: 'Warm nostalgic colors and classic typefaces' },
  { value: 'brutalist', label: 'Brutalist', desc: 'Heavy borders, stark contrast, bold raw layout' },
  { value: 'cyberpunk', label: 'Cyberpunk', desc: 'Neon colors, dark background, futuristic feel' },
  { value: 'handwritten', label: 'Handwritten', desc: 'Personal and friendly, sketch-like elements' },
  { value: 'bauhaus', label: 'Bauhaus', desc: 'Geometric shapes, primary colors, structured grid' },
];

/** One icon per design style, drawn inside the swatch so the picker shows what each style is at a glance. */
const STYLE_ICONS: Record<DesignStyle, { color: string; strokeWidth?: number; body: React.ReactNode }> = {
  simple: {
    color: '#1f1f1f',
    body: <path strokeLinecap="round" strokeLinejoin="round" d="M5 7h14M5 12h14M5 17h9" />,
  },
  minimalist: {
    color: '#555555',
    body: <circle cx="12" cy="12" r="6" />,
  },
  editorial: {
    color: '#1a1a1a',
    body: <path strokeLinecap="round" strokeLinejoin="round" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2M7 8h6v4H7V8zm0 8h6" />,
  },
  retro: {
    color: '#9a7b3f',
    body: <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />,
  },
  brutalist: {
    color: '#000000',
    strokeWidth: 3.5,
    body: <path strokeLinejoin="miter" d="M5 5h14v14H5z" />,
  },
  cyberpunk: {
    color: '#00ffff',
    body: <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />,
  },
  handwritten: {
    color: '#8a7a5c',
    body: <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />,
  },
  bauhaus: {
    color: '#000000',
    body: (
      <>
        <circle cx="8" cy="8" r="4" fill="#cc0000" stroke="#000000" />
        <path strokeLinejoin="miter" d="M14 20h7l-3.5-6z" fill="#ffd400" />
        <rect x="3" y="14" width="6" height="6" fill="#1d4ed8" />
      </>
    ),
  },
};

function StyleSwatch({ styleValue, size = 20 }: { styleValue: DesignStyle; size?: number }) {
  const swatch = STYLE_SWATCHES[styleValue];
  const icon = STYLE_ICONS[styleValue];
  return (
    <div
      className="flex-shrink-0 flex items-center justify-center"
      style={{ width: size, height: size, ...swatch.style }}
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 24 24"
        fill="none"
        stroke={icon.color}
        strokeWidth={icon.strokeWidth ?? 2}
        aria-hidden="true"
      >
        {icon.body}
      </svg>
    </div>
  );
}

function ManageBillingButton() {
  const [loading, setLoading] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const handleClick = async () => {
    setLoading(true);
    setPortalError(null);
    try {
      const res = await fetch('/api/paddle/portal', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to get portal URL');
      const { url } = await res.json();
      if (url) window.open(url, '_blank');
    } catch (err) {
      console.error('Portal error:', err);
      setPortalError('Could not open billing portal. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button variant="outline" onClick={handleClick} disabled={loading}>
        {loading ? 'Loading…' : 'Manage Billing'}
      </Button>
      {portalError && <p className="text-xs text-red-400">{portalError}</p>}
    </div>
  );
}

function formatEmailDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {})
  });
}

type TabType = 'new-email' | 'blank' | 'brand' | 'history' | 'user';

export default function DashboardContent() {
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>('new-email');
  const esp = useEspConnections();
  // "Start from blank" tab: creates an empty email (no AI, no credit) and opens it in the editor.
  const [blankState, blankAction] = useActionState<StartBlankEmailState, FormData>(startBlankEmail, null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [designStyle, setDesignStyle] = useState<DesignStyle>('minimalist');

  // Brand profile state
  const [brandProfiles, setBrandProfiles] = useState<BrandProfile[]>([]);
  const [selectedBrand, setSelectedBrand] = useState<BrandProfile | null>(null);
  const [brandLoading, setBrandLoading] = useState(false);
  const [brandSaving, setBrandSaving] = useState(false);
  const [brandMessage, setBrandMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [showBrandForm, setShowBrandForm] = useState(false);
  const [brandForm, setBrandForm] = useState({
    brand_name: '',
    industry: '',
    brand_voice: 'professional' as BrandVoice,
    primary_color: '#5c5cf0',
    secondary_color: '#111827',
    background_color: '#ffffff',
    brand_description: '',
    website_url: '',
    logo_url: '',
    heading_font: '',
    body_font: ''
  });
  const [analyzingWebsite, setAnalyzingWebsite] = useState(false);

  // Email generation state
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState<string | null>(null);
  // Pooled AI-actions allowance (generation + AI edit + block regeneration).
  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(null);
  // Separate allowance — test sends have no AI cost, not pooled with the above.
  const [testSendCreditsRemaining, setTestSendCreditsRemaining] = useState<number | null>(null);
  const [planType, setPlanType] = useState<PlanType>('free');
  const [trialFlags, setTrialFlags] = useState<{ brand: boolean } | null>(null);
  const [cancelAt, setCancelAt] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [memberSince, setMemberSince] = useState<string>('');
  const [totalEmails, setTotalEmails] = useState<number>(0);

  // History state
  const [emailHistory, setEmailHistory] = useState<EmailGeneration[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStyleFilter, setHistoryStyleFilter] = useState<DesignStyle | 'all'>('all');

  // Brand delete confirmation modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [brandToDelete, setBrandToDelete] = useState<{ id: string; name: string } | null>(null);

  // Cancel subscription confirmation modal
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelingSubscription, setCancelingSubscription] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Email delete state
  const [emailToDelete, setEmailToDelete] = useState<EmailGeneration | null>(null);
  const [deletingEmailId, setDeletingEmailId] = useState<string | null>(null);

  // Email history multi-select state
  const [historySelectionMode, setHistorySelectionMode] = useState(false);
  const [selectedEmailIds, setSelectedEmailIds] = useState<Set<string>>(new Set());
  const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Design style dropdown
  const [styleDropdownOpen, setStyleDropdownOpen] = useState(false);

  // Brand selector for generation
  const [generateBrandId, setGenerateBrandId] = useState<string | null>(null);
  const [brandIdUserSet, setBrandIdUserSet] = useState(false);
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false);

  // Post-checkout upgrade confirmation (?upgraded=true redirect from Paddle)
  const [upgradeStatus, setUpgradeStatus] = useState<'idle' | 'checking' | 'success' | 'pending'>('idle');

  useEffect(() => {
    // A library template picked before signing up (see /templates/[slug]): open it in the editor now
    // that the user is signed in. Cleared first so a refresh or a second effect run can't repeat it.
    const pendingTemplate = localStorage.getItem('pendingTemplate');
    if (pendingTemplate) {
      localStorage.removeItem('pendingTemplate');
      const formData = new FormData();
      formData.set('slug', pendingTemplate);
      startTransition(() => {
        void startTemplate(null, formData);
      });
    }

    // Retrieve and clear the pending prompt from localStorage
    const prompt = localStorage.getItem('pendingEmailPrompt');
    if (prompt) {
      setPendingPrompt(prompt);
      setShowPrompt(true);
      setEmailInput(prompt); // Pre-fill the textarea
      localStorage.removeItem('pendingEmailPrompt');
    }

    // Load brand profile, user stats and email history
    loadBrandProfile();
    loadUserStats();
    loadEmailHistory();
  }, []);

  useEffect(() => {
    // /dashboard?tab=user opens Settings directly (e.g. Mailchimp's OAuth callback lands there).
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (tabParam === 'user' || tabParam === 'brand' || tabParam === 'blank') setActiveTab(tabParam);
  }, []);

  useEffect(() => {
    // Paddle's checkout successUrl redirects here with ?upgraded=true. The redirect
    // itself doesn't write anything to Supabase — the actual plan change comes from
    // Paddle's async subscription.activated webhook, which can lag a second or two
    // behind the redirect. Poll briefly instead of assuming the DB is already updated.
    const params = new URLSearchParams(window.location.search);
    if (params.get('upgraded') !== 'true') return;

    // Strip the query param immediately so a refresh doesn't re-trigger this.
    window.history.replaceState({}, '', window.location.pathname);

    setUpgradeStatus('checking');
    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 8; // ~20s total — generous since webhook delivery can occasionally lag

    const poll = async () => {
      attempts++;
      const data = await loadUserStats();
      if (cancelled) return;
      if (data?.plan_type === 'pro') {
        setUpgradeStatus('success');
        return;
      }
      if (attempts < maxAttempts) {
        setTimeout(poll, 2500);
      } else {
        setUpgradeStatus('pending');
      }
    };
    poll();

    return () => { cancelled = true; };
  }, []);

  const loadUserStats = async () => {
    try {
      const res = await fetch('/api/user/stats');
      if (res.ok) {
        const data = await res.json();
        setCreditsRemaining(data.credits_remaining);
        setTestSendCreditsRemaining(data.test_send_credits_remaining);
        setPlanType(data.plan_type ?? 'free');
        setTrialFlags({ brand: !!data.free_brand_used });
        setCancelAt(data.cancel_at ?? null);
        if (data.email) setUserEmail(data.email);
        if (data.member_since) setMemberSince(data.member_since);
        if (data.total_emails != null) setTotalEmails(data.total_emails);
        return data;
      }
    } catch (error) {
      console.error('Error loading user stats:', error);
    }
    return null;
  };

  const loadEmailHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/email-generations');
      if (res.ok) {
        const data = await res.json();
        setEmailHistory(data.generations || []);
      }
    } catch (error) {
      console.error('Error loading email history:', error);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleCancelSubscription = async () => {
    setCancelingSubscription(true);
    setCancelError(null);
    try {
      const res = await fetch('/api/paddle/cancel-subscription', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel subscription');
      setCancelAt(data.cancelAt ?? null);
      setCancelModalOpen(false);
    } catch (error) {
      console.error('Error canceling subscription:', error);
      setCancelError('Could not cancel subscription. Please try again.');
    } finally {
      setCancelingSubscription(false);
    }
  };

  const handleDeleteEmail = async (email: EmailGeneration) => {
    setDeletingEmailId(email.id);
    try {
      const res = await fetch(`/api/email-generations/${email.id}`, { method: 'DELETE' });
      if (res.ok) {
        setEmailHistory(prev => prev.filter(e => e.id !== email.id));
      }
    } catch (error) {
      console.error('Error deleting email:', error);
    } finally {
      setDeletingEmailId(null);
      setEmailToDelete(null);
    }
  };

  const toggleEmailSelected = (id: string) => {
    setSelectedEmailIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDeleteEmails = async () => {
    setBulkDeleting(true);
    try {
      const ids = Array.from(selectedEmailIds);
      const results = await Promise.all(
        ids.map(id => fetch(`/api/email-generations/${id}`, { method: 'DELETE' }))
      );
      const deletedIds = new Set(ids.filter((_, i) => results[i].ok));
      setEmailHistory(prev => prev.filter(e => !deletedIds.has(e.id)));
      setSelectedEmailIds(new Set());
      setHistorySelectionMode(false);
    } catch (error) {
      console.error('Error bulk deleting emails:', error);
    } finally {
      setBulkDeleting(false);
      setBulkDeleteConfirmOpen(false);
    }
  };

  const loadBrandProfile = async () => {
    setBrandLoading(true);
    try {
      const res = await fetch('/api/brand-profiles');
      if (res.ok) {
        const data = await res.json();
        const profiles: BrandProfile[] = data.profiles || [];
        setBrandProfiles(profiles);
        // Auto-select default brand (or first one) only if user hasn't made an explicit choice yet
        if (profiles.length > 0 && !brandIdUserSet) {
          const defaultProfile = profiles.find(p => p.is_default) || profiles[0];
          setGenerateBrandId(defaultProfile.id);
        }
      }
    } catch (error) {
      console.error('Error loading brand profiles:', error);
    } finally {
      setBrandLoading(false);
    }
  };

  const analyzeBrandWebsite = async () => {
    if (!brandForm.website_url.trim()) {
      setBrandMessage({ type: 'error', text: 'Please enter a website URL first' });
      setTimeout(() => setBrandMessage(null), 3000);
      return;
    }

    setAnalyzingWebsite(true);
    setBrandMessage(null);

    try {
      const res = await fetch('/api/analyze-brand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          websiteUrl: brandForm.website_url
        })
      });

      if (res.ok) {
        const { data } = await res.json();
        
        // Auto-fill the form with analyzed data
        setBrandForm({
          ...brandForm,
          brand_name: data.brandName || brandForm.brand_name,
          industry: data.industry || brandForm.industry,
          brand_voice: data.brandVoice || brandForm.brand_voice,
          primary_color: data.primaryColor || brandForm.primary_color,
          secondary_color: data.secondaryColor || brandForm.secondary_color,
          background_color: brandForm.background_color,
          brand_description: data.brandDescription || brandForm.brand_description,
          logo_url: data.logoUrl || brandForm.logo_url
        });

        setBrandMessage({ type: 'success', text: 'Brand details extracted successfully!' });
        setTimeout(() => setBrandMessage(null), 5000);
      } else {
        const error = await res.json();
        setBrandMessage({ type: 'error', text: error.error || 'Failed to analyze website' });
        setTimeout(() => setBrandMessage(null), 5000);
      }
    } catch (error) {
      console.error('Error analyzing website:', error);
      setBrandMessage({ type: 'error', text: 'An error occurred while analyzing the website' });
      setTimeout(() => setBrandMessage(null), 5000);
    } finally {
      setAnalyzingWebsite(false);
    }
  };

  const saveBrandProfile = async () => {
    setBrandSaving(true);
    setBrandMessage(null);
    
    try {
      const url = selectedBrand 
        ? `/api/brand-profiles/${selectedBrand.id}` 
        : '/api/brand-profiles';
      
      const method = selectedBrand ? 'PUT' : 'POST';
      
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...brandForm,
          is_default: brandProfiles.length === 0 || selectedBrand?.is_default || false
        })
      });

      if (res.ok) {
        const data = await res.json();
        const wasCreate = !selectedBrand;
        if (data.warning) {
          // Saved, but the brand kit fonts couldn't be stored yet (needs a database update).
          setBrandMessage({ type: 'error', text: data.warning });
          setTimeout(() => setBrandMessage(null), 8000);
        } else {
          setBrandMessage({ type: 'success', text: selectedBrand ? 'Brand updated successfully!' : 'Brand created successfully!' });
          setTimeout(() => setBrandMessage(null), 3000);
        }

        // Reload brands and close form
        await loadBrandProfile();
        // A brand just created (as opposed to edited) is almost always meant to be
        // used right away — select it for the next generation instead of leaving
        // whatever was previously selected (or nothing, for a first-time user).
        if (wasCreate && data.profile?.id) {
          setGenerateBrandId(data.profile.id);
          setBrandIdUserSet(true);
        }
        setShowBrandForm(false);
        setSelectedBrand(null);
        resetBrandForm();
      } else {
        const error = await res.json();
        setBrandMessage({ type: 'error', text: error.error || 'Failed to save brand profile' });
      }
    } catch (error) {
      console.error('Error saving brand profile:', error);
      setBrandMessage({ type: 'error', text: 'An error occurred while saving' });
    } finally {
      setBrandSaving(false);
    }
  };

  const resetBrandForm = () => {
    setBrandForm({
      brand_name: '',
      industry: '',
      brand_voice: 'professional' as BrandVoice,
      primary_color: '#5c5cf0',
      secondary_color: '#111827',
      background_color: '#ffffff',
      brand_description: '',
      website_url: '',
      logo_url: '',
      heading_font: '',
      body_font: ''
    });
  };

  const editBrand = (brand: BrandProfile) => {
    setSelectedBrand(brand);
    setBrandForm({
      brand_name: brand.brand_name,
      industry: brand.industry || '',
      brand_voice: brand.brand_voice,
      primary_color: brand.primary_color,
      // Legacy brands created before these fields were required may have no value saved — fall back to a sensible default so editing pre-fills instead of showing blank.
      secondary_color: brand.secondary_color || brand.primary_color,
      background_color: brand.background_color || '#ffffff',
      brand_description: brand.brand_description || '',
      website_url: brand.website_url || '',
      logo_url: brand.logo_url || '',
      heading_font: brand.heading_font || '',
      body_font: brand.body_font || ''
    });
    setShowBrandForm(true);
  };

  const createNewBrand = () => {
    setSelectedBrand(null);
    resetBrandForm();
    setShowBrandForm(true);
    // Called from anywhere (new-email page, brand dropdown, brand tab itself) —
    // always land on the Brand tab with the form already open, rather than a
    // floating overlay on top of whatever page the user was on.
    handleTabChange('brand');
  };

  const deleteBrand = async (brandId: string) => {
    if (!brandToDelete) return;

    try {
      const res = await fetch(`/api/brand-profiles/${brandId}`, {
        method: 'DELETE'
      });

      if (res.ok) {
        setBrandMessage({ type: 'success', text: 'Brand deleted successfully!' });
        setTimeout(() => setBrandMessage(null), 3000);
        await loadBrandProfile();
      } else {
        const error = await res.json();
        setBrandMessage({ type: 'error', text: error.error || 'Failed to delete brand' });
      }
    } catch (error) {
      console.error('Error deleting brand:', error);
      setBrandMessage({ type: 'error', text: 'An error occurred while deleting' });
    } finally {
      setDeleteModalOpen(false);
      setBrandToDelete(null);
    }
  };

  const openDeleteModal = (brand: BrandProfile) => {
    setBrandToDelete({ id: brand.id, name: brand.brand_name });
    setDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    setDeleteModalOpen(false);
    setBrandToDelete(null);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setBrandMessage({ type: 'error', text: 'Please upload an image file' });
      setTimeout(() => setBrandMessage(null), 3000);
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setBrandMessage({ type: 'error', text: 'Image must be less than 5MB' });
      setTimeout(() => setBrandMessage(null), 3000);
      return;
    }

    setBrandMessage({ type: 'success', text: 'Uploading logo…' });

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/upload-image', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        setBrandMessage({ type: 'error', text: data.error || 'Upload failed' });
        setTimeout(() => setBrandMessage(null), 3000);
      } else {
        setBrandForm({ ...brandForm, logo_url: data.url });
        setBrandMessage({ type: 'success', text: 'Logo uploaded!' });
        setTimeout(() => setBrandMessage(null), 2000);
      }
    } catch {
      setBrandMessage({ type: 'error', text: 'Network error during upload' });
      setTimeout(() => setBrandMessage(null), 3000);
    }
  };

  const handleGenerateEmail = async () => {
    if (!emailInput.trim()) {
      setGenerationError('Please enter a prompt');
      return;
    }

    if (planType !== 'pro' && creditsRemaining !== null && creditsRemaining < 1) {
      setUpgradeModalMessage("You've used all your free AI actions this month. Upgrade to Professional for unlimited emails.");
      return;
    }

    setGenerating(true);
    setGenerationError(null);

    try {
      const res = await fetch('/api/generate-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: emailInput.trim(),
          designStyle: designStyle,
          brandProfileId: generateBrandId
        })
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 402) {
          setUpgradeModalMessage(data.error || "You've used all your free AI actions this month. Upgrade to Professional for unlimited emails.");
        } else {
          setGenerationError(data.error || 'Failed to generate email');
        }
        return;
      }

      // Success
      if (data.creditsRemaining !== null && data.creditsRemaining !== undefined) {
        setCreditsRemaining(data.creditsRemaining);
      }
      setEmailInput(''); // Clear input
      
      // Reload history to show new email
      loadEmailHistory();
      
      // Redirect to email editor page
      window.location.href = `/dashboard/email/${data.generation.id}`;
      
    } catch (error) {
      console.error('Error generating email:', error);
      setGenerationError('An error occurred while generating email');
    } finally {
      setGenerating(false);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    setPendingPrompt(null);
  };

  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    setSidebarOpen(false); // Close sidebar on mobile after selection
    
    // Load history when switching to history tab
    if (tab === 'history' && emailHistory.length === 0) {
      loadEmailHistory();
    }
  };

  const now = new Date();
  const thisMonthEmails = emailHistory.filter(e => {
    const d = new Date(e.created_at);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const filteredHistory = emailHistory.filter(e => {
    if (historyStyleFilter !== 'all' && e.design_style !== historyStyleFilter) return false;
    if (historySearch.trim() && !(e.subject_line || '').toLowerCase().includes(historySearch.trim().toLowerCase())) return false;
    return true;
  });

  // "Select all" reflects the current search/style filter, not the full unfiltered history.
  const allFilteredSelected = filteredHistory.length > 0 && filteredHistory.every(e => selectedEmailIds.has(e.id));
  const toggleSelectAllHistory = () => {
    setSelectedEmailIds(allFilteredSelected ? new Set() : new Set(filteredHistory.map(e => e.id)));
  };

  // Last-14-days activity, bucketed from the already-fetched history — no extra API call.
  const activityData = useMemo(() => {
    const DAYS = 14;
    const buckets: { date: string; dayLabel: string; count: number }[] = [];
    const today = new Date();
    for (let i = DAYS - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      buckets.push({
        date: d.toISOString().slice(0, 10),
        dayLabel: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
        count: 0,
      });
    }
    const byDate = new Map(buckets.map(b => [b.date, b]));
    for (const e of emailHistory) {
      if (e.status !== 'completed') continue;
      const bucket = byDate.get(e.created_at.slice(0, 10));
      if (bucket) bucket.count++;
    }
    return buckets;
  }, [emailHistory]);
  const activityMax = Math.max(1, ...activityData.map(d => d.count));
  const activityTotal = activityData.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="flex h-screen overflow-hidden overflow-x-hidden">
      <StarField />
      {generating && <EmailGeneratingOverlay />}

      <ConfirmDialog
        open={deleteModalOpen}
        onClose={closeDeleteModal}
        title="Delete brand?"
        description={<>Are you sure you want to delete <span className="font-semibold text-foreground">&quot;{brandToDelete?.name}&quot;</span>?</>}
        warning="This action cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => brandToDelete && deleteBrand(brandToDelete.id)}
      />

      <ConfirmDialog
        open={!!emailToDelete}
        onClose={() => setEmailToDelete(null)}
        title="Delete email?"
        description={<>Are you sure you want to delete <span className="font-semibold text-foreground">&quot;{emailToDelete?.subject_line || 'this email'}&quot;</span>?</>}
        warning="This action cannot be undone."
        confirmLabel="Delete"
        busyLabel="Deleting..."
        busy={!!emailToDelete && deletingEmailId === emailToDelete.id}
        onConfirm={() => emailToDelete && handleDeleteEmail(emailToDelete)}
      />

      <ConfirmDialog
        open={bulkDeleteConfirmOpen}
        onClose={() => setBulkDeleteConfirmOpen(false)}
        title={`Delete ${selectedEmailIds.size} ${selectedEmailIds.size === 1 ? 'email' : 'emails'}?`}
        warning="This action cannot be undone."
        confirmLabel="Delete"
        busyLabel="Deleting..."
        busy={bulkDeleting}
        onConfirm={handleBulkDeleteEmails}
      />

      {upgradeModalMessage && (
        <UpgradeModal message={upgradeModalMessage} onClose={() => setUpgradeModalMessage(null)} />
      )}

      <ConfirmDialog
        open={cancelModalOpen}
        onClose={() => { setCancelModalOpen(false); setCancelError(null); }}
        title="Cancel subscription?"
        description="You'll keep Professional access until the end of your current billing period. After that, your account reverts to the free trial plan."
        warning={cancelError}
        cancelLabel="Keep subscription"
        confirmLabel="Cancel subscription"
        busyLabel="Canceling..."
        busy={cancelingSubscription}
        onConfirm={handleCancelSubscription}
      />

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-pure-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 bg-black border-r border-white/10 transform transition-all duration-500 ease-in-out hover:w-64 w-16 group ${
          sidebarOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="px-4 py-6 border-b border-white/10">
            <div className="flex items-center gap-2">
              {/* Collapsed: icon only */}
              <img
                src="/logo.png"
                alt="Emlet"
                className="h-8 w-8 flex-shrink-0 rounded object-contain lg:group-hover:hidden"
              />
              {/* Expanded: full logo */}
              <img
                src="/logo.png"
                alt="Emlet"
                className="hidden h-8 object-contain lg:group-hover:block whitespace-nowrap overflow-hidden transition-all duration-500 ease-in-out"
              />
            </div>
          </div>

          {/* Sidebar navigation */}
          <nav className="flex-1 px-4 py-6 space-y-2">
            {/* New Email */}
            <button
              onClick={() => handleTabChange('new-email')}
              className={`w-full flex items-center gap-3 lg:justify-start lg:group-hover:justify-start justify-start py-3 lg:px-2 lg:group-hover:px-4 px-4 rounded-lg transition-all relative cursor-pointer ${
                activeTab === 'new-email'
                  ? 'lg:bg-transparent lg:group-hover:bg-white bg-white lg:text-primary lg:group-hover:text-black text-black font-medium before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-8 before:bg-primary before:rounded-r lg:before:block before:hidden lg:group-hover:before:hidden before:shadow-lg before:shadow-primary-bright/50'
                  : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
              title="New Email"
            >
              <svg className="w-5 h-5 flex-shrink-0 lg:mx-auto lg:group-hover:mx-0 transition-all duration-500 ease-in-out" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span className="whitespace-nowrap lg:max-w-0 lg:group-hover:max-w-xs overflow-hidden transition-all duration-500 ease-in-out">New Email</span>
            </button>

            {/* Start from blank */}
            <button
              onClick={() => handleTabChange('blank')}
              className={`w-full flex items-center gap-3 lg:justify-start lg:group-hover:justify-start justify-start py-3 lg:px-2 lg:group-hover:px-4 px-4 rounded-lg transition-all relative cursor-pointer ${
                activeTab === 'blank'
                  ? 'lg:bg-transparent lg:group-hover:bg-white bg-white lg:text-primary lg:group-hover:text-black text-black font-medium before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-8 before:bg-primary before:rounded-r lg:before:block before:hidden lg:group-hover:before:hidden before:shadow-lg before:shadow-primary-bright/50'
                  : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
              title="Start from blank"
            >
              <svg className="w-5 h-5 flex-shrink-0 lg:mx-auto lg:group-hover:mx-0 transition-all duration-500 ease-in-out" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <rect x="4" y="3" width="16" height="18" rx="2" strokeWidth={2} strokeDasharray="3 2.5" />
                <path strokeLinecap="round" strokeWidth={2} d="M12 9v6m-3-3h6" />
              </svg>
              <span className="whitespace-nowrap lg:max-w-0 lg:group-hover:max-w-xs overflow-hidden transition-all duration-500 ease-in-out">Start from blank</span>
            </button>

            {/* Brand */}
            <button
              onClick={() => handleTabChange('brand')}
              className={`w-full flex items-center gap-3 lg:justify-start lg:group-hover:justify-start justify-start py-3 lg:px-2 lg:group-hover:px-4 px-4 rounded-lg transition-all relative cursor-pointer ${
                activeTab === 'brand'
                  ? 'lg:bg-transparent lg:group-hover:bg-white bg-white lg:text-primary lg:group-hover:text-black text-black font-medium before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-8 before:bg-primary before:rounded-r lg:before:block before:hidden lg:group-hover:before:hidden before:shadow-lg before:shadow-primary-bright/50'
                  : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
              title="Brand"
            >
              <svg className="w-5 h-5 flex-shrink-0 lg:mx-auto lg:group-hover:mx-0 transition-all duration-500 ease-in-out" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
              </svg>
              <span className="whitespace-nowrap lg:max-w-0 lg:group-hover:max-w-xs overflow-hidden transition-all duration-500 ease-in-out">Brand</span>
            </button>

            {/* History */}
            <button
              onClick={() => handleTabChange('history')}
              className={`w-full flex items-center gap-3 lg:justify-start lg:group-hover:justify-start justify-start py-3 lg:px-2 lg:group-hover:px-4 px-4 rounded-lg transition-all relative cursor-pointer ${
                activeTab === 'history'
                  ? 'lg:bg-transparent lg:group-hover:bg-white bg-white lg:text-primary lg:group-hover:text-black text-black font-medium before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-8 before:bg-primary before:rounded-r lg:before:block before:hidden lg:group-hover:before:hidden before:shadow-lg before:shadow-primary-bright/50'
                  : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
              title="History"
            >
              <svg className="w-5 h-5 flex-shrink-0 lg:mx-auto lg:group-hover:mx-0 transition-all duration-500 ease-in-out" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="whitespace-nowrap lg:max-w-0 lg:group-hover:max-w-xs overflow-hidden transition-all duration-500 ease-in-out">History</span>
            </button>
          </nav>

          {/* Credits indicator — always visible regardless of active tab */}
          <button
            onClick={() => handleTabChange('user')}
            className="border-t border-white/10 flex items-center gap-3 justify-start py-3 lg:px-2 lg:group-hover:px-4 px-4 hover:bg-white/5 transition-all"
            title={planType === 'pro' ? 'Unlimited credits' : `${creditsRemaining ?? '—'} credits left`}
          >
            <div className="w-8 h-8 flex-shrink-0 lg:mx-auto lg:group-hover:mx-0 transition-all duration-500 ease-in-out rounded-full bg-primary-bright/10 border border-primary-bright/30 flex items-center justify-center">
              <span className="text-[10px] font-black text-primary">
                {planType === 'pro' ? '∞' : creditsRemaining ?? '–'}
              </span>
            </div>
            <div className="flex-1 text-left lg:max-w-0 lg:group-hover:max-w-xs overflow-hidden transition-all duration-500 ease-in-out">
              <p className="text-xs font-medium text-white whitespace-nowrap">
                {planType === 'pro' ? 'Unlimited credits' : `${creditsRemaining ?? '—'} credits left`}
              </p>
            </div>
          </button>

          {/* Theme switch (hidden while light mode is parked) */}
          {THEME_SWITCHING_ENABLED && (
            <div className="flex items-center gap-3 px-4 pb-3 lg:justify-center lg:group-hover:justify-start">
              <ThemeToggle size="sm" />
              <span className="text-xs text-white/50 whitespace-nowrap lg:max-w-0 lg:group-hover:max-w-xs overflow-hidden transition-all duration-500 ease-in-out">Light / dark</span>
            </div>
          )}

          {/* User section at bottom */}
          <div className="border-t border-white/10">
            <button
              onClick={() => handleTabChange('user')}
              className={`w-full flex items-center gap-3 lg:justify-start lg:group-hover:justify-start justify-start py-4 lg:px-2 lg:group-hover:px-4 px-4 transition-all relative ${
                activeTab === 'user'
                  ? 'lg:bg-transparent lg:group-hover:bg-white/10 bg-white/10 lg:text-primary text-white before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-1 before:h-10 before:bg-primary before:rounded-r lg:before:block before:hidden lg:group-hover:before:hidden before:shadow-lg before:shadow-primary-bright/50'
                  : 'text-white/70 hover:bg-white/5 hover:text-white'
              }`}
              title="Settings"
            >
              <div className="w-8 h-8 flex-shrink-0 lg:mx-auto lg:group-hover:mx-0 transition-all duration-500 ease-in-out rounded-full bg-gradient-to-br from-brand-lime via-primary to-brand-magenta flex items-center justify-center text-on-primary font-semibold text-sm">
                {userEmail ? userEmail[0].toUpperCase() : 'U'}
              </div>
              <div className="flex-1 text-left lg:max-w-0 lg:group-hover:max-w-xs overflow-hidden transition-all duration-500 ease-in-out">
                <p className="text-sm font-medium whitespace-nowrap">Settings</p>
                <p className="text-xs text-white/50 whitespace-nowrap">Account & Billing</p>
              </div>
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden lg:ml-16 relative">
        {/* Note: the gradient blob background lives inside the new-email tab's own
            content wrapper below (not here), so it spans the tab's actual scroll
            height instead of being clamped to one viewport-height box. */}

        {/* Mobile header */}
        <div className="lg:hidden sticky top-0 z-30 bg-black border-b border-white/10 px-4 py-3 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle menu">
            <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </Button>
          <span className="text-white font-medium">
            {activeTab === 'new-email' && 'New Email'}
            {activeTab === 'blank' && 'Start from blank'}
            {activeTab === 'brand' && 'Brand'}
            {activeTab === 'history' && 'History'}
            {activeTab === 'user' && 'Settings'}
          </span>
          {/* The toggle's ml-auto pushes the credits chip to the right; keep that when the toggle is hidden */}
          {THEME_SWITCHING_ENABLED ? <ThemeToggle size="sm" className="ml-auto mr-2" /> : <span className="ml-auto" />}
          <button
            onClick={() => handleTabChange('user')}
            className="text-xs font-semibold text-primary px-2.5 py-1.5 rounded-full bg-primary-bright/10 border border-primary-bright/30 whitespace-nowrap"
            title="Credits remaining"
          >
            {planType === 'pro' ? '∞' : creditsRemaining ?? '—'}
          </button>
        </div>

        {/* Post-checkout upgrade confirmation banner */}
        {upgradeStatus !== 'idle' && (
          <div className={`px-4 sm:px-6 lg:px-8 pt-4 ${upgradeStatus === 'checking' ? '' : 'relative z-10'}`}>
            {upgradeStatus === 'checking' && (
              <div className="flex items-center gap-3 p-3 rounded-lg border border-white/10 bg-white/5 text-sm text-white/70">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary flex-shrink-0" />
                Confirming your upgrade...
              </div>
            )}
            {upgradeStatus === 'success' && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-green-500/30 bg-green-500/10 text-sm text-green-400">
                <span>You&apos;re now on the Professional plan — unlimited emails, edits, and more.</span>
                <button onClick={() => setUpgradeStatus('idle')} className="text-green-400/70 hover:text-green-400 flex-shrink-0">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}
            {upgradeStatus === 'pending' && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 text-sm text-yellow-400">
                <span>Plan upgraded! Your plan can take a minute to finish updating. If it doesn&apos;t update shortly, refresh the page or contact support.</span>
                <button onClick={() => setUpgradeStatus('idle')} className="text-yellow-400/70 hover:text-yellow-400 flex-shrink-0">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}
          </div>
        )}

        <div className="p-4 sm:p-6 lg:p-8 relative z-10 overflow-x-hidden">
          {/* Tab content */}
          {activeTab === 'new-email' && (
            <>
              {/* Animated gradient blobs — a sibling of (not nested inside) the padded
                  content wrapper below, so inset-0 covers this tab's full padding box,
                  including the breathing-room padding on the sides/top, instead of
                  stopping at the inner content's own edge and leaving a visible seam
                  where the glow cuts off. Still sized to the tab's full content height
                  (not main's viewport-clamped box), since this div isn't itself
                  height-constrained, so it won't cut off to plain black partway down
                  the page either. */}
              <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
                <div className="absolute -top-20 -right-20 w-96 h-96 bg-gradient-to-br from-brand-lime-bright/10 via-primary-bright/10 to-brand-magenta-bright/10 rounded-full blur-3xl animate-blob" />
                <div className="absolute top-1/3 -left-32 w-80 h-80 bg-gradient-to-br from-brand-magenta-bright/10 via-primary-bright/10 to-brand-lime-bright/10 rounded-full blur-3xl animate-blob animation-delay-2000" />
                <div className="absolute top-2/3 right-1/3 w-96 h-96 bg-gradient-to-br from-primary-bright/10 via-brand-magenta-bright/10 to-brand-lime-bright/10 rounded-full blur-3xl animate-blob animation-delay-4000" />
                <div className="absolute bottom-0 left-1/4 w-80 h-80 bg-gradient-to-br from-brand-lime-bright/10 via-brand-magenta-bright/10 to-primary-bright/10 rounded-full blur-3xl animate-blob animation-delay-6000" />
              </div>
              <div className="space-y-6 pt-12 sm:pt-16 lg:pt-24 relative z-10 overflow-x-hidden">

              {/* Email Generator - Homepage Style */}
              <div className="max-w-4xl mx-auto relative z-20">
                <div className="text-center space-y-2 md:space-y-3 mb-6 md:mb-8">
                  <h2 className="text-3xl font-semibold text-white sm:text-4xl md:text-5xl lg:text-6xl">
                    Create better emails, faster.
                  </h2>
                  <p className="text-base text-white/70 sm:text-lg md:text-xl">
                    Generate and send engaging emails in minutes.
                  </p>
                </div>

                {!brandLoading && brandProfiles.length === 0 && (
                  <div className="mb-6">
                    <div className="relative rounded-xl sm:rounded-2xl border border-primary-bright/30 bg-gradient-to-r from-primary-bright/10 to-brand-lime-bright/10 backdrop-blur-sm p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                      <div className="w-10 h-10 rounded-full bg-primary-bright/20 flex items-center justify-center flex-shrink-0">
                        <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                        </svg>
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-white">Have a website? Let us match your brand automatically.</p>
                        <p className="text-xs text-white/60 mt-0.5">We&apos;ll pull your colors, logo, and voice from your site so your first email is already on-brand.</p>
                      </div>
                      <Button type="button" onClick={createNewBrand} className="w-full sm:w-auto">
                        Set up my brand
                      </Button>
                    </div>
                  </div>
                )}

                <div className="relative group">
                  <div className="absolute -inset-0.5 bg-gradient-to-r from-brand-lime-bright via-primary-bright to-brand-magenta-bright rounded-xl sm:rounded-2xl opacity-80 group-hover:opacity-100 blur transition duration-500 animate-gradient bg-[length:200%_auto]" />
                  <div className="relative rounded-xl sm:rounded-2xl border border-white/10 bg-black/80 p-1 sm:p-1.5 shadow-2xl backdrop-blur-sm">
                    <textarea
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (!generating && emailInput.trim()) handleGenerateEmail();
                        }
                      }}
                      placeholder="Describe the email you want to create... (e.g., Product launch announcement with 30% discount for existing customers)"
                      className="w-full resize-none rounded-lg sm:rounded-xl border-0 bg-black/60 px-4 py-3 sm:px-5 sm:py-4 text-sm sm:text-base text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-primary focus:text-white min-h-[140px] sm:min-h-[160px]"
                    />
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 px-3 py-2.5 sm:px-4 sm:py-3.5">
                      <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm text-white/60 justify-center sm:justify-start flex-wrap">
                        <span className="hidden sm:inline-flex items-center gap-1.5">
                          <svg className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          <span className="text-primary">AI-powered</span>
                        </span>
                        <span className="hidden sm:inline text-white/30">·</span>
                        <div className="flex items-center gap-2">
                        <DropdownMenu open={styleDropdownOpen} onOpenChange={setStyleDropdownOpen}>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="min-w-[140px] justify-start">
                              <StyleSwatch styleValue={designStyle} size={20} />
                              <span className="flex-1 text-left">
                                {DESIGN_STYLE_OPTIONS.find((o) => o.value === designStyle)?.label ?? designStyle}
                              </span>
                              <svg className={`text-muted-foreground transition-transform ${styleDropdownOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-56 max-h-[280px]">
                            {DESIGN_STYLE_OPTIONS.map((style) => (
                              <DropdownMenuItem
                                key={style.value}
                                onSelect={() => setDesignStyle(style.value)}
                                className={designStyle === style.value ? 'bg-accent' : undefined}
                              >
                                <StyleSwatch styleValue={style.value} size={30} />
                                <div className="min-w-0">
                                  <div className="font-medium">{style.label}</div>
                                  <div className="text-xs text-muted-foreground">{style.desc}</div>
                                </div>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                        {/* Brand selector */}
                        <DropdownMenu open={brandDropdownOpen} onOpenChange={setBrandDropdownOpen}>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="min-w-[130px] justify-start">
                              {(() => {
                                const brand = brandProfiles.find(b => b.id === generateBrandId);
                                return brand ? (
                                  <>
                                    <span
                                      className="size-3 rounded-full flex-shrink-0 border border-border"
                                      style={{ backgroundColor: brand.primary_color }}
                                    />
                                    <span className="flex-1 text-left truncate">{brand.brand_name}</span>
                                  </>
                                ) : (
                                  <span className="flex-1 text-left text-muted-foreground">No brand</span>
                                );
                              })()}
                              <svg className={`text-muted-foreground flex-shrink-0 transition-transform ${brandDropdownOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-56 max-h-[260px]">
                            {brandProfiles.length > 0 && (
                              <>
                                <DropdownMenuItem
                                  onSelect={() => { setGenerateBrandId(null); setBrandIdUserSet(true); }}
                                  className={generateBrandId === null ? 'bg-accent' : undefined}
                                >
                                  <div>
                                    <div className="font-medium">No brand</div>
                                    <div className="text-xs text-muted-foreground">Generic email</div>
                                  </div>
                                </DropdownMenuItem>
                                {brandProfiles.map((brand) => (
                                  <DropdownMenuItem
                                    key={brand.id}
                                    onSelect={() => { setGenerateBrandId(brand.id); setBrandIdUserSet(true); }}
                                    className={generateBrandId === brand.id ? 'bg-accent' : undefined}
                                  >
                                    <span
                                      className="size-3 rounded-full flex-shrink-0 border border-border"
                                      style={{ backgroundColor: brand.primary_color }}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="font-medium truncate">{brand.brand_name}</div>
                                      {brand.industry && <div className="text-xs text-muted-foreground">{brand.industry}</div>}
                                    </div>
                                    {brand.is_default && <Badge variant="outline">default</Badge>}
                                  </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                              </>
                            )}
                            {brandProfiles.length === 0 && (
                              <p className="px-2 py-1.5 text-xs text-muted-foreground">No brand profiles yet</p>
                            )}
                            <DropdownMenuItem onSelect={() => createNewBrand()} className="text-primary">
                              <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className="text-primary">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                              </svg>
                              Create new brand
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        </div>
                        <span className="text-white/30 hidden xs:inline">·</span>
                        <span className="hidden xs:inline">
                          {planType === 'pro' ? 'Unlimited credits' : creditsRemaining !== null ? `${creditsRemaining} credits left` : 'Loading...'}
                        </span>
                      </div>
                      <Button
                        variant="ink"
                        onClick={handleGenerateEmail}
                        disabled={generating || !emailInput.trim()}
                        className="w-full sm:w-auto"
                      >
                        {generating ? 'Generating...' : 'Generate Email'}
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Error Message */}
                {generationError && (
                  <div className="max-w-4xl mx-auto mt-4 p-4 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400">
                    {generationError}
                  </div>
                )}
              </div>

              {/* Stats */}
              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl mx-auto mt-8">
                <div className="p-4 sm:p-6 rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm flex items-center gap-4">
                  <div className="w-11 h-11 flex-shrink-0 rounded-xl bg-primary-bright/10 border border-primary-bright/25 flex items-center justify-center">
                    <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-medium text-white/60 mb-1">Total Emails</h3>
                    <p className="text-2xl sm:text-3xl font-bold text-white">{totalEmails}</p>
                  </div>
                </div>

                <div className="p-4 sm:p-6 rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm flex items-center gap-4">
                  <div className="w-11 h-11 flex-shrink-0 rounded-xl bg-brand-lime-bright/10 border border-brand-lime-bright/25 flex items-center justify-center">
                    <svg className="w-5 h-5 text-brand-lime" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-medium text-white/60 mb-1">This Month</h3>
                    <p className="text-2xl sm:text-3xl font-bold text-white">{thisMonthEmails}</p>
                  </div>
                </div>

                <div className="p-4 sm:p-6 rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm flex items-center gap-4">
                  <div className="w-11 h-11 flex-shrink-0 rounded-xl bg-brand-magenta-bright/10 border border-brand-magenta-bright/25 flex items-center justify-center">
                    <svg className="w-5 h-5 text-brand-magenta" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-5 5a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 9V4a1 1 0 011-1z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-medium text-white/60 mb-1">Brands</h3>
                    <p className="text-2xl sm:text-3xl font-bold text-white">{brandProfiles.length}</p>
                  </div>
                </div>
              </div>

              {/* Activity chart */}
              <div className="relative z-10 max-w-4xl mx-auto">
                <div className="p-4 sm:p-6 rounded-xl border border-white/10 bg-black/60 backdrop-blur-sm">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <h3 className="text-sm font-semibold text-white">Activity</h3>
                      <p className="text-xs text-white/40 mt-0.5">Emails generated, last 14 days</p>
                    </div>
                    <span className="text-xs font-medium text-white/50">{activityTotal} total</span>
                  </div>
                  {activityTotal === 0 ? (
                    <p className="text-sm text-white/30 py-6 text-center">No emails generated in the last 14 days yet — your first one will show up here.</p>
                  ) : (
                    <div className="flex items-end gap-1.5 sm:gap-2 h-28">
                      {activityData.map((d) => (
                        <div key={d.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                          <div className="w-full flex items-end justify-center h-full">
                            <div
                              className="w-full max-w-[22px] rounded-t-md bg-gradient-to-t from-primary to-brand-lime opacity-60 group-hover:opacity-100 transition-opacity"
                              style={{ height: `${Math.max(6, (d.count / activityMax) * 100)}%` }}
                              title={`${d.count} email${d.count === 1 ? '' : 's'}`}
                            />
                          </div>
                          <span className="text-[9px] text-white/25">{d.dayLabel}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Quick templates */}
              <div className="relative z-10 max-w-4xl mx-auto">
                <h3 className="text-base sm:text-lg font-semibold text-white mb-3">Quick Start Templates</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {([
                    { title: 'Product Launch', desc: 'Announce new products', prompt: 'Write a product launch announcement email introducing a new product, highlighting key features and a special launch offer.', style: 'editorial' as DesignStyle },
                    { title: 'Newsletter', desc: 'Weekly/monthly updates', prompt: "Write a monthly newsletter email with company updates, recent highlights, and what's coming next.", style: 'minimalist' as DesignStyle },
                    { title: 'Promotion', desc: 'Sales and discounts', prompt: 'Write a promotional email announcing a limited-time sale with a compelling discount offer and a clear call-to-action.', style: 'retro' as DesignStyle },
                    { title: 'Welcome Email', desc: 'Onboard new users', prompt: 'Write a welcome email for new subscribers, introducing the brand and what they can expect from us.', style: 'minimalist' as DesignStyle },
                    { title: 'Thank You', desc: 'Customer appreciation', prompt: 'Write a heartfelt customer appreciation email thanking customers for their loyalty and continued support.', style: 'handwritten' as DesignStyle },
                    { title: 'Event Invite', desc: 'Webinars and events', prompt: 'Write an event invitation email for an upcoming webinar or conference, including key details and a registration call-to-action.', style: 'editorial' as DesignStyle }
                  ]).map((template) => (
                    <button
                      key={template.title}
                      onClick={() => {
                        setEmailInput(template.prompt);
                        setDesignStyle(template.style);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-left rounded-xl focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    >
                      <Card className="gap-1 py-4 transition-colors hover:bg-accent">
                        <CardHeader className="px-4">
                          <CardTitle className="text-sm">{template.title}</CardTitle>
                          <CardDescription className="text-xs">{template.desc}</CardDescription>
                        </CardHeader>
                      </Card>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            </>
          )}

          {activeTab === 'blank' && (
            <div className="max-w-4xl mx-auto pt-6 sm:pt-10 lg:pt-14 space-y-8">
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white">Start from blank</h1>
                <p className="text-sm sm:text-base text-white/60">
                  Build your email block by block in the editor. No AI and no credits used.
                </p>
              </div>

              <form action={blankAction} className="space-y-8">
                {/* Design style */}
                <fieldset className="space-y-3">
                  <legend className="text-sm font-medium text-white mb-3">Design style</legend>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {DESIGN_STYLE_OPTIONS.map((opt) => {
                      const selected = designStyle === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`group/style relative flex flex-col gap-3 rounded-xl border p-3 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 ${
                            selected
                              ? 'border-primary bg-primary-bright/10 ring-2 ring-primary/20'
                              : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/5'
                          }`}
                        >
                          <input
                            type="radio"
                            name="style"
                            value={opt.value}
                            checked={selected}
                            onChange={() => setDesignStyle(opt.value)}
                            className="sr-only"
                          />
                          <div className="flex items-center justify-center rounded-lg bg-white/5 py-4">
                            <StyleSwatch styleValue={opt.value} size={44} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white">{opt.label}</p>
                            <p className="text-xs text-white/50 leading-snug mt-0.5">{opt.desc}</p>
                          </div>
                          {selected && (
                            <span className="absolute top-2 right-2 size-5 rounded-full bg-primary text-on-primary flex items-center justify-center">
                              <svg className="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Brand */}
                <fieldset className="space-y-3">
                  <legend className="text-sm font-medium text-white mb-1">Brand</legend>
                  <p className="text-xs text-white/50">Your brand&apos;s colours and logo are used for the blocks you add.</p>
                  <input type="hidden" name="brandId" value={generateBrandId ?? ''} />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => { setGenerateBrandId(null); setBrandIdUserSet(true); }}
                      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                        generateBrandId === null ? 'border-primary bg-primary-bright/10 text-white' : 'border-white/15 text-white/70 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      No brand
                    </button>
                    {brandProfiles.map((brand) => (
                      <button
                        key={brand.id}
                        type="button"
                        onClick={() => { setGenerateBrandId(brand.id); setBrandIdUserSet(true); }}
                        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                          generateBrandId === brand.id ? 'border-primary bg-primary-bright/10 text-white' : 'border-white/15 text-white/70 hover:border-white/30 hover:text-white'
                        }`}
                      >
                        <span className="size-3 rounded-full border border-white/20" style={{ backgroundColor: brand.primary_color }} />
                        {brand.brand_name}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => createNewBrand()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/20 px-3.5 py-1.5 text-sm text-primary hover:border-primary/60"
                    >
                      <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v12m-6-6h12" />
                      </svg>
                      New brand
                    </button>
                  </div>
                </fieldset>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 border-t border-white/10 pt-6">
                  <SubmitButton pendingText="Opening the editor..." className="sm:w-auto">
                    Open blank email
                  </SubmitButton>
                  <p className="text-xs text-white/50">
                    Prefer a head start?{' '}
                    <button type="button" onClick={() => handleTabChange('new-email')} className="text-primary hover:underline">
                      Generate one with AI
                    </button>
                    {' '}or{' '}
                    <a href="/templates" className="text-primary hover:underline">pick a template</a>.
                  </p>
                </div>
                {blankState?.error && (
                  <p role="alert" className="text-sm text-red-400">{blankState.error}</p>
                )}
              </form>
            </div>
          )}

          {activeTab === 'brand' && (
            <div className="space-y-6">
              {!showBrandForm ? (
                <>
                  {/* Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white">Brand Profiles</h1>
                      <p className="text-sm sm:text-base text-white/60">
                        {brandProfiles.length === 0 
                          ? 'Create your first brand profile to personalize your email campaigns' 
                          : `${brandProfiles.length} brand${brandProfiles.length === 1 ? '' : 's'} configured`}
                      </p>
                    </div>
                    {planType !== 'pro' && brandProfiles.length >= 1 ? (
                      <Button asChild variant="outline" className="self-start sm:self-auto">
                        <a href="/#pricing" title="Free trial includes 1 brand profile">
                          Upgrade to add more brands
                        </a>
                      </Button>
                    ) : (
                      <Button onClick={createNewBrand} className="self-start sm:self-auto">
                        <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                        New Brand
                      </Button>
                    )}
                  </div>

                  {/* Success/Error Message */}
                  {brandMessage && (
                    <div className={`p-4 rounded-lg border ${
                      brandMessage.type === 'success' 
                        ? 'bg-green-500/10 border-green-500/30 text-green-400' 
                        : 'bg-red-500/10 border-red-500/30 text-red-400'
                    }`}>
                      {brandMessage.text}
                    </div>
                  )}

                  {brandLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                  ) : (
                    brandProfiles.length === 0 ? (
                      <div className="p-12 rounded-xl border-2 border-dashed border-white/20 bg-white/5 text-center">
                      <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-gradient-to-br from-primary-bright/20 to-brand-lime-bright/20 flex items-center justify-center">
                        <svg className="w-10 h-10 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                      </div>
                      <h3 className="text-2xl font-bold text-white mb-3">Create Your First Brand</h3>
                      <p className="text-white/60 mb-8 max-w-md mx-auto">
                        Add your brand profile to generate personalized, on-brand email content with AI. 
                        You can create multiple brands for different products or businesses.
                      </p>
                      <Button size="lg" onClick={createNewBrand}>
                        Get Started
                      </Button>
                    </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                      {brandProfiles.map((brand) => (
                        <div
                          key={brand.id}
                          className="group relative rounded-xl border border-white/10 bg-white/5 hover:border-primary-bright/50 hover:shadow-xl hover:shadow-primary-bright/20 transition-all overflow-hidden"
                        >
                          {/* Decorative gradient */}
                          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-primary-bright/10 to-transparent rounded-full blur-3xl -z-10" />
                          
                          {/* Default Badge */}
                          {brand.is_default && (
                            <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-primary text-on-primary text-[10px] font-black tracking-wider z-10">
                              DEFAULT
                            </div>
                          )}

                          {/* Logo */}
                          <div className="p-4 pb-3 flex justify-center">
                            <div className="w-20 h-20 rounded-xl bg-white/10 border-2 border-white/20 flex items-center justify-center overflow-hidden group-hover:scale-105 transition-transform">
                              {brand.logo_url ? (
                                <img 
                                  src={brand.logo_url} 
                                  alt={brand.brand_name} 
                                  className="w-full h-full object-contain p-2" 
                                  onError={(e) => {
                                    const target = e.currentTarget;
                                    target.style.display = 'none';
                                    if (target.parentElement) {
                                      const span = document.createElement('span');
                                      span.className = 'text-3xl font-black text-white';
                                      span.textContent = brand.brand_name.charAt(0).toUpperCase();
                                      target.parentElement.appendChild(span);
                                    }
                                  }} 
                                />
                              ) : (
                                <span className="text-3xl font-black text-white">{brand.brand_name.charAt(0).toUpperCase()}</span>
                              )}
                            </div>
                          </div>

                          {/* Card Body */}
                          <div className="px-4 pb-4 space-y-3">
                            {/* Brand Name */}
                            <div className="text-center">
                              <h3 className="text-sm font-black text-white mb-1 truncate">{brand.brand_name}</h3>
                              {brand.industry && (
                                <p className="text-[11px] text-white/60 truncate">{brand.industry}</p>
                              )}
                            </div>

                            {/* Brand Voice Badge */}
                            <div className="flex justify-center">
                              <span className="px-2.5 py-1 rounded-md bg-white/10 border border-white/20 text-[11px] text-white font-semibold capitalize">
                                {brand.brand_voice}
                              </span>
                            </div>

                            {/* Brand Colors */}
                            <div className="space-y-2">
                              <div className="flex gap-2">
                                <div 
                                  className="flex-1 h-8 rounded-md border-2 border-white/30 shadow-lg" 
                                  style={{ backgroundColor: brand.primary_color }}
                                  title={`Primary: ${brand.primary_color}`}
                                />
                                {brand.secondary_color && (
                                  <div 
                                    className="flex-1 h-8 rounded-md border-2 border-white/30 shadow-lg" 
                                    style={{ backgroundColor: brand.secondary_color }}
                                    title={`Secondary: ${brand.secondary_color}`}
                                  />
                                )}
                                {brand.background_color && (
                                  <div 
                                    className="flex-1 h-8 rounded-md border-2 border-white/30 shadow-lg" 
                                    style={{ backgroundColor: brand.background_color }}
                                    title={`Background: ${brand.background_color}`}
                                  />
                                )}
                              </div>
                              <div className="flex gap-2 text-[10px] text-white/50 font-mono">
                                <span className="flex-1 text-center truncate">{brand.primary_color}</span>
                                {brand.secondary_color && (
                                  <span className="flex-1 text-center truncate">{brand.secondary_color}</span>
                                )}
                                {brand.background_color && (
                                  <span className="flex-1 text-center truncate">{brand.background_color}</span>
                                )}
                              </div>
                            </div>

                            {/* Website URL */}
                            {brand.website_url && (
                              <div className="text-center">
                                <div className="text-[11px] text-white/50 inline-flex items-center gap-1">
                                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                                  </svg>
                                  <span className="truncate max-w-[120px]">
                                    {brand.website_url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}
                                  </span>
                                </div>
                              </div>
                            )}

                            {/* Description */}
                            {brand.brand_description && (
                              <p className="text-[11px] text-white/50 line-clamp-2 leading-relaxed text-center">
                                {brand.brand_description}
                              </p>
                            )}
                          </div>

                          {/* Card Footer - Actions */}
                          <div className="px-4 pb-4 pt-2 border-t border-white/10">
                            <div className="flex items-center gap-2">
                              <Button variant="outline" size="sm" className="flex-1" onClick={() => editBrand(brand)}>
                                Edit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDeleteModal(brand);
                                }}
                                title="Delete brand"
                                aria-label="Delete brand"
                              >
                                <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    )
                  )}
                </>
              ) : (
                /* Brand Form */
                <div className="max-w-2xl mx-auto space-y-6">
                  <div className="flex items-center justify-between mb-4 pb-4 border-b border-white/10">
                    <div>
                      <h2 className="text-2xl font-bold text-white">{selectedBrand ? 'Edit Brand' : 'Create New Brand'}</h2>
                      <p className="text-sm text-white/60 mt-1">
                        {selectedBrand ? 'Update your brand information' : 'Add a new brand profile for your email campaigns'}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setShowBrandForm(false);
                        setSelectedBrand(null);
                        resetBrandForm();
                      }}
                      title="Close"
                      aria-label="Close"
                    >
                      <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </Button>
                  </div>

                  {/* Success/Error Message */}
                  {brandMessage && (
                    <div className={`p-4 rounded-lg border ${
                      brandMessage.type === 'success' 
                        ? 'bg-green-500/10 border-green-500/30 text-green-400' 
                        : 'bg-red-500/10 border-red-500/30 text-red-400'
                    }`}>
                      {brandMessage.text}
                    </div>
                  )}

                  {/* Website URL with Auto-fill */}
                  <div>
                    <Label className="mb-2">Website URL</Label>
                    <div className="flex gap-2">
                      <Input
                        type="url"
                        placeholder="https://yourcompany.com"
                        value={brandForm.website_url}
                        onChange={(e) => setBrandForm({ ...brandForm, website_url: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !analyzingWebsite && brandForm.website_url.trim()) {
                            e.preventDefault();
                            analyzeBrandWebsite();
                          }
                        }}
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        onClick={analyzeBrandWebsite}
                        disabled={analyzingWebsite || !brandForm.website_url.trim()}
                      >
                        {analyzingWebsite ? (
                          <>
                            <svg className="animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Analyzing...
                          </>
                        ) : (
                          <>
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                            </svg>
                            Auto-fill
                          </>
                        )}
                      </Button>
                    </div>
                    <p className="mt-1 text-xs text-white/40">We'll automatically extract your brand colors, logo, and voice</p>
                  </div>

                  {/* Logo URL Input & Preview */}
                  <div>
                    <Label className="mb-2">Brand Logo (Optional)</Label>
                    <div className="flex gap-2 mb-2">
                      <Input
                        type="url"
                        placeholder="https://example.com/logo.png or paste image URL"
                        value={brandForm.logo_url}
                        onChange={(e) => setBrandForm({ ...brandForm, logo_url: e.target.value })}
                        className="flex-1"
                      />
                      <Button variant="outline" asChild>
                      <label className="cursor-pointer">
                        <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                      </label>
                      </Button>
                    </div>
                    <p className="text-xs text-white/40">Enter a URL, upload an image (max 5MB), or use auto-fill from website analyzer</p>
                    
                    {/* Logo Preview */}
                    {brandForm.logo_url && (
                      <div className="mt-4 flex items-center gap-4 p-4 rounded-lg bg-white/5 border border-white/10">
                        <div className="w-20 h-20 rounded-xl bg-white/10 border-2 border-white/20 flex items-center justify-center overflow-hidden p-2 flex-shrink-0">
                          <img 
                            src={brandForm.logo_url} 
                            alt="Brand logo preview" 
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              const target = e.currentTarget;
                              target.style.display = 'none';
                              if (target.parentElement) {
                                const div = document.createElement('div');
                                div.className = 'flex flex-col items-center gap-1';
                                div.innerHTML = `
                                  <svg class="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                  <span class="text-[10px] text-red-400">Failed</span>
                                `;
                                target.parentElement.appendChild(div);
                              }
                            }}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-white font-medium mb-1">Logo Preview</p>
                          <p className="text-xs text-white/50 truncate">
                            {brandForm.logo_url}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setBrandForm({ ...brandForm, logo_url: '' })}
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Brand Name */}
                  <div>
                    <Label className="mb-2">Brand Name *</Label>
                    <Input
                      type="text"
                      placeholder="Your Company Name"
                      value={brandForm.brand_name}
                      onChange={(e) => setBrandForm({ ...brandForm, brand_name: e.target.value })}
                      
                    />
                  </div>

                  {/* Industry */}
                  <div>
                    <Label className="mb-2">Industry</Label>
                    <NativeSelect 
                      value={brandForm.industry}
                      onChange={(e) => setBrandForm({ ...brandForm, industry: e.target.value })}
                      
                    >
                      <option value="">Select industry</option>
                      <optgroup label="Tech">
                        <option value="Technology">Technology</option>
                        <option value="SaaS">SaaS &amp; Software</option>
                        <option value="AI">AI &amp; Machine Learning</option>
                        <option value="Gaming">Gaming</option>
                        <option value="Cybersecurity">Cybersecurity</option>
                      </optgroup>
                      <optgroup label="Commerce">
                        <option value="E-commerce">E-commerce</option>
                        <option value="Retail">Retail</option>
                        <option value="Fashion">Fashion &amp; Apparel</option>
                        <option value="Food &amp; Beverage">Food &amp; Beverage</option>
                        <option value="Real Estate">Real Estate</option>
                      </optgroup>
                      <optgroup label="Services">
                        <option value="Finance">Finance &amp; Banking</option>
                        <option value="Insurance">Insurance</option>
                        <option value="Legal">Legal</option>
                        <option value="Consulting">Consulting</option>
                        <option value="Marketing">Marketing &amp; Advertising</option>
                      </optgroup>
                      <optgroup label="People">
                        <option value="Healthcare">Healthcare</option>
                        <option value="Education">Education</option>
                        <option value="Non-profit">Non-profit</option>
                        <option value="Government">Government</option>
                      </optgroup>
                      <optgroup label="Creative">
                        <option value="Media">Media &amp; Publishing</option>
                        <option value="Entertainment">Entertainment</option>
                        <option value="Travel">Travel &amp; Hospitality</option>
                        <option value="Sports">Sports &amp; Fitness</option>
                        <option value="Beauty">Beauty &amp; Wellness</option>
                      </optgroup>
                      <option value="Other">Other</option>
                    </NativeSelect>
                  </div>

                  {/* Brand Voice */}
                  <div>
                    <Label className="mb-2">Brand Voice</Label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {([
                        { value: 'professional', label: 'Professional', desc: 'Polished and business-like' },
                        { value: 'friendly', label: 'Friendly', desc: 'Warm and approachable' },
                        { value: 'casual', label: 'Casual', desc: 'Relaxed, like a friend' },
                        { value: 'formal', label: 'Formal', desc: 'Official and authoritative' }
                      ] as { value: BrandVoice; label: string; desc: string }[]).map(({ value, label, desc }) => (
                        <Button
                          key={value}
                          type="button"
                          variant="outline"
                          aria-pressed={brandForm.brand_voice === value}
                          onClick={() => setBrandForm({ ...brandForm, brand_voice: value })}
                          className="h-auto flex-col items-start gap-0.5 whitespace-normal py-2 text-left aria-pressed:border-primary aria-pressed:bg-primary/10"
                        >
                          <span>{label}</span>
                          <span className="text-xs font-normal text-muted-foreground">{desc}</span>
                        </Button>
                      ))}
                    </div>
                  </div>

                  {/* Brand Colors */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Primary Color */}
                    <div>
                      <Label className="mb-2">Primary Color</Label>
                      <div className="flex gap-3 items-center">
                        <div className="relative flex-shrink-0">
                          <input
                            type="color"
                            value={brandForm.primary_color}
                            onChange={(e) => setBrandForm({ ...brandForm, primary_color: e.target.value })}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                          <div
                            className="w-12 h-12 rounded-lg border-2 border-white/20 shadow-inner cursor-pointer"
                            style={{ backgroundColor: brandForm.primary_color }}
                          />
                        </div>
                        <Input
                          type="text"
                          value={brandForm.primary_color}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^#[0-9A-Fa-f]{0,6}$/.test(val)) setBrandForm({ ...brandForm, primary_color: val });
                          }}
                          maxLength={7}
                          placeholder="#5c5cf0"
                          className="flex-1 min-w-0 font-mono"
                        />
                      </div>
                    </div>

                    {/* Secondary Color */}
                    <div>
                      <Label className="mb-2">Secondary Color</Label>
                      <div className="flex gap-3 items-center">
                        <div className="relative flex-shrink-0">
                          <input
                            type="color"
                            value={brandForm.secondary_color || '#ffffff'}
                            onChange={(e) => setBrandForm({ ...brandForm, secondary_color: e.target.value })}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                          <div
                            className="w-12 h-12 rounded-lg border-2 border-white/20 shadow-inner cursor-pointer"
                            style={{ backgroundColor: brandForm.secondary_color || 'transparent',
                              backgroundImage: brandForm.secondary_color ? 'none' : 'repeating-conic-gradient(#ffffff18 0% 25%, transparent 0% 50%) 0 0 / 12px 12px'
                            }}
                          />
                        </div>
                        <Input
                          type="text"
                          value={brandForm.secondary_color || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || /^#[0-9A-Fa-f]{0,6}$/.test(val)) setBrandForm({ ...brandForm, secondary_color: val });
                          }}
                          maxLength={7}
                          placeholder="#ffffff"
                          className="flex-1 min-w-0 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Background Color */}
                  <div>
                    <Label className="mb-2">
                      Background Color
                      <span className="text-xs text-muted-foreground font-normal">(used as email body background)</span>
                    </Label>
                    <div className="flex gap-3 items-center">
                      <div className="relative flex-shrink-0">
                        <input
                          type="color"
                          value={brandForm.background_color || '#ffffff'}
                          onChange={(e) => setBrandForm({ ...brandForm, background_color: e.target.value })}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <div
                          className="w-12 h-12 rounded-lg border-2 border-white/20 shadow-inner cursor-pointer"
                          style={{
                            backgroundColor: brandForm.background_color || 'transparent',
                            backgroundImage: brandForm.background_color ? 'none' : 'repeating-conic-gradient(#ffffff18 0% 25%, transparent 0% 50%) 0 0 / 12px 12px'
                          }}
                        />
                      </div>
                      <Input
                        type="text"
                        value={brandForm.background_color || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '' || /^#[0-9A-Fa-f]{0,6}$/.test(val)) setBrandForm({ ...brandForm, background_color: val });
                        }}
                        maxLength={7}
                        placeholder="#f5f5f5"
                        className="flex-1 min-w-0 font-mono"
                      />
                    </div>
                  </div>

                  {/* Brand kit fonts */}
                  <div>
                    <Label className="mb-2">
                      Fonts
                      <span className="text-xs text-muted-foreground font-normal">(new emails for this brand start in these)</span>
                    </Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {([['heading_font', 'Headings'], ['body_font', 'Body text']] as const).map(([key, label]) => (
                        <div key={key} className="space-y-1.5">
                          <p className="text-xs text-white/60">{label}</p>
                          <NativeSelect
                            value={brandForm[key]}
                            onChange={(e) => setBrandForm({ ...brandForm, [key]: e.target.value })}
                            style={brandForm[key] ? { fontFamily: fontFamilyCSS(brandForm[key]) } : undefined}
                          >
                            <option value="">Design style&apos;s own font</option>
                            {Object.keys(FONT_REGISTRY).map((name) => (
                              <option key={name} value={name}>{name}</option>
                            ))}
                          </NativeSelect>
                        </div>
                      ))}
                    </div>
                    {(brandForm.heading_font || brandForm.body_font) && (
                      <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3">
                        <p className="text-lg text-white" style={{ fontFamily: fontFamilyCSS(brandForm.heading_font || brandForm.body_font, 'serif') }}>
                          {brandForm.brand_name || 'Your brand'} headline
                        </p>
                        <p className="text-sm text-white/70 mt-1" style={{ fontFamily: fontFamilyCSS(brandForm.body_font || brandForm.heading_font) }}>
                          Body text looks like this in your emails.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Brand Description */}
                  <div>
                    <Label className="mb-2">Brand Description</Label>
                    <Textarea
                      placeholder="Describe your brand, products, and target audience..."
                      value={brandForm.brand_description}
                      onChange={(e) => setBrandForm({ ...brandForm, brand_description: e.target.value })}
                      className="h-32 resize-none"
                    />
                  </div>

                  <Button
                    variant="ink"
                    onClick={saveBrandProfile}
                    disabled={brandSaving || !brandForm.brand_name || !brandForm.primary_color || !brandForm.secondary_color || !brandForm.background_color}
                  >
                    {brandSaving ? 'Saving...' : selectedBrand ? 'Update Brand' : 'Create Brand'}
                  </Button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-white">Email History</h1>
                <p className="text-sm sm:text-base text-white/60">View and manage your generated emails</p>
              </div>

              {!historyLoading && emailHistory.length > 0 && (
                <div className="flex flex-col gap-3">
                  {/* Selection toolbar */}
                  <div className="flex items-center justify-between gap-3">
                    {historySelectionMode ? (
                      <>
                        <div className="flex items-center gap-4">
                          <button
                            onClick={toggleSelectAllHistory}
                            className="flex items-center gap-2 text-sm text-white/70 hover:text-white transition-colors"
                          >
                            <span className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${allFilteredSelected ? 'bg-primary border-primary' : 'border-white/30'}`}>
                              {allFilteredSelected && (
                                <svg className="w-3 h-3 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </span>
                            Select all
                          </button>
                          <span className="text-sm text-white/40">{selectedEmailIds.size} selected</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setBulkDeleteConfirmOpen(true)}
                            disabled={selectedEmailIds.size === 0}
                          >
                            Delete Selected
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => { setHistorySelectionMode(false); setSelectedEmailIds(new Set()); }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </>
                    ) : (
                      <Button variant="outline" size="sm" className="ml-auto" onClick={() => setHistorySelectionMode(true)}>
                        Select
                      </Button>
                    )}
                  </div>

                  {/* Search + style filter */}
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 10a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                      <Input
                        type="text"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Search by subject..."
                        className="pl-10"
                      />
                    </div>
                    <NativeSelect
                      value={historyStyleFilter}
                      onChange={(e) => setHistoryStyleFilter(e.target.value as DesignStyle | 'all')}
                      className="w-auto"
                    >
                      <option value="all">All styles</option>
                      <option value="minimalist">Minimalist</option>
                      <option value="editorial">Editorial</option>
                      <option value="retro">Retro</option>
                      <option value="brutalist">Brutalist</option>
                      <option value="cyberpunk">Cyberpunk</option>
                      <option value="handwritten">Handwritten</option>
                      <option value="bauhaus">Bauhaus</option>
                    </NativeSelect>
                  </div>
                </div>
              )}

              {historyLoading ? (
                <div className="flex items-center justify-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : emailHistory.length === 0 ? (
                /* Empty state */
                <div className="p-12 rounded-xl border border-white/10 bg-white/5 text-center">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white/5 flex items-center justify-center">
                    <svg className="w-8 h-8 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <h2 className="text-xl font-bold mb-2 text-white">No emails yet</h2>
                  <p className="text-white/60 mb-6">Your generated emails will appear here</p>
                  <Button variant="ink" onClick={() => handleTabChange('new-email')}>
                    Create Your First Email
                  </Button>
                </div>
              ) : filteredHistory.length === 0 ? (
                /* No results for current search/filter */
                <div className="p-12 rounded-xl border border-white/10 bg-white/5 text-center">
                  <h2 className="text-lg font-bold mb-2 text-white">No emails match your search</h2>
                  <p className="text-white/60 mb-6">Try a different subject or style filter</p>
                  <Button variant="outline" onClick={() => { setHistorySearch(''); setHistoryStyleFilter('all'); }}>
                    Clear filters
                  </Button>
                </div>
              ) : (
                /* Email grid with previews */
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {filteredHistory.map((email) => {
                    const isDeleting = deletingEmailId === email.id;
                    const isSelected = selectedEmailIds.has(email.id);

                    return (
                      <div
                        key={email.id}
                        className={`group relative cursor-pointer rounded-xl border overflow-hidden transition-all ${
                          isSelected
                            ? 'border-primary ring-2 ring-primary-bright/50 bg-white/5'
                            : 'border-white/10 bg-white/5 hover:border-primary-bright/50 hover:shadow-lg hover:shadow-primary-bright/20'
                        }`}
                        onClick={() => historySelectionMode ? toggleEmailSelected(email.id) : (window.location.href = `/dashboard/email/${email.id}`)}
                      >
                        {historySelectionMode ? (
                          /* Selection checkbox — top-left, stops propagation (card click already toggles) */
                          <div
                            onClick={(e) => { e.stopPropagation(); toggleEmailSelected(email.id); }}
                            className={`absolute top-2 left-2 z-10 w-7 h-7 rounded-lg border-2 flex items-center justify-center transition-colors ${
                              isSelected ? 'bg-primary border-primary' : 'bg-black/60 border-white/30 hover:border-white/60'
                            }`}
                          >
                            {isSelected && (
                              <svg className="w-4 h-4 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </div>
                        ) : (
                          /* Delete button — top-left, stops propagation */
                          <button
                            onClick={(e) => { e.stopPropagation(); setEmailToDelete(email); }}
                            className="absolute top-2 left-2 z-10 opacity-50 group-hover:opacity-100 transition-opacity w-7 h-7 rounded-lg bg-red-500/80 hover:bg-red-500 flex items-center justify-center"
                            title="Delete email"
                          >
                            {isDeleting ? (
                              <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                            ) : (
                              <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            )}
                          </button>
                        )}

                        {/* Status badge */}
                        <div className="absolute top-2 right-2 z-10">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            email.status === 'completed'
                              ? 'bg-green-500/90 text-pure-white'
                              : email.status === 'failed'
                              ? 'bg-red-500/90 text-pure-white'
                              : 'bg-yellow-500/90 text-white'
                          }`}>
                            {email.status}
                          </span>
                        </div>

                        {/* Scaled HTML preview thumbnail */}
                        <div className="relative w-full overflow-hidden bg-pure-white" style={{ height: 220 }}>
                          {email.html_code ? (
                            <iframe
                              srcDoc={email.html_code}
                              title={email.subject_line || 'Email preview'}
                              sandbox="allow-same-origin"
                              scrolling="no"
                              // Scale steps roughly track this grid's own breakpoints
                              // (grid-cols-2 → md:grid-cols-3 → lg:grid-cols-4) so the
                              // preview fills its card consistently at every width,
                              // instead of one fixed scale looking right at only one size.
                              className="absolute top-0 left-1/2 -translate-x-1/2 origin-top border-0 pointer-events-none scale-[0.27] md:scale-[0.35] lg:scale-[0.4]"
                              style={{ width: 600, height: 900 }}
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-white/10 to-white/5">
                              <svg className="w-8 h-8 text-white/30 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                              </svg>
                              <span className="text-white/40 text-xs">No preview</span>
                            </div>
                          )}
                          {/* Hover overlay to block iframe interaction */}
                          <div className="absolute inset-0 group-hover:bg-primary-bright/5 transition-colors" />
                        </div>

                        {/* Email info */}
                        <div className="p-3">
                          <h3 className="text-white font-semibold mb-0.5 truncate text-sm group-hover:text-primary transition-colors">
                            {email.subject_line || 'Untitled Email'}
                          </h3>
                          <div className="flex items-center justify-between text-xs text-white/40">
                            <span>{formatEmailDate(email.created_at)}</span>
                            {email.email_type && (
                              <span className="capitalize px-2 py-0.5 rounded bg-white/5">
                                {email.email_type}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'user' && (
            <div className="space-y-6 max-w-2xl">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold mb-1 text-white">Account Settings</h1>
                <p className="text-sm text-white/40">Manage your profile, plan, and billing</p>
              </div>

              {/* ── Profile card ─────────────────────────────────────── */}
              <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-5 flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary to-brand-lime flex items-center justify-center text-on-primary font-bold text-xl flex-shrink-0">
                  {userEmail ? userEmail[0].toUpperCase() : 'U'}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{userEmail || '—'}</p>
                  <p className="text-xs text-white/40 mt-0.5">
                    Member since {memberSince ? new Date(memberSince).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '—'}
                  </p>
                </div>
              </div>

              {/* ── Usage stats row ──────────────────────────────────── */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'Total Emails', value: totalEmails },
                  { label: 'This Month', value: thisMonthEmails },
                  // Free plan gets a pooled 5 AI actions/month (see PLAN_CREDITS.free in lib/paddle/server.ts)
                  { label: 'Credits Used', value: creditsRemaining !== null && planType !== 'pro' ? 5 - creditsRemaining : '∞' },
                ].map(stat => (
                  <div key={stat.label} className="rounded-xl border border-white/10 bg-white/5 p-4 text-center">
                    <p className="text-2xl font-bold text-white">{stat.value}</p>
                    <p className="text-xs text-white/40 mt-1">{stat.label}</p>
                  </div>
                ))}
              </div>

              {/* ── Plan & billing ───────────────────────────────────── */}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-white">Plan &amp; Billing</h3>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide ${
                    planType === 'pro'
                      ? 'bg-primary-bright/20 text-primary border border-primary-bright/30'
                      : 'bg-white/10 text-white/60 border border-white/10'
                  }`}>
                    {planType === 'pro' ? 'PROFESSIONAL' : 'FREE TRIAL'}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {planType === 'pro' ? (
                    <>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-white/60">Usage</span>
                        <span className="text-white font-medium">Unlimited</span>
                      </div>
                      {cancelAt ? (
                        <p className="text-xs text-amber-400 pt-1">
                          Cancels on {new Date(cancelAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. You'll keep Professional access until then.
                        </p>
                      ) : (
                        <p className="text-xs text-white/30 pt-1">Renews automatically each billing period</p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-white/40 uppercase tracking-wide mb-1.5">Free plan usage</p>
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 text-white/70">
                          <span className={`w-1.5 h-1.5 rounded-full ${creditsRemaining !== null && creditsRemaining < 1 ? 'bg-white/30' : 'bg-brand-mint'}`} />
                          AI actions
                        </span>
                        <span className={creditsRemaining !== null && creditsRemaining < 1 ? 'text-white/40' : 'text-brand-mint'}>
                          {creditsRemaining !== null ? `${creditsRemaining}/5 this month` : '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 text-white/70">
                          <span className={`w-1.5 h-1.5 rounded-full ${testSendCreditsRemaining !== null && testSendCreditsRemaining < 1 ? 'bg-white/30' : 'bg-brand-mint'}`} />
                          Test send
                        </span>
                        <span className={testSendCreditsRemaining !== null && testSendCreditsRemaining < 1 ? 'text-white/40' : 'text-brand-mint'}>
                          {testSendCreditsRemaining !== null ? `${testSendCreditsRemaining}/3 this month` : '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 text-white/70">
                          <span className={`w-1.5 h-1.5 rounded-full ${trialFlags?.brand ? 'bg-white/30' : 'bg-brand-mint'}`} />
                          Brand profile
                        </span>
                        <span className={trialFlags?.brand ? 'text-white/40' : 'text-brand-mint'}>
                          {trialFlags?.brand === undefined ? '—' : trialFlags.brand ? 'In use' : 'Available'}
                        </span>
                      </div>
                      <p className="text-xs text-white/30 pt-1">AI actions (generate, AI edit, regenerate) and test sends reset monthly — upgrade for unlimited use.</p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  {planType !== 'pro' && (
                    <Button asChild>
                      <a href="/#pricing">Upgrade Plan</a>
                    </Button>
                  )}
                  {planType === 'pro' && (
                    <>
                      <ManageBillingButton />
                      {!cancelAt && (
                        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setCancelModalOpen(true)}>
                          Cancel Subscription
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* ── Integrations (email tools) ───────────────────────── */}
              {esp.available && (
                <div id="integrations" className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-white">Integrations</h3>
                    <p className="text-xs text-white/40 mt-0.5">
                      Connect your email tool, then use Publish in the editor to push any email into it as a template or campaign draft.
                    </p>
                  </div>
                  <EspIntegrations connections={esp.connections} mailchimpEnabled={esp.mailchimpEnabled} onChange={esp.refresh} />
                </div>
              )}

              {/* ── Session ──────────────────────────────────────────── */}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-white">Sign out</p>
                  <p className="text-xs text-white/40 mt-0.5">You'll be redirected to the home page</p>
                </div>
                <Button variant="secondary" onClick={async () => { await signOut(); }}>
                  Sign Out
                </Button>
              </div>

              {/* ── Support ──────────────────────────────────────────── */}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-white">Need help?</p>
                  <p className="text-xs text-white/40 mt-0.5">Questions, bugs, or anything else, we actually read these</p>
                </div>
                <Button asChild variant="secondary">
                  <a href="mailto:support@emlet.app">support@emlet.app</a>
                </Button>
              </div>

              {/* ── Danger zone ──────────────────────────────────────── */}
              <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.03] p-6 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-red-400">Delete account</p>
                  <p className="text-xs text-white/30 mt-0.5">Permanently remove your account and all data</p>
                </div>
                <Button asChild variant="outline" className="text-destructive hover:text-destructive">
                  <a href="mailto:support@emlet.app?subject=Delete%20my%20Emlet%20account">support@emlet.app</a>
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
