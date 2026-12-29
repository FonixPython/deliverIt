import { z } from "zod"
import { Request, Response } from "express";


const RegisterUserBody = z.object({
    username: z.string().min(6).max(64),
    firstname: z.string().min(2).max(64),
    lastname: z.string().min(2).max(64),
    
}) 

export function RegisterUser(req: Request, res: Response) {
    try {

    } catch (e) {
        console.log(e)
    }
}