/** A problem whose message is safe and useful to show to the student. */
export class UserError extends Error {}
/** A wrong password or code. A separate kind, so that repeated guesses can be counted and stopped. */
export class WrongGuess extends UserError {}
