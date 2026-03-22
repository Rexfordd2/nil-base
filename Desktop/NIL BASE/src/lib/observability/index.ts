/**
 * Observability adapter — structured logging helpers.
 *
 * Rules:
 * - Use `logger` instead of `console.log` everywhere except one-off scripts.
 * - Log objects, not interpolated strings. This keeps logs machine-parseable.
 * - Never log sensitive values (tokens, passwords, full request bodies with PII).
 *
 * TODO (Phase 5 / step 5.2): wire into Railway's log drain or a structured
 * logging service (e.g. Axiom, Logtail) before pilot launch.
 */
export { logger } from "./logger";
