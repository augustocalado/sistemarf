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

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Ambiente Supabase não configurado na Edge Function." }, 500, req);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return json({ error: "Token de autenticação ausente." }, 401, req);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Valida o JWT do chamador
  const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: authData, error: authErr } = await callerClient.auth.getUser();
  if (authErr || !authData.user) {
    return json({ error: "Sessão inválida ou expirada." }, 401, req);
  }

  // Confirma no banco que o chamador é Administrador Master ativo
  const { data: callerProfile } = await adminClient
    .from("users")
    .select("id, name, role, status")
    .or(`id.eq.${authData.user.id},auth_user_id.eq.${authData.user.id}`)
    .maybeSingle();

  if (!callerProfile || callerProfile.role !== "master" || callerProfile.status !== "active") {
    return json({ error: "Apenas o Administrador Master pode executar esta ação." }, 403, req);
  }

  const payload = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!payload) {
    return json({ error: "Corpo da requisição inválido." }, 400, req);
  }

  const action = String(payload.action ?? "create");

  if (action === "reset_password") {
    const targetUserId = String(payload.userId ?? "").trim();
    const newPassword = String(payload.newPassword ?? "").trim();
    const pwdErr = validateStrongPassword(newPassword);
    if (!targetUserId || pwdErr) {
      return json({ error: pwdErr || "Informe o usuário alvo." }, 400, req);
    }

    const { data: target } = await adminClient
      .from("users")
      .select("id, auth_user_id, email, name, role")
      .eq("id", targetUserId)
      .maybeSingle();

    if (!target) {
      return json({ error: "Usuário não encontrado." }, 404, req);
    }

    const authId = target.auth_user_id || target.id;
    const { error: updErr } = await adminClient.auth.admin.updateUserById(authId, {
      password: newPassword,
      email_confirm: true,
    });
    if (updErr) {
      return json({ error: updErr.message || "Não foi possível atualizar a senha." }, 400, req);
    }

    return json({ ok: true }, 200, req);
  }

  // Ação 2: Criar novo usuário (admin, broker ou company — nunca master)
  const role = String(payload.role ?? "").trim();
  if (!["admin", "broker", "company"].includes(role)) {
    return json({ error: "Perfil inválido. Use 'admin', 'broker' ou 'company'." }, 400, req);
  }

  const name = String(payload.name ?? "").trim();
  const email = String(payload.email ?? "").trim().toLowerCase();
  const password = String(payload.password ?? "").trim();
  const phone = String(payload.phone ?? "").trim();
  const city = String(payload.city ?? "").trim();
  const state = String(payload.state ?? "").trim().toUpperCase().slice(0, 2);
  const creci = payload.creci ? String(payload.creci).trim() : null;
  const specialty = payload.specialty ? String(payload.specialty).trim() : null;
  const companyIdInput = payload.companyId ? String(payload.companyId).trim() : null;
  const companyName = payload.companyName ? String(payload.companyName).trim() : "";
  const cnpj = payload.cnpj ? String(payload.cnpj).trim() : "";
  const status = ["active", "pending", "suspended"].includes(String(payload.status ?? "active"))
    ? String(payload.status ?? "active")
    : "active";
  const planIdInput = payload.planId ? String(payload.planId).trim() : null;

  if (name.length < 3) return json({ error: "Informe o nome completo (mín. 3 caracteres)." }, 400, req);
  if (!email.includes("@")) return json({ error: "Informe um e-mail válido." }, 400, req);
  const pwdErr = validateStrongPassword(password);
  if (pwdErr) return json({ error: pwdErr }, 400, req);

  // Verifica duplicidade
  const { data: existing } = await adminClient
    .from("users")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  if (existing) {
    return json({ error: "Já existe um usuário cadastrado com este e-mail." }, 409, req);
  }

  // Cria usuário no Supabase Auth já confirmado (sem precisar de e-mail SMTP)
  const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, role },
    app_metadata: { role },
  });

  if (createAuthErr || !createdAuth.user) {
    const msg = createAuthErr?.message || "Não foi possível criar a conta no Supabase Auth.";
    return json({ error: msg.includes("already") ? "Este e-mail já está em uso." : msg }, 400, req);
  }

  const newUserId = createdAuth.user.id;
  let companyId: string | null = companyIdInput || null;

  try {
    if (role === "company" && !companyId && companyName) {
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
          status: "active",
          plan_id: planIdInput || "plan_empresa",
        })
        .select("id")
        .single();
      if (compErr) throw compErr;
      companyId = company.id;
    }

    const userPlanId = role === "broker" ? (planIdInput || "plan_free") : null;

    const { data: createdProfile, error: profileErr } = await adminClient
      .from("users")
      .insert({
        id: newUserId,
        auth_user_id: newUserId,
        name,
        email,
        phone,
        role,
        creci,
        specialty,
        company_id: companyId,
        city,
        state,
        status,
        plan_id: userPlanId,
      })
      .select("*")
      .single();

    if (profileErr) throw profileErr;

    if (companyId) {
      await adminClient
        .from("company_members")
        .upsert(
          { company_id: companyId, user_id: newUserId, role: role === "company" ? "admin" : "broker" },
          { onConflict: "company_id,user_id" },
        );
    }

    if (role === "broker" || role === "company") {
      const resolvedPlanId = planIdInput || (role === "company" ? "plan_empresa" : "plan_free");
      const { data: plan } = await adminClient.from("plans").select("*").eq("id", resolvedPlanId).maybeSingle();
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
          holder_id: role === "company" ? (companyId as string) : newUserId,
          status: subStatus,
          cycle: "monthly",
          started_at: now.toISOString(),
          renews_at: renews.toISOString(),
          amount: Number(plan.price_monthly),
        });
      }
    }

    return json({ user: createdProfile }, 201, req);
  } catch (err) {
    // Rollback do auth user em caso de falha ao gravar perfil
    await adminClient.auth.admin.deleteUser(newUserId).catch(() => undefined);
    const message = err instanceof Error ? err.message : "Erro ao finalizar criação do usuário.";
    return json({ error: message }, 400, req);
  }
});
