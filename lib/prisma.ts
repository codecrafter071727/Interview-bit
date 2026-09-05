import { PrismaClient } from "@prisma/client"

// Bump when schema fields change so Next.js hot-reload drops a stale singleton.
const SCHEMA_VERSION = 2

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  prismaSchemaVersion?: number
}

if (globalForPrisma.prismaSchemaVersion !== SCHEMA_VERSION) {
  void globalForPrisma.prisma?.$disconnect().catch(() => undefined)
  globalForPrisma.prisma = undefined
  globalForPrisma.prismaSchemaVersion = SCHEMA_VERSION
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  })

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma
