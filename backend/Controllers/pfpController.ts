import { Request, Response } from "express";
import { prisma } from "../db"
import sharp from "sharp"
import { registerFile } from "./uploadController";


export async function transcodeProfilePicture(buffer: Buffer): Promise<Buffer> {
    return sharp(buffer)
        .resize(Number(process.env.PROFILE_PICTURE_SIZE) || 512, Number(process.env.PROFILE_PICTURE_SIZE) || 512, { fit: "cover", position: "center" })
        .webp({ quality: Number(process.env.PROFILE_PICTURE_QUALITY) || 60 })
        .toBuffer()
}

export async function UploadProfilePicture(req: Request & Record<string, any>, res: Response) {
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