import { Storage } from '@google-cloud/storage';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const projectId = process.env.GCP_PROJECT_ID || 'parigamauth';
const bucketName = process.env.GCS_BUCKET_NAME || 'parigam-profile-photos';

let storage: Storage;
let bucket: any;

// Initialize Google Cloud Storage
try {
  let storageConfig: any = { projectId: projectId };
  
  const secretFilePath = '/run/secrets/firebase-service-account';
  const credentialEnv = process.env.GOOGLE_APPLICATION_CREDENTIALS;

  try {
    if (fs.existsSync(secretFilePath)) {
      // If you mounted the secret as a file, point the SDK to that file.
      storageConfig.keyFilename = secretFilePath;
      console.log('GCS auth: using mounted secret file');
    } else if (credentialEnv && credentialEnv.trim()) {
      // If you injected the secret as an env var (typical `--set-secrets VAR=secret:ver`),
      // the env var contains the *JSON contents*, not a path.
      const trimmed = credentialEnv.trim();

      if (trimmed.startsWith('{')) {
        storageConfig.credentials = JSON.parse(trimmed);
        console.log('GCS auth: using credentials from env JSON');
      } else if (fs.existsSync(trimmed)) {
        storageConfig.keyFilename = trimmed;
        console.log('GCS auth: using key file path from env');
      } else {
        // Last attempt: sometimes env values have whitespace/prefixes; try JSON parse anyway.
        try {
          storageConfig.credentials = JSON.parse(trimmed);
          console.log('GCS auth: using credentials from env JSON');
        } catch {
          console.warn('GCS auth: GOOGLE_APPLICATION_CREDENTIALS is set but is neither valid JSON nor an existing file path; falling back to default credentials');
        }
      }
    } else {
      // Default credentials (recommended on Cloud Run if service account is configured)
      console.log('GCS auth: using default application credentials');
    }
  } catch (checkError) {
    console.warn('GCS auth: error determining credential source; falling back to default credentials', checkError);
  }
  
  storage = new Storage(storageConfig);
  bucket = storage.bucket(bucketName);
  console.log('GCS initialized successfully');
} catch (error) {
  console.error('Error initializing Google Cloud Storage:', error);
}

export interface UploadedFile {
  key: string;
  url: string;
  fileType: string;
}

export async function uploadFileToS3(fileBuffer: Buffer, fileName: string, fileType: string): Promise<UploadedFile> {
  const uniqueFileName = `${uuidv4()}-${fileName}`;
  
  try {
    // Use Google Cloud Storage instead of local files
    if (!bucket) {
      throw new Error('GCS bucket not initialized. Check credentials and project configuration.');
    }
    
    const file = bucket.file(uniqueFileName);
    
    // Upload with metadata - NO COMPRESSION for full resolution
    await file.save(fileBuffer, {
      metadata: {
        contentType: fileType,
        cacheControl: 'public, max-age=31536000'
      }
    });
    
    // Return the public URL
    const publicUrl = `https://storage.googleapis.com/${bucketName}/${uniqueFileName}`;
    console.log('File uploaded successfully:', uniqueFileName, 'URL:', publicUrl);
    
    return {
      key: uniqueFileName,
      url: publicUrl,
      fileType: fileType
    };
  } catch (error) {
    console.error('Error uploading file to GCS:', error);
    console.error('Bucket name:', bucketName);
    console.error('Project ID:', projectId);
    console.error('Error details:', error instanceof Error ? error.message : String(error));
    throw new Error(`Failed to upload file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function deleteFileFromS3(fileKey: string): Promise<void> {
  try {
    const file = bucket.file(fileKey);
    await file.delete();
  } catch (error) {
    console.error('Error deleting file from GCS:', error);
    throw new Error('Failed to delete file');
  }
}

// Serve file from GCS (profile photos are public URLs now, so this is a fallback)
export async function getDecompressedFile(fileKey: string): Promise<Buffer> {
  try {
    const file = bucket.file(fileKey);
    const [fileBuffer] = await file.download();
    return fileBuffer;
  } catch (error) {
    console.warn(`Warning - Could not download file ${fileKey} from GCS:`, error instanceof Error ? error.message : String(error));
    return Buffer.from('');
  }
}

// Get base64 encoded image for cloud storage
export function encodeFileToBase64(fileBuffer: Buffer): string {
  return fileBuffer.toString('base64');
}

// Decode base64 to buffer
export function decodeBase64ToFile(base64Data: string): Buffer {
  return Buffer.from(base64Data, 'base64');
}

