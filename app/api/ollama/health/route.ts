import { checkOllamaHealth } from "@/lib/ollama/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const health = await checkOllamaHealth();
  return Response.json(health, {
    headers: { "Cache-Control": "no-store" },
  });
}
