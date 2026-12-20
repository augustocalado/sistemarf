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

function validateStrongPassword(password: string): string | null {
  if (password.length < 8) return "A senha deve ter pelo menos 8 caracteres.";
  if (!/[A-ZÀ-ÖØ-Þ]/.test(password)) return "A senha deve conter pelo menos 1 letra maiúscula.";
  if (!/[a-zß-öø-ÿ]/.test(password)) return "A senha deve conter pelo menos 1 letra minúscula.";
  if (!/\d/.test(password)) return "A senha deve conter pelo menos 1 número.";
  if (!/[^a-zA-Z0-9\s]/.test(password)) return "A senha deve conter pelo menos 1 caractere especial ou acentuação (ex.: @, !, #, $).";
  return null;
}

async function verifyTurnstileIfConfigured(token: string, req: Request): Promise<string | null> {
  const secret = (Deno.env.get("TURNSTILE_SECRET") ?? "").trim();
  if (!secret) return null; // Ainda não ativado no servidor

  const expectedHostnames = new Set(
    (Deno.env.get("TURNSTILE_HOSTNAMES") ?? "www.portallitoraneo.com.br,portallitoraneo.com.br")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );

  if (!token || token.length > 2048 || expectedHostnames.size === 0) {
    return "Verificação de segurança (Cloudflare Turnstile) obrigatória.";
  }

  const forwarded = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "";
  const clientIp = forwarded.split(",")[0]?.trim() ?? "";

  try {
    const body = new URLSearchParams({ secret, response: token });
    if (clientIp) body.set("remoteip", clientIp);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body,
    });
    if (!res.ok) {
      return "Não foi possível validar a verificação de segurança. Tente novamente.";
    }
    const data = (await res.json().catch(() => null)) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    } | null;

    if (
      !data?.success ||
      data.action !== "signup" ||
      !expectedHostnames.has(String(data.hostname ?? "").toLowerCase())
    ) {
      return "Verificação anti-bot inválida ou expirada. Recarregue e tente novamente.";
    }
    return null;
  } catch {
    return "Falha ao validar a verificação anti-bot. Tente novamente.";
  }
}

const DEFAULT_WELCOME_TITLE = "Bem-vindo(a) ao Portal Litorâneo!";
const DEFAULT_WELCOME_BODY =
  "Olá, {nome}! Seja muito bem-vindo(a) ao {plataforma}.\n\nSua conta já está ativa e pronta para uso. Agora você pode cadastrar e divulgar seus imóveis, explorar oportunidades no litoral brasileiro e acompanhar tudo pelo seu painel.\n\nQualquer dúvida, nossa equipe está à disposição. Bons negócios!";

