/** "Sampleton, Kiwi M. Jr." and "Ms. Kiwi Sampleton" both become KS. */
export function initials(name: string): string {
  const [last, rest] = name.split(", ");
  const words = (rest ? `${rest.split(" ")[0]} ${last}` : name).replace(/^(mr|ms|mrs|dr|sir|principal)\.? /i, "").split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  return ((words[0]?.[0] ?? "?") + (words.length > 1 ? words.at(-1)![0] : "")).toUpperCase();
}

export function Avatar({ name }: { name: string }) {
  const tone = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 5;
  return <span className={`avatar tone-${tone}`} aria-hidden="true">{initials(name)}</span>;
}
