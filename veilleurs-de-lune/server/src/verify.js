// Vérification des combats d'arène : le serveur rejoue le setup avec le simulateur du jeu
// (Godot headless + tools/verify_battle.gd) et compare vainqueur et empreinte du journal.
import { execFile } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROJECT_ROOT } from "./config.js";

// Retourne une fonction async (setup) => {ok, won, digest} | null (vérificateur indisponible).
export function makeGodotVerifier(godotBin, timeoutMs = 60000) {
  if (!godotBin) return null;
  return (setup) =>
    new Promise((resolve) => {
      const dir = mkdtempSync(join(tmpdir(), "vdl-verify-"));
      const inPath = join(dir, "setup.json");
      const outPath = join(dir, "out.json");
      writeFileSync(inPath, JSON.stringify(setup));
      execFile(godotBin, ["--headless", "--path", PROJECT_ROOT, "-s", "tools/verify_battle.gd", "--", `--in=${inPath}`, `--out=${outPath}`],
        { timeout: timeoutMs }, () => {
          let out = { ok: false, error: "verifier_failed" };
          try {
            out = JSON.parse(readFileSync(outPath, "utf8"));
          } catch {
            // sortie absente : échec du vérificateur
          }
          rmSync(dir, { recursive: true, force: true });
          resolve(out);
        });
    });
}
