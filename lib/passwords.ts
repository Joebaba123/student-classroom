import { UserError } from "./errors";

// Passwords that guessing programs try first, without their numbers and symbols.
const COMMON = new Set(
  ("password passw pass passwd passcode qwerty qwertyuiop qwertyui asdf asdfgh asdfghjkl zxcvbnm qazwsx abc abcd abcde abcdef abcdefg abcdefgh " +
    "iloveyou loveyou ilove mahal mahalkita mahalko letmein welcome hello secret changeme default test testing student teacher principal admin " +
    "administrator superadmin school classroom studentclassroom myschool philippines pilipinas pinoy pinay manila sunshine princess football " +
    "basketball baseball monkey dragon superman batman pokemon naruto jesus jesuschrist godisgood master shadow computer internet samsung google facebook").split(" "),
);

/** Refuses passwords that are short, common or just the person's own name. */
export function checkPassword(password: string, name: string): void {
  if (password.length < 8 || password.length > 128) throw new UserError("Use a password of 8 to 128 characters.");
  const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}]/gu, "");
  const word = letters(password);
  const names = name.split(/[\s,.]+/).map(letters).filter(Boolean);
  const own = names.includes(word) || word === names.join("") || word === names.toReversed().join("");
  // Only numbers is often a birthday or a phone number.
  if (!word || COMMON.has(word) || own || new Set(password.toLowerCase()).size < 5)
    throw new UserError("That password is too easy to guess. Try three words that don't belong together, such as a food, a place and an animal.");
}
