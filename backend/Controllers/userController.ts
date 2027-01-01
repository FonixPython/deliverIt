import { z } from "zod"
import { Request, Response, CookieOptions } from "express";
import { prisma } from "../db"
import bcrypt from "bcrypt"
import { Prisma } from "@prisma/client";


export const RegisterUserBody = z.object({
    username: z.string().min(6).max(64),
    firstname: z.string().min(2).max(64),
    lastname: z.string().min(2).max(64),
    password: z.string().min(8).max(128),
    isAdmin: z.boolean(),
    email: z.email()
})

const SESSION_COOKIE_OPTIONS: CookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 24 * 90
}

export async function generateSession(userId: string, userAgent: string | null): Promise<string | null> {
    try {
        let agentText: string = ""
        if (userAgent !== null) { agentText = userAgent }
        let result = await prisma.session.create({ data: { userId: userId, userAgent: userAgent } })
        return result.id;
    } catch (err) {
        console.log(err)
        return null;
    }
}

export async function RegisterUser(req: Request & Record<string, any>, res: Response) {
    try {
        const userCount = await prisma.user.count()
        const result = await prisma.user.create({
            data: {
                username: req.body.username,
                firstname: req.body.firstname,
                lastname: req.body.lastname,
                email: req.body.email,
                passwordHash: await bcrypt.hash(req.body.password, Number(process.env.SALT_ROUNDS || 10)),
                accepted: userCount == 0 || req.user?.isAdmin,
                isAdmin: req.user?.permission == "admin" && req.body.isAdmin
            }
        })
        if (!req.user) {
            const token = await generateSession(result.id, req.headers['user-agent'] || null)
            if (!token) {
                return res.status(200).json({ error: "Unable to auto-generate session!", detail: "Successfully registered user, but failed to generate session token!" })
            }
            res.cookie("sessionToken", token, SESSION_COOKIE_OPTIONS);
            return res.status(200).json({ error: "Successfully generated session!", detail: "Successfully registered user and generated session!" });
        }
        return res.status(200).json({ error: "Successfully registered user!", detail: "Successfully registered user!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            return res.status(409).json({ error: "User already exists!", detail: "Username already registered, try another one!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const LoginUserBody = z.object({
    username: z.string().min(6).max(64),
    password: z.string().min(8).max(128),
})

export async function LoginUser(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.user.findUniqueOrThrow({ where: { username: req.body.username } })
        if (await bcrypt.compare(req.body.password, result.passwordHash)) {
            const token = await generateSession(result.id, req.headers['user-agent'] || null)
            if (!token) {
                return res.status(200).json({ error: "Unable to auto-generate session!", detail: "Successfully logged in, but failed to generate session token!" })
            }
            res.cookie("sessionToken", token, SESSION_COOKIE_OPTIONS);
            return res.status(200).json({ error: "Successfully generated session!", detail: "Successfully logged in!" });
        }
        return res.status(403).json({ error: "Unauthorized!", detail: "Incorrect username or password!" })

    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(403).json({ error: "Unauthorized!", detail: "Incorrect username or password!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export async function LogoutUser(req: Request & Record<string, any>, res: Response) {
    try {
        await prisma.session.delete({ where: { id: req.cookies.sessionToken } })
        res.clearCookie("sessionToken", SESSION_COOKIE_OPTIONS);
        return res.status(200).json({ error: "Successfully logged out!", detail: "Successfully removed session and cleared session token!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(403).json({ error: "Unauthorized!", detail: "Session token was already invalid!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const ChangePasswordBody = z.object({
    currentPassword: z.string().min(8).max(128),
    password: z.string().min(8).max(128),
})

export const EditUserBody = z.object({
    oldUsername: z.string().min(6).max(64),
    newUsername: z.string().min(6).max(64).optional(),
    firstname: z.string().min(2).max(64).optional(),
    lastname: z.string().min(2).max(64).optional(),
    email: z.email().optional(),
}).refine((body) => body.newUsername || body.firstname || body.lastname || body.email, { message: "At least one detail must be provided!" })

export async function EditUser(req: Request & Record<string, any>, res: Response) {
    try {
        if (req.user?.permission !== "admin" && req.user?.username !== req.body.oldUsername) {
            return res.status(403).json({ error: "Unauthorized!", detail: "Only admins can edit other users!" })
        }
        const existingUser = await prisma.user.findUniqueOrThrow({ where: { username: req.body.oldUsername } })
        await prisma.user.update({
            where: { id: existingUser.id },
            data: {
                username: req.body.newUsername ?? req.body.oldUsername,
                firstname: req.body.firstname ?? existingUser.firstname,
                lastname: req.body.lastname ?? existingUser.lastname,
                email: req.body.email ?? existingUser.email
            }
        })
        return res.status(200).json({ error: "Successfully edited user!", detail: "Successfully edited user details!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2002") {
            return res.status(409).json({ error: "Username already taken!", detail: "New username is already registered, try another one!" })
        }
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "User does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export const DeleteUserBody = z.object({
    username: z.string().min(6).max(64),
    password: z.string().min(8).max(128),
})

export async function DeleteUser(req: Request & Record<string, any>, res: Response) {
    try {
        if (req.user?.permission == "admin") {
            const result = await prisma.user.findUniqueOrThrow({ where: { username: req.body.username } })
            await prisma.user.delete({ where: { id: result.id } })
        } else {
            if (req.user?.username !== req.body.username) {
                return res.status(403).json({ error: "Unauthorized!", detail: "Only admins can delete other users!" })
            }
            if (!(await bcrypt.compare(req.body.password, req.user.passwordHash))) {
                return res.status(403).json({ error: "Unauthorized!", detail: "Incorrect username or password!" })
            }
            await prisma.user.delete({ where: { id: req.user.id } })
        }
        res.clearCookie("sessionToken", SESSION_COOKIE_OPTIONS);
        return res.status(200).json({ error: "Successfully deleted user!", detail: "Successfully deleted user, along with their sessions and profile picture! Projects and images are preserved!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(404).json({ error: "Not found!", detail: "User does not exist!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export async function ChangePassword(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.user.findUniqueOrThrow({ where: { id: req.user.id } })
        if (!(await bcrypt.compare(req.body.currentPassword, result.passwordHash))) {
            return res.status(403).json({ error: "Unauthorized!", detail: "Current password is incorrect!" })
        }
        await prisma.user.update({
            where: { id: req.user.id },
            data: { passwordHash: await bcrypt.hash(req.body.password, Number(process.env.SALT_ROUNDS || 10)) }
        })
        await prisma.session.deleteMany({
            where: { userId: req.user.id, id: { not: req.cookies.sessionToken } }
        })
        return res.status(200).json({ error: "Successfully changed password!", detail: "Successfully changed password and logged out all other sessions!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code == "P2025") {
            return res.status(403).json({ error: "Unauthorized!", detail: "Session token was invalid!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}

export async function GetCurrentUser(req: Request & Record<string, any>, res: Response) {
    const { passwordHash, ...user } = req.user
    return res.status(200).json({ error: "Successfully fetched user!", detail: "Successfully fetched current user information!", user })
}

export async function GetAllUsers(req: Request & Record<string, any>, res: Response) {
    try {
        const result = await prisma.user.findMany({
            select: {
                id: true,
                username: true,
                firstname: true,
                lastname: true,
                email: true,
                profilePicture: true,
                isAdmin: true,
                accepted: true,
                creationDate: true
            }
        })
        return res.status(200).json({ error: "Successfully fetched users!", detail: "Successfully fetched all users!", users: result })
    } catch (e) {
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}
