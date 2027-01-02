import { Request, Response } from "express"
import path from "path"
import { prisma } from "../db"
import { FILES_DIR } from "./uploadController"

export async function ServeFile(req: Request & Record<string, any>, res: Response) {
    try {
        const { fileId } = req.params as { fileId: string }
        const fileObject = await prisma.fileObject.findUnique({
            where: { id: fileId },
            select: { id: true, filename: true, mimeType: true }
        })
        if (!fileObject) {
            return res.status(404).json({ error: "Not found!", detail: "File does not exist!" })
        }
        const [profilePictureUsage, bannerImageUsage] = await Promise.all([
            prisma.user.findFirst({ where: { profilePicture: fileId }, select: { id: true } }),
            prisma.project.findFirst({ where: { bannerImage: fileId }, select: { id: true } })
        ])
        const isPublicReference = profilePictureUsage !== null || bannerImageUsage !== null
        if (!isPublicReference) {
            const image = await prisma.image.findFirst({
                where: { OR: [{ fileId }, { lowresFileId: fileId }] },
                select: { Project: { select: { visibility: true } } }
            })
            if (!image) {
                return res.status(403).json({ error: "Unauthorized!", detail: "This file is not publicly available!" })
            }
            if (image.Project.visibility === "private" && req.user?.permission !== "user" && req.user?.permission !== "admin") {
                return res.status(403).json({ error: "Unauthorized!", detail: "Images of private projects can only be viewed by registered users!" })
            }
        }
        res.type(fileObject.mimeType)
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable")
        res.sendFile(path.join(FILES_DIR, fileObject.filename), (err) => {
            if (err && !res.headersSent) {
                res.status(404).json({ error: "Not found!", detail: "File does not exist on disk!" })
            }
        })
    } catch (e) {
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}