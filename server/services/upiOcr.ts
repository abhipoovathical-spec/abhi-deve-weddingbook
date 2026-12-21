import { GoogleGenAI, Type } from '@google/genai';
import { env, isGeminiConfigured } from '../config/env.js';

export interface UpiOcrResult {
  actualAmount: number;
  utrNumber: string;
  isSuccess: boolean;
  receiverUpiOrName: string;
  paymentDateTimeRaw: string;
  paymentDateTimeIso: string;
  isSuspiciousOrFake: boolean;
  rejectionReason: string;
}

const DEFAULT_OCR_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];

function extractReadableGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'AI screenshot verification failed.');
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; status?: string } };
    if (parsed?.error?.message) return parsed.error.message;
  } catch {
    // not JSON
  }
  return raw;
}

export async function verifyUpiScreenshotWithGemini(params: {
  imageBuffer: Buffer;
  mimeType: string;
  expectedUpiId?: string | null;
  expectedPayeeName?: string | null;
  currentIstDateTime?: string;
}): Promise<UpiOcrResult> {
  if (!isGeminiConfigured) {
    throw new Error('AI screenshot verification is not configured (GEMINI_API_KEY is missing).');
  }

  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
  const nowIst =
    params.currentIstDateTime ||
    new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  const prompt = [
    'You are a strict forensic Indian UPI payment receipt verifier.',
    'Inspect this uploaded image (Paytm, Google Pay / GPay, PhonePe, BHIM, or bank UPI app screenshot) and extract exact structured details.',
    `Current server date/time in IST (Asia/Kolkata): ${nowIst}.`,
    params.expectedUpiId ? `Expected receiver UPI ID (for context): ${params.expectedUpiId}` : '',
    params.expectedPayeeName ? `Expected receiver name (for context): ${params.expectedPayeeName}` : '',
    'Strict Rules:',
    '1. actualAmount: exact numeric INR amount actually paid as shown on the receipt (e.g., 1001 or 500.5). Return 0 if unreadable.',
    '2. utrNumber: exact 12-digit UPI Ref No / UTR / Transaction Reference ID with no spaces (if an app displays an alphanumeric transaction ID when 12-digit UTR is absent, extract that exact reference with no spaces; return "" if none is visible).',
    '3. isSuccess: true ONLY if this is a genuine, completed UPI payment confirmation screen (Paid / Completed / Successful). Return false for Pending, Processing, Failed, Declined, Cancelled, QR-preview screens, fake/demo receipts, or non-payment images.',
    '4. receiverUpiOrName: ALL visible recipient details on the confirmation screen including payee name, UPI ID, and/or masked/full phone number (return "" if not visible).',
    '5. paymentDateTimeRaw: the exact transaction date and time printed INSIDE the payment receipt card (e.g., "11 Dec 2026, 09:41 PM" — NOT the device status bar clock at the top corner of the phone). Return "" if date or time is missing or cropped out.',
    '6. paymentDateTimeIso: convert paymentDateTimeRaw into ISO-8601 format with IST offset +05:30 (e.g., "2026-12-19T23:31:00+05:30"). Return "" if date or time is missing/unreadable.',
    '7. isSuspiciousOrFake: set true if ANY of these apply: (a) image contains watermarks or labels like "DEMO", "DEMO TRANSACTION", "TEST", "SAMPLE", "FAKE", "MOCK", "SPECIMEN", "PRANK", "GENERATOR", "TEMPLATE"; (b) fonts, alignment, overlays, or numbers look photoshopped/edited/generated; (c) it is not a real payment confirmation screenshot (e.g., a QR code photo, selfie, blank screen, or home screen). Otherwise false.',
    '8. rejectionReason: concise reason if isSuspiciousOrFake is true, status is not successful, or date/time is missing; otherwise "".',
  ]
    .filter(Boolean)
    .join('\n');

  const envModel = (process.env.GEMINI_MODEL || '').trim();
  const candidates = [...new Set([envModel, ...DEFAULT_OCR_MODELS].filter(Boolean))];

  let response: { text?: string } | null = null;
  let lastError: unknown = null;

  for (const model of candidates) {
    try {
      response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  data: params.imageBuffer.toString('base64'),
                  mimeType: params.mimeType || 'image/jpeg',
                },
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              actualAmount: { type: Type.NUMBER },
              utrNumber: { type: Type.STRING },
              isSuccess: { type: Type.BOOLEAN },
              receiverUpiOrName: { type: Type.STRING },
              paymentDateTimeRaw: { type: Type.STRING },
              paymentDateTimeIso: { type: Type.STRING },
              isSuspiciousOrFake: { type: Type.BOOLEAN },
              rejectionReason: { type: Type.STRING },
            },
            required: [
              'actualAmount',
              'utrNumber',
              'isSuccess',
              'receiverUpiOrName',
              'paymentDateTimeRaw',
              'paymentDateTimeIso',
              'isSuspiciousOrFake',
              'rejectionReason',
            ],
          },
        },
      });
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      const msg = extractReadableGeminiError(err);
      const shouldTryNextModel =
        msg.includes('NOT_FOUND') ||
        msg.includes('no longer available') ||
        msg.includes('is not found') ||
        msg.includes('404') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('overloaded') ||
        msg.includes('503');
      if (!shouldTryNextModel) {
        throw new Error(`Invalid: ${msg}`);
      }
    }
  }

  if (lastError || !response) {
    throw new Error(`Invalid: ${extractReadableGeminiError(lastError)}`);
  }

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('Invalid: Could not read receipt details from the uploaded screenshot.');
  }

  let parsed: Partial<UpiOcrResult>;
  try {
    parsed = JSON.parse(rawText) as Partial<UpiOcrResult>;
  } catch {
    throw new Error('Invalid: Could not parse AI verification result for this screenshot.');
  }

  const amountNum = Number(parsed.actualAmount);
  return {
    actualAmount: Number.isFinite(amountNum) ? Math.round(amountNum * 100) / 100 : 0,
    utrNumber: String(parsed.utrNumber || '').replace(/\s+/g, '').trim(),
    isSuccess: Boolean(parsed.isSuccess),
    receiverUpiOrName: String(parsed.receiverUpiOrName || '').trim(),
    paymentDateTimeRaw: String(parsed.paymentDateTimeRaw || '').trim(),
    paymentDateTimeIso: String(parsed.paymentDateTimeIso || '').trim(),
    isSuspiciousOrFake: Boolean(parsed.isSuspiciousOrFake),
    rejectionReason: String(parsed.rejectionReason || '').trim(),
  };
}
