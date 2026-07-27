/**
 * Seed idempotente: crea las apps de ejemplo con su appToken.
 * NO siembra keys de proveedor (esas se ponen con `npm run set-key`).
 *
 * Correr con: npm run db:seed
 */

import "dotenv/config";
import crypto from "crypto";
import { prisma } from "../src/lib/db";

function newToken(): string {
  return "app_" + crypto.randomBytes(20).toString("hex");
}

const seedApps = [
  {
    slug: "planimetria",
    name: "Asistente de Planimetría",
    provider: "anthropic",
    model: "claude-sonnet-5",
    temperature: 0.5,
    systemPrompt:
      "Eres un asistente experto en planimetría y planos técnicos. " +
      "Respondes de forma breve, técnica y clara. Cuando falte información " +
      "del plano concreto, dilo en vez de inventar.",
  },
  {
    slug: "ecommerce",
    name: "Asistente de E-commerce",
    provider: "openai",
    model: "gpt-4o",
    temperature: 0.7,
    systemPrompt:
      "Eres un asistente de una tienda en línea. Ayudas con productos, " +
      "pedidos y dudas de compra con un tono cercano y resolutivo.",
  },
];

async function main() {
  for (const a of seedApps) {
    // El appToken solo se genera al crear; en update se preserva.
    const app = await prisma.app.upsert({
      where: { slug: a.slug },
      update: {
        name: a.name,
        provider: a.provider,
        model: a.model,
        temperature: a.temperature,
        systemPrompt: a.systemPrompt,
      },
      create: { ...a, appToken: newToken() },
    });
    console.log(`✔ ${app.slug.padEnd(12)} ${app.provider}/${app.model}  token=${app.appToken}`);
  }
  console.log("\nSeed completo. Para poner una key:");
  console.log("  npm run set-key -- planimetria anthropic sk-ant-...");
  console.log("  npm run set-key -- ecommerce   openai    sk-...");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
