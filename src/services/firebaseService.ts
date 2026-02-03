import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';

let firebaseApp: admin.app.App | undefined;

export async function initializeFirebase() {
  try {
    // Try to load credentials from file first
    const credentialPath = './firebase-service-account.json';
    
    if (fs.existsSync(credentialPath)) {
      console.log('📄 Loading Firebase credentials from file...');
      const serviceAccount = JSON.parse(fs.readFileSync(credentialPath, 'utf8'));
      
      if (!firebaseApp) {
        firebaseApp = admin.initializeApp({
          credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
        });
        console.log('✅ Firebase initialized successfully from service account file');
      }
      return true;
    } else {
      console.warn('⚠️  Firebase credentials file not found at', credentialPath);
      return false;
    }
  } catch (error) {
    console.warn('⚠️ Firebase initialization failed:', (error as any).message);
    console.log('   The application will continue without Firebase features (Google Sign-In disabled)');
    return false;
  }
}

export function getFirebaseAuth() {
  if (!firebaseApp) {
    throw new Error('Firebase not initialized');
  }
  return admin.auth();
}

export async function verifyIdToken(idToken: string) {
  try {
    console.log('🔑 Verifying ID token (length:', idToken?.length, ')');
    
    // First, try to decode the token to see its structure (without verification)
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid token format');
    }
    
    const decodedHeader = JSON.parse(Buffer.from(parts[0], 'base64').toString());
    const decodedPayload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
    
    console.log('📋 Token payload aud:', decodedPayload.aud);
    
    // Check if this is a Google OAuth token (aud contains .apps.googleusercontent.com)
    if (decodedPayload.aud && decodedPayload.aud.includes('.apps.googleusercontent.com')) {
      console.log('🔍 Detected Google OAuth token, verifying with Google public keys...');
      return await verifyGoogleOAuthToken(idToken);
    }
    
    // Otherwise, try Firebase verification
    console.log('🔍 Attempting Firebase token verification...');
    const auth = getFirebaseAuth();
    const decodedToken = await auth.verifyIdToken(idToken);
    console.log('✅ Token verified successfully with Firebase, email:', decodedToken.email);
    return decodedToken;
  } catch (error: any) {
    console.error('❌ Error verifying ID token:', error.message);
    console.error('   Error code:', error.code);
    console.error('   Full error:', error);
    throw error;
  }
}

async function verifyGoogleOAuthToken(idToken: string) {
  try {
    // Google's public keys endpoint
    const jwksUrl = 'https://www.googleapis.com/oauth2/v3/certs';
    const response = await fetch(jwksUrl);
    const jwks = await response.json() as any;
    
    // Decode token header to get key ID
    const parts = idToken.split('.');
    const decodedHeader = JSON.parse(Buffer.from(parts[0], 'base64').toString());
    const decodedPayload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
    const kid = decodedHeader.kid;
    
    // Find the key
    const key = jwks.keys.find((k: any) => k.kid === kid);
    if (!key) {
      throw new Error('Key not found in Google JWKS');
    }
    
    // Verify the signature using crypto
    const crypto = await import('crypto');
    const publicKey = crypto.createPublicKey({
      key: {
        kty: key.kty,
        use: key.use,
        kid: key.kid,
        n: key.n,
        e: key.e,
        alg: key.alg,
        crv: key.crv,
        x: key.x,
        y: key.y,
      },
      format: 'jwk',
    });
    
    const signature = Buffer.from(parts[2], 'base64');
    const message = `${parts[0]}.${parts[1]}`;
    
    const isValid = crypto.createVerify('RSA-SHA256')
      .update(message)
      .verify(publicKey, signature);
    
    if (!isValid) {
      throw new Error('Invalid token signature');
    }
    
    // Check token expiration
    const now = Math.floor(Date.now() / 1000);
    if (decodedPayload.exp && decodedPayload.exp < now) {
      throw new Error('Token has expired');
    }
    
    console.log('✅ Google OAuth token verified successfully, email:', decodedPayload.email);
    
    // Return payload in Firebase DecodedIdToken-like format
    return {
      email: decodedPayload.email,
      name: decodedPayload.name,
      uid: decodedPayload.sub, // Google uses 'sub' for unique identifier
      aud: decodedPayload.aud,
      iss: decodedPayload.iss,
    };
  } catch (error: any) {
    console.error('❌ Error verifying Google OAuth token:', error.message);
    throw error;
  }
}

export async function getUserByEmail(email: string) {
  try {
    const auth = getFirebaseAuth();
    const user = await auth.getUserByEmail(email);
    return user;
  } catch (error) {
    if ((error as any).code === 'auth/user-not-found') {
      return null;
    }
    throw error;
  }
}

export async function createUser(email: string, password: string, displayName?: string) {
  try {
    const auth = getFirebaseAuth();
    const user = await auth.createUser({
      email,
      password,
      displayName: displayName || email.split('@')[0],
    });
    return user;
  } catch (error) {
    console.error('Error creating Firebase user:', error);
    throw error;
  }
}

export async function deleteUser(uid: string) {
  try {
    const auth = getFirebaseAuth();
    await auth.deleteUser(uid);
  } catch (error) {
    console.error('Error deleting Firebase user:', error);
    throw error;
  }
}
