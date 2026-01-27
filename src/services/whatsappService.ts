import twilio from 'twilio';

// Twilio Configuration
// You'll need to set these environment variables or replace with your actual values
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || 'YOUR_TWILIO_ACCOUNT_SID';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || 'YOUR_TWILIO_AUTH_TOKEN';
const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER || 'whatsapp:+14155238886'; // Twilio sandbox number

// Initialize Twilio client only if credentials are configured
let client: any = null;
if (TWILIO_ACCOUNT_SID && TWILIO_ACCOUNT_SID !== 'YOUR_TWILIO_ACCOUNT_SID') {
  try {
    client = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
  } catch (error) {
    console.error('Failed to initialize Twilio client:', error);
  }
}

/**
 * Generate a 6-digit OTP code
 */
export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Send OTP via WhatsApp
 * @param phoneNumber - Phone number in format: +1234567890
 * @param otp - 6-digit OTP code
 */
export async function sendWhatsAppOTP(phoneNumber: string, otp: string): Promise<boolean> {
  try {
    // Check if Twilio client is initialized
    if (!client) {
      console.error('Twilio client not initialized. Please configure TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN in your .env file.');
      return false;
    }

    // Ensure phone number has WhatsApp prefix
    const whatsappNumber = phoneNumber.startsWith('whatsapp:') 
      ? phoneNumber 
      : `whatsapp:${phoneNumber}`;

    const message = await client.messages.create({
      body: `Your Parigam verification code is: ${otp}\n\nThis code will expire in 10 minutes.\n\nDo not share this code with anyone.`,
      from: TWILIO_WHATSAPP_NUMBER,
      to: whatsappNumber
    });

    console.log(`WhatsApp OTP sent successfully. SID: ${message.sid}`);
    return true;
  } catch (error: any) {
    console.error('Error sending WhatsApp OTP:', error.message);
    return false;
  }
}

/**
 * Validate OTP
 * @param inputOtp - OTP entered by user
 * @param storedOtp - OTP stored in database
 * @param expiry - OTP expiry time
 */
export function validateOTP(inputOtp: string, storedOtp: string, expiry: Date): boolean {
  const now = new Date();
  
  if (!storedOtp || !expiry) {
    return false;
  }
  
  // Check if OTP is expired
  if (now > expiry) {
    return false;
  }
  
  // Check if OTP matches
  return inputOtp === storedOtp;
}

/**
 * Format phone number to international format
 * @param phone - Phone number
 */
export function formatPhoneNumber(phone: string): string {
  // Remove all non-digit characters
  const cleaned = phone.replace(/\D/g, '');
  
  // Add + prefix if not present
  if (!cleaned.startsWith('+')) {
    return `+${cleaned}`;
  }
  
  return cleaned;
}
