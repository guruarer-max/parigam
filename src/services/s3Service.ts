import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import zlib from 'zlib';
import sharp from 'sharp';

const uploadDir = process.env.UPLOAD_DIR || './uploads';

// Ensure upload directory exists
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

export interface UploadedFile {
  key: string;
  url: string;
  fileType: string;
}

// Compress buffer using gzip
async function compressBuffer(buffer: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    zlib.gzip(buffer, (err, compressed) => {
      if (err) reject(err);
      else resolve(compressed);
    });
  });
}

// Decompress buffer using gzip
async function decompressBuffer(buffer: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    zlib.gunzip(buffer, (err, decompressed) => {
      if (err) reject(err);
      else resolve(decompressed);
    });
  });
}

// Compress image using sharp
async function compressImage(buffer: Buffer, fileType: string): Promise<Buffer> {
  try {
    let compressed = sharp(buffer);
    
    if (fileType.includes('jpeg') || fileType.includes('jpg')) {
      compressed = compressed.jpeg({ quality: 80, progressive: true });
    } else if (fileType.includes('png')) {
      compressed = compressed.png({ quality: 80 });
    } else if (fileType.includes('webp')) {
      compressed = compressed.webp({ quality: 80 });
    }
    
    return await compressed.toBuffer();
  } catch (error) {
    console.error('Error compressing image:', error);
    return buffer; // Return original if compression fails
  }
}

export async function uploadFileToS3(fileBuffer: Buffer, fileName: string, fileType: string): Promise<UploadedFile> {
  const uniqueFileName = `${uuidv4()}-${fileName}`;
  
  try {
    let processedBuffer = fileBuffer;

    // Compress images with sharp
    if (fileType.startsWith('image/')) {
      processedBuffer = await compressImage(fileBuffer, fileType);
    }

    // Apply gzip compression to all files
    const compressedBuffer = await compressBuffer(processedBuffer);
    
    // Try to save to disk (works in local dev)
    try {
      const compressedFileName = `${uniqueFileName}.gz`;
      const filePath = path.join(uploadDir, compressedFileName);
      fs.writeFileSync(filePath, compressedBuffer);
      
      // Return with .gz extension
      const relativeUrl = `/uploads/${compressedFileName}`;
      return {
        key: compressedFileName,
        url: relativeUrl,
        fileType: fileType
      };
    } catch (fsError) {
      // Cloud Run or permission issues - save without .gz extension
      console.warn('Could not write .gz file, saving as plain file:', fsError instanceof Error ? fsError.message : String(fsError));
      
      const filePath = path.join(uploadDir, uniqueFileName);
      fs.writeFileSync(filePath, compressedBuffer);
      
      const relativeUrl = `/uploads/${uniqueFileName}`;
      return {
        key: uniqueFileName,
        url: relativeUrl,
        fileType: fileType
      };
    }
  } catch (error) {
    console.error('Error uploading file:', error);
    throw new Error('Failed to upload file');
  }
}

export async function deleteFileFromS3(fileKey: string): Promise<void> {
  const filePath = path.join(uploadDir, fileKey);

  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    console.error('Error deleting file locally:', error);
    throw new Error('Failed to delete file');
  }
}

// Serve compressed file and decompress on the fly
export async function getDecompressedFile(fileKey: string): Promise<Buffer> {
  const filePath = path.join(uploadDir, fileKey);

  try {
    if (!fs.existsSync(filePath)) {
      // Try without .gz extension as fallback
      const uncompressedPath = filePath.replace('.gz', '');
      if (fs.existsSync(uncompressedPath)) {
        return fs.readFileSync(uncompressedPath);
      }
      throw new Error(`File not found: ${fileKey}`);
    }

    const compressedBuffer = fs.readFileSync(filePath);
    
    // Check if file is actually gzip compressed
    if (compressedBuffer.length < 2 || compressedBuffer[0] !== 0x1f || compressedBuffer[1] !== 0x8b) {
      // Not a gzip file, return as-is
      return compressedBuffer;
    }

    const decompressedBuffer = await decompressBuffer(compressedBuffer);
    return decompressedBuffer;
  } catch (error) {
    // Return empty buffer instead of throwing for better error handling
    console.warn(`Warning - Could not serve file ${fileKey}:`, error instanceof Error ? error.message : String(error));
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

