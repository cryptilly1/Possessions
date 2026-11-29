#!/usr/bin/env node
/**
 * Proves the Supabase setup works and that Row Level Security isolates users.
 *
 *   npm run verify:supabase
 *
 * It creates two throwaway users with the service-role key, signs each in the normal way (anon key),
 * and checks, as each user: they can create and read their own House and files, and cannot see, change,
 * or delete the other's. Everything it creates is deleted at the end. Secrets are never printed.
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service } = process.env;
if (!url || !anon || !service) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY. Run with: npm run verify:supabase");
  process.exit(2);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, service, opts);
let failures = 0;
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${!ok && detail ? `\n         ${detail}` : ""}`);
};

const stamp = randomUUID().slice(0, 8);
const password = `Tmp-${randomUUID()}`;
const users = {};

async function makeUser(label) {
  const email = `verify-${label}-${stamp}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`could not create user ${label}: ${error.message}`);
  const client = createClient(url, anon, opts);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw new Error(`could not sign in ${label}: ${signInError.message}`);
  users[label] = { id: data.user.id, email, client };
}

const house = (name) => ({ name, currency: "USD", createdAt: new Date().toISOString(), plan: "basic", settings: { ritualDefaults: [1, 3, 7], aiPrivacy: { enabled: true, categories: [] } }, alertStates: {}, crossing: {} });

async function main() {
  console.log("Supabase verification\n");

  // 0. Is the schema there?
  const probe = await admin.from("houses").select("id").limit(1);
  if (probe.error) {
    console.log(`The schema is not applied yet (${probe.error.code ?? probe.error.message}).`);
    console.log("Open Supabase > SQL Editor, paste supabase/migrations/0001_init.sql, run it, then run this again.");
    process.exit(1);
  }
  check("tables exist", true);
  const bucket = await admin.storage.getBucket("evidence");
  check("private 'evidence' bucket exists", !bucket.error && bucket.data?.public === false, bucket.error?.message ?? (bucket.data?.public ? "bucket is PUBLIC" : ""));

  await makeUser("a");
  await makeUser("b");
  const A = users.a, B = users.b;
  check("profiles are created for new users (trigger)", !!(await admin.from("profiles").select("id").eq("id", A.id).maybeSingle()).data);

  // 1. A creates a House and rows.
  const ha = await A.client.from("houses").insert({ owner_id: A.id, data: house("A's House") }).select("id").single();
  check("A can create their House", !ha.error, ha.error?.message);
  const houseA = ha.data?.id;
  const poss = { house_id: houseA, id: "feeder_x", data: { id: "feeder_x", name: "Secret subscription" } };
  const insP = await A.client.from("possessions").insert(poss);
  check("A can add a possession to their House", !insP.error, insP.error?.message);
  check("A can read it back", ((await A.client.from("possessions").select("id").eq("house_id", houseA)).data ?? []).length === 1);

  // 2. B cannot see, touch, or plant anything in A's House.
  check("B cannot see A's House", ((await B.client.from("houses").select("id").eq("id", houseA)).data ?? []).length === 0);
  check("B cannot read A's possessions", ((await B.client.from("possessions").select("id").eq("house_id", houseA)).data ?? []).length === 0);
  const upd = await B.client.from("possessions").update({ data: { hacked: true } }).eq("house_id", houseA).select();
  check("B cannot modify A's possession", (upd.data ?? []).length === 0);
  const del = await B.client.from("possessions").delete().eq("house_id", houseA).select();
  check("B cannot delete A's possession", (del.data ?? []).length === 0);
  const plant = await B.client.from("possessions").insert({ house_id: houseA, id: "planted", data: { name: "planted" } });
  check("B cannot plant rows in A's House", !!plant.error, "insert unexpectedly succeeded");
  const steal = await B.client.from("houses").update({ data: house("stolen") }).eq("id", houseA).select();
  check("B cannot rename A's House", (steal.data ?? []).length === 0);
  const claim = await B.client.from("houses").insert({ owner_id: A.id, data: house("forged owner") });
  check("B cannot create a House owned by A", !!claim.error, "insert unexpectedly succeeded");
  const ownRows = await admin.from("possessions").select("id").eq("house_id", houseA);
  check("A's data is untouched after all of that", (ownRows.data ?? []).length === 1 && ownRows.data[0].id === "feeder_x");

  // 3. Anonymous visitors see nothing.
  const anonClient = createClient(url, anon, opts);
  check("signed-out visitors see no Houses", ((await anonClient.from("houses").select("id")).data ?? []).length === 0);
  check("signed-out visitors see no possessions", ((await anonClient.from("possessions").select("id")).data ?? []).length === 0);

  // 4. Storage: files live under {houseId}/ and only the owner can touch them.
  const file = new Blob(["receipt"], { type: "text/plain" });
  const upA = await A.client.storage.from("evidence").upload(`${houseA}/receipt.txt`, file, { contentType: "text/plain" });
  check("A can upload evidence into their folder", !upA.error, upA.error?.message);
  check("A can read their file", !(await A.client.storage.from("evidence").download(`${houseA}/receipt.txt`)).error);
  check("A gets a working signed link", !!(await A.client.storage.from("evidence").createSignedUrl(`${houseA}/receipt.txt`, 60)).data?.signedUrl);
  check("B cannot download A's file", !!(await B.client.storage.from("evidence").download(`${houseA}/receipt.txt`)).error);
  check("B cannot upload into A's folder", !!(await B.client.storage.from("evidence").upload(`${houseA}/planted.txt`, file)).error);
  check("B cannot delete A's file", ((await B.client.storage.from("evidence").remove([`${houseA}/receipt.txt`])).data ?? []).length === 0);
  const still = await admin.storage.from("evidence").list(houseA);
  check("A's file is still there", (still.data ?? []).some((f) => f.name === "receipt.txt"));
  check("the public URL does not expose files (bucket is private)", !(await fetch(`${url}/storage/v1/object/public/evidence/${houseA}/receipt.txt`)).ok);

  // 5. Deleting an account removes the House and its rows (cascade).
  const files = await admin.storage.from("evidence").list(houseA);
  await admin.storage.from("evidence").remove((files.data ?? []).map((f) => `${houseA}/${f.name}`));
  const gone = await admin.auth.admin.deleteUser(A.id);
  check("deleting a user succeeds", !gone.error, gone.error?.message);
  check("their House and rows cascade away", ((await admin.from("houses").select("id").eq("id", houseA)).data ?? []).length === 0 && ((await admin.from("possessions").select("id").eq("house_id", houseA)).data ?? []).length === 0);
}

try {
  await main();
} catch (e) {
  failures++;
  console.error("\nVerification stopped:", e instanceof Error ? e.message : e);
} finally {
  for (const u of Object.values(users)) await admin.auth.admin.deleteUser(u.id).catch(() => {});
}
console.log(`\n${results.filter((r) => r.ok).length} of ${results.length} checks passed.`);
process.exit(failures ? 1 : 0);
