import { NextRequest, NextResponse } from "next/server";
import { db, ensureSchema } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PushDeliveryError, sendEdgeWebPush } from "@/lib/edgeWebPush";
import { getServerEnv } from "@/lib/serverEnv";

export const runtime = "edge";

export async function POST(req: NextRequest) {
  try {
    await ensureSchema();

    const body = await req.json().catch(() => ({}));
    const targetEndpoint =
      typeof body?.endpoint === "string" && body.endpoint.trim().length > 0
        ? body.endpoint.trim()
        : null;

    const vapidPublicKey =
      getServerEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || getServerEnv("VAPID_PUBLIC_KEY");
    const vapidPrivateKey = getServerEnv("VAPID_PRIVATE_KEY");
    const vapidSubject =
      getServerEnv("VAPID_SUBJECT") || "mailto:gmnx.studio@gmail.com";

    if (!vapidPublicKey || !vapidPrivateKey) {
      return NextResponse.json(
        { error: "Kunci VAPID server belum lengkap (VAPID_PRIVATE_KEY)." },
        { status: 500 }
      );
    }

    const subs = targetEndpoint
      ? await db
          .select()
          .from(pushSubscriptions)
          .where(eq(pushSubscriptions.endpoint, targetEndpoint))
      : await db.select().from(pushSubscriptions);

    if (subs.length === 0) {
      return NextResponse.json(
        {
          error:
            "Belum ada perangkat terdaftar di database push. Ketuk 'Aktifkan' terlebih dahulu.",
        },
        { status: 404 }
      );
    }

    const payload = JSON.stringify({
      title: "eling'no — Notifikasi Aktif",
      body: "Pengingat tugas & jadwal kerja lapangan siap dikirim ke perangkat Anda.",
      icon: "/icons/icon-192x192.png",
      badge: "/favicon-96x96.png",
      tag: `elingno-test-${Date.now()}`,
      data: { url: "/" },
    });

    let delivered = 0;
    const errors: string[] = [];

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
        delivered++;
      } catch (err: unknown) {
        if (
          err instanceof PushDeliveryError &&
          (err.statusCode === 404 || err.statusCode === 410)
        ) {
          await db
            .delete(pushSubscriptions)
            .where(eq(pushSubscriptions.id, sub.id))
            .catch(() => {});
        }
        errors.push(err instanceof Error ? err.message : "Push delivery failed");
      }
    }

    if (delivered === 0) {
      return NextResponse.json(
        {
          error:
            errors[0] ||
            "Gagal mengirim notifikasi ke layanan push perangkat. Silakan aktifkan ulang.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      delivered,
      totalTargets: subs.length,
    });
  } catch (error: unknown) {
    console.error("POST /api/push/test error:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
