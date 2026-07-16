import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { deleteLesson, getLesson, updateLessonBlocks } from "@/lib/lessons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const session = await requireSession();
  const lesson = getLesson(params.id, session.user.id);
  if (!lesson) {
    return NextResponse.json({ error: "Les niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ lesson });
}

const questionSchema = z.union([
  z.object({
    type: z.literal("open"),
    question: z.string().min(1),
    answer: z.string().min(1),
    timestampSec: z.number().min(0).optional(),
  }),
  z.object({
    type: z.literal("multiple_choice"),
    question: z.string().min(1),
    options: z.array(z.string().min(1)).min(2).max(6),
    correctIndex: z.number().int().min(0),
    timestampSec: z.number().min(0).optional(),
  }),
]);

const blockSchema = z.union([
  z.object({ type: z.literal("tekst"), titel: z.string().max(200).optional(), inhoud: z.string().min(1) }),
  z.object({ type: z.literal("video"), itemId: z.string().min(1), pauzevragen: z.array(questionSchema) }),
  z.object({ type: z.literal("vraag"), vraag: questionSchema }),
  z.object({ type: z.literal("quiz"), vragen: z.array(questionSchema).min(1) }),
]);

const updateSchema = z.object({ blocks: z.array(blockSchema).min(1) });

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const session = await requireSession();
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Ongeldig verzoek" }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ongeldige invoer" }, { status: 400 });
  }

  const result = updateLessonBlocks(params.id, session.user.id, parsed.data.blocks);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 404 });
  }
  return NextResponse.json({ lesson: result.lesson });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } },
): Promise<NextResponse> {
  const session = await requireSession();
  const result = deleteLesson(params.id, session.user.id);
  if (!result.ok) {
    return NextResponse.json({ error: "Les niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
