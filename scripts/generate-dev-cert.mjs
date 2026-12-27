#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const directory = resolve(root, process.argv[2] ?? ".certs");
const certPath = join(directory, "localhost.crt");
const keyPath = join(directory, "localhost.key");

const openssl = spawnSync("openssl", ["version"], { stdio: "ignore" });

if (openssl.error) {
  console.error("openssl is required to generate the local certificate.");
  process.exit(1);
}

if (existsSync(certPath) || existsSync(keyPath)) {
  console.error(`Refusing to overwrite an existing certificate or key in ${directory}.`);
  process.exit(1);
}

const config = `[req]
prompt = no
default_md = sha256
distinguished_name = dn
x509_extensions = v3_req

[dn]
CN = localhost

[v3_req]
subjectAltName = @alt_names
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
`;

const scratch = mkdtempSync(join(tmpdir(), "rogueish-cert-"));
const configPath = join(scratch, "openssl.cnf");
writeFileSync(configPath, config);

try {
  mkdirSync(directory, { recursive: true });
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-days",
      "365",
      "-config",
      configPath,
      "-extensions",
      "v3_req",
    ],
    { stdio: "inherit" },
  );
  chmodSync(keyPath, 0o600);
  console.log(`Certificate: ${certPath}`);
  console.log(`Private key: ${keyPath} (ignored by git)`);
  console.log(
    `ROGUEISH_TLS_CERT=${certPath} ROGUEISH_TLS_KEY=${keyPath} HOST=127.0.0.1 PORT=3443 pnpm server:start`,
  );
} catch (error) {
  console.error(`Could not generate the local certificate: ${error.message}`);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
