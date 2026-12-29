import type { Role } from "@/lib/accounts";
import { ENTRANCES } from "@/lib/roles";
import { initials } from "./avatar";

// Code 39: nine bars and gaps per character, n for narrow and w for wide.
const CODE39: Record<string, string> = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw", "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw",
  "8": "wnnwnnwnn", "9": "nnwwnnwnn", A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn", F: "nnwnwwnnn", G: "nnnnnwwnw",
  H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn", K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn", P: "nnwnwnnwn",
  Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn", U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn",
  Z: "nwwnwnnnn", "-": "nwnnnnwnw", "*": "nwnnwnwnn",
};

/** The ID number as a real barcode, which a scanner can read. */
function Barcode({ text }: { text: string }) {
  let x = 0;
  let path = "";
  for (const c of `*${text}*`) {
    [...(CODE39[c] ?? "")].forEach((w, i) => {
      const width = w === "w" ? 3 : 1;
      if (i % 2 === 0) path += `M${x} 0h${width}v30h-${width}z`;
      x += width;
    });
    x += 1;
  }
  return <svg className="barcode" viewBox={`0 0 ${Math.max(x, 1)} 30`} preserveAspectRatio="none" aria-hidden="true" shapeRendering="crispEdges"><path d={path} /></svg>;
}

/** `about` is what they study. `photo` shows the signed-in person's own picture in place of their initials. An empty `name` shows a blank card. */
export function IdCard({ name, no, role = "student", about, school, photo }: { name?: string; no: string; role?: Role; about?: string; school?: string | null; photo?: boolean }) {
  const { noun } = ENTRANCES[role];
  const label = `${noun[0].toUpperCase()}${noun.slice(1)} ID`;
  return (
    <section className="idcard" aria-label={label}>
      <header><strong>{school ?? "Student Classroom"}</strong><span>{label}</span></header>
      <div className="idcard-body">
        <span className="idcard-photo" aria-hidden="true">
          {name ? initials(name) : ""}
          {/* Private and never cached, so not for the image optimizer. If it can't load, the initials show. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={`/api/card-photo?as=${role}`} alt="" />}
        </span>
        <div>
          <p className="idcard-name">{name ?? "Your name here"}</p>
          {about && <p className="idcard-about">{about}</p>}
          <p className="idcard-no" data-testid="student-no">{no}</p>
        </div>
      </div>
      {name && <Barcode text={no} />}
    </section>
  );
}
