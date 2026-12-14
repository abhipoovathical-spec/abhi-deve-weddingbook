import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export const isMailerConfigured = Boolean(env.gmailUser && env.gmailAppPassword);

export async function sendPasswordResetOtp(
  toEmail: string,
  otp: string
): Promise<{ sent: boolean; error?: string }> {
  if (!isMailerConfigured) {
    return {
      sent: false,
      error:
        'Gmail OTP delivery is not configured yet. Please set GMAIL_USER and GMAIL_APP_PASSWORD in .env / Vercel Environment Variables.',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.gmailUser,
        pass: env.gmailAppPassword,
      },
    });

    await transporter.sendMail({
      from: `"Wedding Book" <${env.gmailUser}>`,
      to: toEmail,
      subject: 'Your Wedding Book Password Reset OTP',
      text: `Your Wedding Book password reset OTP is ${otp}. This code is valid for 10 minutes. If you did not request this, please ignore this email.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #F8F6EF; border: 1px solid #E4DFD2; border-radius: 16px;">
          <h2 style="color: #667765; margin: 0 0 12px;">Wedding Book Password Reset</h2>
          <p style="color: #34372F; font-size: 14px; line-height: 1.5;">
            Use the 6-digit verification code below to reset your password. This OTP expires in <strong>10 minutes</strong>.
          </p>
          <div style="margin: 20px 0; padding: 16px; background: #FFFFFF; border: 1px solid #C5AD82; border-radius: 12px; text-align: center;">
            <span style="font-size: 30px; font-weight: bold; letter-spacing: 8px; color: #34372F;">${otp}</span>
          </div>
          <p style="color: #77776F; font-size: 12px;">
            If you did not request a password reset, you can safely ignore this email.
          </p>
        </div>
      `,
    });

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Failed to send OTP email.',
    };
  }
}
