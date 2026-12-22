import { NextRequest, NextResponse } from "next/server";
import { db, ensureSchema, getClient } from "@/db";
import { notes, pushSubscriptions } from "@/db/schema";
import { eq, ne, lte, gt, and, isNotNull } from "drizzle-orm";
import { PushDeliveryError, sendEdgeWebPush } from "@/lib/edgeWebPush";
import { getServerEnv } from "@/lib/serverEnv";

export const runtime = "edge";

async function dispatchDueReminders() {
  await ensureSchema();

  const vapidPublicKey =
    getServerEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || getServerEnv("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = getServerEnv("VAPID_PRIVATE_KEY");
  const vapidSubject =
    getServerEnv("VAPID_SUBJECT") || "mailto:gmnx.studio@gmail.com";

  if (!vapidPublicKey || !vapidPrivateKey) {
    return {
      success: false,
      message: "VAPID keys not configured",
      remindersTriggered: 0,
      notificationsSent: 0,
    };
  }

  const subs = await db.select().from(pushSubscriptions);
  if (subs.length === 0) {
    return {
      success: true,
      message: "No active push subscriptions yet",
      remindersTriggered: 0,
      notificationsSent: 0,
    };
  }

  const now = Date.now();
  const threshold = now + 30 * 60 * 1000; // 30 minutes ahead

  const pendingNotes = await db
    .select()
    .from(notes)
    .where(
      and(
        ne(notes.noteType, "note"),
        ne(notes.status, "done"),
        eq(notes.reminderSent, 0),
        isNotNull(notes.dueDate),
        gt(notes.dueDate, 0),
        lte(notes.dueDate, threshold)
      )
    );

  if (pendingNotes.length === 0) {
    return {
      success: true,
      message: "No pending reminders found in window",
      remindersTriggered: 0,
      notificationsSent: 0,
    };
  }

  const client = getClient();
  let triggeredNotes = 0;
  let sentCount = 0;

  for (const note of pendingNotes) {
    // Atomically claim note so concurrent tabs/cron never send duplicate pushes
    const claim = await client.execute({
      sql: "UPDATE notes SET reminder_sent = 1 WHERE id = ? AND reminder_sent = 0;",
      args: [note.id],
    });
    if ((claim.rowsAffected ?? 0) === 0) {
      continue;
    }

    const dueTimeWib = note.dueDate
      ? new Date(note.dueDate).toLocaleTimeString("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";

    const payload = JSON.stringify({
      title: "eling'no — Pengingat Tugas",
      body: dueTimeWib
        ? `Jatuh tempo pukul ${dueTimeWib} WIB: ${note.title}`
        : `Segera tindak lanjuti: ${note.title}`,
      icon: "/icons/icon-192x192.png",
      badge: "/favicon-96x96.png",
      tag: `elingno-note-${note.id}`,
      data: {
        url: `/?noteId=${note.id}`,
        noteId: note.id,
      },
    });

    let noteDelivered = 0;
    for (const sub of subs) {
      try {
        await sendEdgeWebPush(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          payload,
          {
            subject: vapidSubject,
            publicKey: vapidPublicKey,
            privateKey: vapidPrivateKey,
          }
        );
        sentCount++;
        noteDelivered++;
      } catch (pushErr: unknown) {
        console.error("Failed to deliver push to subscription:", sub.endpoint, pushErr);
        if (
          pushErr instanceof PushDeliveryError &&
          (pushErr.statusCode === 404 || pushErr.statusCode === 410)
        ) {
          await db
            .delete(pushSubscriptions)
            .where(eq(pushSubscriptions.id, sub.id))
            .catch(() => {});
        }
      }
    }

    if (noteDelivered > 0) {
      triggeredNotes++;
    } else {
      // Revert reminder_sent if zero devices received it so it can retry once a valid device subscribes
      await db
        .update(notes)
        .set({ reminderSent: 0 })
        .where(eq(notes.id, note.id))
        .catch(() => {});
    }
  }

  return {
    success: true,
    remindersTriggered: triggeredNotes,
    notificationsSent: sentCount,
  };
}

// External Cron trigger (e.g. cron-job.org every 5-15 mins)
export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const querySecret = new URL(req.url).searchParams.get("secret");
    const cronSecret = getServerEnv("CRON_SECRET") || "elingno-cron-secret-key-321";

    const isAuthorized =
      authHeader === `Bearer ${cronSecret}` || querySecret === cronSecret;

    if (!isAuthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const result = await dispatchDueReminders();
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error("GET /api/cron/reminders error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Same-origin automatic client sweep when app opens, regains focus, or updates notes
export async function POST(req: NextRequest) {
  try {
    const secFetchSite = req.headers.get("sec-fetch-site");
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");

    const isSameOrigin =
      secFetchSite === "same-origin" ||
      (origin && host && new URL(origin).host === host);

    if (!isSameOrigin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await dispatchDueReminders();
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error("POST /api/cron/reminders error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
