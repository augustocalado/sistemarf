import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://www.portallitoraneo.com.br",
  "https://portallitoraneo.com.br",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get("Origin") ?? "").replace(/\/+$/, "");
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : "https://www.portallitoraneo.com.br";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, apikey, x-client-info",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body: unknown, status: number, req: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(req) },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBrl(value: number): string {
  if (!Number.isFinite(value)) return "R$ 0";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

function slugifyText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildPublicPropertyUrl(
  baseUrl: string,
  p: {
    id: string;
    type?: string;
    purpose?: string;
    bedrooms?: number;
    neighborhood?: string;
    city?: string;
    state?: string;
    title?: string;
  },
): string {
  const parts: string[] = [];
  if (p.type) parts.push(p.type.replace(/_/g, "-"));
  if (p.purpose) parts.push(p.purpose);
  if (p.bedrooms && p.bedrooms > 0) parts.push(`${p.bedrooms}-dormitorios`);
  if (p.neighborhood) parts.push(p.neighborhood);
  if (p.city) parts.push(p.city);
  if (p.state) parts.push(p.state);
  if (parts.length === 0 && p.title) parts.push(p.title);
  const prefix = slugifyText(parts.join(" ")).slice(0, 90);
  const slug = prefix ? `${prefix}--${p.id}` : p.id;
  return `${baseUrl.replace(/\/+$/, "")}/anuncio/${slug}`;
}

function normalizeWhatsAppDigits(phone?: string | null): string {
  if (!phone) return "";
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length >= 11) digits = digits.replace(/^0+/, "");
  if (digits.length >= 12 && digits.startsWith("55")) return digits;
  if (digits.length >= 10 && digits.length <= 11) return `55${digits}`;
  return "";
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

const PURPOSE_LABELS: Record<string, string> = {
  venda: "Venda",
  lancamento: "Lançamento",
  locacao: "Locação",
};

interface PropertySnapshot {
  id: string;
  code: string;
  title: string;
  price: number;
  purpose: string;
  area: number;
  bedrooms: number;
  suites: number;
  parking: number;
  city: string;
  neighborhood: string;
  state: string;
  imageUrl: string | null;
  publicUrl: string;
  whatsappPhone: string;
}

