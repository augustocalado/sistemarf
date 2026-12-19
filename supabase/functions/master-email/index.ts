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

async function signUnsubscribeToken(email: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`unsubscribe:${email.toLowerCase().trim()}`));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

const PURPOSE_META: Record<string, { label: string; bg: string; color: string }> = {
  venda: { label: "Venda", bg: "#0b1f3c", color: "#ffffff" },
  lancamento: { label: "Lançamento", bg: "#f97316", color: "#ffffff" },
  locacao: { label: "Locação", bg: "#7c3aed", color: "#ffffff" },
};

interface PropertySnapshot {
  id: string;
  code: string;
  title: string;
  description: string;
  price: number;
  condoFee: number | null;
  purpose: string;
  area: number;
  bedrooms: number;
  suites: number;
  bathrooms: number;
  parking: number;
  city: string;
  neighborhood: string;
  state: string;
  imageUrl: string | null;
  pdfUrl: string | null;
  features: string[];
  publicUrl: string;
  whatsappPhone: string;
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).replace(/\s+\S*$/, "")}…`;
}

function buildEmailHtml(params: {
  platformName: string;
  slogan: string;
  baseUrl: string;
  logoUrl: string;
  message: string;
  properties: PropertySnapshot[];
  supportPhone: string;
  supportEmail: string;
  unsubscribeUrl: string;
}): string {
  const { platformName, slogan, baseUrl, logoUrl, message, properties, supportPhone, supportEmail, unsubscribeUrl } = params;
  const escapedMessage = escapeHtml(message).replace(/\r?\n/g, "<br />");

  const propertyCardsHtml = properties
    .map((p, index) => {
      const purposeMeta = PURPOSE_META[p.purpose] ?? PURPOSE_META.venda;
      const priceLabel = `${formatBrl(p.price)}${p.purpose === "locacao" ? "/mês" : ""}`;
      const locationText = `${[p.neighborhood, p.city].filter(Boolean).join(", ")}${p.state ? `/${p.state}` : ""}`;

      const metrics: Array<{ label: string; value: string }> = [];
      if (p.area > 0) metrics.push({ label: "Área", value: `${Math.round(p.area)} m²` });
      if (p.bedrooms > 0) metrics.push({ label: "Dorm.", value: String(p.bedrooms) });
      if (p.suites > 0) metrics.push({ label: "Suítes", value: String(p.suites) });
      if (p.parking > 0) metrics.push({ label: "Vagas", value: String(p.parking) });

      const metricsHtml =
        metrics.length > 0
          ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 16px 0;border-collapse:separate;border-spacing:6px 0;">
               <tr>
                 ${metrics
                   .map(
                     (m) => `
                       <td width="${Math.floor(100 / metrics.length)}%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:9px 8px;text-align:center;">
                         <div style="font-size:15px;font-weight:800;color:#0b1f3c;line-height:1.15;">${escapeHtml(m.value)}</div>
                         <div style="font-size:10px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;color:#64748b;margin-top:3px;">${escapeHtml(m.label)}</div>
                       </td>
                     `,
                   )
                   .join("")}
               </tr>
             </table>`
          : "";

      const excerpt = p.description ? truncateText(p.description, 175) : "";
      const topFeatures = p.features.slice(0, 4);
      const featuresHtml =
        topFeatures.length > 0
          ? `<div style="margin:0 0 16px 0;">
               ${topFeatures
                 .map(
                   (f) =>
                     `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border-radius:999px;background:#f1f5f9;color:#334155;font-size:11px;font-weight:600;">✓ ${escapeHtml(f)}</span>`,
                 )
                 .join("")}
             </div>`
          : "";

      const waDigits = normalizeWhatsAppDigits(p.whatsappPhone || supportPhone);
      const waText = `Olá! Recebi por e-mail o imóvel ${p.code} (${p.title}) e gostaria de mais informações: ${p.publicUrl}`;
      const waUrl = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}` : "";

      const imageHtml =
        p.imageUrl && /^https?:\/\//i.test(p.imageUrl)
          ? `<a href="${escapeHtml(p.publicUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;">
               <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.title)}" width="552" style="display:block;width:100%;max-height:280px;object-fit:cover;border:0;border-radius:14px 14px 0 0;" />
             </a>`
          : "";

      const dashedDivider =
        index > 0
          ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 26px 0;">
               <tr>
                 <td style="border-top:2px dashed #cbd5e1;font-size:0;line-height:0;">&nbsp;</td>
               </tr>
             </table>`
          : "";

      return `
        ${dashedDivider}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;overflow:hidden;">
          ${imageHtml ? `<tr><td style="padding:0;">${imageHtml}</td></tr>` : ""}
          <tr>
            <td style="padding:20px 22px;">
              <div style="margin-bottom:10px;">
                <span style="display:inline-block;background:${purposeMeta.bg};color:${purposeMeta.color};font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;padding:4px 10px;border-radius:999px;vertical-align:middle;">
                  ${escapeHtml(purposeMeta.label)}
                </span>
                <span style="display:inline-block;margin-left:6px;background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;font-size:11px;font-weight:800;font-family:monospace;padding:3px 9px;border-radius:999px;vertical-align:middle;">
                  CÓD. ${escapeHtml(p.code)}
                </span>
              </div>

              <div style="font-size:19px;font-weight:800;line-height:1.3;color:#0b1f3c;margin-bottom:6px;">
                ${escapeHtml(p.title)}
              </div>

              ${
                locationText
                  ? `<div style="font-size:13px;color:#64748b;margin-bottom:14px;">
                       📍 ${escapeHtml(locationText)}
                     </div>`
                  : ""
              }

              <div style="background:#f8fafc;border-left:4px solid #f97316;border-radius:0 10px 10px 0;padding:12px 14px;margin-bottom:12px;">
                <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;">
                  ${p.purpose === "locacao" ? "Valor do aluguel" : "Valor do imóvel"}
                </div>
                <div style="font-size:24px;font-weight:800;color:#0b1f3c;line-height:1.2;margin-top:2px;">
                  ${escapeHtml(priceLabel)}
                </div>
                ${
                  p.condoFee && p.condoFee > 0
                    ? `<div style="font-size:12px;color:#64748b;margin-top:3px;">Condomínio: ${escapeHtml(formatBrl(p.condoFee))}/mês</div>`
                    : ""
                }
              </div>

              ${metricsHtml}

              ${
                excerpt
                  ? `<p style="margin:0 0 14px 0;font-size:13px;line-height:1.6;color:#475569;">${escapeHtml(excerpt)}</p>`
                  : ""
              }

              ${featuresHtml}

              <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:4px;">
                <tr>
                  <td style="padding-right:8px;padding-bottom:8px;">
                    <a href="${escapeHtml(p.publicUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#0b1f3c;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:10px;">
                      Ver imóvel completo
                    </a>
                  </td>
                  ${
                    waUrl
                      ? `<td style="padding-right:8px;padding-bottom:8px;">
                          <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#10b981;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 18px;border-radius:10px;">
                            Falar no WhatsApp
                          </a>
                        </td>`
                      : ""
                  }
                  ${
                    p.pdfUrl && /^https?:\/\//i.test(p.pdfUrl)
                      ? `<td style="padding-bottom:8px;">
                          <a href="${escapeHtml(p.pdfUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#ffffff;color:#0b1f3c;border:1px solid #cbd5e1;font-size:13px;font-weight:700;text-decoration:none;padding:10px 14px;border-radius:10px;">
                            Ver PDF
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

  const supportWaDigits = normalizeWhatsAppDigits(supportPhone);
  const supportWaUrl = supportWaDigits ? `https://wa.me/${supportWaDigits}` : "";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;">
          <!-- Cabeçalho com Logotipo -->
          <tr>
            <td style="background:#0b1f3c;padding:24px 26px;border-bottom:4px solid #f97316;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width:74px;vertical-align:middle;">
                    <a href="${escapeHtml(baseUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;text-decoration:none;">
                      <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(platformName)}" width="62" height="62" style="display:block;width:62px;height:62px;object-fit:contain;background:#ffffff;border-radius:12px;padding:4px;border:0;" />
                    </a>
                  </td>
                  <td style="padding-left:14px;vertical-align:middle;">
                    <div style="font-size:21px;font-weight:800;color:#ffffff;letter-spacing:-0.01em;line-height:1.2;">
                      ${escapeHtml(platformName)}
                    </div>
                    ${
                      slogan
                        ? `<div style="font-size:12px;color:#cbd5e1;margin-top:4px;line-height:1.35;">${escapeHtml(slogan)}</div>`
                        : ""
                    }
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Mensagem principal -->
          <tr>
            <td style="padding:26px 24px 24px 24px;">
              <div style="font-size:15px;line-height:1.7;color:#1e293b;">
                ${escapedMessage}
              </div>

              ${
                properties.length > 0
                  ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 20px 0;">
                       <tr>
                         <td style="border-top:2px dashed #cbd5e1;font-size:0;line-height:0;">&nbsp;</td>
                       </tr>
                     </table>
                     <div style="margin-bottom:16px;">
                       <span style="font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#f97316;">
                         Seleção exclusiva
                       </span>
                       <div style="font-size:17px;font-weight:800;color:#0b1f3c;margin-top:2px;">
                         ${properties.length === 1 ? "Imóvel selecionado para você" : `${properties.length} imóveis selecionados para você`}
                       </div>
                     </div>
                     ${propertyCardsHtml}`
                  : ""
              }
            </td>
          </tr>

          <!-- Assinatura comercial -->
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:20px 24px;text-align:center;">
              <div style="font-size:13px;font-weight:800;color:#0b1f3c;">
                ${escapeHtml(platformName)}
              </div>
              <div style="font-size:12px;color:#64748b;margin-top:6px;line-height:1.6;">
                <a href="${escapeHtml(baseUrl)}" target="_blank" rel="noopener noreferrer" style="color:#f97316;text-decoration:none;font-weight:700;">
                  ${escapeHtml(baseUrl.replace(/^https?:\/\//, ""))}
                </a>
                ${
                  supportPhone
                    ? ` &nbsp;·&nbsp; ${
                        supportWaUrl
                          ? `<a href="${escapeHtml(supportWaUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0b1f3c;text-decoration:none;font-weight:600;">WhatsApp: ${escapeHtml(supportPhone)}</a>`
                          : escapeHtml(supportPhone)
                      }`
                    : ""
                }
                ${
                  supportEmail
                    ? ` &nbsp;·&nbsp; <a href="mailto:${escapeHtml(supportEmail)}" style="color:#475569;text-decoration:none;">${escapeHtml(supportEmail)}</a>`
                    : ""
                }
              </div>

              <!-- Linha tracejada + Aviso LGPD e Descadastramento -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 12px 0;">
                <tr>
                  <td style="border-top:1px dashed #cbd5e1;font-size:0;line-height:0;">&nbsp;</td>
                </tr>
              </table>

              <p style="margin:0;font-size:11px;line-height:1.6;color:#94a3b8;">
                Você recebeu este e-mail com informações de imóveis do <strong style="color:#64748b;">${escapeHtml(platformName)}</strong>.<br />
                Caso não queira mais receber este tipo de e-mail,
                <a href="${escapeHtml(unsubscribeUrl)}" target="_blank" rel="noopener noreferrer" style="color:#64748b;text-decoration:underline;font-weight:600;">
                  clique aqui para se descadastrar
                </a>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildEmailText(
  message: string,
  properties: PropertySnapshot[],
  platformName: string,
  baseUrl: string,
  unsubscribeUrl: string,
): string {
  const lines = [message.trim()];
  if (properties.length > 0) {
    lines.push("", "----------------------------------------", "IMÓVEIS SELECIONADOS:");
    properties.forEach((p, idx) => {
      if (idx > 0) lines.push("", "----------------------------------------");
      const priceLabel = `${formatBrl(p.price)}${p.purpose === "locacao" ? "/mês" : ""}`;
      lines.push(
        "",
        `• ${p.title} (Cód. ${p.code})`,
        `  ${[p.neighborhood, p.city].filter(Boolean).join(", ")}${p.state ? `/${p.state}` : ""} — ${priceLabel}`,
        `  Ver imóvel: ${p.publicUrl}`,
      );
    });
  }
  lines.push(
    "",
    "--",
    `${platformName} | ${baseUrl}`,
    "",
    `Caso não queira mais receber este tipo de e-mail, descadastre-se aqui: ${unsubscribeUrl}`,
  );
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
  const unsubscribeSecret = (Deno.env.get("EMAIL_UNSUBSCRIBE_SECRET") ?? serviceRoleKey).trim();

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
  const rawLogo = String(settingsData.logoUrl ?? "").trim() || "/logo-portal-litoraneo.jpg";
  const logoUrl = /^https?:\/\//i.test(rawLogo)
    ? rawLogo
    : `${baseUrl}${rawLogo.startsWith("/") ? "" : "/"}${rawLogo}`;
  const supportEmail = String(settingsData.supportEmail ?? "").trim() || "contato@portallitoraneo.com.br";
  const supportPhone = String(settingsData.supportPhone ?? "").trim();
  const configuredFrom =
    String(settingsData.resendFromEmail ?? "").trim() ||
    envFromEmail ||
    `${platformName} <contato@portallitoraneo.com.br>`;
  const configuredReplyTo = String(settingsData.resendReplyTo ?? "").trim() || "contato@portallitoraneo.com.br";
  const webhookUrl = `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/resend-email-webhook`;
  const unsubscribeBaseUrl = `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/email-unsubscribe`;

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
    const toList = Array.from(
      new Set(
        (Array.isArray(rawTo)
          ? rawTo.map((v) => String(v))
          : String(rawTo ?? "")
              .split(/[,;\n]+/)
              .map((v) => v.trim())
        )
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean),
      ),
    );

    if (toList.length === 0) {
      return json({ error: "Informe pelo menos um e-mail de destinatário." }, 400, req);
    }
    const invalidEmails = toList.filter((e) => !isValidEmail(e));
    if (invalidEmails.length > 0) {
      return json({ error: `E-mail inválido: ${invalidEmails.join(", ")}` }, 400, req);
    }

    // Verifica se algum destinatário solicitou descadastramento (LGPD)
    const { data: unsubRows } = await adminClient
      .from("email_unsubscribes")
      .select("email")
      .in("email", toList);
    const unsubSet = new Set((unsubRows ?? []).map((r) => String(r.email).toLowerCase()));
    const eligibleRecipients = toList.filter((e) => !unsubSet.has(e));
    if (eligibleRecipients.length === 0) {
      return json(
        {
          error: `O(s) e-mail(s) ${toList.join(", ")} solicitou(aram) descadastramento e não recebe(m) mais este tipo de e-mail.`,
        },
        400,
        req,
      );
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
      const { data: propRows } = await adminClient
        .from("properties")
        .select(
          "id, code, title, description, type, purpose, price, condo_fee, area, bedrooms, suites, bathrooms, parking, city, neighborhood, state, images, pdf_url, features, advertiser_whatsapp",
        )
        .in("id", propertyIds);

      const propById = new Map((propRows ?? []).map((r) => [String(r.id), r as Record<string, unknown>]));
      for (const pid of propertyIds) {
        const r = propById.get(pid);
        if (!r) continue;
        const images = Array.isArray(r.images) ? r.images.map(String) : [];
        const firstImage = images.find((u) => /^https?:\/\//i.test(u)) ?? null;
        const features = Array.isArray(r.features) ? r.features.map(String).filter(Boolean) : [];
        const snap: PropertySnapshot = {
          id: String(r.id),
          code: String(r.code ?? ""),
          title: String(r.title ?? ""),
          description: String(r.description ?? ""),
          price: Number(r.price ?? 0),
          condoFee: r.condo_fee !== null && r.condo_fee !== undefined ? Number(r.condo_fee) : null,
          purpose: String(r.purpose ?? "venda"),
          area: Number(r.area ?? 0),
          bedrooms: Number(r.bedrooms ?? 0),
          suites: Number(r.suites ?? 0),
          bathrooms: Number(r.bathrooms ?? 0),
          parking: Number(r.parking ?? 0),
          city: String(r.city ?? ""),
          neighborhood: String(r.neighborhood ?? ""),
          state: String(r.state ?? ""),
          imageUrl: firstImage,
          pdfUrl: r.pdf_url ? String(r.pdf_url) : null,
          features,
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

    const baseHeaders: Record<string, string> = {};
    if (inReplyToId) {
      const { data: parentRow } = await adminClient
        .from("master_emails")
        .select("message_id")
        .eq("id", inReplyToId)
        .maybeSingle();
      if (parentRow?.message_id) {
        baseHeaders["In-Reply-To"] = String(parentRow.message_id);
        baseHeaders["References"] = String(parentRow.message_id);
      }
    }

    const savedEmails: Array<Record<string, unknown>> = [];
    let lastError = "";

    // Envia individualmente para cada destinatário (protege privacidade e gera link de descadastramento único)
    for (const recipient of eligibleRecipients) {
      const unsubToken = await signUnsubscribeToken(recipient, unsubscribeSecret);
      const unsubscribeUrl = `${unsubscribeBaseUrl}?email=${encodeURIComponent(recipient)}&token=${encodeURIComponent(unsubToken)}`;

      const html = buildEmailHtml({
        platformName,
        slogan,
        baseUrl,
        logoUrl,
        message,
        properties: snapshots,
        supportPhone,
        supportEmail: replyToInput || supportEmail,
        unsubscribeUrl,
      });
      const text = buildEmailText(message, snapshots, platformName, baseUrl, unsubscribeUrl);

      const headers: Record<string, string> = {
        ...baseHeaders,
        "List-Unsubscribe": `<${unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      };

      const resendPayload: Record<string, unknown> = {
        from: fromHeader,
        to: [recipient],
        subject,
        html,
        text,
        headers,
      };
      if (replyToInput && isValidEmail(replyToInput)) {
        resendPayload.reply_to = replyToInput;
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
        lastError =
          resendBody.message || resendBody.error || `Falha ao enviar e-mail via Resend (HTTP ${resendRes.status}).`;

        await adminClient.from("master_emails").insert({
          direction: "outbound",
          status: "failed",
          from_email: fromHeader,
          to_emails: [recipient],
          reply_to: replyToInput || null,
          subject,
          body_text: text,
          body_html: html,
          property_ids: snapshots.map((s) => s.id),
          property_snapshots: snapshots,
          in_reply_to_id: inReplyToId,
          is_read: true,
          error_message: lastError,
          created_by_user_id: callerProfile.id,
        });
        continue;
      }

      const { data: saved } = await adminClient
        .from("master_emails")
        .insert({
          direction: "outbound",
          status: "sent",
          resend_email_id: String(resendBody.id),
          from_email: fromHeader,
          to_emails: [recipient],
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

      if (saved) savedEmails.push(saved as Record<string, unknown>);
    }

    if (savedEmails.length === 0) {
      return json({ error: lastError || "Não foi possível enviar o e-mail." }, 400, req);
    }

    return json(
      {
        ok: true,
        email: savedEmails[0],
        sentCount: savedEmails.length,
        skippedUnsubscribed: Array.from(unsubSet),
      },
      201,
      req,
    );
  }

  return json({ error: `Ação desconhecida: ${action}` }, 400, req);
});
