# Parigam - WhatsApp OTP Authentication Setup

## WhatsApp OTP Integration

This application now includes WhatsApp-based OTP verification for user signup.

### Setup Instructions

#### 1. Get Twilio Account (Free Trial Available)

1. **Sign up for Twilio**: Visit [https://www.twilio.com/try-twilio](https://www.twilio.com/try-twilio)
   - Create a free account
   - Verify your email and phone number

2. **Get your credentials**:
   - Go to [Twilio Console](https://console.twilio.com/)
   - Find your **Account SID** and **Auth Token**
   - Copy these values

#### 2. Configure WhatsApp Sandbox (For Testing)

1. In Twilio Console, go to **Messaging** → **Try it out** → **Send a WhatsApp message**
2. Follow instructions to connect your WhatsApp to Twilio sandbox:
   - Send a WhatsApp message with the code shown (e.g., "join <your-code>")
   - Send it to: **+1 415 523 8886**
3. Once connected, you can receive OTP codes on your WhatsApp

#### 3. Configure Environment Variables

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

2. Edit `.env` and add your Twilio credentials:
   ```
   TWILIO_ACCOUNT_SID=your_account_sid_here
   TWILIO_AUTH_TOKEN=your_auth_token_here
   TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886
   ```

#### 4. Update Database Schema

Run the application to automatically create new columns:
```bash
npm run build
npm start
```

The following columns will be added to the `user` table:
- `phoneNumber` - User's phone number
- `whatsappOtp` - Temporary OTP code
- `otpExpiry` - OTP expiration timestamp
- `isPhoneVerified` - Verification status

### How It Works

1. **User Signup**:
   - User enters name, email, phone number, and password
   - System generates a 6-digit OTP code
   - OTP is sent to user's WhatsApp number
   - User enters OTP to complete registration

2. **OTP Verification**:
   - User receives WhatsApp message with OTP
   - OTP is valid for 10 minutes
   - After successful verification, user is automatically logged in

3. **Features**:
   - Resend OTP if not received
   - Automatic expiry after 10 minutes
   - Secure phone number verification

### Production Setup (Optional)

For production use with your own WhatsApp Business number:

1. **Apply for WhatsApp Business API**: [Twilio WhatsApp Business](https://www.twilio.com/whatsapp)
2. **Get approved** (may take several days)
3. **Update TWILIO_WHATSAPP_NUMBER** in `.env` with your approved number

### Testing

1. Ensure your WhatsApp is connected to Twilio sandbox
2. Sign up with a new account
3. Enter your phone number (including country code, e.g., +1234567890)
4. Check your WhatsApp for the OTP code
5. Enter the code to complete signup

### Troubleshooting

**OTP not received?**
- Verify your WhatsApp is connected to Twilio sandbox
- Check phone number format (must include country code with +)
- Check Twilio Console logs for errors
- Ensure TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are correct

**Error sending OTP?**
- Check your internet connection
- Verify Twilio account is active
- Check if you have trial credits remaining
- Review Twilio Console for detailed error messages

### Security Notes

- Never commit your `.env` file to version control
- Keep your Twilio credentials secure
- OTPs expire after 10 minutes for security
- Phone numbers are verified before account activation
