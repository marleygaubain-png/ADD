import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Globe,
  MessageSquarePlus,
  Quote,
  Send,
  Star,
} from 'lucide-react';
import { createWebsiteReview, listPublishedReviews } from '../lib/firestoreService';
import { validateReviewInput } from '../lib/chatAssistant';
import type { MarketingPage, ReviewSource, TestimonialReview, UserProfile } from '../types';

interface TestimonialsPageProps {
  user: UserProfile | null;
  onNavigatePage: (page: MarketingPage) => void;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function TestimonialsPage({ user, onNavigatePage }: TestimonialsPageProps) {
  const [reviews, setReviews] = useState<TestimonialReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<'all' | ReviewSource>('all');

  // Website Review submission form state
  const [authorName, setAuthorName] = useState(user?.displayName || '');
  const [businessName, setBusinessName] = useState(user?.businessName || '');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadReviews() {
      setLoading(true);
      try {
        const [serverRes, cloudReviews] = await Promise.all([
          fetch('/api/reviews')
            .then((r) => (r.ok ? r.json() : { reviews: [] }))
            .catch(() => ({ reviews: [] })),
          listPublishedReviews().catch(() => []),
        ]);

        const serverReviews: TestimonialReview[] = Array.isArray(serverRes?.reviews)
          ? serverRes.reviews
          : [];

        // Merge Firestore reviews + server reviews without duplicating identical author+title
        const seen = new Set<string>();
        const merged: TestimonialReview[] = [];
        for (const item of [...cloudReviews, ...serverReviews]) {
          const key = `${item.authorName.toLowerCase()}::${item.title.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
        }

        if (active) setReviews(merged);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadReviews();
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const googleCount = reviews.filter((r) => r.source === 'google').length;
    const websiteCount = reviews.filter((r) => r.source === 'website').length;
    const avg =
      reviews.length > 0
        ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
        : '5.0';
    return { total: reviews.length, googleCount, websiteCount, avg };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (sourceFilter === 'all') return reviews;
    return reviews.filter((r) => r.source === sourceFilter);
  }, [reviews, sourceFilter]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmittedNotice(null);

    const check = validateReviewInput({
      authorName,
      businessName,
      rating,
      title,
      comment,
      source: 'website',
    });
    if (!check.valid) {
      setFormError(check.error || 'Please complete all fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorName: authorName.trim(),
          businessName: businessName.trim(),
          rating,
          title: title.trim(),
          comment: comment.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to publish your review right now.');
      }

      // Also persist to Firestore when signed into a verified Firebase account
      if (user && !user.isDemo) {
        createWebsiteReview(user.uid, {
          authorName: authorName.trim(),
          businessName: businessName.trim(),
          rating,
          title: title.trim(),
          comment: comment.trim(),
        }).catch(() => {
          // Non-blocking cloud mirror if Firestore rules reject unverified email
        });
      }

      const created: TestimonialReview = data.review;
      setReviews((prev) => [created, ...prev]);
      setSourceFilter('website');
      setTitle('');
      setComment('');
      setRating(5);
      setSubmittedNotice('Thank you! Your website review is now live below.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="testimonials"
      data-testid="testimonials-page"
      aria-labelledby="testimonials-heading"
      className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12"
    >
      {/* Hero Summary Banner */}
      <div className="card-metallic-featured p-6 sm:p-10 text-[#F4FAFF]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#00E5FF]">
              Verified Client Testimonials · Google &amp; Website Reviews
            </p>
            <h1
              id="testimonials-heading"
              className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[42px] leading-tight text-[#F4FAFF]"
            >
              Real Results From Businesses Powered by{' '}
              <span className="bg-gradient-to-r from-[#4FC3F7] to-[#00E5FF] bg-clip-text text-transparent">
                Aubain Design &amp; Digital
              </span>
            </h1>
            <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed max-w-2xl">
              Read verified Google Reviews and direct Website Reviews from real business owners
              running custom quoting engines, 1-hour &amp; 2-hour booking blocks, and Day-One
              brand kits built by ADD.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('write-website-review')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="btn-anodized inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>Write a Website Review</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('pricing')}
                className="btn-steel inline-flex items-center gap-2 px-5 py-2.5 text-sm"
              >
                <span>View Founding 10 Rates</span>
                <ArrowRight className="w-4 h-4 text-[#00E5FF]" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 gap-3">
            <div className="rounded-xl surface-recessed p-4 text-center">
              <div className="flex items-center justify-center gap-1 text-amber-400 mb-1">
                <Star className="w-4 h-4 fill-amber-400" />
                <span className="font-mono tabular-nums font-extrabold text-2xl text-[#F4FAFF]">
                  {stats.avg}
                </span>
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E9BAE]">
                Avg Rating
              </p>
            </div>

            <div className="rounded-xl surface-recessed p-4 text-center">
              <div className="flex items-center justify-center gap-1.5 mb-1">
                <GoogleMark />
                <span className="font-mono tabular-nums font-extrabold text-2xl text-[#F4FAFF]">
                  {stats.googleCount}
                </span>
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E9BAE]">
                Google Reviews
              </p>
            </div>

            <div className="rounded-xl surface-recessed p-4 text-center">
              <div className="flex items-center justify-center gap-1.5 mb-1">
                <Globe className="w-4 h-4 text-[#00E5FF]" />
                <span className="font-mono tabular-nums font-extrabold text-2xl text-[#F4FAFF]">
                  {stats.websiteCount}
                </span>
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E9BAE]">
                Website Reviews
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Tabs: All / Google Reviews / Website Reviews */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter reviews by source"
          className="inline-flex flex-wrap items-center gap-2 surface-recessed p-1.5 rounded-xl"
        >
          {(
            [
              { id: 'all', label: `All Reviews (${stats.total})` },
              { id: 'google', label: `Google Reviews (${stats.googleCount})` },
              { id: 'website', label: `Website Reviews (${stats.websiteCount})` },
            ] as const
          ).map((tab) => {
            const active = sourceFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`reviews-filter-${tab.id}`}
                onClick={() => setSourceFilter(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                  active
                    ? 'btn-anodized text-sm'
                    : 'text-[#CBD5E1] hover:text-[#F4FAFF] hover:bg-[#232931]'
                }`}
              >
                {tab.id === 'google' && <GoogleMark />}
                {tab.id === 'website' && <Globe className="w-4 h-4 text-[#00E5FF]" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <a
          href="https://www.google.com/search?q=Aubain+Design+and+Digital+reviews"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-steel inline-flex items-center gap-2 px-4 py-2.5 text-xs self-start sm:self-auto"
        >
          <GoogleMark />
          <span>Review Us on Google</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#8E9BAE]" />
        </a>
      </div>

      {/* Reviews Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-56 card-metallic animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredReviews.map((review) => {
            const isGoogle = review.source === 'google';
            return (
              <article
                key={review.id}
                data-testid={`review-card-${review.source}`}
                className="card-metallic p-6 flex flex-col justify-between gap-4 hover:border-[#00E5FF]/55"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`${review.rating} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            star <= review.rating
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      ))}
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#8E9BAE]">
                      {isGoogle ? (
                        <GoogleMark />
                      ) : (
                        <Globe className="w-3.5 h-3.5 text-[#00E5FF]" />
                      )}
                      <span>{isGoogle ? 'Google Review' : 'Website Review'}</span>
                    </span>
                  </div>

                  <h2 className="font-display font-bold text-lg text-[#F4FAFF] leading-snug">
                    {review.title}
                  </h2>

                  <p className="text-sm text-[#CBD5E1] leading-relaxed flex items-start gap-2">
                    <Quote className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
                    <span>{review.comment}</span>
                  </p>
                </div>

                <div className="pt-4 border-t border-[#8E9BAE]/25 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#F4FAFF] truncate flex items-center gap-1.5">
                      <span>{review.authorName}</span>
                      {review.verified && (
                        <BadgeCheck
                          className="w-4 h-4 text-[#00E5FF] shrink-0"
                          aria-label="Verified Client"
                        />
                      )}
                    </p>
                    <p className="text-xs font-medium text-[#8E9BAE] truncate">
                      {review.businessName}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-[#8E9BAE] shrink-0">
                    {review.createdAt}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Submit a Website Review Form */}
      <div
        id="write-website-review"
        className="card-metallic p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
      >
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#00E5FF]">
            Share Your Experience
          </p>
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#F4FAFF]">
            Leave a Website Review
          </h2>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">
            Worked with Aubain Design and Digital on a custom booking site, 3D logo, or Day-One
            launch kit? Post a direct website review below so future business owners can see your
            experience.
          </p>
          <div className="rounded-xl surface-recessed p-5 space-y-2">
            <p className="text-xs font-mono uppercase tracking-wider text-[#00E5FF] font-bold">
              Prefer Google Reviews?
            </p>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              You can post a verified Google Review directly on our Google Business Profile, and it
              will be featured alongside our Website Reviews here.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmitReview}
          noValidate
          data-testid="website-review-form"
          className="lg:col-span-7 space-y-4"
        >
          {formError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-950/70 border border-red-500/45 text-red-200 text-xs font-semibold"
            >
              {formError}
            </div>
          )}

          {submittedNotice && (
            <div
              role="status"
              data-testid="review-submitted-banner"
              className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-emerald-200 text-xs font-semibold flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{submittedNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="review-author"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1] mb-1.5"
              >
                Your Name *
              </label>
              <input
                id="review-author"
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Jordan Ellis"
                className="input-metallic w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="review-business"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1] mb-1.5"
              >
                Business Name *
              </label>
              <input
                id="review-business"
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Apex Auto Detailing"
                className="input-metallic w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1] mb-1.5">
                Star Rating *
              </span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Rate ${star} out of 5 stars`}
                    onClick={() => setRating(star)}
                    className="p-1.5 rounded-lg hover:bg-[#141920] transition-colors cursor-pointer"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        star <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                      }`}
                    />
                  </button>
                ))}
                <span className="text-xs font-mono font-bold text-[#CBD5E1] ml-1">
                  {rating}.0 / 5.0
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="review-title"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1] mb-1.5"
              >
                Review Headline *
              </label>
              <input
                id="review-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Fast launch and clean booking flow"
                className="input-metallic w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="review-comment"
              className="block text-[11px] font-bold uppercase tracking-wider text-[#CBD5E1] mb-1.5"
            >
              Your Review *
            </label>
            <textarea
              id="review-comment"
              required
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Tell other business owners how ADD helped your website, branding, or booking workflow..."
              className="input-metallic w-full px-3.5 py-2.5 text-sm resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="submit-review-btn"
            className="btn-anodized inline-flex items-center justify-center gap-2 px-6 py-3 text-sm"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Publishing Review...' : 'Publish Website Review'}</span>
          </button>
        </form>
      </div>
    </section>
  );
}
