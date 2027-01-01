import { z } from "zod"
import { Request, Response } from "express";
import { prisma } from "../db"
import { Prisma } from "@prisma/client";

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