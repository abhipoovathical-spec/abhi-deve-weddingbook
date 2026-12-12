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

export function checkEmailClient(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return 'Email address is required.';
  const basicRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
  if (!basicRegex.test(normalized)) return 'Please enter a valid email address.';

  const domain = normalized.split('@')[1] || '';
  const tld = domain.split('.').pop() || '';
  if (tld.length < 2 || /^\d+$/.test(tld)) return 'Email domain appears invalid.';
  if (DOMAIN_TYPOS[domain]) {
    return `Did you mean "${normalized.replace(domain, DOMAIN_TYPOS[domain])}"?`;
  }
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return 'Disposable or temporary email addresses are not allowed.';
  }
  return null;
}

export function checkPhoneClient(phone: string, required = true): string | null {
  const trimmed = phone.trim();
  if (!trimmed) return required ? 'Mobile number is required.' : null;
  if (/[a-zA-Z]/.test(trimmed)) return 'Phone number must contain digits only.';

  const digits = trimmed.replace(/\D/g, '');
  let local10 = digits;
  if (digits.length === 12 && digits.startsWith('91')) local10 = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) local10 = digits.slice(1);

  if (local10.length === 10) {
    if (!/^[6-9]\d{9}$/.test(local10)) {
      return 'Enter an authentic 10-digit mobile number starting with 6, 7, 8, or 9.';
    }
    if (
      /^(\d)\1{9}$/.test(local10) ||
      ['9876543210', '9999988888', '9000000000', '8000000000', '7000000000', '6000000000'].includes(
        local10
      )
    ) {
      return 'Please enter a real mobile number, not a placeholder.';
    }
    return null;
  }

  if (trimmed.startsWith('+') && digits.length >= 11 && digits.length <= 15) {
    if (/^(\d)\1+$/.test(digits)) return 'Please enter a valid phone number.';
    return null;
  }

  return 'Enter a valid 10-digit mobile number (or +countrycode number).';
}

export function checkPlaceClient(
  place: string,
  label = 'Place / Address',
  required = true
): string | null {
  const normalized = place.trim().replace(/\s+/g, ' ');
  if (!normalized) return required ? `${label} is required.` : null;
  if (normalized.length < 3) return `${label} is too short. Enter a real place or address.`;
  const letters = normalized.match(/[a-zA-Z\u0D00-\u0D7F\u0900-\u097F]/g) || [];
  if (letters.length < 2) return `${label} must be a valid place name.`;
  if (FAKE_PLACE_WORDS.has(normalized.toLowerCase())) {
    return `Please enter a genuine ${label.toLowerCase()}.`;
  }
  if (/(.)\1{3,}/i.test(normalized)) {
    return `${label} appears invalid. Please check the spelling.`;
  }
  return null;
}
