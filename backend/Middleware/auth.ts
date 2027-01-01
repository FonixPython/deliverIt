import { Request, Response, NextFunction } from "express";
import { prisma } from "../db";
import { Prisma } from "@prisma/client";

export type PermissionLevel = "none" | "user" | "admin"
export interface User {
    id: string,
    username: string,
    firstname: string,
    lastname: string,
    email: string,
    permission: PermissionLevel,
    creationDate: Date,
    passwordHash: string,
    profilePicture?: string
}


export function auth(level: PermissionLevel) {
    return async (req: Request & Record<string, any>, res: Response, next: NextFunction) => {
        if (!req.cookies.sessionToken) {
            req.user = null
            if (level == "none") {
                next()
            }
            return res.status(401).json({ error: "Unauthenticated!", detail: "No session token found in request!" })
        }
        try {
            const tokenResult = await prisma.session.findUniqueOrThrow({ where: { id: req.cookies.sessionToken }, include: { user: true } })
            req.user = {
                id: tokenResult.userId,
                username: tokenResult.user.username,
                firstname: tokenResult.user.firstname,
                lastname: tokenResult.user.lastname,
                email: tokenResult.user.email,
                permission: tokenResult.user.accepted ? (tokenResult.user.isAdmin ? "admin" : "user") : "none",
                creationDate: tokenResult.user.creationDate,
                passwordHash: tokenResult.user.passwordHash,
                profilePicture: tokenResult.user.profilePicture || null
            }
            if (!tokenResult.user.accepted) {
                if (level == "none") {
                    next()
                }
                return res.status(403).json({ error: "Not accepted!", detail: "Token found in request, but user had not been accepted by an admin. Check again later!" })
            }
            next()
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
                if (level == "none") {
                    next()
                }
                return res.status(403).json({ error: "Unauthorized!", detail: "Token found in request, but was deemed invalid!" })
            }
            return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
        }
    }
}