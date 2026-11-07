/**
 * Demo mode gate.
 *
 * DEMO_MODE=true is the only enabled value. Any other value stays off.
 * Demo mode is for the public simulation. It must not load production credentials.
 */
export function isDemoModeEnabled(): boolean {
  return process.env["DEMO_MODE"]?.trim() === "true";
}
