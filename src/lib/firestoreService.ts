import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { generateClientReferralCode } from './rewards';
import { normalizeAddonIds } from './pricing';
import { createDefaultEngineConfig, createSeedBookings } from './seedData';
import type {
  AddonId,
  BookingEngineConfig,
  BookingStatus,
  ClientDeliverable,
  DeliverableCategory,
  InvoiceRecord,
  JobBooking,
  MaintenanceCoupon,
  MaintenanceRedemptionMode,
  MaintenanceStatus,
  SubscriptionRecord,
  TestimonialReview,
  UserProfile,
} from '../types';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function formatFirestoreDate(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (typeof value === 'string') return value;
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export async function ensureUserProfile(user: UserProfile): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const resolvedBiz =
        typeof data.businessName === 'string' ? data.businessName : user.businessName;
      const resolvedName = String(data.displayName || user.displayName || 'Business Owner');
      const resolvedPhone =
        typeof data.phoneNumber === 'string' ? data.phoneNumber : user.phoneNumber;
      const existingCode =
        typeof data.referralCode === 'string' && data.referralCode.trim()
          ? data.referralCode.trim().toUpperCase()
          : generateClientReferralCode(resolvedName, resolvedPhone || '', user.uid);

      if (!data.referralCode) {
        await updateDoc(ref, {
          referralCode: existingCode,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      return {
        uid: user.uid,
        email: String(data.email || user.email),
        displayName: resolvedName,
        businessName: resolvedBiz,
        phoneNumber: resolvedPhone,
        referralCode: existingCode,
        role: data.role === 'admin' ? 'admin' : 'client',
        photoURL: user.photoURL,
      };
    }

    const assignedRole: 'client' | 'admin' =
      user.email.toLowerCase() === 'marleygaubain@gmail.com' ? 'admin' : 'client';
    const generatedCode = generateClientReferralCode(
      user.displayName || user.businessName || 'Client',
      user.phoneNumber || '',
      user.uid
    );

    const payload: Record<string, unknown> = {
      uid: clampString(user.uid, 128),
      email: clampString(user.email, 160),
      displayName: clampString(user.displayName || 'Business Owner', 120),
      businessName: clampString(user.businessName || 'My Business', 120),
      referralCode: generatedCode,
      role: assignedRole,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.phoneNumber && user.phoneNumber.trim()) {
      payload.phoneNumber = clampString(user.phoneNumber, 40);
    }

    await setDoc(ref, payload);

    return {
      ...user,
      referralCode: generatedCode,
      role: assignedRole,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPhoneAndReferralCode(
  uid: string,
  displayName: string,
  phoneNumber: string,
  businessName?: string
): Promise<{ displayName: string; phoneNumber: string; referralCode: string }> {
  const path = `users/${uid}`;
  const cleanName = clampString(displayName || 'Business Owner', 120);
  const cleanPhone = clampString(phoneNumber, 40);
  const referralCode = generateClientReferralCode(cleanName, cleanPhone, uid);
  try {
    const payload: Record<string, unknown> = {
      displayName: cleanName,
      phoneNumber: cleanPhone,
      referralCode,
      updatedAt: serverTimestamp(),
    };
    if (businessName && businessName.trim()) {
      payload.businessName = clampString(businessName, 120);
    }
    await updateDoc(doc(db, 'users', uid), payload);
    return { displayName: cleanName, phoneNumber: cleanPhone, referralCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveEngineConfig(
  uid: string,
  config: Omit<BookingEngineConfig, 'ownerId' | 'updatedAt'>
): Promise<void> {
  const path = `engines/${uid}`;
  try {
    const ref = doc(db, 'engines', uid);
    await setDoc(ref, {
      ownerId: clampString(uid, 128),
      businessName: clampString(config.businessName, 120),
      trade: clampString(config.trade || 'Other Business Type', 80),
      baseCity: clampString(config.baseCity, 100),
      freeMiles: Math.max(0, Math.min(100, Number(config.freeMiles) || 0)),
      ratePerMile: Math.max(0, Math.min(50, Number(config.ratePerMile) || 0)),
      maxMiles: Math.max(5, Math.min(200, Number(config.maxMiles) || 25)),
      basicName: clampString(config.basicName, 100),
      basicPrice: Math.max(1, Math.min(50000, Number(config.basicPrice) || 79)),
      fullName: clampString(config.fullName, 100),
      fullPrice: Math.max(1, Math.min(50000, Number(config.fullPrice) || 115)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createJobBooking(
  uid: string,
  booking: Omit<JobBooking, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateSafeId('job');
  const path = `bookings/${id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: clampString(uid, 128),
      customerName: clampString(booking.customerName, 100),
      customerPhone: clampString(booking.customerPhone, 40),
      vehicleOrJob: clampString(booking.vehicleOrJob, 140),
      packageName: clampString(booking.packageName, 100),
      basePrice: Math.max(0, Math.min(50000, Number(booking.basePrice) || 0)),
      specAddOn: Math.max(0, Math.min(50000, Number(booking.specAddOn) || 0)),
      miles: Math.max(0, Math.min(300, Number(booking.miles) || 0)),
      travelFee: Math.max(0, Math.min(5000, Number(booking.travelFee) || 0)),
      totalAmount: Math.max(0, Math.min(100000, Number(booking.totalAmount) || 0)),
      timeSlot: clampString(booking.timeSlot, 30),
      scheduledDate: clampString(booking.scheduledDate, 20),
      status: booking.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (booking.quoteAdjustmentNote && booking.quoteAdjustmentNote.trim()) {
      payload.quoteAdjustmentNote = clampString(booking.quoteAdjustmentNote, 300);
    }
    await setDoc(doc(db, 'bookings', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBookingStatus(bookingId: string, status: BookingStatus): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendQuoteAdjustment(
  bookingId: string,
  specAddOn: number,
  totalAmount: number,
  quoteAdjustmentNote: string
): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      specAddOn: Math.max(0, Math.min(50000, Number(specAddOn) || 0)),
      totalAmount: Math.max(0, Math.min(100000, Number(totalAmount) || 0)),
      status: 'quote_sent',
      quoteAdjustmentNote: clampString(quoteAdjustmentNote, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJobBooking(bookingId: string): Promise<void> {
  const path = `bookings/${bookingId}`;
  try {
    await deleteDoc(doc(db, 'bookings', bookingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function activateSubscriptionAndInvoice(params: {
  uid: string;
  planId: SubscriptionRecord['planId'];
  planName: string;
  setupFee: number;
  monthlyAmount: number;
  maintenanceStatus: MaintenanceStatus;
  maintenanceMonthlyAmount: number;
  maintenancePostContractRate: number;
  maintenanceFirstMonthFree: boolean;
  billingEmail: string;
  cardBrand: string;
  cardLast4: string;
  gatewayMode: SubscriptionRecord['gatewayMode'];
  sessionRef: string;
  nextBillingDate: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractMonthsTotal?: number;
  selectedAddons?: AddonId[];
  hasExistingSub: boolean;
  invoiceDescription: string;
  invoiceAmount: number;
}): Promise<void> {
  const subPath = `subscriptions/${params.uid}`;
  const invoiceId = generateSafeId('inv');
  try {
    const subRef = doc(db, 'subscriptions', params.uid);
    const invRef = doc(db, 'invoices', invoiceId);
    const batch = writeBatch(db);

    const sharedFields: Record<string, unknown> = {
      planId: params.planId,
      planName: clampString(params.planName, 100),
      status: 'active',
      setupFee: params.setupFee,
      monthlyAmount: params.monthlyAmount,
      maintenanceStatus: params.maintenanceStatus,
      maintenanceMonthlyAmount: params.maintenanceMonthlyAmount,
      maintenancePostContractRate: params.maintenancePostContractRate,
      maintenanceFirstMonthFree: params.maintenanceFirstMonthFree,
      billingEmail: clampString(params.billingEmail, 160),
      cardBrand: clampString(params.cardBrand, 30),
      cardLast4: params.cardLast4.replace(/\D/g, '').slice(-4).padStart(4, '0'),
      gatewayMode: params.gatewayMode,
      sessionRef: clampString(params.sessionRef, 120),
      nextBillingDate: clampString(params.nextBillingDate, 30),
      selectedAddons: normalizeAddonIds(params.selectedAddons || []),
      updatedAt: serverTimestamp(),
    };

    if (params.contractStartDate) {
      sharedFields.contractStartDate = clampString(params.contractStartDate, 30);
    }
    if (params.contractEndDate) {
      sharedFields.contractEndDate = clampString(params.contractEndDate, 30);
    }
    if (typeof params.contractMonthsTotal === 'number') {
      sharedFields.contractMonthsTotal = Math.max(0, Math.min(60, Math.round(params.contractMonthsTotal)));
    }

    if (params.hasExistingSub) {
      batch.update(subRef, sharedFields);
    } else {
      batch.set(subRef, {
        ownerId: clampString(params.uid, 128),
        ...sharedFields,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(invRef, {
      ownerId: clampString(params.uid, 128),
      planId: params.planId,
      planName: clampString(params.planName, 100),
      amount: Math.max(0, Math.min(20000, params.invoiceAmount)),
      description: clampString(params.invoiceDescription, 160),
      status: 'paid',
      cardLast4: params.cardLast4.replace(/\D/g, '').slice(-4).padStart(4, '0'),
      gatewayMode: params.gatewayMode,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, subPath);
  }
}

export async function updateSubscriptionStatus(
  uid: string,
  status: 'active' | 'canceled'
): Promise<void> {
  const path = `subscriptions/${uid}`;
  try {
    await updateDoc(doc(db, 'subscriptions', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMaintenanceSubscription(
  uid: string,
  params: {
    maintenanceStatus: MaintenanceStatus;
    maintenanceMonthlyAmount: number;
    monthlyAmount: number;
  }
): Promise<void> {
  const path = `subscriptions/${uid}`;
  try {
    await updateDoc(doc(db, 'subscriptions', uid), {
      maintenanceStatus: params.maintenanceStatus,
      maintenanceMonthlyAmount: Math.max(0, Math.min(1000, Number(params.maintenanceMonthlyAmount) || 0)),
      monthlyAmount: Math.max(0, Math.min(5000, Number(params.monthlyAmount) || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedStarterWorkspaceForUser(uid: string): Promise<void> {
  const path = `bookings`;
  try {
    const batch = writeBatch(db);
    const defaultEngine = createDefaultEngineConfig(uid, 'My Business');
    batch.set(doc(db, 'engines', uid), {
      ...defaultEngine,
      updatedAt: serverTimestamp(),
    });

    const sampleBookings = createSeedBookings(uid).slice(0, 3);
    for (const job of sampleBookings) {
      const id = generateSafeId('job');
      const payload: Record<string, unknown> = {
        ownerId: uid,
        customerName: job.customerName,
        customerPhone: job.customerPhone,
        vehicleOrJob: job.vehicleOrJob,
        packageName: job.packageName,
        basePrice: job.basePrice,
        specAddOn: job.specAddOn,
        miles: job.miles,
        travelFee: job.travelFee,
        totalAmount: job.totalAmount,
        timeSlot: job.timeSlot,
        scheduledDate: job.scheduledDate,
        status: job.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (job.quoteAdjustmentNote) {
        payload.quoteAdjustmentNote = job.quoteAdjustmentNote;
      }
      batch.set(doc(db, 'bookings', id), payload);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function redeemFirestoreCoupon(
  couponId: string,
  params: {
    redemptionMode: Exclude<MaintenanceRedemptionMode, 'none'>;
    requestNote?: string;
    validUntil: string;
    redeemedAt: string;
  }
): Promise<void> {
  const path = `coupons/${couponId}`;
  try {
    const payload: Record<string, unknown> = {
      status: 'redeemed',
      redemptionMode: params.redemptionMode,
      validUntil: clampString(params.validUntil, 30),
      redeemedAt: clampString(params.redeemedAt, 30),
      updatedAt: serverTimestamp(),
    };
    if (params.requestNote && params.requestNote.trim()) {
      payload.requestNote = clampString(params.requestNote, 300);
    }
    await updateDoc(doc(db, 'coupons', couponId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeWorkspaceData(params: {
  uid: string;
  onEngine: (engine: BookingEngineConfig | null) => void;
  onBookings: (bookings: JobBooking[]) => void;
  onSubscription: (sub: SubscriptionRecord | null) => void;
  onInvoices: (invoices: InvoiceRecord[]) => void;
  onCoupons?: (coupons: MaintenanceCoupon[]) => void;
  onDeliverables?: (deliverables: ClientDeliverable[]) => void;
}): () => void {
  const { uid, onEngine, onBookings, onSubscription, onInvoices, onCoupons, onDeliverables } = params;

  const unsubEngine = onSnapshot(
    doc(db, 'engines', uid),
    (snap) => {
      if (!snap.exists()) {
        onEngine(null);
        return;
      }
      const d = snap.data();
      onEngine({
        ownerId: String(d.ownerId),
        businessName: String(d.businessName),
        trade: d.trade,
        baseCity: String(d.baseCity),
        freeMiles: Number(d.freeMiles),
        ratePerMile: Number(d.ratePerMile),
        maxMiles: Number(d.maxMiles),
        basicName: String(d.basicName),
        basicPrice: Number(d.basicPrice),
        fullName: String(d.fullName),
        fullPrice: Number(d.fullPrice),
        updatedAt: formatFirestoreDate(d.updatedAt),
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, `engines/${uid}`)
  );

  // Strict single-tenant isolation: Client Account only ever reads this customer's own bookings
  const bookingsQuery = query(collection(db, 'bookings'), where('ownerId', '==', uid), limit(50));

  const unsubBookings = onSnapshot(
    bookingsQuery,
    (snap) => {
      const items: JobBooking[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId),
          customerName: String(d.customerName),
          customerPhone: String(d.customerPhone),
          vehicleOrJob: String(d.vehicleOrJob),
          packageName: String(d.packageName),
          basePrice: Number(d.basePrice),
          specAddOn: Number(d.specAddOn),
          miles: Number(d.miles),
          travelFee: Number(d.travelFee),
          totalAmount: Number(d.totalAmount),
          timeSlot: String(d.timeSlot),
          scheduledDate: String(d.scheduledDate),
          status: d.status,
          quoteAdjustmentNote:
            typeof d.quoteAdjustmentNote === 'string' ? d.quoteAdjustmentNote : undefined,
          createdAt: formatFirestoreDate(d.createdAt),
          updatedAt: formatFirestoreDate(d.updatedAt),
        };
      });
      onBookings(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
  );

  const unsubSub = onSnapshot(
    doc(db, 'subscriptions', uid),
    (snap) => {
      if (!snap.exists()) {
        onSubscription(null);
        return;
      }
      const d = snap.data();
      onSubscription({
        ownerId: String(d.ownerId),
        planId: d.planId,
        planName: String(d.planName),
        status: d.status,
        setupFee: Number(d.setupFee),
        monthlyAmount: Number(d.monthlyAmount),
        maintenanceStatus:
          d.maintenanceStatus === 'included' ||
          d.maintenanceStatus === 'active' ||
          d.maintenanceStatus === 'canceled'
            ? d.maintenanceStatus
            : undefined,
        maintenanceMonthlyAmount:
          typeof d.maintenanceMonthlyAmount === 'number'
            ? Number(d.maintenanceMonthlyAmount)
            : undefined,
        maintenancePostContractRate:
          typeof d.maintenancePostContractRate === 'number'
            ? Number(d.maintenancePostContractRate)
            : undefined,
        maintenanceFirstMonthFree:
          typeof d.maintenanceFirstMonthFree === 'boolean'
            ? d.maintenanceFirstMonthFree
            : undefined,
        billingEmail: String(d.billingEmail),
        cardBrand: String(d.cardBrand),
        cardLast4: String(d.cardLast4),
        gatewayMode: d.gatewayMode,
        sessionRef: String(d.sessionRef),
        nextBillingDate: String(d.nextBillingDate),
        contractStartDate:
          typeof d.contractStartDate === 'string' ? d.contractStartDate : undefined,
        contractEndDate: typeof d.contractEndDate === 'string' ? d.contractEndDate : undefined,
        contractMonthsTotal:
          typeof d.contractMonthsTotal === 'number' ? Number(d.contractMonthsTotal) : undefined,
        selectedAddons: Array.isArray(d.selectedAddons)
          ? normalizeAddonIds(d.selectedAddons)
          : undefined,
        createdAt: formatFirestoreDate(d.createdAt),
        updatedAt: formatFirestoreDate(d.updatedAt),
      });
    },
    (err) => handleFirestoreError(err, OperationType.GET, `subscriptions/${uid}`)
  );

  const invoicesQuery = query(collection(db, 'invoices'), where('ownerId', '==', uid), limit(50));

  const unsubInvoices = onSnapshot(
    invoicesQuery,
    (snap) => {
      const items: InvoiceRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId),
          planId: d.planId,
          planName: String(d.planName),
          amount: Number(d.amount),
          description: String(d.description),
          status: d.status,
          cardLast4: String(d.cardLast4),
          gatewayMode: d.gatewayMode,
          createdAt: formatFirestoreDate(d.createdAt),
        };
      });
      onInvoices(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'invoices')
  );

  let unsubCoupons = () => {};
  if (onCoupons) {
    const couponsQuery = query(collection(db, 'coupons'), where('ownerId', '==', uid), limit(50));
    unsubCoupons = onSnapshot(
      couponsQuery,
      (snap) => {
        const items: MaintenanceCoupon[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            ownerId: String(d.ownerId),
            code: String(d.code),
            referralCode: String(d.referralCode),
            referredBusinessName: String(d.referredBusinessName),
            status: d.status === 'redeemed' ? 'redeemed' : 'available',
            redemptionMode:
              d.redemptionMode === 'subscription_month_credit' ||
              d.redemptionMode === 'standalone_one_time_pass'
                ? d.redemptionMode
                : 'none',
            requestNote: typeof d.requestNote === 'string' ? d.requestNote : undefined,
            validUntil: typeof d.validUntil === 'string' ? d.validUntil : undefined,
            redeemedAt: typeof d.redeemedAt === 'string' ? d.redeemedAt : undefined,
            createdAt: formatFirestoreDate(d.createdAt),
            updatedAt: formatFirestoreDate(d.updatedAt),
          };
        });
        onCoupons(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'coupons')
    );
  }

  let unsubDeliverables = () => {};
  if (onDeliverables) {
    const deliverablesQuery = query(
      collection(db, 'deliverables'),
      where('ownerId', '==', uid),
      limit(50)
    );
    unsubDeliverables = onSnapshot(
      deliverablesQuery,
      (snap) => {
        const items: ClientDeliverable[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const validCategories: DeliverableCategory[] = [
            'business_cards',
            'qr_codes',
            'social_media',
            'logo_brand',
            'flyers_print',
            'seo_domain',
            'other',
          ];
          const cat = validCategories.includes(d.category as DeliverableCategory)
            ? (d.category as DeliverableCategory)
            : 'other';
          return {
            id: docSnap.id,
            clientId: String(d.clientId || ''),
            clientName: String(d.clientName || ''),
            clientEmail: typeof d.clientEmail === 'string' ? d.clientEmail : undefined,
            referralCode: String(d.referralCode || ''),
            ownerId: String(d.ownerId || uid),
            title: String(d.title || 'Uploaded File'),
            category: cat,
            fileName: String(d.fileName || 'file'),
            fileSizeBytes: Number(d.fileSizeBytes || 0),
            mimeType: String(d.mimeType || 'application/octet-stream'),
            fileUrl: String(d.fileUrl || ''),
            notes: typeof d.notes === 'string' ? d.notes : undefined,
            uploadedBy: String(d.uploadedBy || 'ADD Team'),
            createdAt: formatFirestoreDate(d.createdAt),
          };
        });
        onDeliverables(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'deliverables')
    );
  }

  return () => {
    unsubEngine();
    unsubBookings();
    unsubSub();
    unsubInvoices();
    unsubCoupons();
    unsubDeliverables();
  };
}

export async function listPublishedReviews(): Promise<TestimonialReview[]> {
  try {
    const reviewsQuery = query(
      collection(db, 'reviews'),
      where('published', '==', true),
      limit(50)
    );
    const snap = await getDocs(reviewsQuery);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        authorName: String(d.authorName || 'Verified Client'),
        businessName: String(d.businessName || 'Local Business'),
        source: d.source === 'google' ? 'google' : 'website',
        rating: Math.max(1, Math.min(5, Number(d.rating) || 5)),
        title: String(d.title || 'Client Review'),
        comment: String(d.comment || ''),
        verified: Boolean(d.verified),
        createdAt: formatFirestoreDate(d.createdAt),
      };
    });
  } catch {
    return [];
  }
}

export async function createWebsiteReview(
  uid: string,
  review: {
    authorName: string;
    businessName: string;
    rating: number;
    title: string;
    comment: string;
  }
): Promise<string> {
  const id = generateSafeId('rev');
  const path = `reviews/${id}`;
  try {
    await setDoc(doc(db, 'reviews', id), {
      authorUid: clampString(uid, 128),
      authorName: clampString(review.authorName, 80),
      businessName: clampString(review.businessName, 120),
      source: 'website',
      rating: Math.max(1, Math.min(5, Math.round(Number(review.rating) || 5))),
      title: clampString(review.title, 120),
      comment: clampString(review.comment, 800),
      verified: false,
      published: true,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

