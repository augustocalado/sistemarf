import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifySvixSignature(params: {
  rawBody: string;
  svixId: string;
  svixTimestamp: string;
  svixSignature: string;
  secret: string;
}): Promise<boolean> {
  const { rawBody, svixId, svixTimestamp, svixSignature, secret } = params;
  const ts = Number(svixTimestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) {
    return false;
  }

  const rawSecret = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  const keyBytes = base64ToBytes(rawSecret);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const sigBuf = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(signedContent));
  const expected = bytesToBase64(new Uint8Array(sigBuf));

  const candidates = svixSignature
    .split(/\s+/)
    .map((entry) => entry.split(","))
    .filter((parts) => parts.length === 2 && parts[0] === "v1")
    .map((parts) => parts[1]);

  return candidates.some((candidate) => timingSafeEqual(candidate, expected));
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const resendApiKey = (Deno.env.get("RESEND_API_KEY") ?? "").trim();
  const webhookSecret = (Deno.env.get("RESEND_WEBHOOK_SECRET") ?? "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Supabase not configured" }, 500);
  }
  if (!webhookSecret) {
    return json({ error: "RESEND_WEBHOOK_SECRET not configured" }, 503);
  }

  const rawBody = await req.text();
  const svixId = req.headers.get("svix-id") ?? "";
  const svixTimestamp = req.headers.get("svix-timestamp") ?? "";
  const svixSignature = req.headers.get("svix-signature") ?? "";

  if (!svixId || !svixTimestamp || !svixSignature) {
    return json({ error: "Missing webhook signature headers" }, 400);
  }

  const valid = await verifySvixSignature({
    rawBody,
    svixId,
    svixTimestamp,
    svixSignature,
    secret: webhookSecret,
  }).catch(() => false);

  if (!valid) {
    return json({ error: "Invalid webhook signature" }, 401);
  }

  const event = JSON.parse(rawBody) as {
    type?: string;
    created_at?: string;
    data?: Record<string, unknown>;
  };

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const eventType = String(event.type ?? "");
  const data = event.data ?? {};

  // 1. Atualização de status de e-mails enviados
  if (eventType === "email.delivered" || eventType === "email.bounced" || eventType === "email.complained") {
    const emailId = String(data.email_id ?? "");
    if (emailId) {
      const nextStatus = eventType === "email.delivered" ? "delivered" : "failed";
      await adminClient
        .from("master_emails")
        .update({
          status: nextStatus,
          error_message: eventType === "email.delivered" ? null : `Evento Resend: ${eventType}`,
        })
        .eq("resend_email_id", emailId);
    }
    return json({ ok: true, handled: eventType }, 200);
  }

  // 2. E-mail recebido (Resend Receiving)
  if (eventType === "email.received") {
    const emailId = String(data.email_id ?? "");
    if (!emailId) {
      return json({ error: "Missing email_id" }, 400);
    }

    let fromEmail = String(data.from ?? "desconhecido");
    let toEmails = Array.isArray(data.to) ? data.to.map(String) : [];
    let subject = String(data.subject ?? "(Sem assunto)");
    let messageId = typeof data.message_id === "string" ? data.message_id : null;
    let bodyHtml = "";
    let bodyText = "";
    let createdAt = String(data.created_at ?? event.created_at ?? new Date().toISOString());

    // Busca corpo completo (HTML e texto) na Resend Receiving API
    if (resendApiKey) {
      const detailRes = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
      }).catch(() => null);

      if (detailRes?.ok) {
        const detail = (await detailRes.json().catch(() => null)) as Record<string, unknown> | null;
        if (detail) {
          if (typeof detail.html === "string") bodyHtml = detail.html;
          if (typeof detail.text === "string") bodyText = detail.text;
          if (typeof detail.subject === "string" && detail.subject.trim()) subject = detail.subject;
          if (typeof detail.from === "string" && detail.from.trim()) fromEmail = detail.from;
          if (Array.isArray(detail.to)) toEmails = detail.to.map(String);
          if (typeof detail.message_id === "string") messageId = detail.message_id;
          if (typeof detail.created_at === "string") createdAt = detail.created_at;
        }
      }
    }

    const { error: upsertErr } = await adminClient.from("master_emails").upsert(
      {
        direction: "inbound",
        status: "received",
        resend_email_id: emailId,
        from_email: fromEmail,
        to_emails: toEmails,
        subject,
        body_text: bodyText,
        body_html: bodyHtml,
        message_id: messageId,
        is_read: false,
        created_at: createdAt,
      },
      { onConflict: "resend_email_id", ignoreDuplicates: true },
    );

    if (upsertErr) {
      return json({ error: upsertErr.message }, 500);
    }

    // Cria notificação para o Master avisando do novo e-mail recebido
    await adminClient
      .from("notifications")
      .insert({
        role: "master",
        title: `Novo e-mail de ${fromEmail}`,
        message: subject,
        type: "info",
        href: "/master/emails",
        read_by: [],
      })
      .then(() => undefined, () => undefined);

    return json({ ok: true, received: emailId }, 200);
  }

  return json({ ok: true, ignored: eventType }, 200);
});
