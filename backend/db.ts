import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@prisma/client";

const connectionString = `${process.env.DATABASE_URL}`;

const adapter = new PrismaBetterSqlite3({ url: connectionString });
const prisma = new PrismaClient({ adapter });

export { prisma };

const INSTANCE_PARAMETER_DEFAULTS: Record<string, string> = {
    InstanceVersion: "1.0.0",
    InstanceName: "deliverIt",
    InstanceBannerId: "",
    InstanceLogoId: "",
    InstanceDescription: "deliverIt instance description",
    DefaultEmailsToNotify: "[]",
}

export async function initInstanceParameters() {
    for (const [id, value] of Object.entries(INSTANCE_PARAMETER_DEFAULTS)) {
        await prisma.instanceParameter.upsert({
            where: { id },
            update: {},
            create: { id, value }
        })
    }
}