function buildWelcomeMessage(name: string, settings: Record<string, unknown> | null) {
  const first = name.trim().split(/\s+/)[0] || name.trim() || "corretor(a)";
  const fullName = name.trim() || first;
  const platform = String(settings?.platformName ?? "").trim() || "Portal Litorâneo";
  const rawTitle = String(settings?.welcomeMessageTitle ?? "").trim() || DEFAULT_WELCOME_TITLE;
  const rawBody = String(settings?.welcomeMessageBody ?? "").trim() || DEFAULT_WELCOME_BODY;
  const replaceTokens = (text: string) =>
    text
      .replace(/\{nome_completo\}/gi, fullName)
      .replace(/\{nome\}/gi, first)
      .replace(/\{plataforma\}/gi, platform);
  return {
    title: replaceTokens(rawTitle),
    body: replaceTokens(rawBody),
    senderName: `Equipe ${platform}`,
  };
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
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Ambiente Supabase não configurado." }, 500, req);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Verifica se o cadastro público está habilitado em platform_settings
  const { data: settingsRow } = await adminClient
    .from("platform_settings")
    .select("data")
    .eq("id", "default")
    .maybeSingle();

  const allowSignup = Boolean((settingsRow?.data as Record<string, unknown> | null)?.allowPublicSignup);
  if (!allowSignup) {
    return json({ error: "O cadastro público está desativado. Solicite acesso ao administrador." }, 403, req);
  }

  const payload = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!payload) {
    return json({ error: "Dados de cadastro inválidos." }, 400, req);
  }

  // Validação server-side Cloudflare Turnstile (fail-closed quando TURNSTILE_SECRET está configurado)
  const captchaToken = String(payload["cf-turnstile-response"] ?? payload.captchaToken ?? "").trim();
  const captchaError = await verifyTurnstileIfConfigured(captchaToken, req);
  if (captchaError) {
    return json({ error: captchaError }, 403, req);
  }

  // Segurança estrita: cadastro público NUNCA pode criar master ou admin
  const role = String(payload.role ?? "").trim();
  if (role !== "broker" && role !== "company") {
    return json({ error: "Perfil inválido para cadastro público. Escolha Corretor ou Imobiliária." }, 400, req);
  }

  const name = String(payload.name ?? "").trim();
  const email = String(payload.email ?? "").trim().toLowerCase();
  const phone = String(payload.phone ?? "").trim();
  const password = String(payload.password ?? "").trim();
  const city = String(payload.city ?? "").trim();
  const state = String(payload.state ?? "").trim().toUpperCase().slice(0, 2);
  const companyName = String(payload.companyName ?? "").trim();
  const cnpj = String(payload.cnpj ?? "").trim();
  const planId = String(payload.planId ?? (role === "company" ? "plan_empresa" : "plan_free")).trim();
  const instagramUrl = String(payload.instagramUrl ?? "").trim().slice(0, 300);
  const facebookUrl = String(payload.facebookUrl ?? "").trim().slice(0, 300);
  const tiktokUrl = String(payload.tiktokUrl ?? "").trim().slice(0, 300);

  if (name.length < 3) return json({ error: "Informe seu nome completo." }, 400, req);
  if (!email.includes("@")) return json({ error: "Informe um e-mail válido." }, 400, req);
  if (phone.length < 8) return json({ error: "Informe um telefone com DDD." }, 400, req);
  const pwdErr = validateStrongPassword(password);
  if (pwdErr) return json({ error: pwdErr }, 400, req);
  if (city.length < 2 || state.length !== 2) return json({ error: "Informe sua cidade e estado (UF)." }, 400, req);
  if (role === "company") {
    if (companyName.length < 3) return json({ error: "Informe o nome da imobiliária." }, 400, req);
    if (cnpj.replace(/\D/g, "").length !== 14) return json({ error: "Informe um CNPJ válido com 14 dígitos." }, 400, req);
  }

  const { data: existingUser } = await adminClient
    .from("users")
    .select("id")
    .ilike("email", email)
    .is("deleted_at", null)
    .maybeSingle();

  if (existingUser) {
    return json({ error: "Já existe uma conta cadastrada com este e-mail." }, 409, req);
  }

  // Cria conta já confirmada no Supabase Auth (evita bloqueio de SMTP/limite de e-mails de confirmação)
  const { data: createdAuth, error: authErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, role },
    app_metadata: { role },
  });

  if (authErr || !createdAuth.user) {
    const msg = authErr?.message || "Não foi possível criar a conta.";
    return json({ error: msg.includes("already") ? "Já existe uma conta cadastrada com este e-mail." : msg }, 400, req);
  }

  const userId = createdAuth.user.id;
  let companyId: string | null = null;

  try {
    if (role === "company") {
      const { data: company, error: compErr } = await adminClient
        .from("companies")
        .insert({
          name: companyName,
          cnpj,
          email,
          phone,
          city,
          state,
          address: "",
          instagram_url: instagramUrl,
          facebook_url: facebookUrl,
          tiktok_url: tiktokUrl,
          status: "active",
          plan_id: planId,
        })
        .select("id")
        .single();
      if (compErr) throw compErr;
      companyId = company.id;
    }

    const { error: userErr } = await adminClient.from("users").insert({
      id: userId,
      auth_user_id: userId,
      name,
      email,
      phone,
      role,
      company_id: companyId,
      city,
      state,
      instagram_url: instagramUrl,
      facebook_url: facebookUrl,
      tiktok_url: tiktokUrl,
      status: "active",
      plan_id: role === "broker" ? planId : null,
    });
    if (userErr) throw userErr;

    if (companyId) {
      await adminClient.from("company_members").insert({
        company_id: companyId,
        user_id: userId,
        role: "admin",
      });
    }

    const { data: plan } = await adminClient
      .from("plans")
      .select("*")
      .eq("id", planId)
      .eq("status", "active")
      .maybeSingle();

    if (plan) {
      const isPaid = Number(plan.price_monthly) > 0;
      const trialDays = Number(plan.trial_days) > 0 ? Number(plan.trial_days) : 0;
      const subStatus = isPaid && trialDays > 0 ? "trial" : "active";
      const now = new Date();
      const renews = new Date(now);
      renews.setDate(renews.getDate() + (subStatus === "trial" ? trialDays : 30));

      await adminClient.from("subscriptions").insert({
        plan_id: plan.id,
        holder_type: role === "company" ? "company" : "user",
        holder_id: role === "company" ? (companyId as string) : userId,
        status: subStatus,
        cycle: "monthly",
        started_at: now.toISOString(),
        renews_at: renews.toISOString(),
        amount: Number(plan.price_monthly),
      });
    }

    // Envia mensagem automática de boas-vindas (caixa de mensagens + popup + notificação)
    const settingsData = (settingsRow?.data as Record<string, unknown> | null) ?? null;
    if (settingsData?.welcomeMessageEnabled !== false) {
      const welcome = buildWelcomeMessage(name, settingsData);
      await adminClient
        .from("admin_messages")
        .insert({
          title: welcome.title,
          body: welcome.body,
          category: "comunicado",
          scope: "individual",
          recipient_user_ids: [userId],
          sender_id: null,
          sender_name: welcome.senderName,
          read_by: [],
        })
        .then(() => undefined, () => undefined);

      await adminClient
        .from("notifications")
        .insert({
          role,
          target_user_id: userId,
          title: welcome.title,
          message: welcome.body,
          type: "success",
          href: role === "company" ? "/imobiliaria/mensagens" : "/corretor/mensagens",
          read_by: [],
        })
        .then(() => undefined, () => undefined);
    }

    return json({ ok: true, userId }, 201, req);
  } catch (err) {
    await adminClient.auth.admin.deleteUser(userId).catch(() => undefined);
    const message = err instanceof Error ? err.message : "Erro ao finalizar o cadastro.";
    return json({ error: message }, 400, req);
  }
});
