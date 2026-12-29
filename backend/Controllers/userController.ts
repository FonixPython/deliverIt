import { deepPartial, z } from "zod"
import { Request, Response } from "express";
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
            const token = generateSession(result.id, req.headers['user-agent'] || null)
            if (!token) {
                return res.status(200).json({ error: "Unable to auto-generate session!", detail: "Successfully registered user, but failed to generate session token!" })
            }
            res.cookie("sessionToken", token, {
                httpOnly: true,
                secure: false,
                sameSite: "lax",
                maxAge: 1000 * 60 * 60 * 24 * 90
            });
            return res.status(200).json({ error: "Successfully generated session!", detail: "Successfully registared user and genrerated session!" });
        }
        return res.status(200).json({ error: "Successfully registered user!", detail: "Successfully registered user!" })
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
            return res.status(409).json({ error: "User already exists!", detail: "Username alreay registered try another one!" })
        }
        return res.status(500).json({ error: "Server error!", detail: "Unknown server error, try again later!" })
    }
}
