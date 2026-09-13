/**
 * Typed application error classes.
 *
 * Rules:
 * - All domain service functions should throw one of these typed errors,
 *   never raw `new Error()`.
 * - Route handlers and server actions catch these and map them to HTTP
 *   responses or user-facing error messages.
 * - No domain-specific logic belongs here. This is infrastructure only.
 */

/** Base class for all NIL Base application errors. */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/** Thrown when a user is not authenticated. Maps to HTTP 401. */
export class UnauthenticatedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, "UNAUTHENTICATED");
    this.name = "UnauthenticatedError";
  }
}

/** Thrown when a user lacks permission. Maps to HTTP 403. */
export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, "FORBIDDEN");
    this.name = "ForbiddenError";
  }
}

/** Thrown when a requested entity does not exist. Maps to HTTP 404. */
export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    const detail = id ? ` (id: ${id})` : "";
    super(`${resource} not found${detail}`, "NOT_FOUND");
    this.name = "NotFoundError";
  }
}

/** Thrown when input validation fails. Maps to HTTP 422. */
export class ValidationError extends AppError {
  constructor(
    message: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message, "VALIDATION_ERROR");
    this.name = "ValidationError";
  }
}

/** Thrown when a workflow state transition is not allowed. Maps to HTTP 422. */
export class InvalidTransitionError extends AppError {
  constructor(from: string, to: string, reason?: string) {
    const detail = reason ? `: ${reason}` : "";
    super(`Cannot transition from ${from} to ${to}${detail}`, "INVALID_TRANSITION");
    this.name = "InvalidTransitionError";
  }
}

/** Thrown when a background job or external service fails. Maps to HTTP 503 or logged silently. */
export class ServiceError extends AppError {
  constructor(service: string, message: string) {
    super(`${service}: ${message}`, "SERVICE_ERROR");
    this.name = "ServiceError";
  }
}

/** Thrown when a required related record is not available yet. Maps to HTTP 503 / webhook retry. */
export class TransientDependencyError extends AppError {
  constructor(message = "A required record is not available yet") {
    super(message, "TRANSIENT_DEPENDENCY");
    this.name = "TransientDependencyError";
  }
}

/** Type guard: check if an unknown value is an AppError. */
export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
