import { z } from "zod"
import { Request, Response } from "express";
import { prisma } from "../db"
import { Prisma } from "@prisma/client";
import bcrypt from "bcrypt"
import fs from "fs/promises"
import path from "path"

const FILES_DIR = path.join(__dirname, "..", process.env.FILES_PATH || "files")

export const ProjectVisibility = z.enum(["public", "link-only", "private"])

export const CreateProjectBody = z.object({
    title: z.string().min(2).max(128),
    description: z.string().max(2048).optional(),
    bannerImage: z.string().max(64).optional(),
    isMultiClient: z.boolean().optional(),
    visibility: ProjectVisibility.optional(),
})

export async function CreateProject(req: Request & Record<string, any>, res: Response) {
    try {
        await prisma.project.create({
            data: {
                owner: req.user.id,
                title: req.body.title,
                description: req.body.description ?? "",
                bannerImage: req.body.bannerImage ?? "",
                isMultiClient: req.body.isMultiClient ?? false,
                visibility: req.body.visibility ?? "private",
                projectPermissions: {
                    create: { userId: req.user.id, writePerm: true }
                }
            }
        })
        return res.status(200).json({ error: "Successfully created project!", detail: "Successfully created project!" })
    } catch (e) {
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const EditProjectBody = z.object({
    projectId: z.string().min(1),
    title: z.string().min(2).max(128).optional(),
    description: z.string().max(2048).optional(),
    bannerImage: z.string().max(64).optional(),
    visibility: ProjectVisibility.optional(),
}).refine((body) => body.title || body.description || body.bannerImage || body.visibility, { message: "At least one detail must be provided!" })

export async function EditProject(req: Request & Record<string, any>, res: Response) {
    try {
        const existingProject = await prisma.project.findUniqueOrThrow({ where: { id: req.body.projectId } })
        if (req.user?.permission !== "admin") {
            const hasWritePerm = existingProject.owner === req.user.id || await prisma.projectPermissions.findFirst({ where: { projectId: existingProject.id, userId: req.user.id, writePerm: true } })
            if (!hasWritePerm) {
                return res.status(403).json({ error: "Unauthorized!", detail: "You do not have write permission for this project!" })
            }
            if (req.body.visibility && req.body.visibility !== existingProject.visibility) {
                return res.status(403).json({ error: "Unauthorized!", detail: "Only admins can change project visibility!" })
            }
        }
        await prisma.project.update({
            where: { id: existingProject.id },
            data: {
                title: req.body.title ?? existingProject.title,
                description: req.body.description ?? existingProject.description,
                bannerImage: req.body.bannerImage ?? existingProject.bannerImage,
                visibility: req.body.visibility ?? existingProject.visibility
            }
        })
        return res.status(200).json({ error: "Successfully edited project!", detail: "Successfully edited project details!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const DeleteProjectBody = z.object({
    projectId: z.string().min(1),
    password: z.string().min(8).max(128).optional(),
})

export async function DeleteProject(req: Request & Record<string, any>, res: Response) {
    try {
        const existingProject = await prisma.project.findUniqueOrThrow({ where: { id: req.body.projectId } })
        if (req.user?.permission !== "admin") {
            if (existingProject.owner !== req.user.id) {
                return res.status(403).json({ error: "Unauthorized!", detail: "Only admins and the project owner can delete this project!" })
            }
            if (!req.body.password || !(await bcrypt.compare(req.body.password, req.user.passwordHash))) {
                return res.status(403).json({ error: "Unauthorized!", detail: "Incorrect password!" })
            }
        }
        const images = await prisma.image.findMany({ where: { projectId: existingProject.id }, select: { fileId: true, lowresFileId: true } })
        const fileIds = [...new Set(images.flatMap((image) => [image.fileId, image.lowresFileId]))]
        const fileObjects = await prisma.fileObject.findMany({ where: { id: { in: fileIds } }, select: { filename: true } })
        await prisma.fileObject.deleteMany({ where: { id: { in: fileIds } } })
        await Promise.all(fileObjects.map(async (fileObject) => {
            try { await fs.unlink(path.join(FILES_DIR, fileObject.filename)) } catch { }
        }))
        await prisma.project.delete({ where: { id: existingProject.id } })
        return res.status(200).json({ error: "Successfully deleted project!", detail: "Successfully deleted project, along with all associated images and files!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export async function GetPublicProjects(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.project.findMany({
            where: { visibility: "public" },
            orderBy: { creationDate: "asc" }
        })
        return res.status(200).json({ error: "Successfully fetched public projects!", detail: "Successfully fetched all public projects!", projects: result })
    } catch (e) {
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export async function GetAllProjects(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.project.findMany({
            orderBy: { creationDate: "asc" }
        })
        return res.status(200).json({ error: "Successfully fetched projects!", detail: "Successfully fetched all projects!", projects: result })
    } catch (e) {
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const EditProjectPermissionsBody = z.object({
    projectId: z.string().min(1),
    userId: z.string().min(1),
    writePerm: z.boolean(),
})

export async function EditProjectPermissions(req: Request & Record<string, any>, res: Response) {
    try {
        const existingProject = await prisma.project.findUniqueOrThrow({ where: { id: req.body.projectId } })
        if (req.user?.permission !== "admin" && existingProject.owner !== req.user.id) {
            return res.status(403).json({ error: "Unauthorized!", detail: "Only admins and the project owner can change permissions for this project!" })
        }
        if (req.body.userId === existingProject.owner) {
            return res.status(400).json({ error: "Invalid request!", detail: "The project owner always has write permission, it cannot be changed!" })
        }
        const targetUser = await prisma.user.findUnique({ where: { id: req.body.userId }, select: { id: true } })
        if (!targetUser) {
            return res.status(404).json({ error: "Not found!", detail: "User does not exist!" })
        }
        const existingPermission = await prisma.projectPermissions.findFirst({ where: { projectId: existingProject.id, userId: req.body.userId } })
        if (req.body.writePerm) {
            if (existingPermission) {
                await prisma.projectPermissions.update({ where: { id: existingPermission.id }, data: { writePerm: true } })
            } else {
                await prisma.projectPermissions.create({ data: { projectId: existingProject.id, userId: req.body.userId, writePerm: true } })
            }
        } else if (existingPermission) {
            await prisma.projectPermissions.delete({ where: { id: existingPermission.id } })
        }
        return res.status(200).json({ error: "Successfully changed permissions!", detail: "Successfully updated project permissions!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Project or permission does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const GetProjectBody = z.object({
    projectId: z.string().min(1),
})

export async function GetProject(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.project.findUniqueOrThrow({
            where: { id: req.body.projectId },
            include: {
                images: {
                    include: {
                        File: true,
                        LowresFile: true,
                        Uploader: { select: { id: true, username: true } },
                        Client: { select: { id: true, name: true } }
                    }
                },
                subClients: false,
                projectPermissions: { include: (req.user?.permission === "user" || req.user?.permission === "admin") ? { User: { select: { id: true, username: true } } } : {} }
            }
        })
        if (result.visibility == "private" && req.user?.permission !== "user" && req.user?.permission !== "admin") {
            return res.status(403).json({ error: "Unauthorized!", detail: "Private projects can only be viewed by registered users!" })
        }
        const owner = await prisma.user.findUnique({ where: { id: result.owner }, select: { id: true, username: true } })
        return res.status(200).json({ error: "Successfully fetched project!", detail: "Successfully fetched project with all associated data!", project: result, owner })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "Project does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

