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
      className="py-16 sm:py-20 bg-[#0D1117] border-b border-[#8E9BAE]/25"
      aria-labelledby="simulator-heading"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-10">
          <div className="max-w-xl">
            <p className="text-xs font-bold tracking-wider uppercase text-[#00E5FF] mb-2">
              Interactive Quote Engine{' '}
              {useCustom && customEngine
                ? `· Synced with ${customEngine.businessName}`
                : '· Built for Any Business Type'}
            </p>
            <h1
              id="simulator-heading"
              className="font-display font-extrabold text-3xl sm:text-4xl text-[#F4FAFF]"
            >
              Test Drive How Your Customers Quote and Book
            </h1>
            <p className="mt-2.5 text-[#94A3B8] text-base leading-relaxed">
              Switch business types, test smart scope add-ons, toggle optional travel-radius math,
              and structure custom 1-hour or 2-hour booking blocks live.
            </p>
          </div>

          {/* Business Type Segmented Control */}
          <div
            role="tablist"
            aria-label="Business Type Presets"
            className="inline-flex flex-wrap gap-1.5 p-1.5 surface-recessed rounded-xl self-start"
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
                  className={`px-3 py-2 rounded-lg font-semibold text-xs sm:text-sm transition-all flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'btn-anodized text-xs sm:text-sm'
                      : 'text-[#CBD5E1] hover:text-[#F4FAFF] hover:bg-[#232931]'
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
          <div className="lg:col-span-7 card-metallic p-6 sm:p-8 space-y-7">
            {/* Step 1: Service Tier */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                  1. Select Service Tier
                </span>
                <span className="text-xs text-[#8E9BAE] font-mono">{preset.presetLabel}</span>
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
                      className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#1565C0]/20 border-[#00E5FF] shadow-[0_0_16px_rgba(0,229,255,0.2)]'
                          : 'surface-recessed hover:border-[#8E9BAE]/65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#F4FAFF]">{pkg.name}</span>
                        <span
                          className={`font-mono tabular-nums font-bold text-sm shrink-0 ${
                            active ? 'text-[#00E5FF]' : 'text-[#CBD5E1]'
                          }`}
                        >
                          ${pkg.price}
                        </span>
                      </div>
                      <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">{pkg.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: 1-Click Spec / Scope Estimator */}
            <div className="pt-6 border-t border-[#8E9BAE]/25 space-y-3.5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#F4FAFF] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>{preset.decoderTitle}</span>
                </span>
                <p className="text-xs text-[#94A3B8] mt-1">{preset.decoderSubtitle}</p>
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
                      className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#1565C0]/30 text-[#F4FAFF] border-[#00E5FF] shadow-[0_0_12px_rgba(0,229,255,0.2)]'
                          : 'bg-[#141920] text-[#CBD5E1] border-[#8E9BAE]/35 hover:border-[#4FC3F7]/70 hover:text-[#F4FAFF]'
                      }`}
                    >
                      {spec.label}
                    </button>
                  );
                })}
              </div>

              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-950/50 border border-emerald-400/35 text-xs text-emerald-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-medium">{activeSpec.note}</span>
                </div>
                <span className="font-mono tabular-nums font-bold text-emerald-300 shrink-0">
                  +{formatCurrency(activeSpec.addPrice)}
                </span>
              </div>
            </div>

            {/* Step 3: Optional On-Site / Travel Radius Slider */}
            <div className="pt-6 border-t border-[#8E9BAE]/25">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="sim-distance-slider"
                  className="text-xs font-bold uppercase tracking-wider text-[#00E5FF]"
                >
                  {preset.distanceLabel}
                </label>
                <span
                  data-testid="sim-distance-summary"
                  className={`font-mono tabular-nums text-xs font-bold ${
                    quote.travelFee === 0 ? 'text-emerald-400' : 'text-[#4FC3F7]'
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
              <p className="text-xs text-[#94A3B8] mb-4">
                Set to <strong className="text-[#F4FAFF]">0 miles</strong> for in-shop, studio, or
                remote bookings—or enable automatic{' '}
                <strong className="text-[#4FC3F7]">${ratePerMile.toFixed(2)}/mile</strong> travel
                pricing beyond <strong className="text-[#F4FAFF]">{freeMiles} free miles</strong>.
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
              <div className="flex justify-between text-[11px] text-[#8E9BAE] font-mono tabular-nums mt-2">
                <span>0 mi (On-Site Off)</span>
                <span className="text-emerald-400 font-semibold">{freeMiles} mi free cutoff</span>
                <span>{Math.round(maxMiles * 0.6)} mi</span>
                <span>{maxMiles} mi max</span>
              </div>
            </div>

            {/* Step 4: Custom Time Slots & 1-Hour / 2-Hour Blocks */}
            <div className="pt-6 border-t border-[#8E9BAE]/25">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#00E5FF] block">
                    4. Custom Time Slots &amp; 1-Hr / 2-Hr Blocks
                  </span>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Structure any business hours and 1-hour or 2-hour windows you want—zero fixed
                    hours.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Booking block duration"
                  className="inline-flex p-1 rounded-lg surface-recessed"
                >
                  <button
                    type="button"
                    aria-pressed={blockDuration === 60}
                    onClick={() => handleBlockDurationSwitch(60)}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      blockDuration === 60
                        ? 'btn-anodized'
                        : 'text-[#94A3B8] hover:text-[#F4FAFF]'
                    }`}
                  >
                    1-Hour Blocks
                  </button>
                  <button
                    type="button"
                    aria-pressed={blockDuration === 120}
                    onClick={() => handleBlockDurationSwitch(120)}
                    className={`px-3 py-1 rounded-md text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      blockDuration === 120
                        ? 'btn-anodized'
                        : 'text-[#94A3B8] hover:text-[#F4FAFF]'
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
                        className="py-2.5 px-3 rounded-lg bg-[#11151C] border border-[#8E9BAE]/15 text-[#64748B] text-xs font-mono tabular-nums line-through cursor-not-allowed"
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
                      className={`py-2.5 px-3 rounded-lg text-xs font-mono tabular-nums transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#1565C0]/30 border border-[#00E5FF] text-[#F4FAFF] font-bold shadow-[0_0_12px_rgba(0,229,255,0.22)]'
                          : 'bg-[#141920] border border-[#8E9BAE]/35 hover:border-[#4FC3F7]/70 text-[#CBD5E1]'
                      }`}
                    >
                      {isSelected && <Lock className="w-3 h-3 text-[#00E5FF] shrink-0" />}
                      <span>{slot.time}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Live Itemized Quote Receipt */}
          <div className="lg:col-span-5 card-metallic-featured overflow-hidden lg:sticky lg:top-24">
            <div className="px-6 py-4 bg-[#141920]/90 border-b border-[#8E9BAE]/30 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#00E5FF]">
                  Live Customer Quote
                </p>
                <h3 className="font-display font-bold text-xl text-[#F4FAFF] mt-0.5">
                  Instant Booking Receipt
                </h3>
              </div>
              <Receipt className="w-5 h-5 text-[#00E5FF]" />
            </div>

            <div className="p-6">
              <div className="pb-5 space-y-4 text-sm border-b border-[#8E9BAE]/25">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[#F4FAFF] font-semibold">{activePkg.name}</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5">{activePkg.desc}</p>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#F4FAFF] shrink-0">
                    {formatCurrency(activePkg.price)}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[#F4FAFF] font-semibold">Smart Scope Adjustment</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5">{activeSpec.note}</p>
                  </div>
                  <span
                    data-testid="receipt-spec-price"
                    className="font-mono tabular-nums font-bold text-emerald-400 shrink-0"
                  >
                    +{formatCurrency(activeSpec.addPrice)}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[#F4FAFF] font-semibold">Optional Travel / On-Site Fee</p>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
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
                    className="font-mono tabular-nums font-bold text-[#4FC3F7] shrink-0"
                  >
                    +{formatCurrency(quote.travelFee)}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#8E9BAE]/25 text-xs gap-2">
                  <span className="text-[#94A3B8] font-medium">
                    Locked {blockDuration === 60 ? '1-Hr' : '2-Hr'} Block
                  </span>
                  <span
                    data-testid="receipt-locked-slot"
                    className="font-mono tabular-nums font-bold text-[#F4FAFF] inline-flex items-center gap-1.5 text-right"
                  >
                    <Lock className="w-3 h-3 text-[#00E5FF] shrink-0" />
                    <span>{lockedSlot}</span>
                  </span>
                </div>
              </div>

              <div className="py-5 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#8E9BAE]">
                    Estimated Total
                  </p>
                  <p className="text-xs text-emerald-400 font-medium mt-0.5">
                    Zero back-and-forth texts required
                  </p>
                </div>
                <span
                  data-testid="receipt-total"
                  className="font-display font-bold text-3xl sm:text-4xl font-mono tabular-nums text-[#F4FAFF]"
                >
                  {formatCurrency(quote.total)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleSimulateBooking}
                className="btn-anodized w-full py-3.5 px-5 text-sm flex items-center justify-center gap-2"
              >
                <Zap className="w-4 h-4" />
                <span>Simulate 1-Tap Customer Booking</span>
              </button>

              {toastMessage && (
                <div
                  role="status"
                  className="mt-4 p-4 rounded-xl surface-recessed border border-emerald-400/35 text-xs text-[#CBD5E1] space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <BellRing className="w-4 h-4 shrink-0" />
                    <span>Owner Portal Alert Triggered</span>
                  </div>
                  <p className="text-[#CBD5E1] leading-relaxed">{toastMessage}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
