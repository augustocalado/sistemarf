# Infraestrutura: Supabase (Banco + Auth) + Cloudflare R2 (Arquivos)

Este guia descreve como ativar o **Sistema FR (Portal Litorâneo)** em produção usando:

- **Supabase** para banco de dados PostgreSQL, autenticação (JWT) e políticas de segurança (RLS);
- **Cloudflare R2 + Cloudflare Worker** para armazenar fotos de imóveis, avatares, logotipos, banners, ícones PWA e PDFs, com entrega CDN e **zero taxa de egress**.

---

## Arquitetura

```
Frontend (React/Vite na Vercel ou Cloudflare Pages)
  ├── Dados & Auth  ──► Supabase (PostgreSQL + RLS + Supabase Auth)
  └── Upload/Mídia  ──► Cloudflare Worker (valida JWT do Supabase)
                           └──► Cloudflare R2 Bucket (sistemafr-media)
                                  └──► CDN / Domínio público (ou /files/*)
```

> **Segurança:** Nenhuma chave secreta (`service_role` do Supabase ou chaves de acesso do R2) vai para o frontend. O navegador envia apenas a chave `anon` do Supabase e o token JWT do usuário logado para o Worker do Cloudflare.

---

## 1. Configurar o Supabase (Banco de dados e Auth)

1. Crie um projeto no [Supabase](https://supabase.com/dashboard).
2. Abra o **SQL Editor** e execute na ordem:
   1. `supabase/migrations/0001_initial_schema.sql` — cria as 21 tabelas, índices, triggers, funções RPC e políticas RLS.
   2. `supabase/seed.sql` — insere os 4 planos padrão (`plan_free`, `plan_pro`, `plan_empresa`, `plan_business`) e as configurações iniciais da plataforma.
3. Em **Authentication → Providers → Email**:
   - Mantenha o provedor Email habilitado.
   - Se quiser login imediato após o cadastro sem etapa de confirmação por e-mail, desative **Confirm email** (ou configure SMTP próprio para envio de confirmação).
4. Copie em **Project Settings → API**:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon / publishable key** (`VITE_SUPABASE_ANON_KEY`)
5. **Criar seu primeiro Administrador Master:**
   - Faça um cadastro normal na tela `/login` (aba **Criar conta**) com o seu e-mail.
   - Depois execute no SQL Editor do Supabase:

```sql
update public.users
set role = 'master', status = 'active'
where email = 'seu-email@dominio.com.br';
```

---

## 2. Configurar o Cloudflare R2 (Armazenamento de arquivos)

O projeto já inclui um Worker pronto em `cloudflare/r2-worker/`.

### 2.1. Criar o bucket R2

```bash
cd cloudflare/r2-worker
npm install
npx wrangler login
npx wrangler r2 bucket create sistemafr-media
```

### 2.2. Configurar o Worker (`cloudflare/r2-worker/wrangler.toml`)

Edite `[vars]` no arquivo `cloudflare/r2-worker/wrangler.toml`:

```toml
[vars]
ALLOWED_ORIGINS = "http://localhost:5173,https://seu-dominio.com.br"
PUBLIC_BASE_URL = "" # Opcional: ex. https://cdn.seu-dominio.com.br (se vincular domínio público no R2)
SUPABASE_URL = "https://SEU_PROJETO.supabase.co"
```

Defina a chave pública (`anon`) do Supabase como secret no Worker (usada para validar o JWT antes de aceitar uploads/exclusões):

```bash
npx wrangler secret put SUPABASE_ANON_KEY
```

### 2.3. Publicar o Worker

```bash
npm run deploy
```

O Wrangler exibirá a URL publicada, por exemplo:
`https://sistemafr-r2-media.<sua-conta>.workers.dev`

Teste a saúde do Worker acessando:
`https://sistemafr-r2-media.<sua-conta>.workers.dev/health`

> **Dica (Domínio customizado no R2):** Se quiser servir imagens diretamente de `https://cdn.seu-dominio.com.br` sem passar pela cota de requisições do Worker nas leituras, conecte um domínio customizado ao bucket `sistemafr-media` no painel da Cloudflare (**R2 → Bucket → Settings → Custom Domains**) e preencha `PUBLIC_BASE_URL` no `wrangler.toml` e `VITE_R2_PUBLIC_URL` no frontend.

---

## 3. Conectar o Frontend

Copie `.env.example` para `.env.local` (ou configure em **Vercel → Project Settings → Environment Variables**):

```env
# Supabase (Banco + Auth)
VITE_DATA_PROVIDER=supabase
VITE_SUPABASE_URL=https://SEU_PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sua_chave_anon_aqui

# Cloudflare R2 (Arquivos)
VITE_STORAGE_PROVIDER=cloudflare_r2
VITE_R2_UPLOAD_ENDPOINT=https://sistemafr-r2-media.sua-conta.workers.dev
VITE_R2_PUBLIC_URL=https://cdn.seu-dominio.com.br
```

> Se `VITE_R2_PUBLIC_URL` ficar vazio, o Worker serve os arquivos automaticamente em `<VITE_R2_UPLOAD_ENDPOINT>/files/<chave>` com cache CDN imutável (`max-age=31536000`).

---

## O que é armazenado em cada serviço

| Tipo de dado | Onde fica |
| --- | --- |
| Usuários, imobiliárias, equipe, construtoras, incorporadoras | **Supabase** (`users`, `companies`, `company_members`, `builders`, `developers`) |
| Imóveis, empreendimentos, histórico de preços, importações, links de PDF | **Supabase** (`properties`, `developments`, `price_history`, `property_imports`, `pdf_table_links`) |
| Planos, assinaturas, pagamentos, favoritos, buscas, auditoria, notificações, mensagens, banners, configurações, contatos | **Supabase** |
| Fotos dos imóveis (comprimidas em WebP/JPEG antes do upload) | **Cloudflare R2** (`properties/...`) |
| Fotos de perfil de corretores e logotipos de imobiliárias | **Cloudflare R2** (`avatars/...`, `companies/...`) |
| Artes de banners patrocinados | **Cloudflare R2** (`banners/...`) |
| Logotipo principal e ícone PWA da plataforma | **Cloudflare R2** (`branding/...`) |
| Tabelas / fichas em PDF enviadas pelo usuário | **Cloudflare R2** (`pdfs/...`) |
