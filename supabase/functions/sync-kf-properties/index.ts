import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const EXTERNAL_SOURCE = "kfimoveis";
const DEFAULT_KF_URL = "https://fuoipsehqjnpafhqjnyo.supabase.co";
const DEFAULT_KF_WHATSAPP = "(13) 99782-6694";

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

function normalize(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function mapPropertyType(category: unknown, subtype: unknown, title: unknown): string {
  const haystack = `${normalize(category)} ${normalize(subtype)} ${normalize(title)}`;
  if (haystack.includes("cobertura")) return "cobertura";
  if (haystack.includes("kitnet") || haystack.includes("studio") || haystack.includes("flat") || haystack.includes("loft")) {
    return "studio";
  }
  if (haystack.includes("sobrado")) return "sobrado";
  if (haystack.includes("casa")) return "casa";
  if (haystack.includes("terreno") || haystack.includes("lote")) return "terreno";
  if (haystack.includes("galpao")) return "galpao";
  if (haystack.includes("comercial") || haystack.includes("sala ") || haystack.includes("loja")) return "sala_comercial";
  return "apartamento";
}

function mapPurpose(type: unknown, isLaunch: boolean): string {
  if (isLaunch) return "lancamento";
  const t = normalize(type);
  if (t.includes("alug") || t.includes("loca")) return "locacao";
  return "venda";
}

function isHttpUrl(url: unknown): url is string {
  return typeof url === "string" && (url.startsWith("https://") || url.startsWith("http://"));
}

function buildImageList(coverImage: unknown, images: unknown): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (u: unknown) => {
    if (!isHttpUrl(u)) return;
    const clean = u.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push(clean);
  };
  push(coverImage);
  if (Array.isArray(images)) {
    for (const img of images) push(img);
  }
  return out.slice(0, 40);
}

