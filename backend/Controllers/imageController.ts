import { Request, Response } from "express"
import sharp from "sharp"
import { z } from "zod"
import fs from "fs/promises"
import path from "path"
import { FileObject } from "@prisma/client"
import { prisma } from "../db"
import { registerFile, FILES_DIR } from "./uploadController"

export const UploadImageBody = z.object({
    projectId: z.string().min(1),
    clientId: z.string().optional().transform((v) => v && v.length > 0 ? v : undefined),
})

export async function transcodeLowresImage(buffer: Buffer): Promise<Buffer> {
    return sharp(buffer)
        .resize(Number(process.env.THUMBNAIL_PICTURE_RESOLUTION) || 512, Number(process.env.THUMBNAIL_PICTURE_RESOLUTION) || 512, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: Number(process.env.PROFILE_PICTURE_QUALITY) || 60 })
        .toBuffer()
}

export async function transcodeImage(buffer: Buffer): Promise<Buffer> {
    return sharp(buffer)
        .jpeg({ quality: Number(process.env.MAIN_IMAGE_QUALITY) || 85 })
        .toBuffer()
}

export async function UploadImage(req: Request & Record<string, any>, res: Response) {
    const createdFiles: FileObject[] = []
    let imageId: string | null = null
    try {
        if (!req.file) {
            return res.status(400).json({ error: "No file provided!", detail: "Upload a file under the 'file' form field!" })
        }
        const { projectId, clientId } = req.body

        const existingProject = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, owner: true } })
        if (!existingProject) {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        if (req.user.permission !== "admin") {
            const hasWritePerm = existingProject.owner === req.user.id || await prisma.projectPermissions.findFirst({ where: { projectId: existingProject.id, userId: req.user.id, writePerm: true } })
            if (!hasWritePerm) {
                return res.status(403).json({ error: "Unauthorized!", detail: "You do not have write permission for this project!" })
            }
        }
        if (clientId) {
            const subClient = await prisma.subClient.findUnique({ where: { id: clientId }, select: { id: true, projectId: true } })
            if (!subClient) {
                return res.status(404).json({ error: "Not found!", detail: "Sub client does not exist!" })
            }
            if (subClient.projectId !== existingProject.id) {
                return res.status(400).json({ error: "Invalid request!", detail: "The given sub client does not belong to the given project!" })
            }
        }

        let transcodedLowres: Buffer
        try {
            transcodedLowres = await transcodeLowresImage(req.file.buffer)
        } catch {
            return res.status(400).json({ error: "Invalid image!", detail: "Could not process the uploaded image, make sure it is a valid image file!" })
        }
        let transcoded: Buffer
        try {
            transcoded = await transcodeImage(req.file.buffer)
        } catch {
            return res.status(400).json({ error: "Invalid image!", detail: "Could not process the uploaded image, make sure it is a valid image file!" })
        }

        const { fileObject: lowresObject, created: lowresCreated } = await registerFile(transcodedLowres, "image/webp")
        if (lowresCreated) createdFiles.push(lowresObject)
        const { fileObject: imageObject, created: imageCreated } = await registerFile(transcoded, "image/jpeg")
        if (imageCreated) createdFiles.push(imageObject)

        const image = await prisma.image.create({
            data: {
                projectId: existingProject.id,
                clientId: clientId ?? null,
                uploaderId: req.user.id,
                fileId: imageObject.id,
                lowresFileId: lowresObject.id,
            }
        })
        imageId = image.id

        return res.status(200).json({
            error: "Successfully uploaded image!",
            detail: imageCreated || lowresCreated ? "Successfully stored new files and added the image to the project!" : "Files already existed, reused existing files and added the image to the project!",
            image
        })
    } catch (e) {
        try {
            if (imageId) {
                await prisma.image.delete({ where: { id: imageId } })
            }
            if (createdFiles.length > 0) {
                await prisma.fileObject.deleteMany({ where: { id: { in: createdFiles.map((f) => f.id) } } })
                await Promise.all(createdFiles.map(async (fileObject) => {
                    try { await fs.unlink(path.join(FILES_DIR, fileObject.filename)) } catch { }
                }))
            }
        } catch { }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}
