import multer from 'multer'
import path from 'path'
import { v4 as uuidv4 } from 'uuid'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { CloudinaryStorage } from 'multer-storage-cloudinary'
import cloudinary from './cloudinary.config.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Determine storage provider from env (default: 'local')
const storageProvider = process.env.STORAGE_PROVIDER || 'local'

// Build storage engine
let storage

if (storageProvider === 'cloudinary') {
  // Cloudinary storage
  storage = new CloudinaryStorage({
    cloudinary,
    params: (req, file) => {
      const isImage = file.mimetype.startsWith('image/')
      return {
        folder: 'tutorspace/files',
        resource_type: isImage ? 'image' : 'raw',
        public_id: uuidv4(),
        ...(isImage ? { transformation: [{ quality: 'auto' }] } : {})
      }
    }
  })
} else {
  // Local disk storage (fallback)
  const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'files')
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true })
  }

  storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir)
    },
    filename: (req, file, cb) => {
      const uniqueId = uuidv4()
      const extension = path.extname(file.originalname)
      const filename = `${uniqueId}${extension}`
      cb(null, filename)
    }
  })
}

// File filter - ONLY PDF, PowerPoint (PPT/PPTX), PNG, and JPEG/JPG
const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg'
  ]
  const allowedExtensions = ['.pdf', '.ppt', '.pptx', '.png', '.jpg', '.jpeg']
  const ext = path.extname(file.originalname || '').toLowerCase()

  if (allowedMimeTypes.includes(file.mimetype) && allowedExtensions.includes(ext)) {
    cb(null, true)
  } else {
    cb(new Error('Only PDF, PowerPoint (PPT/PPTX), PNG, and JPEG files are allowed'), false)
  }
}

// Create multer upload instance
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB max
  }
})

export default upload
