import type { MarketingPage, ReviewSource } from '../types';

export const VALID_CHAT_PAGES: MarketingPage[] = [
  'home',
  'pricing',
  'simulator',
  'features',
  'case-study',
  'testimonials',
  'contact',
];

export const PAGE_ACTION_META: Record<
  MarketingPage,
  { label: string; shortLabel: string; description: string }
> = {
  home: {
    label: 'Go to 3D Home Overview',
    shortLabel: 'Home Overview',
    description: 'Interactive 3D workstation showcase',
  },
  pricing: {
    label: 'View Plans & Pricing',
    shortLabel: 'Plans & Pricing',
    description: 'Founding 10 rates, maintenance & add-ons',
  },
  simulator: {
    label: 'Try Live Quote Simulator',
    shortLabel: 'Live Simulator',
    description: 'Test instant quoting & 1-hr/2-hr blocks',
  },
  features: {
    label: 'Explore Platform Features',
    shortLabel: 'Features',
    description: 'Booking engine, payments & owner portal',
  },
  'case-study': {
    label: 'See Skip The Shop Case Study',
    shortLabel: 'Case Study',
    description: 'Live production build at skiptheshop.site',
  },
  testimonials: {
    label: 'Read Client Testimonials',
    shortLabel: 'Testimonials',
    description: 'Verified Google & Website reviews',
  },
  contact: {
    label: 'Open Contact Us Page',
    shortLabel: 'Contact Us',
    description: 'Message our team directly',
  },
};

export function sanitizeSuggestedPages(raw: unknown): MarketingPage[] {
  if (!Array.isArray(raw)) return [];
  const validSet = new Set<string>(VALID_CHAT_PAGES);
  const result: MarketingPage[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const normalized = item.trim().toLowerCase();
    if (validSet.has(normalized) && !result.includes(normalized as MarketingPage)) {
      result.push(normalized as MarketingPage);
      if (result.length >= 3) break;
    }
  }
  return result;
}

export interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

/**
 * Normalizes multi-turn chat history into strictly alternating user/model turns
 * starting with 'user' and ending with the latest user message.
 */
export function normalizeChatHistory(
  rawHistory: unknown,
  currentMessage: string
): ChatHistoryTurn[] {
  const entries = Array.isArray(rawHistory) ? rawHistory.slice(-10) : [];
  const normalized: ChatHistoryTurn[] = [];

  for (const entry of entries) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      ((entry as { role?: unknown }).role !== 'user' &&
        (entry as { role?: unknown }).role !== 'model')
    ) {
      continue;
    }
    const role = (entry as { role: 'user' | 'model' }).role;
    const text =
      typeof (entry as { text?: unknown }).text === 'string'
        ? (entry as { text: string }).text.trim().slice(0, 800)
        : '';
    if (!text) continue;

    // Gemini multi-turn history should start with a user turn
    if (normalized.length === 0 && role !== 'user') continue;

    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.text = `${prev.text}\n${text}`.slice(0, 1200);
    } else {
      normalized.push({ role, text });
    }
  }

  const trimmedCurrent = currentMessage.trim().slice(0, 800);
  if (trimmedCurrent) {
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === 'user') {
      prev.text = `${prev.text}\n${trimmedCurrent}`.slice(0, 1200);
    } else {
      normalized.push({ role: 'user', text: trimmedCurrent });
    }
  }

  return normalized;
}

export function validateReviewInput(input: {
  authorName: string;
  businessName: string;
  rating: number;
  title: string;
  comment: string;
  source?: ReviewSource;
}): { valid: boolean; error?: string } {
  const authorName = input.authorName.trim();
  const businessName = input.businessName.trim();
  const title = input.title.trim();
  const comment = input.comment.trim();
  const rating = Number(input.rating);

  if (authorName.length < 2 || authorName.length > 80) {
    return { valid: false, error: 'Please enter your name (2–80 characters).' };
  }
  if (businessName.length < 2 || businessName.length > 120) {
    return { valid: false, error: 'Please enter your business name (2–120 characters).' };
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { valid: false, error: 'Please select a rating between 1 and 5 stars.' };
  }
  if (title.length < 3 || title.length > 120) {
    return { valid: false, error: 'Please enter a short review headline (3–120 characters).' };
  }
  if (comment.length < 10 || comment.length > 800) {
    return { valid: false, error: 'Please write at least 10 characters for your review.' };
  }
  return { valid: true };
}

export function validateContactInput(input: {
  name: string;
  businessName?: string;
  emailOrPhone: string;
  topic: string;
  message: string;
}): { valid: boolean; error?: string } {
  const name = input.name.trim();
  const emailOrPhone = input.emailOrPhone.trim();
  const topic = input.topic.trim();
  const message = input.message.trim();

  if (name.length < 2 || name.length > 100) {
    return { valid: false, error: 'Please enter your name (2–100 characters).' };
  }
  if (emailOrPhone.length < 5 || emailOrPhone.length > 120) {
    return { valid: false, error: 'Please enter a valid email address or phone number.' };
  }
  if (topic.length < 2 || topic.length > 80) {
    return { valid: false, error: 'Please choose a topic for your message.' };
  }
  if (message.length < 10 || message.length > 1200) {
    return { valid: false, error: 'Please enter a message (at least 10 characters).' };
  }
  return { valid: true };
}
