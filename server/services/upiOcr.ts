import { GoogleGenAI, Type } from '@google/genai';
import { env, isGeminiConfigured } from '../config/env.js';

export interface UpiOcrResult {
  actualAmount: number;
  utrNumber: string;
  isSuccess: boolean;
  receiverUpiOrName: string;
}

export async function verifyUpiScreenshotWithGemini(params: {
  imageBuffer: Buffer;
  mimeType: string;
  expectedUpiId?: string | null;
  expectedPayeeName?: string | null;
}): Promise<UpiOcrResult> {
  if (!isGeminiConfigured) {
    throw new Error('AI screenshot verification is not configured (GEMINI_API_KEY is missing).');
  }

  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });

  const prompt = [
    'You are a strict Indian UPI payment receipt verifier.',
    'Inspect this uploaded image (Paytm, Google Pay / GPay, PhonePe, BHIM, or bank UPI app screenshot) and extract exact structured details.',
    params.expectedUpiId ? `Expected receiver UPI ID (for context): ${params.expectedUpiId}` : '',
    params.expectedPayeeName ? `Expected receiver name (for context): ${params.expectedPayeeName}` : '',
    'Rules:',
    '1. actualAmount: exact numeric INR amount actually paid as shown on the receipt (e.g., 1001 or 500.5). Return 0 if unreadable.',
    '2. utrNumber: exact 12-digit UPI Ref No / UTR / Transaction Reference ID with no spaces (if an app displays a longer alphanumeric transaction ID when 12-digit UTR is absent, extract that exact reference with no spaces; return "" if none is visible).',
    '3. isSuccess: true ONLY if the screenshot clearly indicates the transaction is Paid / Completed / Successful. Return false for Pending, Processing, Failed, Declined, Cancelled, QR-preview screens, or non-payment images.',
    '4. receiverUpiOrName: the recipient UPI ID or payee name visible on the confirmation screen (return "" if not visible).',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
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
        },
        required: ['actualAmount', 'utrNumber', 'isSuccess', 'receiverUpiOrName'],
      },
    },
  });

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('Could not read receipt details from the uploaded screenshot.');
  }

  let parsed: Partial<UpiOcrResult>;
  try {
    parsed = JSON.parse(rawText) as Partial<UpiOcrResult>;
  } catch {
    throw new Error('Invalid verification response from AI receipt analyzer.');
  }

  const amountNum = Number(parsed.actualAmount);
  return {
    actualAmount: Number.isFinite(amountNum) ? Math.round(amountNum * 100) / 100 : 0,
    utrNumber: String(parsed.utrNumber || '').replace(/\s+/g, '').trim(),
    isSuccess: Boolean(parsed.isSuccess),
    receiverUpiOrName: String(parsed.receiverUpiOrName || '').trim(),
  };
}
