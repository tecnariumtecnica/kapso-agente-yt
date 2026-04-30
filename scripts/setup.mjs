#!/usr/bin/env node
// Interactive setup wizard for kapso-agente-yt.
//
// What this does:
//   1. Asks for Worker name and D1 database name (with sensible defaults).
//   2. Creates the D1 database via `wrangler d1 create` and captures the id.
//   3. Patches wrangler.toml with the captured name + id.
//   4. Applies the local migration so `wrangler dev` works out of the box.
//   5. Optionally applies the remote migration.
//   6. Prints the EXACT commands the user must run to upload secrets and deploy.
//
// What this DOES NOT do (on purpose):
//   - It NEVER asks for, reads, or uploads your secret values. Secrets are
//     uploaded by you, interactively, via `wrangler secret put`. This script
//     only tells you which commands to run. Reason: keeping secrets out of
//     scripts and shell history is a hard rule, not a suggestion.

import { readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const WRANGLER_TOML = "wrangler.toml";
const DEFAULT_WORKER_NAME = "kapso-agente-yt";
const DEFAULT_DB_NAME = "kapso-agent-memory";

const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
};

const print = (msg) => stdout.write(msg + "\n");
const ok = (msg) => print(`${c.green}✓${c.reset} ${msg}`);
const warn = (msg) => print(`${c.yellow}⚠${c.reset} ${msg}`);
const err = (msg) => print(`${c.red}✗${c.reset} ${msg}`);
const step = (n, msg) => print(`\n${c.bold}${c.cyan}[${n}]${c.reset} ${c.bold}${msg}${c.reset}`);

const rl = createInterface({ input: stdin, output: stdout });
const ask = (question, fallback) =>
  rl
    .question(`${question}${fallback ? c.dim + ` (default: ${fallback})` + c.reset : ""}: `)
    .then((answer) => answer.trim() || fallback || "");

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: opts.capture ? "pipe" : "inherit" });
    let stdoutBuf = "";
    let stderrBuf = "";
    if (opts.capture) {
      child.stdout?.on("data", (d) => (stdoutBuf += d.toString()));
      child.stderr?.on("data", (d) => (stderrBuf += d.toString()));
    }
    child.on("close", (code) => {
      if (code === 0) resolve({ stdout: stdoutBuf, stderr: stderrBuf });
      else reject(new Error(`${cmd} ${args.join(" ")} exited with code ${code}\n${stderrBuf}`));
    });
    child.on("error", reject);
  });
}

async function patchWranglerToml({ workerName, dbName, dbId }) {
  let toml = await readFile(WRANGLER_TOML, "utf8");
  toml = toml.replace(/^name\s*=\s*"[^"]*"/m, `name = "${workerName}"`);
  toml = toml.replace(/^database_name\s*=\s*"[^"]*"/m, `database_name = "${dbName}"`);
  toml = toml.replace(/^database_id\s*=\s*"[^"]*"/m, `database_id = "${dbId}"`);
  await writeFile(WRANGLER_TOML, toml);
}

function extractDatabaseId(stdoutText) {
  // Wrangler prints a TOML block including `database_id = "<uuid>"`.
  const match = stdoutText.match(/database_id\s*=\s*"([0-9a-f-]{36})"/i);
  return match ? match[1] : null;
}

