import { z, ZodType } from "zod"
import { Request, Response, NextFunction } from "express"

export function validateBody(schema: ZodType) {
    return (req: Request, res: Response, next: NextFunction) => {
        const result = schema.safeParse(req.body)
        if (!result.success) {
            return res.status(400).json({ error: "Invalid body!", details: z.treeifyError(result.error) })
        }
        req.body = result.data
        next()
    }
}