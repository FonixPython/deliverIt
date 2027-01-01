import crypto from "crypto"
import fs from "fs/promises"
import path from "path"
import { FileObject } from "@prisma/client"
import { prisma } from "../db"
import multer from "multer"
import { Request, Response, NextFunction } from "express"

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}


export const FILES_DIR = path.join(__dirname, "..", process.env.FILES_PATH || "files")

const multerUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: (Number(process.env.FILE_SIZE_LIMIT) || 10) * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_IMAGE_TYPES[file.mimetype]) {
            cb(null, true)
        } else {
            cb(new Error("Unsupported file type! Only JPEG, PNG, WebP and GIF are allowed!"))
        }
    }
}).single("file")

export const uploadPictureMiddleware = (req: Request, res: Response, next: NextFunction) => {
    (multerUpload as (req: Request, res: Response, next: (err?: unknown) => void) => void)(
        req,
        res,
        (err?: unknown) => {
            if (err) {
                return res.status(400).json({ error: "Upload failed!", detail: err instanceof Error ? err.message : "Upload failed!" })
            }
            next()
        }
    )
}

export async function registerFile(buffer: Buffer, mimeType: string): Promise<{ fileObject: FileObject; created: boolean }> {
    const hash = crypto.createHash("sha256").update(buffer).digest("hex")
    const existing = await prisma.fileObject.findFirst({ where: { hash } })
    if (existing) {
        return { fileObject: existing, created: false }
    }
    const ext = ALLOWED_IMAGE_TYPES[mimeType]
    if (!ext) {
        throw new Error("Unsupported file type!")
    }
    const filename = `${hash}.${ext}`
    await fs.mkdir(FILES_DIR, { recursive: true })
    await fs.writeFile(path.join(FILES_DIR, filename), buffer)
    const fileObject = await prisma.fileObject.create({
        data: {
            filename: filename,
            mimeType: mimeType,
            size: buffer.length,
            hash: hash
        }
    })
    return { fileObject, created: true }
}
