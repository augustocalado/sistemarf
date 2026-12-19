import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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

function renderHtmlPage(params: {
  title: string;
  heading: string;
  message: string;
  email?: string;
  actionHref?: string;
  actionLabel?: string;
  siteUrl: string;
  logoUrl: string;
  platformName: string;
  status?: number;
}): Response {
  const { title, heading, message, email, actionHref, actionLabel, siteUrl, logoUrl, platformName, status = 200 } = params;
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — ${escapeHtml(platformName)}</title>
</head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:520px;margin:40px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;box-shadow:0 10px 30px rgba(15,23,42,0.06);">
    <div style="background:#0b1f3c;padding:22px 24px;text-align:center;">
      <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(platformName)}" style="height:44px;max-width:180px;object-fit:contain;border-radius:10px;background:#ffffff;padding:4px 8px;" />
    </div>
    <div style="padding:28px 24px;text-align:center;">
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:800;color:#0b1f3c;">${escapeHtml(heading)}</h1>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#475569;">${escapeHtml(message)}</p>
      ${email ? `<p style="margin:0 0 22px;display:inline-block;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 14px;font-family:monospace;font-size:13px;color:#0b1f3c;">${escapeHtml(email)}</p>` : ""}
      <div style="margin-top:8px;">
        <a href="${escapeHtml(siteUrl)}" style="display:inline-block;background:#0b1f3c;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:11px 20px;border-radius:10px;margin:4px;">
          Ir para ${escapeHtml(platformName)}
        </a>
        ${
          actionHref && actionLabel
            ? `<a href="${escapeHtml(actionHref)}" style="display:inline-block;background:#ffffff;color:#475569;border:1px solid #cbd5e1;font-size:13px;font-weight:600;text-decoration:none;padding:10px 18px;border-radius:10px;margin:4px;">
                 ${escapeHtml(actionLabel)}
               </a>`
            : ""
        }
      </div>
    </div>
  </div>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const secret = (Deno.env.get("EMAIL_UNSUBSCRIBE_SECRET") ?? serviceRoleKey).trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response("Service unavailable", { status: 500 });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: settingsRow } = await adminClient
    .from("platform_settings")
    .select("data")
    .eq("id", "default")
    .maybeSingle();
  const settingsData = (settingsRow?.data as Record<string, unknown> | null) ?? {};
  const platformName = String(settingsData.platformName ?? "").trim() || "Portal Litorâneo";
  const siteUrl = (String(settingsData.canonicalBaseUrl ?? "").trim() || "https://www.portallitoraneo.com.br").replace(/\/+$/, "");
  const rawLogo = String(settingsData.logoUrl ?? "").trim() || "/logo-portal-litoraneo.jpg";
  const logoUrl = /^https?:\/\//i.test(rawLogo)
    ? rawLogo
    : `${siteUrl}${rawLogo.startsWith("/") ? "" : "/"}${rawLogo}`;

  const url = new URL(req.url);
  const email = (url.searchParams.get("email") ?? "").trim().toLowerCase();
  const token = (url.searchParams.get("token") ?? "").trim();
  const action = (url.searchParams.get("action") ?? "unsubscribe").trim().toLowerCase();

  if (!email || !token) {
    return renderHtmlPage({
      title: "Link inválido",
      heading: "Link de descadastramento inválido",
      message: "O link utilizado está incompleto ou expirado. Caso queira cancelar o recebimento, responda ao e-mail solicitando a remoção.",
      siteUrl,
      logoUrl,
      platformName,
      status: 400,
    });
  }

  const expected = await signUnsubscribeToken(email, secret);
  if (!timingSafeEqual(token, expected)) {
    return renderHtmlPage({
      title: "Link inválido",
      heading: "Não foi possível validar sua solicitação",
      message: "O token de segurança do link não é válido. Utilize o link original enviado no rodapé do e-mail.",
      siteUrl,
      logoUrl,
      platformName,
      status: 403,
    });
  }

  if (action === "resubscribe") {
    await adminClient.from("email_unsubscribes").delete().eq("email", email);
    const unsubUrl = `${url.origin}${url.pathname}?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
    return renderHtmlPage({
      title: "Inscrição reativada",
      heading: "Recebimento reativado com sucesso!",
      message: "Seu e-mail voltou a ficar habilitado para receber oportunidades e seleções de imóveis.",
      email,
      actionHref: unsubUrl,
      actionLabel: "Descadastrar novamente",
      siteUrl,
      logoUrl,
      platformName,
    });
  }

  await adminClient.from("email_unsubscribes").upsert(
    {
      email,
      reason: req.method === "POST" ? "One-click List-Unsubscribe" : "Solicitado pelo destinatário no rodapé do e-mail",
      unsubscribed_at: new Date().toISOString(),
    },
    { onConflict: "email" },
  );

  // Suporte RFC 8058 (Gmail / Outlook / Yahoo one-click POST)
  if (req.method === "POST") {
    return new Response(JSON.stringify({ ok: true, unsubscribed: email }), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const resubUrl = `${url.origin}${url.pathname}?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}&action=resubscribe`;
  return renderHtmlPage({
    title: "Descadastramento confirmado",
    heading: "Você foi descadastrado com sucesso",
    message: `O endereço abaixo foi removido da nossa lista e não receberá mais este tipo de e-mail com ofertas de imóveis do ${platformName}.`,
    email,
    actionHref: resubUrl,
    actionLabel: "Cliquei por engano (reativar)",
    siteUrl,
    logoUrl,
    platformName,
  });
});
