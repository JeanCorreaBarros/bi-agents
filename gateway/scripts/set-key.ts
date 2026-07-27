/**
 * Guarda (cifrada) la API key de un proveedor para una app.
 *
 * Uso:
 *   npm run set-key -- <slug> <provider> <key>
 * Ejemplos:
 *   npm run set-key -- planimetria anthropic sk-ant-...
 *   npm run set-key -- ecommerce   openai    sk-...
 *
 * La key se cifra con AES-256-GCM (ENCRYPTION_KEY) antes de guardarse.
 * Nunca se imprime en claro.
 */

import "dotenv/config";
import { prisma } from "../src/lib/db";
import { encrypt } from "../src/lib/crypto";

async function main() {
  const [slug, provider, apiKey] = process.argv.slice(2);

  if (!slug || !provider || !apiKey) {
    console.error("Uso: npm run set-key -- <slug> <provider> <key>");
    process.exit(1);
  }
  if (provider !== "openai" && provider !== "anthropic") {
    console.error(`Proveedor inválido: ${provider} (usa "openai" o "anthropic")`);
    process.exit(1);
  }

  const app = await prisma.app.findUnique({ where: { slug } });
  if (!app) {
    console.error(`No existe la app con slug "${slug}". ¿Corriste 'npm run db:seed'?`);
    process.exit(1);
  }

  await prisma.appApiKey.upsert({
    where: { appId_provider: { appId: app.id, provider } },
    update: { keyCipher: encrypt(apiKey) },
    create: { appId: app.id, provider, keyCipher: encrypt(apiKey) },
  });

  console.log(`✔ Key de "${provider}" guardada (cifrada) para la app "${slug}".`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