function buildEmailHtml(params: {
  platformName: string;
  slogan: string;
  baseUrl: string;
  message: string;
  properties: PropertySnapshot[];
  supportPhone: string;
}): string {
  const { platformName, slogan, baseUrl, message, properties, supportPhone } = params;
  const escapedMessage = escapeHtml(message).replace(/\r?\n/g, "<br />");

  const propertyCardsHtml = properties
    .map((p) => {
      const purposeLabel = PURPOSE_LABELS[p.purpose] ?? "Venda";
      const priceLabel = `${formatBrl(p.price)}${p.purpose === "locacao" ? "/mês" : ""}`;
      const specs = [
        p.area > 0 ? `${Math.round(p.area)} m²` : "",
        p.bedrooms > 0 ? `${p.bedrooms} dorm.` : "",
        p.suites > 0 ? `${p.suites} suíte${p.suites === 1 ? "" : "s"}` : "",
        p.parking > 0 ? `${p.parking} vaga${p.parking === 1 ? "" : "s"}` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      const waDigits = normalizeWhatsAppDigits(p.whatsappPhone || supportPhone);
      const waText = `Olá! Recebi por e-mail o imóvel ${p.code} (${p.title}) e gostaria de mais informações: ${p.publicUrl}`;
      const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}` : "";

      const imageHtml =
        p.imageUrl && /^https?:\/\//i.test(p.imageUrl)
          ? `<a href="${escapeHtml(p.publicUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;">
               <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.title)}" width="552" style="display:block;width:100%;max-height:260px;object-fit:cover;border:0;border-radius:12px 12px 0 0;" />
             </a>`
          : "";

      return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 0 0;border:1px solid #e2e8f0;border-radius:14px;background:#ffffff;overflow:hidden;">
          ${imageHtml ? `<tr><td style="padding:0;">${imageHtml}</td></tr>` : ""}
          <tr>
            <td style="padding:18px 20px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#f97316;margin-bottom:6px;">
                ${escapeHtml(purposeLabel)} &nbsp;·&nbsp; Código ${escapeHtml(p.code)}
              </div>
              <div style="font-size:18px;font-weight:800;line-height:1.3;color:#0b1f3c;margin-bottom:6px;">
                ${escapeHtml(p.title)}
              </div>
              <div style="font-size:13px;color:#64748b;margin-bottom:12px;">
                ${escapeHtml([p.neighborhood, p.city].filter(Boolean).join(", "))}${p.state ? `/${escapeHtml(p.state)}` : ""}
              </div>
              <div style="font-size:22px;font-weight:800;color:#0b1f3c;margin-bottom:6px;">
                ${escapeHtml(priceLabel)}
              </div>
              ${specs ? `<div style="font-size:13px;color:#475569;margin-bottom:16px;">${escapeHtml(specs)}</div>` : ""}
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding-right:10px;padding-bottom:6px;">
                    <a href="${escapeHtml(p.publicUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#0b1f3c;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:10px;">
                      Ver imóvel completo
                    </a>
                  </td>
                  ${
                    waUrl
                      ? `<td style="padding-bottom:6px;">
                          <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#10b981;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:10px;">
                            Falar no WhatsApp
                          </a>
                        </td>`
                      : ""
                  }
                </tr>
              </table>
            </td>
          </tr>
        </table>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:#0b1f3c;padding:22px 24px;">
              <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.01em;">
                ${escapeHtml(platformName)}
              </div>
              ${slogan ? `<div style="font-size:12px;color:#cbd5e1;margin-top:4px;">${escapeHtml(slogan)}</div>` : ""}
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <div style="font-size:15px;line-height:1.65;color:#1e293b;">
                ${escapedMessage}
              </div>
              ${
                properties.length > 0
                  ? `<div style="margin-top:22px;padding-top:18px;border-top:1px solid #e2e8f0;">
                       <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;">
                         ${properties.length === 1 ? "Imóvel selecionado para você" : `${properties.length} imóveis selecionados para você`}
                       </div>
                       ${propertyCardsHtml}
                     </div>`
                  : ""
              }
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 24px;text-align:center;font-size:12px;color:#64748b;">
              Enviado por <strong style="color:#0b1f3c;">${escapeHtml(platformName)}</strong> ·
              <a href="${escapeHtml(baseUrl)}" target="_blank" rel="noopener noreferrer" style="color:#f97316;text-decoration:none;font-weight:600;">${escapeHtml(baseUrl.replace(/^https?:\/\//, ""))}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildEmailText(message: string, properties: PropertySnapshot[], platformName: string, baseUrl: string): string {
  const lines = [message.trim()];
  if (properties.length > 0) {
    lines.push("", "--- IMÓVEIS SELECIONADOS ---");
    for (const p of properties) {
      const priceLabel = `${formatBrl(p.price)}${p.purpose === "locacao" ? "/mês" : ""}`;
      lines.push(
        "",
        `• ${p.title} (${p.code})`,
        `  ${[p.neighborhood, p.city].filter(Boolean).join(", ")}${p.state ? `/${p.state}` : ""} — ${priceLabel}`,
        `  Ver imóvel: ${p.publicUrl}`,
      );
    }
  }
  lines.push("", `--`, `${platformName} | ${baseUrl}`);
  return lines.join("\n");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405, req);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const resendApiKey = (Deno.env.get("RESEND_API_KEY") ?? "").trim();
  const envFromEmail = (Deno.env.get("RESEND_FROM_EMAIL") ?? "").trim();
  const webhookSecretConfigured = Boolean((Deno.env.get("RESEND_WEBHOOK_SECRET") ?? "").trim());

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Ambiente Supabase não configurado." }, 500, req);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return json({ error: "Token de autenticação ausente." }, 401, req);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: authData, error: authErr } = await callerClient.auth.getUser();
  if (authErr || !authData.user) {
    return json({ error: "Sessão inválida ou expirada." }, 401, req);
  }

  const { data: callerProfile } = await adminClient
    .from("users")
    .select("id, name, email, role, status")
    .or(`id.eq.${authData.user.id},auth_user_id.eq.${authData.user.id}`)
    .is("deleted_at", null)
    .maybeSingle();

  if (!callerProfile || callerProfile.role !== "master" || callerProfile.status !== "active") {
    return json({ error: "Apenas o Administrador Master pode usar a central de e-mails." }, 403, req);
  }

  const payload = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!payload) {
    return json({ error: "Corpo da requisição inválido." }, 400, req);
  }

  const { data: settingsRow } = await adminClient
    .from("platform_settings")
    .select("data")
    .eq("id", "default")
    .maybeSingle();
  const settingsData = (settingsRow?.data as Record<string, unknown> | null) ?? {};
  const platformName = String(settingsData.platformName ?? "").trim() || "Portal Litorâneo";
  const slogan = String(settingsData.slogan ?? "").trim();
  const baseUrl = (String(settingsData.canonicalBaseUrl ?? "").trim() || "https://www.portallitoraneo.com.br").replace(/\/+$/, "");
  const supportEmail = String(settingsData.supportEmail ?? "").trim() || "contato@portallitoraneo.com.br";
  const supportPhone = String(settingsData.supportPhone ?? "").trim();
  const configuredFrom =
    String(settingsData.resendFromEmail ?? "").trim() ||
    envFromEmail ||
    `${platformName} <${supportEmail}>`;
  const configuredReplyTo = String(settingsData.resendReplyTo ?? "").trim() || supportEmail;
  const webhookUrl = `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/resend-email-webhook`;

  const action = String(payload.action ?? "status");

  if (action === "status") {
    return json(
      {
        configured: Boolean(resendApiKey),
        defaultFrom: configuredFrom,
        defaultReplyTo: configuredReplyTo,
        webhookUrl,
        webhookSecretConfigured,
      },
      200,
      req,
    );
  }

  if (!resendApiKey) {
    return json(
      {
        error: "Chave RESEND_API_KEY não configurada no Supabase. Adicione o secret RESEND_API_KEY nas Edge Functions para enviar e receber e-mails.",
      },
      503,
      req,
    );
  }

  if (action === "sync_inbound") {
    const listRes = await fetch("https://api.resend.com/emails/receiving?limit=50", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
    });

    const listBody = (await listRes.json().catch(() => ({}))) as {
      data?: Array<{
        id: string;
        from?: string;
        to?: string[];
        subject?: string;
        created_at?: string;
        message_id?: string;
      }>;
      message?: string;
      error?: string;
    };

    if (!listRes.ok) {
      return json(
        {
          error:
            listBody.message ||
            listBody.error ||
            `Não foi possível consultar e-mails recebidos no Resend (HTTP ${listRes.status}). Verifique se o Receiving está ativo no seu domínio do Resend.`,
        },
        listRes.status >= 400 && listRes.status < 500 ? listRes.status : 502,
        req,
      );
    }

    const items = Array.isArray(listBody.data) ? listBody.data : [];
    const ids = items.map((i) => String(i.id)).filter(Boolean);

    const existingSet = new Set<string>();
    if (ids.length > 0) {
      const { data: existingRows } = await adminClient
        .from("master_emails")
        .select("resend_email_id")
        .in("resend_email_id", ids);
      for (const row of existingRows ?? []) {
        if (row.resend_email_id) existingSet.add(String(row.resend_email_id));
      }
    }

    let syncedCount = 0;
    for (const item of items) {
      const emailId = String(item.id || "");
      if (!emailId || existingSet.has(emailId)) continue;

      let fullHtml = "";
      let fullText = "";
      let subject = String(item.subject ?? "(Sem assunto)");
      let from = String(item.from ?? "");
      let toList = Array.isArray(item.to) ? item.to.map(String) : [];
      let messageId = item.message_id ? String(item.message_id) : null;
      let createdAt = item.created_at ? String(item.created_at) : new Date().toISOString();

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
          fullHtml = typeof detail.html === "string" ? detail.html : "";
          fullText = typeof detail.text === "string" ? detail.text : "";
          if (typeof detail.subject === "string") subject = detail.subject || "(Sem assunto)";
          if (typeof detail.from === "string") from = detail.from;
          if (Array.isArray(detail.to)) toList = detail.to.map(String);
          if (typeof detail.message_id === "string") messageId = detail.message_id;
          if (typeof detail.created_at === "string") createdAt = detail.created_at;
        }
      }

      const { error: insErr } = await adminClient.from("master_emails").upsert(
        {
          direction: "inbound",
          status: "received",
          resend_email_id: emailId,
          from_email: from || "desconhecido",
          to_emails: toList,
          subject,
          body_text: fullText,
          body_html: fullHtml,
          message_id: messageId,
          is_read: false,
          created_at: createdAt,
        },
        { onConflict: "resend_email_id", ignoreDuplicates: true },
      );

      if (!insErr) syncedCount += 1;
    }

    return json({ ok: true, syncedCount, totalChecked: items.length }, 200, req);
  }

  if (action === "send") {
    const rawTo = payload.to;
    const toList = (
      Array.isArray(rawTo)
        ? rawTo.map((v) => String(v))
        : String(rawTo ?? "")
            .split(/[,;\n]+/)
            .map((v) => v.trim())
    )
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean);

    if (toList.length === 0) {
      return json({ error: "Informe pelo menos um e-mail de destinatário." }, 400, req);
    }
    const invalidEmails = toList.filter((e) => !isValidEmail(e));
    if (invalidEmails.length > 0) {
      return json({ error: `E-mail inválido: ${invalidEmails.join(", ")}` }, 400, req);
    }

    const subject = String(payload.subject ?? "").trim();
    const message = String(payload.message ?? "").trim();
    if (subject.length < 2) {
      return json({ error: "Informe o assunto do e-mail." }, 400, req);
    }
    if (message.length < 2) {
      return json({ error: "Escreva a mensagem do e-mail." }, 400, req);
    }

    const fromInput = String(payload.fromEmail ?? "").trim();
    const fromHeader = fromInput
      ? fromInput.includes("<")
        ? fromInput
        : `${platformName} <${fromInput}>`
      : configuredFrom;

    const replyToInput = String(payload.replyTo ?? "").trim() || configuredReplyTo;
    const inReplyToId = payload.inReplyToId ? String(payload.inReplyToId).trim() : null;
    const propertyIds = Array.isArray(payload.propertyIds)
      ? Array.from(new Set(payload.propertyIds.map((id) => String(id).trim()).filter(Boolean)))
      : [];

    const snapshots: PropertySnapshot[] = [];
    if (propertyIds.length > 0) {
      // Busca SOMENTE dados públicos de properties (nunca property_private_details)
      const { data: propRows } = await adminClient
        .from("properties")
        .select(
          "id, code, title, type, purpose, price, area, bedrooms, suites, parking, city, neighborhood, state, images, advertiser_whatsapp",
        )
        .in("id", propertyIds);

      const propById = new Map((propRows ?? []).map((r) => [String(r.id), r as Record<string, unknown>]));
      for (const pid of propertyIds) {
        const r = propById.get(pid);
        if (!r) continue;
        const images = Array.isArray(r.images) ? r.images.map(String) : [];
        const firstImage = images.find((u) => /^https?:\/\//i.test(u)) ?? null;
        const snap: PropertySnapshot = {
          id: String(r.id),
          code: String(r.code ?? ""),
          title: String(r.title ?? ""),
          price: Number(r.price ?? 0),
          purpose: String(r.purpose ?? "venda"),
          area: Number(r.area ?? 0),
          bedrooms: Number(r.bedrooms ?? 0),
          suites: Number(r.suites ?? 0),
          parking: Number(r.parking ?? 0),
          city: String(r.city ?? ""),
          neighborhood: String(r.neighborhood ?? ""),
          state: String(r.state ?? ""),
          imageUrl: firstImage,
          publicUrl: buildPublicPropertyUrl(baseUrl, {
            id: String(r.id),
            type: String(r.type ?? ""),
            purpose: String(r.purpose ?? ""),
            bedrooms: Number(r.bedrooms ?? 0),
            neighborhood: String(r.neighborhood ?? ""),
            city: String(r.city ?? ""),
            state: String(r.state ?? ""),
            title: String(r.title ?? ""),
          }),
          whatsappPhone: String(r.advertiser_whatsapp ?? ""),
        };
        snapshots.push(snap);
      }
    }

    const html = buildEmailHtml({
      platformName,
      slogan,
      baseUrl,
      message,
      properties: snapshots,
      supportPhone,
    });
    const text = buildEmailText(message, snapshots, platformName, baseUrl);

    const headers: Record<string, string> = {};
    if (inReplyToId) {
      const { data: parentRow } = await adminClient
        .from("master_emails")
        .select("message_id")
        .eq("id", inReplyToId)
        .maybeSingle();
      if (parentRow?.message_id) {
        headers["In-Reply-To"] = String(parentRow.message_id);
        headers["References"] = String(parentRow.message_id);
      }
    }

    const resendPayload: Record<string, unknown> = {
      from: fromHeader,
      to: toList,
      subject,
      html,
      text,
    };
    if (replyToInput && isValidEmail(replyToInput)) {
      resendPayload.reply_to = replyToInput;
    }
    if (Object.keys(headers).length > 0) {
      resendPayload.headers = headers;
    }

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(resendPayload),
    });

    const resendBody = (await resendRes.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: string;
    };

    if (!resendRes.ok || !resendBody.id) {
      const errMsg =
        resendBody.message || resendBody.error || `Falha ao enviar e-mail via Resend (HTTP ${resendRes.status}).`;

      await adminClient.from("master_emails").insert({
        direction: "outbound",
        status: "failed",
        from_email: fromHeader,
        to_emails: toList,
        reply_to: replyToInput || null,
        subject,
        body_text: text,
        body_html: html,
        property_ids: snapshots.map((s) => s.id),
        property_snapshots: snapshots,
        in_reply_to_id: inReplyToId,
        is_read: true,
        error_message: errMsg,
        created_by_user_id: callerProfile.id,
      });

      return json({ error: errMsg }, resendRes.status >= 400 && resendRes.status < 500 ? 400 : 502, req);
    }

    const { data: saved, error: saveErr } = await adminClient
      .from("master_emails")
      .insert({
        direction: "outbound",
        status: "sent",
        resend_email_id: String(resendBody.id),
        from_email: fromHeader,
        to_emails: toList,
        reply_to: replyToInput || null,
        subject,
        body_text: text,
        body_html: html,
        property_ids: snapshots.map((s) => s.id),
        property_snapshots: snapshots,
        in_reply_to_id: inReplyToId,
        is_read: true,
        created_by_user_id: callerProfile.id,
      })
      .select("*")
      .single();

    if (saveErr) {
      return json({ ok: true, resendId: resendBody.id, warning: saveErr.message }, 200, req);
    }

    return json({ ok: true, email: saved }, 201, req);
  }

  return json({ error: `Ação desconhecida: ${action}` }, 400, req);
});
