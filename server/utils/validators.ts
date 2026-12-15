import dns from 'node:dns/promises';

export function validateUpiId(
  raw: string | undefined | null,
  required = false
): { ok: true; normalized: string } | { ok: false; error: string } {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) {
    if (required) return { ok: false, error: 'UPI ID is required.' };
    return { ok: true, normalized: '' };
  }
  if (!/^[a-z0-9.\-_]{2,64}@[a-z]{2,32}$/.test(clean)) {
    return {
      ok: false,
      error: 'Enter a valid UPI ID (e.g., name@okaxis, 9876543210@ybl, couple@upi).',
    };
  }
  return { ok: true, normalized: clean };
}

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'guerrillamail.com',
  '10minutemail.com',
  'yopmail.com',
  'trashmail.com',
  'fakeinbox.com',
  'sharklasers.com',
  'throwawaymail.com',
  'getnada.com',
  'dispostable.com',
  'maildrop.cc',
]);

const DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gnail.com': 'gmail.com',
  'yahooo.com': 'yahoo.com',
  'yaho.com': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'hotmial.com': 'hotmail.com',
};

const FAKE_PLACE_WORDS = new Set([
  'test',
  'testing',
  'asdf',
  'qwerty',
  'none',
  'na',
  'n/a',
  'null',
  'undefined',
  'fake',
  'dummy',
  'xyz',
  'abc',
  'aaa',
  'xxx',
]);

export function validateEmailSyntax(email: string): { ok: boolean; error?: string; normalized: string } {
  const normalized = email.trim().toLowerCase();
  const basicRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
  if (!basicRegex.test(normalized)) {
    return { ok: false, error: 'Please enter a valid email address.', normalized };
  }

  const [, domain] = normalized.split('@');
  if (!domain || domain.length < 4 || !domain.includes('.')) {
    return { ok: false, error: 'Email domain appears invalid.', normalized };
  }

  const tld = domain.split('.').pop() || '';
  if (tld.length < 2 || /^\d+$/.test(tld)) {
    return { ok: false, error: 'Email top-level domain is invalid.', normalized };
  }

  if (DOMAIN_TYPOS[domain]) {
    return {
      ok: false,
      error: `Did you mean "${normalized.replace(domain, DOMAIN_TYPOS[domain])}"? Please check your email.`,
      normalized,
    };
  }

  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      ok: false,
      error: 'Disposable or temporary email addresses are not permitted.',
      normalized,
    };
  }

  return { ok: true, normalized };
}

export async function validateEmailAuthenticity(
  email: string
): Promise<{ ok: boolean; error?: string; normalized: string }> {
  const syntax = validateEmailSyntax(email);
  if (!syntax.ok) return syntax;

  const domain = syntax.normalized.split('@')[1];
  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('DNS_TIMEOUT')), 2500)
    );
    const mxRecords = await Promise.race([dns.resolveMx(domain), timeoutPromise]);
    if (!mxRecords || mxRecords.length === 0) {
      return {
        ok: false,
        error: `Email domain "${domain}" cannot receive emails (no MX records found).`,
        normalized: syntax.normalized,
      };
    }
  } catch (err) {
    const code = (err as { code?: string; message?: string })?.code || '';
    const msg = (err as { message?: string })?.message || '';
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'SERVFAIL') {
      return {
        ok: false,
        error: `Email domain "${domain}" does not exist or cannot receive emails.`,
        normalized: syntax.normalized,
      };
    }
    // On DNS_TIMEOUT (e.g. offline/restricted environment), allow valid syntax rather than false-blocking
    if (msg !== 'DNS_TIMEOUT') {
      return {
        ok: false,
        error: `Could not verify email domain "${domain}".`,
        normalized: syntax.normalized,
      };
    }
  }

  return { ok: true, normalized: syntax.normalized };
}

export function validatePhoneAuthenticity(
  phone: string,
  required = true
): { ok: boolean; error?: string; normalized: string } {
  const trimmed = phone.trim();
  if (!trimmed) {
    return required
      ? { ok: false, error: 'Mobile number is required.', normalized: '' }
      : { ok: true, normalized: '' };
  }

  // Reject letters
  if (/[a-zA-Z]/.test(trimmed)) {
    return { ok: false, error: 'Phone number must contain digits only.', normalized: '' };
  }

  const digits = trimmed.replace(/\D/g, '');

  // Normalize Indian numbers: +91XXXXXXXXXX, 91XXXXXXXXXX, 0XXXXXXXXXX -> 10 digits
  let local10 = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    local10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    local10 = digits.slice(1);
  }

  // Check Indian 10-digit mobile authenticity (starts with 6, 7, 8, or 9)
  if (local10.length === 10) {
    if (!/^[6-9]\d{9}$/.test(local10)) {
      return {
        ok: false,
        error: 'Enter an authentic 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
        normalized: '',
      };
    }
    if (/^(\d)\1{9}$/.test(local10)) {
      return {
        ok: false,
        error: 'Phone number cannot be the same digit repeated.',
        normalized: '',
      };
    }
    if (
      local10 === '9876543210' ||
      local10 === '9999988888' ||
      local10 === '9000000000' ||
      local10 === '8000000000' ||
      local10 === '7000000000' ||
      local10 === '6000000000'
    ) {
      return {
        ok: false,
        error: 'Please enter your real mobile number, not a placeholder.',
        normalized: '',
      };
    }
    return { ok: true, normalized: local10 };
  }

  // International E.164 (starts with +, 11 to 15 digits total)
  if (trimmed.startsWith('+') && digits.length >= 11 && digits.length <= 15) {
    if (/^(\d)\1+$/.test(digits)) {
      return { ok: false, error: 'Please enter a valid international phone number.', normalized: '' };
    }
    return { ok: true, normalized: `+${digits}` };
  }

  return {
    ok: false,
    error: 'Please enter a valid 10-digit mobile number (or +countrycode number).',
    normalized: '',
  };
}

export function validatePlaceAuthenticity(
  place: string,
  label = 'Place / Address',
  required = true
): { ok: boolean; error?: string; normalized: string } {
  const normalized = place.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return required
      ? { ok: false, error: `${label} is required.`, normalized: '' }
      : { ok: true, normalized: '' };
  }

  if (normalized.length < 3) {
    return {
      ok: false,
      error: `${label} is too short. Please enter a real place or address.`,
      normalized,
    };
  }

  // Must contain at least 2 real letters (English, Malayalam, or Hindi)
  const letters = normalized.match(/[a-zA-Z\u0D00-\u0D7F\u0900-\u097F]/g) || [];
  if (letters.length < 2) {
    return {
      ok: false,
      error: `${label} must be a valid place name (not just numbers or symbols).`,
      normalized,
    };
  }

  if (FAKE_PLACE_WORDS.has(normalized.toLowerCase())) {
    return {
      ok: false,
      error: `Please enter a genuine ${label.toLowerCase()}.`,
      normalized,
    };
  }

  // Reject 4+ identical consecutive characters like "aaaa" or "xxxx"
  if (/(.)\1{3,}/i.test(normalized)) {
    return {
      ok: false,
      error: `${label} appears invalid. Please check the spelling.`,
      normalized,
    };
  }

  return { ok: true, normalized };
}
