import Link from "next/link";
import { decideAction, superviseAction } from "@/app/actions";
import type { Me } from "@/lib/accounts";
import { REASONS, type Applicant } from "@/lib/approvals";
import { ENTRANCES } from "@/lib/roles";
import { ButtonForm, ReasonForm } from "./forms";

const time = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });

/** New staff whose ID someone has to compare with their face. */
export function Approvals({ me, people }: { me: Me; people: Applicant[] }) {
  return (
    <>
      <h2>Approvals</h2>
      {people.length === 0 ? <p className="empty">Nobody is waiting.</p> : (
        <p>Approve only if you know the person, the faces match, and the name on the ID is the account&apos;s name. When you decide, the pictures are deleted, except that an approved selfie goes on the person&apos;s own ID card.</p>
      )}
      <ul className="approvals" aria-label="Waiting for approval">
        {people.map((p) => (
          <li key={p.id} aria-label={p.name}>
            <h3>{p.name}</h3>
            <p className="note">{ENTRANCES[p.role].noun} at {p.school} · {p.student_no} · Sent {time.format(p.sent)}</p>
            <div className="pictures">
              {([["id_card", "ID"], ["selfie", "Selfie"]] as const).map(([which, label]) => (
                <figure key={which}>
                  {/* Private and never cached, so not for the image optimizer. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/id-check/${p.id}/${which}?as=${me.role}`} alt={`${label} of ${p.name}`} />
                  <figcaption>{label}</figcaption>
                </figure>
              ))}
            </div>
            <div className="row">
              <ButtonForm action={decideAction} className="button" hidden={{ id: p.id }} confirm={`Let ${p.name} in as a ${ENTRANCES[p.role].noun} at ${p.school}?`}>Approve</ButtonForm>
              <ButtonForm action={superviseAction} className="button quiet danger" hidden={{ change: "delete-account", id: p.id }}
                confirm={`Delete ${p.name} (${p.student_no}) and their pictures? Do this if they're a fake. This can't be undone.`}>Delete account</ButtonForm>
              <ReasonForm action={decideAction} hidden={{ id: p.id }} reasons={REASONS} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Says at the top of the page that someone is waiting. */
export function WaitingNotice({ n, href }: { n: number; href: string }) {
  if (!n) return null;
  return <p className="notice"><Link href={href}>{n === 1 ? "1 person is" : `${n} people are`} waiting for approval</Link></p>;
}