async function main() {
  print(`\n${c.bold}${c.cyan}🚀 kapso-agente-yt — setup wizard${c.reset}`);
  print(c.dim + "Ningún secret se pide ni se sube por este script. Tú los subes a mano al final." + c.reset);

  // 1. Names
  step(1, "Nombres de Worker y base de datos");
  const workerName = await ask("Nombre del Worker", DEFAULT_WORKER_NAME);
  const dbName = await ask("Nombre de la D1 database", DEFAULT_DB_NAME);

  // 2. Wrangler login check (best-effort: just remind them)
  step(2, "Verificando autenticación de Cloudflare");
  print(c.dim + "Si nunca te logueaste, te va a abrir el browser. Si ya, sigue de largo." + c.reset);
  try {
    await run("npx", ["wrangler", "whoami"]);
    ok("wrangler autenticado");
  } catch {
    warn("wrangler no está autenticado. Corre `npx wrangler login` y vuelve a ejecutar `npm run setup`.");
    rl.close();
    process.exit(1);
  }

  // 3. Create D1
  step(3, `Creando D1 database "${dbName}"`);
  let dbId;
  try {
    const { stdout: createOut } = await run("npx", ["wrangler", "d1", "create", dbName], { capture: true });
    dbId = extractDatabaseId(createOut);
    if (!dbId) throw new Error("No se pudo extraer database_id del output de wrangler");
    ok(`Database creada con id ${dbId}`);
  } catch (e) {
    if (String(e).includes("already exists")) {
      warn(`La database "${dbName}" ya existe en tu cuenta.`);
      const reuseId = await ask("Pega el database_id existente (o deja vacío para abortar)", "");
      if (!/^[0-9a-f-]{36}$/i.test(reuseId)) {
        err("database_id inválido. Aborto.");
        rl.close();
        process.exit(1);
      }
      dbId = reuseId;
    } else {
      err(String(e));
      rl.close();
      process.exit(1);
    }
  }

  // 4. Patch wrangler.toml
  step(4, "Actualizando wrangler.toml");
  await patchWranglerToml({ workerName, dbName, dbId });
  ok(`name="${workerName}", database_name="${dbName}", database_id="${dbId}"`);

  // 5. Local migration
  step(5, "Aplicando migración a la D1 local (para `wrangler dev`)");
  try {
    await run("npx", ["wrangler", "d1", "migrations", "apply", dbName, "--local"]);
    ok("Migración local aplicada");
  } catch (e) {
    warn(`No se pudo aplicar la migración local: ${e.message}`);
  }

  // 6. Optional remote migration
  step(6, "Migración remota (producción)");
  const applyRemote = await ask("¿Aplicar la migración a la D1 remota ahora? (y/N)", "N");
  if (/^y(es)?$/i.test(applyRemote)) {
    try {
      await run("npx", ["wrangler", "d1", "migrations", "apply", dbName, "--remote"]);
      ok("Migración remota aplicada");
    } catch (e) {
      warn(`No se pudo aplicar la migración remota: ${e.message}`);
    }
  } else {
    print(c.dim + "Saltado. Cuando quieras: npx wrangler d1 migrations apply " + dbName + " --remote" + c.reset);
  }

  // 7. Print next steps — secrets + deploy
  step(7, "Próximos pasos (los corres TÚ a mano)");
  print(`
${c.bold}Subir los 3 secrets${c.reset} ${c.dim}(uno por uno; el valor no se ve mientras lo pegas, es seguro)${c.reset}:

  ${c.cyan}npx wrangler secret put OPENROUTER_API_KEY${c.reset}
  ${c.cyan}npx wrangler secret put KAPSO_API_KEY${c.reset}
  ${c.cyan}npx wrangler secret put KAPSO_PHONE_NUMBER_ID${c.reset}

${c.yellow}⚠ La primera vez te va a preguntar si crear el Worker. Respondes ${c.bold}y${c.reset}${c.yellow}.${c.reset}
${c.dim}💡 Tip: prefiere subirlos directo con \`wrangler secret put\` y evita pegarlos en chats con AI o commits — quedan en logs e historiales.${c.reset}

${c.bold}Probar local${c.reset}:

  ${c.cyan}npm run dev${c.reset}    ${c.dim}# Worker en http://localhost:8787${c.reset}

${c.bold}Deploy a producción${c.reset}:

  ${c.cyan}npm run deploy${c.reset}

${c.bold}Conectar el webhook en Kapso${c.reset}:

  Dashboard de Kapso → Webhooks → URL = https://${workerName}.<tu-subdominio>.workers.dev/webhook
                                  Event = whatsapp.message.received
`);

  ok("Setup terminado. ¡A construir!");
  rl.close();
}

main().catch((e) => {
  err(String(e));
  rl.close();
  process.exit(1);
});
