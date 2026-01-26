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
  const filePath = path.join(uploadDir, uniqueFileName);

  try {
    let processedBuffer = fileBuffer;

    // Compress images with sharp
    if (fileType.startsWith('image/')) {
      processedBuffer = await compressImage(fileBuffer, fileType);
    }

    // Apply gzip compression to all files
    const compressedBuffer = await compressBuffer(processedBuffer);
    
    // Add .gz extension to indicate compressed file
    const compressedFileName = `${uniqueFileName}.gz`;
    const compressedFilePath = path.join(uploadDir, compressedFileName);
    
    // Write compressed file to local storage
    fs.writeFileSync(compressedFilePath, compressedBuffer);
    
    // Return file info with relative URL path
    const relativeUrl = `/uploads/${compressedFileName}`;
    return {
      key: compressedFileName,
      url: relativeUrl,
      fileType: fileType
    };
  } catch (error) {
    console.error('Error uploading file locally:', error);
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
      throw new Error('File not found');
    }

    const compressedBuffer = fs.readFileSync(filePath);
    const decompressedBuffer = await decompressBuffer(compressedBuffer);
    return decompressedBuffer;
  } catch (error) {
    console.error('Error decompressing file:', error);
    throw new Error('Failed to decompress file');
  }
}