function buildFeaturesList(features: unknown): string[] {
  if (!Array.isArray(features)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of features) {
    const clean = String(raw ?? "").trim();
    if (!clean) continue;
    const key = normalize(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.slice(0, 40);
}

interface KfPropertyRow {
  id: string;
  reference_id?: string | null;
  title?: string | null;
  description?: string | null;
  description_preview?: string | null;
  price?: number | string | null;
  type?: string | null;
  category?: string | null;
  subtype?: string | null;
  status?: string | null;
  is_launch?: boolean | null;
  images?: unknown;
  cover_image?: string | null;
  city?: string | null;
  neighborhood?: string | null;
  state?: string | null;
  rooms?: number | string | null;
  suites?: number | string | null;
  bathrooms?: number | string | null;
  parking_spaces?: number | string | null;
  area?: number | string | null;
  area_total?: number | string | null;
  condo_fee?: number | string | null;
  features?: unknown;
  accepts_direct_financing?: boolean | null;
  accepts_financing?: boolean | null;
  accepts_mcmv?: boolean | null;
  down_payment?: number | string | null;
  accepts_exchange?: boolean | null;
  created_at?: string | null;
  last_edited_at?: string | null;
}

const PUBLIC_SELECT = [
  "id",
  "reference_id",
  "title",
  "description",
  "description_preview",
  "price",
  "type",
  "category",
  "subtype",
  "status",
  "is_launch",
  "images",
  "cover_image",
  "city",
  "neighborhood",
  "state",
  "rooms",
  "suites",
  "bathrooms",
  "parking_spaces",
  "area",
  "area_total",
  "condo_fee",
  "features",
  "accepts_direct_financing",
  "accepts_financing",
  "accepts_mcmv",
  "down_payment",
  "accepts_exchange",
  "created_at",
  "last_edited_at",
].join(",");

async function fetchAllKfAvailableProperties(kfUrl: string, kfAnonKey: string): Promise<KfPropertyRow[]> {
  const pageSize = 500;
  const maxRows = 5000;
  const all: KfPropertyRow[] = [];

  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const endpoint = `${kfUrl.replace(/\/+$/, "")}/rest/v1/properties?select=${encodeURIComponent(PUBLIC_SELECT)}&status=eq.disponivel&order=created_at.desc`;
    const reqHeaders: Record<string, string> = {
      apikey: kfAnonKey,
      Accept: "application/json",
      Range: `${offset}-${offset + pageSize - 1}`,
    };
    // Chaves novas sb_publishable_... NÃO devem ir no header Authorization: Bearer (somente JWTs legacy eyJ...)
    if (kfAnonKey.split(".").length === 3) {
      reqHeaders.Authorization = `Bearer ${kfAnonKey}`;
    }
    const res = await fetch(endpoint, {
      headers: reqHeaders,
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`Falha ao consultar Supabase KF Imóveis (HTTP ${res.status}): ${text.slice(0, 200)}`);
    }

    const batch = (await res.json().catch(() => [])) as KfPropertyRow[];
    if (!Array.isArray(batch) || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < pageSize) break;
  }

  return all;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  if (req.method !== "POST") {
    return json({ error: "Método não permitido." }, 405, req);
  }

  try {

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Ambiente Supabase não configurado." }, 500, req);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) {
    return json({ error: "Sessão não autenticada." }, 401, req);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: authData, error: authErr } = await adminClient.auth.getUser(jwt);
  if (authErr || !authData?.user) {
    return json({ error: "Token de autenticação inválido ou expirado." }, 401, req);
  }

  const { data: masterUser } = await adminClient
    .from("users")
    .select("id, name, role, status")
    .eq("auth_user_id", authData.user.id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!masterUser || masterUser.role !== "master" || masterUser.status !== "active") {
    return json({ error: "Apenas o Administrador Master pode sincronizar imóveis externos." }, 403, req);
  }

  const kfUrl = (Deno.env.get("KF_SUPABASE_URL") ?? DEFAULT_KF_URL).trim();
  const kfAnonKey = (Deno.env.get("KF_SUPABASE_ANON_KEY") ?? "").trim();
  const kfWhatsapp = (Deno.env.get("KF_SYNC_WHATSAPP") ?? DEFAULT_KF_WHATSAPP).trim() || DEFAULT_KF_WHATSAPP;

  if (!kfAnonKey) {
    return json(
      {
        error:
          "Secret KF_SUPABASE_ANON_KEY não configurado no Supabase (Edge Functions → Secrets). Adicione a chave pública (anon/publishable) do projeto kfimoveis e tente novamente.",
      },
      400,
      req,
    );
  }

    let kfRows: KfPropertyRow[] = [];
    try {
      kfRows = await fetchAllKfAvailableProperties(kfUrl, kfAnonKey);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao conectar ao banco externo.";
      console.error("[sync-kf-properties] upstream error:", msg);
      return json({ error: msg }, 400, req);
    }

  const { data: existingRows, error: existingErr } = await adminClient
    .from("properties")
    .select("id, code, external_source, external_id, created_by_user_id");

  if (existingErr) {
    return json({ error: `Erro ao ler imóveis locais: ${existingErr.message}` }, 500, req);
  }

  const existingByExternalId = new Map<string, { id: string; code: string }>();
  const existingByCode = new Map<string, { id: string; external_source: string | null; external_id: string | null; created_by_user_id: string }>();
  const usedCodes = new Set<string>();

  for (const row of existingRows ?? []) {
    const codeKey = String(row.code ?? "").trim().toUpperCase();
    if (codeKey) {
      usedCodes.add(codeKey);
      existingByCode.set(codeKey, {
        id: row.id,
        external_source: row.external_source,
        external_id: row.external_id,
        created_by_user_id: row.created_by_user_id,
      });
    }
    if (row.external_source === EXTERNAL_SOURCE && row.external_id) {
      existingByExternalId.set(String(row.external_id), { id: row.id, code: codeKey });
    }
  }

  const seenExternalIds = new Set<string>();
  const toInsert: Record<string, unknown>[] = [];
  const toUpdate: { id: string; payload: Record<string, unknown> }[] = [];
  let skipped = 0;

  for (const src of kfRows) {
    const extId = String(src.id ?? "").trim();
    if (!extId || seenExternalIds.has(extId)) {
      skipped += 1;
      continue;
    }
    seenExternalIds.add(extId);

    const rawRef = String(src.reference_id ?? "").trim().toUpperCase().replace(/\s+/g, "");
    const title = String(src.title ?? "").trim() || (rawRef ? `Imóvel ${rawRef}` : "Imóvel disponível");
    const description = String(src.description ?? src.description_preview ?? "").trim();
    const isLaunch = Boolean(src.is_launch);
    const propType = mapPropertyType(src.category, src.subtype, title);
    const purpose = mapPurpose(src.type, isLaunch);
    const status = isLaunch ? "lancamento" : "disponivel";
    const price = Math.max(0, Number(src.price) || 0);
    const condoFeeRaw = Number(src.condo_fee);
    const condoFee = Number.isFinite(condoFeeRaw) && condoFeeRaw > 0 ? condoFeeRaw : null;
    const areaMain = Number(src.area);
    const areaTotal = Number(src.area_total);
    const area = Number.isFinite(areaMain) && areaMain > 0 ? areaMain : Number.isFinite(areaTotal) && areaTotal > 0 ? areaTotal : 0;
    const bedrooms = Math.max(0, Math.trunc(Number(src.rooms) || 0));
    const suites = Math.max(0, Math.trunc(Number(src.suites) || 0));
    const bathrooms = Math.max(0, Math.trunc(Number(src.bathrooms) || 0));
    const parking = Math.max(0, Math.trunc(Number(src.parking_spaces) || 0));
    const downPaymentRaw = Number(src.down_payment);
    const downPayment = Number.isFinite(downPaymentRaw) && downPaymentRaw > 0 ? downPaymentRaw : null;
    const images = buildImageList(src.cover_image, src.images);
    const features = buildFeaturesList(src.features);
    const city = String(src.city ?? "").trim() || "Praia Grande";
    const neighborhood = String(src.neighborhood ?? "").trim() || "Centro";
    const state = (String(src.state ?? "").trim().toUpperCase() || "SP").slice(0, 2);

    const commonFields = {
      title,
      description,
      state,
      city,
      neighborhood,
      type: propType,
      purpose,
      price,
      condo_fee: condoFee,
      area,
      bedrooms,
      suites,
      bathrooms,
      parking,
      status,
      images,
      features,
      advertiser_whatsapp: kfWhatsapp,
      payment_direct_financing: Boolean(src.accepts_direct_financing),
      payment_bank_financing: Boolean(src.accepts_financing),
      payment_mcmv: Boolean(src.accepts_mcmv),
      direct_financing_down_payment: downPayment,
      accepts_exchange: Boolean(src.accepts_exchange),
      external_source: EXTERNAL_SOURCE,
      external_id: extId,
      updated_at: new Date().toISOString(),
    };

    // 1. Já vinculado por external_id
    const matchByExt = existingByExternalId.get(extId);
    if (matchByExt) {
      toUpdate.push({ id: matchByExt.id, payload: commonFields });
      continue;
    }

    // 2. Adoção limpa dos 12 imóveis KF já cadastrados antes (mesmo code KF... e do próprio Master, sem external_id ainda)
    if (rawRef) {
      const matchByCode = existingByCode.get(rawRef);
      if (
        matchByCode &&
        !matchByCode.external_id &&
        (matchByCode.external_source === null || matchByCode.external_source === EXTERNAL_SOURCE) &&
        matchByCode.created_by_user_id === masterUser.id
      ) {
        toUpdate.push({ id: matchByCode.id, payload: commonFields });
        existingByExternalId.set(extId, { id: matchByCode.id, code: rawRef });
        continue;
      }
    }

    // 3. Novo imóvel: garante código único sem colidir com ninguém
    let finalCode = rawRef && !usedCodes.has(rawRef) ? rawRef : `KF-${extId.slice(0, 8).toUpperCase()}`;
    if (usedCodes.has(finalCode)) {
      finalCode = `KF-${extId.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
    }
    usedCodes.add(finalCode);

    toInsert.push({
      ...commonFields,
      code: finalCode,
      created_by_user_id: masterUser.id,
      company_id: null,
      created_at: src.created_at || new Date().toISOString(),
    });
  }

  let insertedCount = 0;
  let updatedCount = 0;
  let removedCount = 0;
  const errors: string[] = [];

  // Inserções em lotes de 100
  for (let i = 0; i < toInsert.length; i += 100) {
    const chunk = toInsert.slice(i, i + 100);
    const { error } = await adminClient.from("properties").insert(chunk);
    if (error) {
      errors.push(`Lote insert ${i}: ${error.message}`);
    } else {
      insertedCount += chunk.length;
    }
  }

  // Atualizações em lotes paralelos de 15
  for (let i = 0; i < toUpdate.length; i += 15) {
    const chunk = toUpdate.slice(i, i + 15);
    const results = await Promise.all(
      chunk.map((item) => adminClient.from("properties").update(item.payload).eq("id", item.id)),
    );
    for (const r of results) {
      if (r.error) errors.push(`Update: ${r.error.message}`);
      else updatedCount += 1;
    }
  }

  // Remove APENAS imóveis sincronizados de kfimoveis que deixaram de estar 'disponivel' lá (NUNCA toca em imóveis próprios)
  const idsToRemove: string[] = [];
  for (const [extId, info] of existingByExternalId.entries()) {
    if (!seenExternalIds.has(extId)) {
      idsToRemove.push(info.id);
    }
  }

  if (idsToRemove.length > 0 && kfRows.length > 0) {
    for (let i = 0; i < idsToRemove.length; i += 50) {
      const chunk = idsToRemove.slice(i, i + 50);
      const { error } = await adminClient
        .from("properties")
        .delete()
        .in("id", chunk)
        .eq("external_source", EXTERNAL_SOURCE);
      if (error) errors.push(`Remove: ${error.message}`);
      else removedCount += chunk.length;
    }
  }

  await adminClient
    .from("audit_logs")
    .insert({
      actor_id: masterUser.id,
      actor_name: masterUser.name,
      actor_role: masterUser.role,
      action: "external_sync",
      entity: "properties",
      entity_id: EXTERNAL_SOURCE,
      summary: `Sincronização KF Imóveis: ${insertedCount} novos, ${updatedCount} atualizados, ${removedCount} removidos (${kfRows.length} disponíveis na origem).`,
    })
    .then(() => undefined, () => undefined);

  return json(
    {
      ok: errors.length === 0,
      source: EXTERNAL_SOURCE,
      fetched: kfRows.length,
      inserted: insertedCount,
      updated: updatedCount,
      removed: removedCount,
      skipped,
      errors: errors.slice(0, 5),
    },
    200,
    req,
  );
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Erro inesperado ao sincronizar imóveis externos." },
      500,
      req,
    );
  }
});
