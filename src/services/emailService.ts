import nodemailer from 'nodemailer';

// Email Configuration
const EMAIL_USER = (process.env.EMAIL_USER || 'your-email@gmail.com').trim();
const EMAIL_PASSWORD = (process.env.EMAIL_PASSWORD || 'your-app-password').trim();
const EMAIL_FROM = (process.env.EMAIL_FROM || 'Parigam <noreply@parigam.com>').trim();

// Create transporter
let transporter: any = null;
if (EMAIL_USER && EMAIL_USER !== 'your-email@gmail.com') {
  try {
    transporter = nodemailer.createTransport({
      service: 'gmail', // or 'outlook', 'yahoo', etc.
      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASSWORD
      }
    });
  } catch (error) {
    console.error('Failed to initialize email transporter:', error);
  }
}

/**
 * Generate a 6-digit OTP code
 */
export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Send OTP via Email
 * @param email - Email address
 * @param otp - 6-digit OTP code
 */
export async function sendEmailOTP(email: string, otp: string): Promise<boolean> {
  try {
    // Check if transporter is initialized
    if (!transporter) {
      console.error('Email transporter not initialized. Please configure EMAIL_USER and EMAIL_PASSWORD in your .env file.');
      return false;
    }

    const mailOptions = {
      from: EMAIL_FROM,
      to: email,
      subject: 'Parigam - Your Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #FF9800; padding: 20px; text-align: center;">
            <h1 style="color: white; margin: 0;">Parigam</h1>
          </div>
          <div style="padding: 30px; background-color: #f5f5f5;">
            <h2 style="color: #333;">Verification Code</h2>
            <p style="color: #666; font-size: 16px;">Your verification code is:</p>
            <div style="background-color: white; padding: 20px; text-align: center; margin: 20px 0; border-radius: 5px;">
              <h1 style="color: #FF9800; font-size: 36px; margin: 0; letter-spacing: 5px;">${otp}</h1>
            </div>
            <p style="color: #666; font-size: 14px;">This code will expire in <strong>10 minutes</strong>.</p>
            <p style="color: #666; font-size: 14px;">If you didn't request this code, please ignore this email.</p>
          </div>
          <div style="background-color: #333; padding: 15px; text-align: center;">
            <p style="color: #999; font-size: 12px; margin: 0;">© 2026 Parigam. All rights reserved.</p>
          </div>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`Email OTP sent successfully. Message ID: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error('Error sending email OTP:', error);
    return false;
  }
}

/**
 * Validate OTP
 * @param inputOtp - OTP entered by user
 * @param storedOtp - OTP stored in database
 * @param expiry - Expiry timestamp
 */
export function validateOTP(inputOtp: string, storedOtp: string, expiry: Date): boolean {
  if (!inputOtp || !storedOtp || !expiry) {
    return false;
  }
  
  // Check if OTP matches
  if (inputOtp !== storedOtp) {
    return false;
  }
  
  // Check if OTP has expired
  if (new Date() > new Date(expiry)) {
    return false;
  }
  
  return true;
}

/**
 * Generate a random reset token
 */
export function generateResetToken(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

/**
 * Send password reset email with verification code
 * @param email - Email address
 * @param resetCode - 6-digit verification code
 */
export async function sendPasswordResetEmail(email: string, resetCode: string): Promise<boolean> {
  try {
    // Check if transporter is initialized
    if (!transporter) {
      console.error('Email transporter not initialized. Please configure EMAIL_USER and EMAIL_PASSWORD in your .env file.');
      return false;
    }

    const mailOptions = {
      from: EMAIL_FROM,
      to: email,
      subject: 'Parigam - Password Reset Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background-color: #FF9800; padding: 20px; text-align: center;">
            <h1 style="color: white; margin: 0;">Parigam</h1>
          </div>
          <div style="padding: 30px; background-color: #f5f5f5;">
            <h2 style="color: #333;">Password Reset Request</h2>
            <p style="color: #666; font-size: 16px;">You requested to reset your password. Use the verification code below:</p>
            <div style="background-color: white; padding: 20px; text-align: center; margin: 20px 0; border-radius: 5px;">
              <h1 style="color: #FF9800; font-size: 36px; margin: 0; letter-spacing: 5px;">${resetCode}</h1>
            </div>
            <p style="color: #666; font-size: 14px;">This code will expire in <strong>15 minutes</strong>.</p>
            <p style="color: #666; font-size: 14px;">If you didn't request this, please ignore this email and your password will remain unchanged.</p>
          </div>
          <div style="background-color: #333; padding: 15px; text-align: center;">
            <p style="color: #999; font-size: 12px; margin: 0;">© 2026 Parigam. All rights reserved.</p>
          </div>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`Password reset email sent successfully. Message ID: ${info.messageId}`);
    return true;
  } catch (error) {
    console.error('Error sending password reset email:', error);
    return false;
  }
}
