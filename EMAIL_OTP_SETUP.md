# Email OTP Setup Guide

## Overview
Email OTP verification has been configured for Parigam signup. Users will receive a 6-digit verification code via email.

## Gmail Setup (Recommended for Testing)

### Step 1: Enable 2-Factor Authentication
1. Go to your Google Account: https://myaccount.google.com
2. Click **Security** in the left menu
3. Under "How you sign in to Google," enable **2-Step Verification**

### Step 2: Generate App Password
1. Go to https://myaccount.google.com/apppasswords
2. Select app: **Mail**
3. Select device: **Other (Custom name)** → Enter "Parigam"
4. Click **Generate**
5. Copy the 16-character password (no spaces)

### Step 3: Configure .env File
```env
EMAIL_USER=your-email@gmail.com
EMAIL_PASSWORD=abcd efgh ijkl mnop  # Your 16-char app password
EMAIL_FROM=Parigam <noreply@parigam.com>
```

## Alternative Email Services

### Outlook/Hotmail
```javascript
// In src/services/emailService.ts, change service to:
service: 'outlook'
```

### SendGrid (Production)
```bash
npm install @sendgrid/mail
```
```javascript
// Update emailService.ts to use SendGrid API
```

## Testing

1. **Start server**: `npm run build && node dist/index.js`
2. **Navigate to**: http://localhost:3000
3. **Sign up** with a valid email
4. **Check email** for 6-digit OTP (check spam folder)
5. **Enter OTP** to verify and auto-login

## Email Template

The OTP email includes:
- Orange Parigam header
- Large, centered 6-digit code
- 10-minute expiry notice
- Professional footer

## Troubleshooting

### OTP Email Not Received

**Check Console Logs:**
```
Email OTP sent successfully. Message ID: <...>
```

**Common Issues:**
- **Wrong password**: Generate new app password
- **2FA not enabled**: Enable it in Google Account
- **Spam folder**: Check junk/spam
- **Gmail blocked**: Use app-specific password, not regular password

### Gmail Security Block
If Gmail blocks the login:
1. Go to https://myaccount.google.com/lesssecureapps
2. Enable "Allow less secure apps" (not recommended for production)
3. **Better**: Use App Password (see Step 2 above)

### Email Service Errors
```javascript
Error sending email OTP: Error: Invalid login
```
**Solution**: Double-check EMAIL_USER and EMAIL_PASSWORD in .env

## Production Recommendations

**For Production Use:**
- Use dedicated email service (SendGrid, AWS SES, Mailgun)
- Set up SPF, DKIM, DMARC records
- Use domain email (e.g., noreply@parigam.com)
- Monitor email delivery rates
- Implement rate limiting to prevent spam

**SendGrid Setup:**
1. Create account: https://sendgrid.com
2. Generate API key
3. Update .env: `SENDGRID_API_KEY=SG.xxx`
4. Modify emailService.ts to use SendGrid

## Security Notes

- **Never commit .env file** to version control
- OTP codes expire after 10 minutes
- Codes are deleted after successful verification
- Rate limit signup attempts in production
- Consider adding CAPTCHA for production

## Migration from WhatsApp OTP

Previous WhatsApp OTP fields removed:
- `phoneNumber` → Removed
- `whatsappOtp` → Changed to `emailOtp`
- `isPhoneVerified` → Changed to `isEmailVerified`

Database will auto-update schema on next run.
