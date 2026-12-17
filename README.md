# Sistema FR

Plataforma imobiliária para corretores, imobiliárias e administração master.
Aplicação web em **React 19 + TypeScript + Vite + Tailwind CSS**, com roteamento
via `react-router-dom` e dados de demonstração persistidos no navegador.

## Perfis de acesso

- **Administrador Master** — `/master/dashboard`
- **Corretor** — `/corretor/dashboard`
- **Imobiliária** — `/imobiliaria/dashboard`

Na versão atual (`VITE_DATA_PROVIDER=mock`) os dados são de demonstração e
ficam no `localStorage` do navegador.

## Desenvolvimento local

Requisitos: Node.js `>=22.12` e npm.

```bash
npm install
npm run dev
```

O servidor sobe em `http://localhost:5173`.

Scripts disponíveis:

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento com HMR |
| `npm run build` | Verificação de tipos (`tsc -b`) e build de produção em `dist/` |
| `npm run preview` | Pré-visualiza o build de produção |
| `npm run lint` | Executa o Oxlint |

## Variáveis de ambiente

Copie `.env.example` para `.env.local` apenas quando for necessário configurar
algo diferente do padrão:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_DATA_PROVIDER=mock
```

Nenhuma credencial real deve ser versionada. O modo demonstração funciona sem
nenhuma variável definida.

## Deploy na Vercel

O projeto já está configurado para a Vercel via `vercel.json`:

- **Framework:** Vite
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Rewrites:** todas as rotas são redirecionadas para `/index.html`, para que
  o roteamento no cliente funcione ao recarregar páginas como `/login` ou
  `/master/dashboard`.

### Opção 1 — Importar o repositório na Vercel

1. Acesse [vercel.com/new](https://vercel.com/new).
2. Importe o repositório `augustocalado/sistemarf`.
3. Mantenha as configurações detectadas (Vite, `npm run build`, `dist`) e clique
   em **Deploy**.
4. A cada `push` na branch `main`, a Vercel gera um novo deploy de produção.

### Opção 2 — Vercel CLI

```bash
npm i -g vercel
vercel login
vercel        # deploy de preview
vercel --prod # deploy de produção
```

### Variáveis de ambiente na Vercel (opcional)

Em **Project Settings → Environment Variables**, adicione apenas se for sair do
modo demonstração:

| Variável | Valor |
| --- | --- |
| `VITE_DATA_PROVIDER` | `mock` |
| `VITE_SUPABASE_URL` | URL do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Chave pública (anon) do Supabase |

## Estrutura do projeto

```
src/
  components/     Componentes de UI, layout, gráficos e propriedades
  config/         Configuração de app, ambiente, navegação e permissões
  contexts/       Contextos de autenticação e notificações (toasts)
  hooks/          Hooks reutilizáveis
  pages/          Páginas por perfil (auth, master, broker, company, shared)
  repositories/   Interfaces e implementações (mock e Supabase)
  services/       Regras de negócio por domínio
  types/          Tipos TypeScript compartilhados
  utils/          Utilitários de formatação, exportação e imagens
public/           Arquivos estáticos (favicon, ícones)
```
