// Local test database: real Postgres in .local-db/, never the live one.
//   npm run db:local        start it (keep the window open)
//   npm run db:local seed   create the tables, made-up clients and two test accounts
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { hashPassword } from "../src/lib/studio/password.ts";

const PORT = 5433;
const url = `postgres://postgres:local@localhost:${PORT}/acevolumes`;

if (process.argv[2] === "seed") {
  execSync("npx drizzle-kit push --force", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
  const db = new pg.Client(url);
  await db.connect();
  const { rows } = await db.query("select count(*)::int as n from clients");
  if (rows[0].n > 0) {
    console.log("Already has clients, nothing added.");
  } else {
    const day = (n) => new Date(Date.now() + n * 864e5);
    const people = [
      ["Sample: Ada Bright", "Brightside Lending", "website", "Website Design & Development", "new", 6500, "Make first contact", 0],
      ["Sample: Ben Cole", "Cole Realty Group", "scout", "Graphic Design & Branding", "new", 1800, "Send an introduction", 1],
      ["Sample: Cara Dunn", "Dunn Home Loans", "referral", "Business Systems & Infrastructure", "contacted", 24000, "Book a discovery call", -2],
      ["Sample: Dele Eze", "Eze Skincare", "website", "Website Design & Development", "proposal", 4200, "Chase the proposal", 2],
      ["Sample: Ella Frost", "Frost Mortgage", "referral", "Custom Development", "negotiation", 15000, "Agree the deposit", 4],
      ["Sample: Finn Gray", "Gray Coffee Co", "direct", "Digital & Email Marketing", "won", 3000, null, null],
    ];
    for (const [name, company, source, service, stage, value, step, due] of people) {
      const status = stage === "won" ? "active" : stage === "proposal" ? "proposal" : "lead";
      const email = `${name.split(" ")[1].toLowerCase()}@example.com`;
      const c = await db.query(
        "insert into clients (name, company, email, source, service, status) values ($1,$2,$3,$4,$5,$6) returning id",
        [name, company, email, source, service, status],
      );
      await db.query(
        `insert into deals (client_id, title, service, stage, value, source, next_step, next_follow_up_at, closed_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [c.rows[0].id, `${service} for ${company}`, service, stage, value, source, step, due === null ? null : day(due), stage === "won" ? day(-3) : null],
      );
    }
    console.log(`Added ${people.length} sample clients.`);
  }
  process.loadEnvFile(".env.local");
  const password = process.env.LOCAL_TEST_PASSWORD;
  if (!password) throw new Error("Add LOCAL_TEST_PASSWORD (12 characters or more) to .env.local");
  for (const [name, email, role] of [
    ["Test Admin", "admin@example.com", "admin"],
    ["Test Member", "member@example.com", "member"],
  ]) {
    await db.query(
      `insert into team_members (name, email, role, password_hash) values ($1,$2,$3,$4)
       on conflict (email) do update set role = excluded.role, password_hash = excluded.password_hash, active = true`,
      [name, email, role, await hashPassword(password)],
    );
  }
  await db.query("delete from login_attempts");
  console.log("Test accounts ready: admin@example.com and member@example.com, password in .env.local.");
  await db.end();
} else {
  const server = new EmbeddedPostgres({
    databaseDir: ".local-db/data",
    user: "postgres",
    password: "local",
    port: PORT,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  const fresh = !existsSync(".local-db/data/PG_VERSION");
  if (fresh) await server.initialise();
  await server.start();
  if (fresh) await server.createDatabase("acevolumes");
  console.log(`Test database running on port ${PORT}. Ctrl+C stops it.`);
  process.on("SIGINT", async () => {
    await server.stop();
    process.exit(0);
  });
  setInterval(() => {}, 1 << 30);
}
