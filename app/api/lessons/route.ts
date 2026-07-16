import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { generateLesson, listLessons, LESSON_GROUPS, SUPPORTED_LESSON_LEERGEBIEDEN } from "@/lib/lessons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Geen auth: dit is een lokaal, single-user gereedschap (zie BOUWPLAN).

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ lessons: listLessons() });
}

const createSchema = z.object({
  itemId: z.string().min(1),
  leergebied: z.enum(SUPPORTED_LESSON_LEERGEBIEDEN),
  groep: z.enum(LESSON_GROUPS),
  thema: z.string().max(100).optional(),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  // AI-generatie is duur (meerdere LLM-calls per les) — zelfde rem als Klasflix.
  const limited = rateLimit(`lesson-generate:${clientIp(req.headers)}`, 5, 60_000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Te veel verzoeken. Probeer het zo opnieuw." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Ongeldig verzoek" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige invoer" }, { status: 400 });
  }

  const result = await generateLesson(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ lesson: result.lesson }, { status: 201 });
}
