import { z } from "zod"
import { Request, Response } from "express";
import { prisma } from "../db"
import { Prisma } from "@prisma/client";
import fs from "fs/promises"
import path from "path"

const FILES_DIR = path.join(__dirname, "..", process.env.FILES_PATH || "files")

export const CreateSubClientBody = z.object({
    projectId: z.string().min(1),
    name: z.string().min(2).max(64),
    email: z.email(),
})

export async function CreateSubClient(req: Request & Record<string, any>, res: Response) {
    try {
        const existingProject = await prisma.project.findUniqueOrThrow({ where: { id: req.body.projectId } })
        if (!existingProject.isMultiClient) {
            return res.status(400).json({ error: "Invalid request!", detail: "Sub clients can only be registered on multi client projects!" })
        }
        if (req.user?.permission !== "admin") {
            const hasWritePerm = existingProject.owner === req.user.id || await prisma.projectPermissions.findFirst({ where: { projectId: existingProject.id, userId: req.user.id, writePerm: true } })
            if (!hasWritePerm) {
                return res.status(403).json({ error: "Unauthorized!", detail: "You do not have write permission for this project!" })
            }
        }
        const result = await prisma.subClient.create({
            data: {
                projectId: existingProject.id,
                name: req.body.name,
                email: req.body.email,
                done: false
            }
        })
        return res.status(200).json({ error: "Successfully registered sub client!", detail: "Sub client registered, the returned code is their unique identifier, display it as a QR code!", code: result.id })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const EditSubClientBody = z.object({
    subClientId: z.string().min(1),
    name: z.string().min(2).max(64).optional(),
    email: z.email().optional(),
    done: z.boolean().optional(),
}).refine((body) => body.name || body.email || body.done !== undefined, { message: "At least one detail must be provided!" })

export async function EditSubClient(req: Request & Record<string, any>, res: Response) {
    try {
        const existingSubClient = await prisma.subClient.findUniqueOrThrow({ where: { id: req.body.subClientId }, include: { Project: true } })
        if (!existingSubClient.Project) {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        if (req.user?.permission !== "admin") {
            const hasWritePerm = existingSubClient.Project.owner === req.user.id || await prisma.projectPermissions.findFirst({ where: { projectId: existingSubClient.Project.id, userId: req.user.id, writePerm: true } })
            if (!hasWritePerm) {
                return res.status(403).json({ error: "Unauthorized!", detail: "You do not have write permission for this project!" })
            }
        }
        await prisma.subClient.update({
            where: { id: existingSubClient.id },
            data: {
                name: req.body.name ?? existingSubClient.name,
                email: req.body.email ?? existingSubClient.email,
                done: req.body.done ?? existingSubClient.done
            }
        })
        return res.status(200).json({ error: "Successfully edited sub client!", detail: "Successfully edited sub client details!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Sub client does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const DeleteSubClientBody = z.object({
    subClientId: z.string().min(1),
})

export async function DeleteSubClient(req: Request & Record<string, any>, res: Response) {
    try {
        const existingSubClient = await prisma.subClient.findUniqueOrThrow({ where: { id: req.body.subClientId }, include: { Project: true } })
        if (!existingSubClient.Project) {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        if (req.user?.permission !== "admin") {
            const hasWritePerm = existingSubClient.Project.owner === req.user.id || await prisma.projectPermissions.findFirst({ where: { projectId: existingSubClient.Project.id, userId: req.user.id, writePerm: true } })
            if (!hasWritePerm) {
                return res.status(403).json({ error: "Unauthorized!", detail: "You do not have write permission for this project!" })
            }
        }
        const images = await prisma.image.findMany({ where: { clientId: existingSubClient.id }, select: { fileId: true, lowresFileId: true } })
        const fileIds = [...new Set(images.flatMap((image) => [image.fileId, image.lowresFileId]))]
        const fileObjects = await prisma.fileObject.findMany({ where: { id: { in: fileIds } }, select: { filename: true } })
        await prisma.fileObject.deleteMany({ where: { id: { in: fileIds } } })
        await Promise.all(fileObjects.map(async (fileObject) => {
            try { await fs.unlink(path.join(FILES_DIR, fileObject.filename)) } catch { }
        }))
        await prisma.image.deleteMany({ where: { clientId: existingSubClient.id } })
        await prisma.subClient.delete({ where: { id: existingSubClient.id } })
        return res.status(200).json({ error: "Successfully deleted sub client!", detail: "Successfully deleted sub client, along with all their images and files!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Sub client does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const GetProjectSubClientsBody = z.object({
    projectId: z.string().min(1),
})

export async function GetAllSubClients(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.subClient.findMany({ include: { Project: { select: { id: true, title: true } } } })
        return res.status(200).json({ error: "Successfully fetched all sub clients!", detail: "Successfully fetched all sub clients!", subClients: result })
    } catch (e) {
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export async function GetProjectSubClients(req: Request & Record<string, any>, res: Response) {
    try {
        const existingProject = await prisma.project.findUniqueOrThrow({ where: { id: req.body.projectId } })
        if (existingProject.visibility == "private" && req.user?.permission !== "admin") {
            const hasWritePerm = existingProject.owner === req.user.id || await prisma.projectPermissions.findFirst({ where: { projectId: existingProject.id, userId: req.user.id, writePerm: true } })
            if (!hasWritePerm) {
                return res.status(403).json({ error: "Unauthorized!", detail: "You do not have permission to view this project!" })
            }
        }
        const result = await prisma.subClient.findMany({ where: { projectId: existingProject.id } })
        return res.status(200).json({ error: "Successfully fetched sub clients!", detail: "Successfully fetched sub clients for the project!", subClients: result })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const GetSubClientBody = z.object({
    subClientId: z.string().min(1),
})

export async function GetSubClient(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.subClient.findUniqueOrThrow({
            where: { id: req.body.subClientId },
            include: {
                Project: true,
                images: { include: { File: true, LowresFile: true, Uploader: { select: { id: true, username: true } } } }
            }
        })
        if (!result.Project) {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        if (result.Project.visibility == "private" && req.user?.permission !== "admin" && req.user?.permission !== "user") {
            const hasWritePerm = result.Project.owner === req.user.id || await prisma.projectPermissions.findFirst({ where: { projectId: result.Project.id, userId: req.user.id, writePerm: true } })
            if (!hasWritePerm) {
                return res.status(403).json({ error: "Unauthorized!", detail: "You do not have permission to view this project!" })
            }
        }
        return res.status(200).json({ error: "Successfully fetched sub client!", detail: "Successfully fetched sub client along with their images!", subClient: result })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Sub client does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}
