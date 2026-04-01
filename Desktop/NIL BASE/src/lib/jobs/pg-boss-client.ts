import PgBoss from "pg-boss";

const globalWithBoss = global as typeof globalThis & { pgBoss?: PgBoss };

export async function getBoss(): Promise<PgBoss> {
  if (!globalWithBoss.pgBoss) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required to start pg-boss");
    }
    const boss = new PgBoss(process.env.DATABASE_URL);
    boss.on("error", (error: unknown) => {
      console.error("[pg-boss] error", error);
    });
    await boss.start();
    globalWithBoss.pgBoss = boss;
  }
  return globalWithBoss.pgBoss;
}
