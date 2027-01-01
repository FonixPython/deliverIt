import { Request, Response } from "express";
import { prisma } from "../db"
import multer from "multer"
import crypto from "crypto"
import fs from "fs/promises"
import path from "path"
import { FileObject } from "@prisma/client"
import sharp from "sharp"

export const FILES_DIR = path.join(__dirname, "..", process.env.FILES_PATH || "files")

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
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

export async function transcodeProfilePicture(buffer: Buffer): Promise<Buffer> {
    return sharp(buffer)
        .resize(Number(process.env.PROFILE_PICTURE_SIZE) || 512, Number(process.env.PROFILE_PICTURE_SIZE) || 512, { fit: "cover", position: "center" })
        .webp({ quality: Number(process.env.PROFILE_PICTURE_QUALITY) || 60 })
        .toBuffer()
}

const uploadProfilePictureMiddleware = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_IMAGE_TYPES[file.mimetype]) {
            cb(null, true)
        } else {
            cb(new Error("Unsupported file type! Only JPEG, PNG, WebP and GIF are allowed!"))
        }
    }
}).single("file")

export function UploadProfilePicture(req: Request & Record<string, any>, res: Response) {
    (uploadProfilePictureMiddleware as (req: Request, res: Response, next: (err?: unknown) => void) => void)(
        req,
        res,
        (err?: unknown) => {
            if (err) {
                return res.status(400).json({ error: "Upload failed!", detail: err instanceof Error ? err.message : "Upload failed!" })
            }
            void handleProfilePictureUpload(req, res)
        }
    )
}

async function handleProfilePictureUpload(req: Request & Record<string, any>, res: Response) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: "No file provided!", detail: "Upload a file under the 'file' form field!" })
        }
        let transcoded: Buffer
        try {
            transcoded = await transcodeProfilePicture(req.file.buffer)
        } catch {
            return res.status(400).json({ error: "Invalid image!", detail: "Could not process the uploaded image, make sure it is a valid image file!" })
        }
        const { fileObject, created } = await registerFile(transcoded, "image/webp")
        await prisma.user.update({
            where: { id: req.user.id },
            data: { profilePicture: fileObject.id }
        })
        return res.status(200).json({
            error: "Successfully uploaded profile picture!",
            detail: created ? "Successfully stored new file and set profile picture!" : "File already existed, reused existing file and set profile picture!"
        })
    } catch (e) {
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}