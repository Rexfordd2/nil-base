/**
 * workflow — public module entrypoint.
 * Other modules import ONLY from this file.
 */
export { isValidTransition, getAllowedNextStatuses } from "./service";
export { VALID_TRANSITIONS } from "./types";
export type { TransitionInput, TransitionResult } from "./types";