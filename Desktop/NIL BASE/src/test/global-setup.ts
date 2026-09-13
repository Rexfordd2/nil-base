/**
 * Vitest global setup — runs once in the main Vitest process before any tests.
 *
 * On Windows with Node ≥ 22, tinypool's fork cleanup emits a kill EPERM error
 * after all tests have completed.  This handler suppresses it so the process
 * exits with the correct code rather than crashing.  All other uncaught
 * exceptions are re-thrown so real failures are never hidden.
 */
export function setup(): void {
  process.on("uncaughtException", (err) => {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr.syscall === "kill") return;
    throw err;
  });
}

export function teardown(): void {
  // nothing to clean up
}
