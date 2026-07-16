import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { generateLesson, listLessons, LESSON_GROUPS, SUPPORTED_LESSON_LEERGEBIEDEN } from "@/lib/lessons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const session = await requireSession();
  const lessons = listLessons(session.user.id);
  return NextResponse.json({ lessons });
}

const createSchema = z.object({
  itemId: z.string().min(1),
  leergebied: z.enum(SUPPORTED_LESSON_LEERGEBIEDEN),
  groep: z.enum(LESSON_GROUPS),
});

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireSession();

  // AI-generatie is duur (meerdere LLM-calls per les) -- strenger limiet dan
  // gewone API-routes, zelfde aanpak als /api/worksheets.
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

  const result = await generateLesson(session.user.id, session.user.plan, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.error.includes("paid-plan") ? 403 : 400 },
    );
  }
  return NextResponse.json({ lesson: result.lesson }, { status: 201 });
}
