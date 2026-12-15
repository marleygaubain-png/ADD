import { useState } from 'react';
import {
  BellRing,
  Briefcase,
  CheckCircle2,
  Home,
  Lock,
  Receipt,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  INDUSTRY_PRESETS,
  calculateQuoteBreakdown,
  formatCurrency,
  getTimeSlotsForBlockDuration,
} from '../lib/pricing';
import type { BookingEngineConfig, SimulatorIndustry, TimeBlockDuration } from '../types';

interface LiveSimulatorProps {
  customEngine?: BookingEngineConfig | null;
  onSimulateBooking?: (payload: {
    packageName: string;
    vehicleOrJob: string;
    basePrice: number;
    specAddOn: number;
    miles: number;
    travelFee: number;
    totalAmount: number;
    timeSlot: string;
  }) => void;
}

export function LiveSimulator({ customEngine, onSimulateBooking }: LiveSimulatorProps) {
  const [industry, setIndustry] = useState<SimulatorIndustry>('automotive');
  const [selectedPkgIndex, setSelectedPkgIndex] = useState<0 | 1>(1);
  const [selectedSpecIndex, setSelectedSpecIndex] = useState<0 | 1>(0);
  const [miles, setMiles] = useState<number>(INDUSTRY_PRESETS.automotive.defaultMiles);
  const [blockDuration, setBlockDuration] = useState<TimeBlockDuration>(60);
  const [lockedSlot, setLockedSlot] = useState<string>('9:00 AM – 10:00 AM');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const preset = INDUSTRY_PRESETS[industry];
  const timeSlots = getTimeSlotsForBlockDuration(blockDuration);

  const useCustom = Boolean(
    customEngine &&
      industry === 'automotive' &&
      (customEngine.trade.toLowerCase().includes('auto') ||
        customEngine.trade.toLowerCase().includes('mechanic'))
  );

  const freeMiles = useCustom && customEngine ? customEngine.freeMiles : 5;
  const ratePerMile = useCustom && customEngine ? customEngine.ratePerMile : 3;
  const maxMiles = useCustom && customEngine ? customEngine.maxMiles : 25;

  const packages =
    useCustom && customEngine
      ? [
          {
            id: 'basic',
            name: customEngine.basicName,
            desc: preset.packages[0].desc,
            price: customEngine.basicPrice,
          },
          {
            id: 'full',
            name: customEngine.fullName,
            desc: preset.packages[1].desc,
            price: customEngine.fullPrice,
          },
        ]
      : preset.packages;

  const activePkg = packages[selectedPkgIndex];
  const activeSpec = preset.specs[selectedSpecIndex];

  const quote = calculateQuoteBreakdown({
    basePrice: activePkg.price,
    specAddOn: activeSpec.addPrice,
    miles,
    freeMiles,
    ratePerMile,
  });

  const handleIndustrySwitch = (next: SimulatorIndustry) => {
    setIndustry(next);
    setSelectedPkgIndex(1);
    setSelectedSpecIndex(0);
    setMiles(INDUSTRY_PRESETS[next].defaultMiles);
    setToastMessage(null);
  };

  const handleBlockDurationSwitch = (nextDuration: TimeBlockDuration) => {
    setBlockDuration(nextDuration);
    const nextSlots = getTimeSlotsForBlockDuration(nextDuration);
    const firstOpen = nextSlots.find((s) => !s.booked);
    if (firstOpen) {
      setLockedSlot(firstOpen.time);
    }
    setToastMessage(null);
  };

  const handleSimulateBooking = () => {
    const locationText = miles === 0 ? 'In-Shop / Remote' : `${miles} mi radius`;
    const summary = `Locked ${lockedSlot} (${blockDuration === 60 ? '1-hr' : '2-hr'} block) for "${activePkg.name}" (${locationText}) at ${formatCurrency(
      quote.total
    )}. Slot blocked from public calendar and synced to the Owner Command Portal.`;
    setToastMessage(summary);

    if (onSimulateBooking) {
      onSimulateBooking({
        packageName: activePkg.name,
        vehicleOrJob: activeSpec.note,
        basePrice: activePkg.price,
        specAddOn: activeSpec.addPrice,
        miles,
        travelFee: quote.travelFee,
        totalAmount: quote.total,
        timeSlot: lockedSlot,
      });
    }
  };

  const industryTabs: { key: SimulatorIndustry; label: string; icon: typeof Wrench }[] = [
    { key: 'automotive', label: 'Automotive & Field', icon: Wrench },
    { key: 'wellness', label: 'Salon & MedSpa', icon: Sparkles },
    { key: 'home_services', label: 'Home & Property', icon: Home },
    { key: 'consulting', label: 'Consulting & Agency', icon: Briefcase },
  ];

  return (
    <section
      id="simulator"
      className="py-20 bg-white border-y border-[#DCE4F0]"
      aria-labelledby="simulator-heading"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-10">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#2563EB] mb-2">
              Interactive Quote Engine {useCustom && customEngine ? `· Synced with ${customEngine.businessName}` : '· Built for Any Business Type'}
            </p>
            <h2
              id="simulator-heading"
              className="font-display font-bold text-3xl sm:text-4xl text-[#070B14]"
            >
              Test Drive How Your Customers Quote and Book
            </h2>
            <p className="mt-2.5 text-slate-600 text-base leading-relaxed">
              Switch business types, test smart scope add-ons, toggle optional travel-radius math,
              and structure custom 1-hour or 2-hour booking blocks live.
            </p>
          </div>

          {/* Business Type Segmented Control */}
          <div
            role="tablist"
            aria-label="Business Type Presets"
            className="inline-flex flex-wrap gap-1.5 p-1.5 bg-[#F4F7FB] rounded-xl border border-[#DCE4F0] self-start"
          >
            {industryTabs.map(({ key, label, icon: Icon }) => {
              const isActive = industry === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleIndustrySwitch(key)}
                  className={`px-3 py-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-slate-700 hover:text-[#070B14] hover:bg-white/80'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Simulator 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Controls */}
          <div className="lg:col-span-7 card-light rounded-2xl p-6 sm:p-8 space-y-7">
            {/* Step 1: Service Tier */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                  1. Select Service Tier
                </span>
                <span className="text-xs text-slate-500 font-mono">{preset.presetLabel}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {packages.map((pkg, idx) => {
                  const active = selectedPkgIndex === idx;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => {
                        setSelectedPkgIndex(idx as 0 | 1);
                        setToastMessage(null);
                      }}
                      className={`text-left p-4 rounded-xl border-2 transition-colors ${
                        active
                          ? 'bg-blue-50/60 border-[#2563EB]'
                          : 'bg-[#F4F7FB] border-[#DCE4F0] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#070B14]">{pkg.name}</span>
                        <span
                          className={`font-mono tabular-nums font-bold text-sm shrink-0 ${
                            active ? 'text-[#2563EB]' : 'text-slate-700'
                          }`}
                        >
                          ${pkg.price}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{pkg.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: 1-Click Spec / Scope Estimator */}
            <div className="pt-6 border-t border-[#DCE4F0] space-y-3.5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#070B14] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{preset.decoderTitle}</span>
                </span>
                <p className="text-xs text-slate-600 mt-1">{preset.decoderSubtitle}</p>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {preset.specs.map((spec, idx) => {
                  const active = selectedSpecIndex === idx;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => {
                        setSelectedSpecIndex(idx as 0 | 1);
                        setToastMessage(null);
                      }}
                      className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#070B14] text-white border-[#070B14]'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-[#070B14]'
                      }`}
                    >
                      {spec.label}
                    </button>
                  );
                })}
              </div>

              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-medium">{activeSpec.note}</span>
                </div>
                <span className="font-mono tabular-nums font-bold text-emerald-700 shrink-0">
                  +{formatCurrency(activeSpec.addPrice)}
                </span>
              </div>
            </div>

            {/* Step 3: Optional On-Site / Travel Radius Slider */}
            <div className="pt-6 border-t border-[#DCE4F0]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="sim-distance-slider"
                  className="text-xs font-bold uppercase tracking-wider text-[#2563EB]"
                >
                  {preset.distanceLabel}
                </label>
                <span
                  data-testid="sim-distance-summary"
                  className={`font-mono tabular-nums text-xs font-bold ${
                    quote.travelFee === 0 ? 'text-emerald-700' : 'text-[#2563EB]'
                  }`}
                >
                  {miles === 0
                    ? 'In-Shop / Studio / Remote ($0)'
                    : quote.travelFee === 0
                    ? `${miles} Miles · Free Zone ($0)`
                    : `${miles} Miles (${quote.billableMiles} mi × $${ratePerMile} = +${formatCurrency(
                        quote.travelFee
                      )})`}
                </span>
              </div>
              <p className="text-xs text-slate-600 mb-4">
                Set to <strong className="text-[#070B14]">0 miles</strong> for in-shop, studio, or
                remote bookings—or enable automatic{' '}
                <strong className="text-[#2563EB]">${ratePerMile.toFixed(2)}/mile</strong> travel
                pricing beyond <strong className="text-[#070B14]">{freeMiles} free miles</strong>.
              </p>
              <input
                id="sim-distance-slider"
                type="range"
                min={0}
                max={maxMiles}
                value={Math.min(miles, maxMiles)}
                onChange={(e) => {
                  setMiles(Number(e.target.value));
                  setToastMessage(null);
                }}
                className="radius-slider"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums mt-2">
                <span>0 mi (On-Site Off)</span>
                <span className="text-emerald-700 font-semibold">{freeMiles} mi free cutoff</span>
                <span>{Math.round(maxMiles * 0.6)} mi</span>
                <span>{maxMiles} mi max</span>
              </div>
            </div>

            {/* Step 4: Custom Time Slots & 1-Hour / 2-Hour Blocks */}
            <div className="pt-6 border-t border-[#DCE4F0]">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#2563EB] block">
                    4. Custom Time Slots &amp; 1-Hr / 2-Hr Blocks
                  </span>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Structure any business hours and 1-hour or 2-hour windows you want—zero fixed
                    hours.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Booking block duration"
                  className="inline-flex p-1 rounded-lg bg-[#F4F7FB] border border-[#DCE4F0]"
                >
                  <button
                    type="button"
                    aria-pressed={blockDuration === 60}
                    onClick={() => handleBlockDurationSwitch(60)}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                      blockDuration === 60
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:text-[#070B14]'
                    }`}
                  >
                    1-Hour Blocks
                  </button>
                  <button
                    type="button"
                    aria-pressed={blockDuration === 120}
                    onClick={() => handleBlockDurationSwitch(120)}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                      blockDuration === 120
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:text-[#070B14]'
                    }`}
                  >
                    2-Hour Blocks
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {timeSlots.map((slot) => {
                  const isSelected = lockedSlot === slot.time;
                  if (slot.booked) {
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled
                        className="py-2.5 px-3 rounded-lg bg-[#F4F7FB] border border-[#DCE4F0] text-slate-400 text-xs font-mono tabular-nums line-through cursor-not-allowed"
                      >
                        {slot.time} · Taken
                      </button>
                    );
                  }
                  return (
                    <button
                      key={slot.time}
                      type="button"
                      onClick={() => {
                        setLockedSlot(slot.time);
                        setToastMessage(null);
                      }}
                      className={`py-2.5 px-3 rounded-lg text-xs font-mono tabular-nums transition-colors flex items-center justify-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#070B14] text-white font-bold'
                          : 'bg-white border border-slate-300 hover:border-[#070B14] text-slate-700'
                      }`}
                    >
                      {isSelected && <Lock className="w-3 h-3 text-[#38BDF8] shrink-0" />}
                      <span>{slot.time}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Live Itemized Quote Receipt */}
          <div className="lg:col-span-5 card-featured-light rounded-2xl overflow-hidden lg:sticky lg:top-24">
            <div className="px-6 py-4 bg-[#070B14] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#38BDF8]">
                  Live Customer Quote
                </p>
                <h3 className="font-display font-bold text-xl text-white mt-0.5">
                  Instant Booking Receipt
                </h3>
              </div>
              <Receipt className="w-5 h-5 text-[#38BDF8]" />
            </div>

            <div className="p-6">
              <div className="pb-5 space-y-4 text-sm border-b border-[#DCE4F0]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[#070B14] font-semibold">{activePkg.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{activePkg.desc}</p>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#070B14] shrink-0">
                    {formatCurrency(activePkg.price)}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[#070B14] font-semibold">Smart Scope Adjustment</p>
                    <p className="text-xs text-slate-500 mt-0.5">{activeSpec.note}</p>
                  </div>
                  <span
                    data-testid="receipt-spec-price"
                    className="font-mono tabular-nums font-bold text-emerald-700 shrink-0"
                  >
                    +{formatCurrency(activeSpec.addPrice)}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[#070B14] font-semibold">Optional Travel / On-Site Fee</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {miles === 0
                        ? 'In-Shop / Studio / Remote Booking ($0)'
                        : quote.travelFee === 0
                        ? `${miles} miles total (Inside ${freeMiles}-mi free zone)`
                        : `${miles} mi total (${quote.billableMiles} billable mi × $${ratePerMile.toFixed(
                            2
                          )}/mi)`}
                    </p>
                  </div>
                  <span
                    data-testid="receipt-travel-price"
                    className="font-mono tabular-nums font-bold text-[#2563EB] shrink-0"
                  >
                    +{formatCurrency(quote.travelFee)}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#DCE4F0] text-xs gap-2">
                  <span className="text-slate-600 font-medium">
                    Locked {blockDuration === 60 ? '1-Hr' : '2-Hr'} Block
                  </span>
                  <span
                    data-testid="receipt-locked-slot"
                    className="font-mono tabular-nums font-bold text-[#070B14] inline-flex items-center gap-1.5 text-right"
                  >
                    <Lock className="w-3 h-3 text-[#2563EB] shrink-0" />
                    <span>{lockedSlot}</span>
                  </span>
                </div>
              </div>

              <div className="py-5 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Estimated Total
                  </p>
                  <p className="text-xs text-emerald-700 font-medium mt-0.5">
                    Zero back-and-forth texts required
                  </p>
                </div>
                <span
                  data-testid="receipt-total"
                  className="font-display font-bold text-3xl sm:text-4xl font-mono tabular-nums text-[#070B14]"
                >
                  {formatCurrency(quote.total)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleSimulateBooking}
                className="w-full py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <Zap className="w-4 h-4" />
                <span>Simulate 1-Tap Customer Booking</span>
              </button>

              {toastMessage && (
                <div
                  role="status"
                  className="mt-4 p-4 rounded-xl bg-[#070B14] text-xs text-slate-200 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <BellRing className="w-4 h-4 shrink-0" />
                    <span>Owner Portal Alert Triggered</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{toastMessage}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
