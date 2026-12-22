import { NextRequest, NextResponse } from "next/server";
import { db, ensureSchema } from "@/db";
import { notes, categories, noteUpdates } from "@/db/schema";
import { eq, asc } from "drizzle-orm";

export const runtime = "edge";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    await ensureSchema();
    const { id } = await params;

    const noteRows = await db
      .select({
        id: notes.id,
        categoryId: notes.categoryId,
        noteType: notes.noteType,
        title: notes.title,
        rawTranscript: notes.rawTranscript,
        formattedContent: notes.formattedContent,
        status: notes.status,
        priority: notes.priority,
        progress: notes.progress,
        dueDate: notes.dueDate,
        reminderSent: notes.reminderSent,
        createdAt: notes.createdAt,
        updatedAt: notes.updatedAt,
        categoryName: categories.name,
        categoryColor: categories.colorHex,
        categoryIcon: categories.icon,
      })
      .from(notes)
      .leftJoin(categories, eq(notes.categoryId, categories.id))
      .where(eq(notes.id, id))
      .limit(1);

    if (noteRows.length === 0) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    const note = noteRows[0];

    // Fetch chronological updates thread
    const updates = await db
      .select()
      .from(noteUpdates)
      .where(eq(noteUpdates.noteId, id))
      .orderBy(asc(noteUpdates.createdAt));

    return NextResponse.json({
      note: {
        ...note,
        updates,
      },
    });
  } catch (error: unknown) {
    console.error("GET /api/notes/[id] error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    await ensureSchema();
    const { id } = await params;
    const body = await req.json();

    const allowedFields = [
      "title",
      "categoryId",
      "noteType",
      "formattedContent",
      "rawTranscript",
      "status",
      "priority",
      "progress",
      "dueDate",
      "reminderSent",
    ];

    const updateData: Record<string, unknown> = {
      updatedAt: Date.now(),
    };

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        if (field === "noteType") {
          updateData.noteType = body.noteType === "note" ? "note" : "task";
        } else if (field === "dueDate") {
          const parsedDue = body.dueDate ? Number(body.dueDate) : null;
          updateData.dueDate = parsedDue && !Number.isNaN(parsedDue) ? parsedDue : null;
          if (body.reminderSent === undefined) {
            updateData.reminderSent = 0;
          }
        } else if (field === "categoryId") {
          updateData.categoryId =
            typeof body.categoryId === "string" && body.categoryId.trim().length > 0
              ? body.categoryId.trim()
              : null;
        } else if (field === "title") {
          const cleanTitle = typeof body.title === "string" ? body.title.trim() : "";
          if (cleanTitle.length > 0) {
            updateData.title = cleanTitle;
          }
        } else if (field === "formattedContent") {
          const cleanContent =
            typeof body.formattedContent === "string" ? body.formattedContent.trim() : "";
          if (cleanContent.length > 0) {
            updateData.formattedContent = cleanContent;
          }
        } else if (field === "priority") {
          updateData.priority = body.priority === "high" ? "high" : "normal";
        } else if (field === "progress") {
          updateData.progress = Math.min(100, Math.max(0, Number(body.progress) || 0));
        } else if (field === "reminderSent") {
          updateData.reminderSent = Number(body.reminderSent) ? 1 : 0;
        } else {
          updateData[field] = body[field];
        }
      }
    }

    // When converted to a plain note ("Catatan"), clear task-only deadline & progress
    if (updateData.noteType === "note") {
      updateData.dueDate = null;
      updateData.priority = "normal";
      updateData.status = "open";
      updateData.progress = 0;
      updateData.reminderSent = 0;
    }

    await db.update(notes).set(updateData).where(eq(notes.id, id));

    return NextResponse.json({ success: true, updated: updateData });
  } catch (error: unknown) {
    console.error("PATCH /api/notes/[id] error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    await ensureSchema();
    const { id } = await params;

    await db.delete(notes).where(eq(notes.id, id));

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("DELETE /api/notes/[id] error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
