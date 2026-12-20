import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://www.portallitoraneo.com.br",
  "https://portallitoraneo.com.br",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const RETENTION_DAYS = 5;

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

async function isSoleActiveCompanyMember(
  adminClient: ReturnType<typeof createClient>,
  companyId: string | null | undefined,
  userId: string,
): Promise<boolean> {
  if (!companyId) return false;
  const { count: otherUsers } = await adminClient
    .from("users")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .neq("id", userId)
    .is("deleted_at", null);

  return (otherUsers ?? 0) === 0;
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
    .is("deleted_at", null)
    .maybeSingle();

  if (!callerProfile || callerProfile.role !== "master" || callerProfile.status !== "active") {
    return json({ error: "Apenas o Administrador Master pode executar esta ação." }, 403, req);
  }

  const payload = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!payload) {
    return json({ error: "Corpo da requisição inválido." }, 400, req);
  }

  const action = String(payload.action ?? "create");

  // Ação 1: Excluir usuário — remove IMEDIATAMENTE do Supabase Auth, oculta tudo da vitrine
  // e agenda a exclusão definitiva de TODOS os registros ligados a ele após 5 dias via pg_cron.
  if (action === "delete_user") {
    const targetUserId = String(payload.userId ?? "").trim();
    if (!targetUserId) {
      return json({ error: "Informe o usuário a ser excluído." }, 400, req);
    }
    if (targetUserId === callerProfile.id || targetUserId === authData.user.id) {
      return json({ error: "Você não pode excluir sua própria conta." }, 400, req);
    }

    const { data: target } = await adminClient
      .from("users")
      .select("id, auth_user_id, email, role, company_id")
      .eq("id", targetUserId)
      .maybeSingle();

    const authId = target?.auth_user_id || target?.id || targetUserId;

    // 1. Remove imediatamente do Supabase Auth (não consegue mais autenticar)
    const { error: delAuthErr } = await adminClient.auth.admin.deleteUser(authId);
    if (delAuthErr && !delAuthErr.message?.toLowerCase().includes("not found")) {
      return json({ error: delAuthErr.message || "Erro ao excluir usuário no Supabase Auth." }, 400, req);
    }

    const now = new Date();
    const purgeDate = new Date(now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const nowIso = now.toISOString();
    const purgeAfterIso = purgeDate.toISOString();

    if (target) {
      // 2. Marca usuário em quarentena de 5 dias (libera o e-mail e oculta imediatamente imóveis)
      const { error: markErr } = await adminClient
        .from("users")
        .update({
          status: "suspended",
          auth_user_id: null,
          deleted_at: nowIso,
          purge_after: purgeAfterIso,
        })
        .eq("id", targetUserId);
      if (markErr) {
        return json({ error: markErr.message || "Erro ao agendar exclusão do usuário." }, 400, req);
      }

      // 3. Desativa imediatamente banners solicitados pelo usuário e cancela assinaturas
      await adminClient.from("promotional_banners").update({ active: false }).eq("requested_by_user_id", targetUserId);
      await adminClient
        .from("subscriptions")
        .update({ status: "canceled" })
        .eq("holder_type", "user")
        .eq("holder_id", targetUserId);

      // 4. Se era o único membro ativo da imobiliária, suspende imediatamente a imobiliária e sua assinatura
      const soleMember = await isSoleActiveCompanyMember(adminClient, target.company_id, targetUserId);
      if (soleMember && target.company_id) {
        await adminClient.from("companies").update({ status: "suspended" }).eq("id", target.company_id);
        await adminClient
          .from("subscriptions")
          .update({ status: "canceled" })
          .eq("holder_type", "company")
          .eq("holder_id", target.company_id);
      }
    }

    return json(
      {
        ok: true,
        deletedId: targetUserId,
        deletedAt: nowIso,
        purgeAfter: purgeAfterIso,
        retentionDays: RETENTION_DAYS,
      },
      200,
      req,
    );
  }

  // Ação 2: Purga imediata (opcional para Master limpar antes dos 5 dias)
  if (action === "purge_user_now") {
    const targetUserId = String(payload.userId ?? "").trim();
    if (!targetUserId) {
      return json({ error: "Informe o usuário a ser excluído definitivamente." }, 400, req);
    }
    if (targetUserId === callerProfile.id || targetUserId === authData.user.id) {
      return json({ error: "Você não pode excluir sua própria conta." }, 400, req);
    }

    const { data: target } = await adminClient
      .from("users")
      .select("id, auth_user_id, company_id, avatar_url")
      .eq("id", targetUserId)
      .maybeSingle();

    const authId = target?.auth_user_id || target?.id || targetUserId;
    await adminClient.auth.admin.deleteUser(authId).catch(() => undefined);

    if (target) {
      const companyId = target.company_id as string | null;
      const deleteCompany = await isSoleActiveCompanyMember(adminClient, companyId, targetUserId);

      // Coleta imóveis ligados ao usuário (e à empresa órfã)
      const { data: userProps } = await adminClient
        .from("properties")
        .select("id, images, pdf_url")
        .eq("created_by_user_id", targetUserId);

      let companyProps: Array<{ id: string; images?: string[]; pdf_url?: string | null }> = [];
      if (deleteCompany && companyId) {
        const { data } = await adminClient.from("properties").select("id, images, pdf_url").eq("company_id", companyId);
        companyProps = (data ?? []) as typeof companyProps;
      }

      const propMap = new Map<string, { images?: string[]; pdf_url?: string | null }>();
      for (const p of [...(userProps ?? []), ...companyProps]) {
        propMap.set(String(p.id), p);
      }
      const propIds = Array.from(propMap.keys());

      // Registra URLs externas de mídia para limpeza de storage
      const mediaUrls: string[] = [];
      if (typeof target.avatar_url === "string" && target.avatar_url.startsWith("http")) {
        mediaUrls.push(target.avatar_url);
      }
      for (const p of propMap.values()) {
        if (Array.isArray(p.images)) {
          for (const url of p.images) {
            if (typeof url === "string" && url.startsWith("http")) mediaUrls.push(url);
          }
        }
        if (typeof p.pdf_url === "string" && p.pdf_url.startsWith("http")) {
          mediaUrls.push(p.pdf_url);
        }
      }

      const { data: userBanners } = await adminClient
        .from("promotional_banners")
        .select("id, image_url")
        .eq("requested_by_user_id", targetUserId);
      for (const b of userBanners ?? []) {
        if (typeof b.image_url === "string" && b.image_url.startsWith("http")) mediaUrls.push(b.image_url);
      }

      const { data: userPdfs } = await adminClient
        .from("pdf_table_links")
        .select("id, pdf_url")
        .eq("created_by_user_id", targetUserId);
      for (const pdf of userPdfs ?? []) {
        if (typeof pdf.pdf_url === "string" && pdf.pdf_url.startsWith("http")) mediaUrls.push(pdf.pdf_url);
      }

      if (deleteCompany && companyId) {
        const { data: comp } = await adminClient.from("companies").select("logo_url").eq("id", companyId).maybeSingle();
        if (typeof comp?.logo_url === "string" && comp.logo_url.startsWith("http")) {
          mediaUrls.push(comp.logo_url);
        }
      }

      if (mediaUrls.length > 0) {
        const nowIso = new Date().toISOString();
        await adminClient.from("media_deletion_queue").insert(
          Array.from(new Set(mediaUrls)).map((media_url) => ({
            user_id: targetUserId,
            media_url,
            purge_after: nowIso,
          })),
        );
      }

      // Remove todos os registros ligados em ordem segura
      await adminClient.from("promotional_banners").delete().eq("requested_by_user_id", targetUserId);
      if (propIds.length > 0) {
        await adminClient.from("promotional_banners").delete().in("property_id", propIds);
      }
      await adminClient.from("property_imports").delete().eq("user_id", targetUserId);
      if (deleteCompany && companyId) {
        await adminClient.from("property_imports").delete().eq("company_id", companyId);
      }
      await adminClient.from("pdf_table_links").delete().eq("created_by_user_id", targetUserId);
      if (deleteCompany && companyId) {
        await adminClient.from("pdf_table_links").delete().eq("company_id", companyId);
      }
      await adminClient.from("price_history").delete().eq("user_id", targetUserId);
      await adminClient.from("favorites").delete().eq("user_id", targetUserId);
      await adminClient.from("search_history").delete().eq("user_id", targetUserId);
      if (propIds.length > 0) {
        await adminClient.from("properties").delete().in("id", propIds);
      }
      await adminClient.from("notifications").delete().eq("target_user_id", targetUserId);
      await adminClient.from("admin_messages").delete().eq("sender_id", targetUserId);
      await adminClient.from("payments").delete().eq("holder_id", targetUserId);
      await adminClient.from("subscriptions").delete().eq("holder_type", "user").eq("holder_id", targetUserId);
      if (deleteCompany && companyId) {
        await adminClient.from("payments").delete().eq("holder_id", companyId);
        await adminClient.from("subscriptions").delete().eq("holder_type", "company").eq("holder_id", companyId);
      }
      await adminClient.from("audit_logs").delete().eq("user_id", targetUserId);
      await adminClient.from("audit_logs").delete().eq("entity_id", targetUserId);
      await adminClient.from("company_members").delete().eq("user_id", targetUserId);
      await adminClient.from("users").delete().eq("id", targetUserId);
      if (deleteCompany && companyId) {
        await adminClient.from("companies").delete().eq("id", companyId);
      }
    }

    return json({ ok: true, purgedId: targetUserId }, 200, req);
  }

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
      .is("deleted_at", null)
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

  // Ação 4: Criar novo usuário (admin, broker ou company — nunca master)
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
  const instagramUrl = payload.instagramUrl ? String(payload.instagramUrl).trim().slice(0, 300) : "";
  const facebookUrl = payload.facebookUrl ? String(payload.facebookUrl).trim().slice(0, 300) : "";
  const tiktokUrl = payload.tiktokUrl ? String(payload.tiktokUrl).trim().slice(0, 300) : "";
  const status = ["active", "pending", "suspended"].includes(String(payload.status ?? "active"))
    ? String(payload.status ?? "active")
    : "active";
  const planIdInput = payload.planId ? String(payload.planId).trim() : null;

  if (name.length < 3) return json({ error: "Informe o nome completo (mín. 3 caracteres)." }, 400, req);
  if (!email.includes("@")) return json({ error: "Informe um e-mail válido." }, 400, req);
  const pwdErr = validateStrongPassword(password);
  if (pwdErr) return json({ error: pwdErr }, 400, req);

  // Verifica duplicidade apenas entre contas ativas/não excluídas
  const { data: existing } = await adminClient
    .from("users")
    .select("id")
    .ilike("email", email)
    .is("deleted_at", null)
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
          instagram_url: instagramUrl,
          facebook_url: facebookUrl,
          tiktok_url: tiktokUrl,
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
        instagram_url: instagramUrl,
        facebook_url: facebookUrl,
        tiktok_url: tiktokUrl,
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

      // Envia mensagem automática de boas-vindas ao novo corretor ou imobiliária
      const { data: settingsRow } = await adminClient
        .from("platform_settings")
        .select("data")
        .eq("id", "default")
        .maybeSingle();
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
            recipient_user_ids: [newUserId],
            sender_id: callerProfile.id,
            sender_name: welcome.senderName,
            read_by: [],
          })
          .then(() => undefined, () => undefined);

        await adminClient
          .from("notifications")
          .insert({
            role,
            target_user_id: newUserId,
            title: welcome.title,
            message: welcome.body,
            type: "success",
            href: role === "company" ? "/imobiliaria/mensagens" : "/corretor/mensagens",
            read_by: [],
          })
          .then(() => undefined, () => undefined);
      }
    }

    return json({ user: createdProfile }, 201, req);
  } catch (err) {
    await adminClient.auth.admin.deleteUser(newUserId).catch(() => undefined);
    const message = err instanceof Error ? err.message : "Erro ao finalizar criação do usuário.";
    return json({ error: message }, 400, req);
  }
});
