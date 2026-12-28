import { migrate, openPostgres } from "../lib/db";
import { seed } from "../lib/seed";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL. Local development doesn't need this command: the app sets up its own database.");
  process.exit(1);
}
const db = openPostgres(url);
try {
  const applied = await migrate(db);
  console.log(applied.length ? `Applied: ${applied.join(", ")}` : "No new migrations.");
  await seed(db);
  console.log("Made-up classes are in place.");
} finally {
  await db.close();
}
