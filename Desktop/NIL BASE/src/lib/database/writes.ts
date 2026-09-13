import type { Prisma } from "@prisma/client";
import { db } from "./client";

export type WriteClient = Prisma.TransactionClient;

/** Use a transaction client when provided; otherwise the process Prisma singleton. */
export function writeClient(tx?: Prisma.TransactionClient): WriteClient {
  return (tx ?? db) as WriteClient;
}
