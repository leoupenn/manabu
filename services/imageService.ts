import fs from 'fs';
import path from 'path';

export interface ImageMetadata {
  filename: string;
  path: string;
  url: string;
  size: number;
  mimetype: string;
}

class ImageService {
  private uploadsDir: string;

  constructor() {
    this.uploadsDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  async saveImage(file: Express.Multer.File): Promise<ImageMetadata> {
    const filePath = path.join(this.uploadsDir, file.filename);
    const fileUrl = `/uploads/${file.filename}`;

    return {
      filename: file.filename,
      path: filePath,
      url: fileUrl,
      size: file.size,
      mimetype: file.mimetype
    };
  }

  async deleteImage(filename: string): Promise<void> {
    const filePath = path.join(this.uploadsDir, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  getImageUrl(filename: string): string {
    return `/uploads/${filename}`;
  }
}

export const imageService = new ImageService();

