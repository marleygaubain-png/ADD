import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { validateContactInput } from '../lib/chatAssistant';
import { FOUNDING_CLIENT_LIMIT } from '../lib/pricing';
import type { MarketingPage } from '../types';

interface ContactPageProps {
  onNavigatePage: (page: MarketingPage) => void;
}

const CONTACT_TOPICS = [
  'Founding 10 Clients Website Build',
  'Zero-Down Growth Plan ($150 + $149/mo)',
  'Outright Build ($1,200) & Maintenance',
  'Day-One Add-Ons (3D Logo, QR Cards, SEO)',
  'Custom Quoting & Booking Engine Question',
  'General Inquiry',
];

export function ContactPage({ onNavigatePage }: ContactPageProps) {
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [topic, setTopic] = useState(CONTACT_TOPICS[0]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentConfirmation, setSentConfirmation] = useState<{
    name: string;
    topic: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const check = validateContactInput({
      name,
      businessName,
      emailOrPhone,
      topic,
      message,
    });
    if (!check.valid) {
      setError(check.error || 'Please fill in all required fields.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          businessName: businessName.trim(),
          emailOrPhone: emailOrPhone.trim(),
          topic,
          message: message.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to send your message right now.');
      }

      setSentConfirmation({ name: name.trim(), topic });
      setName('');
      setBusinessName('');
      setEmailOrPhone('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send your message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="contact"
      data-testid="contact-page"
      aria-labelledby="contact-heading"
      className="py-12 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10"
    >
      {/* Top Dark Obsidian Header */}
      <div className="rounded-3xl bg-[#070B14] border border-[#1E293B] p-6 sm:p-10 text-white shadow-xl">
        <div className="max-w-3xl space-y-4">
          <p className="text-xs font-mono font-bold uppercase tracking-widest text-[#38BDF8]">
            Direct Access · Aubain Design and Digital (ADD)
          </p>
          <h1
            id="contact-heading"
            className="font-display font-extrabold text-3xl sm:text-4xl lg:text-[44px] leading-tight text-white"
          >
            Contact Us About Your Custom Website Build
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Have a question about our Founding {FOUNDING_CLIENT_LIMIT} Client rates, optional
            website maintenance, Day-One branding add-ons, or custom quoting rules for your
            industry? Send us a direct message below and we will reply within one business day.
          </p>
        </div>
      </div>

      {/* Main 2-Column Contact Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Direct Contact Channels */}
        <div className="lg:col-span-5 space-y-4">
          <div className="card-light rounded-2xl p-6 space-y-5">
            <h2 className="font-display font-bold text-xl text-[#070B14]">
              How to Reach Aubain Design &amp; Digital
            </h2>

            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5 text-[#2563EB]" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Direct Email
                  </p>
                  <a
                    href="mailto:hello@aubaindesign.digital"
                    className="font-semibold text-sm text-[#070B14] hover:text-[#2563EB] transition-colors"
                  >
                    hello@aubaindesign.digital
                  </a>
                  <p className="text-xs text-slate-500 mt-0.5">
                    For project scopes, custom quotes, and client support.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5 text-[#2563EB]" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Response Time &amp; Turnaround
                  </p>
                  <p className="font-semibold text-sm text-[#070B14]">
                    Same-Day / Under 24 Hours
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Standard builds ship in 2 weeks · Priority Turnaround (+$150) ships in under 2
                    weeks.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5 text-[#2563EB]" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Location &amp; Coverage
                  </p>
                  <p className="font-semibold text-sm text-[#070B14]">
                    Northern Utah · Serving Businesses Nationwide
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Remote onboarding for any local, mobile, studio, or online business.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#070B14] border border-[#1E293B] p-6 text-white space-y-4">
            <div className="flex items-center gap-2 text-[#38BDF8] text-xs font-mono font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              <span>Want to Explore First?</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Test how automated quoting works for your business type in our Live Simulator, or
              review the Founding {FOUNDING_CLIENT_LIMIT} Client packages before messaging us.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigatePage('pricing')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors"
              >
                <span>Plans &amp; Pricing</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('simulator')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] border border-[#1E293B] text-white text-xs font-semibold transition-colors"
              >
                <Sliders className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>Live Simulator</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Contact Form */}
        <div className="lg:col-span-7 card-light rounded-2xl p-6 sm:p-8">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-xl bg-[#070B14] text-[#38BDF8] flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display font-bold text-xl text-[#070B14]">
                Send Us a Direct Message
              </h2>
              <p className="text-xs text-slate-500">
                Goes straight to the Aubain Design and Digital team.
              </p>
            </div>
          </div>

          {sentConfirmation ? (
            <div
              data-testid="contact-success-card"
              className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="font-display font-bold text-lg text-emerald-950">
                    Message Received, {sentConfirmation.name}!
                  </h3>
                  <p className="text-sm text-emerald-800 leading-relaxed">
                    We logged your inquiry about{' '}
                    <span className="font-semibold">{sentConfirmation.topic}</span>. Someone from
                    Aubain Design and Digital will follow up directly within one business day.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSentConfirmation(null)}
                className="px-4 py-2 rounded-xl bg-[#070B14] hover:bg-[#0F172A] text-white text-xs font-bold transition-colors"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate data-testid="contact-form" className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-name"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Your Name *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-business"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Business Name (Optional)
                  </label>
                  <input
                    id="contact-business"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Morgan Mobile Services"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="contact-reply"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Email or Phone Number *
                  </label>
                  <input
                    id="contact-reply"
                    type="text"
                    required
                    value={emailOrPhone}
                    onChange={(e) => setEmailOrPhone(e.target.value)}
                    placeholder="alex@yourbusiness.com or (801) 555-0192"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-topic"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Topic *
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB]"
                  >
                    {CONTACT_TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  How Can We Help? *
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us about your business, what services you book, and any Day-One add-ons you want included..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm text-[#070B14] focus:outline-none focus:border-[#2563EB] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="contact-submit-btn"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-sm transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Sending Message...' : 'Send Message to ADD'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
