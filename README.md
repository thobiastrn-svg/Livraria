# Minha Livraria

App pessoal para catalogar livros: estante visual, progresso de leitura, anotações e citações, sinopse e categorias automáticas (Google Books), datas de início e fim, meta anual, estatísticas, empréstimos, estantes personalizadas, leitura de código de barras e importação/exportação de planilha.

Funciona no navegador do celular e pode ser instalado na tela inicial (é um PWA).

- **Frontend:** React + TypeScript + Vite + Tailwind, publicado no GitHub Pages.
- **Banco de dados e login:** Supabase (plano gratuito).

---

## Configuração (uma vez só)

### 1. Criar o banco no Supabase

1. Crie uma conta em [supabase.com](https://supabase.com) e clique em **New project**. Guarde a senha do banco.
2. No menu lateral, abra **SQL Editor** → **New query**.
3. Copie todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql), cole e clique em **Run**.
   O script pode ser rodado de novo sem perder dados (use isso quando ele for atualizado).
4. Em **Project Settings → API** (ou **Data API**), copie:
   - **Project URL** (algo como `https://abcd.supabase.co`)
   - a chave **anon public** (ou **publishable key**)

   A chave `anon` pode ficar pública: quem protege os dados são as regras de segurança (RLS) criadas pelo script — cada pessoa só vê os próprios livros. **Nunca use a chave `service_role`.**

### 2. Ajustar o login no Supabase

Em **Authentication → URL Configuration**:

- **Site URL:** `https://thobiastrn-svg.github.io/Livraria/`
- Em **Redirect URLs**, adicione o mesmo endereço.

Opcional: em **Authentication → Sign In / Providers → Email**, desligue **Confirm email** se não quiser confirmar o e-mail ao criar a conta. Se deixar ligado, o link de confirmação vai levar ao endereço acima.

### 3. Configurar o GitHub

1. Coloque a URL e a chave pública do projeto no arquivo [`.env.production`](.env.production):
   - `VITE_SUPABASE_URL` = a Project URL
   - `VITE_SUPABASE_ANON_KEY` = a chave **anon public** / **publishable**

   Essas duas são públicas (vão dentro do app no navegador), então podem ficar no repositório. **Nunca** coloque ali a chave `service_role` ou `sb_secret`.
2. Em **Settings → Pages**, em **Source**, escolha **GitHub Actions**.
3. Junte (merge) a branch de desenvolvimento na `main`. Cada push na `main` publica o app automaticamente (aba **Actions**, fluxo “Publicar no GitHub Pages”). Para republicar sem mudar código, abra esse fluxo e clique em **Run workflow**.

O app fica em **https://thobiastrn-svg.github.io/Livraria/**.

### 4. Instalar no celular

- **iPhone (Safari):** botão Compartilhar → **Adicionar à Tela de Início**.
- **Android (Chrome):** menu ⋮ → **Instalar app** / **Adicionar à tela inicial**.

---

## Usando

- **Adicionar livro:** botão **+** → busque por título, autor ou ISBN, ou toque no ícone de câmera para ler o código de barras. Dá para cadastrar manualmente também.
- **Progresso:** na página do livro, use −10/+10 ou digite a página. Ao chegar na última página o livro vira “Lido” com a data de término.
- **Anotações e citações:** abas na página do livro; todas ficam reunidas em **Notas**.
- **Estante:** veja como lombadas (cor tirada da capa, espessura pelo número de páginas), capas, grade ou lista. Agrupe por status, categoria, autor, cor ou suas estantes. **Arrumar** deixa você ordenar os livros à mão.
- **Meta, estantes personalizadas, tema e planilha:** em **Ajustes** (ícone de perfil na tela inicial).
- **Importar:** aceita o CSV exportado do Goodreads e planilhas com colunas como Título, Autor, ISBN, Status, Páginas, Nota, Início e Fim.

---

## Rodando no computador (opcional)

Requer Node.js 20 ou mais novo.

```bash
cp .env.example .env   # preencha com a URL e a chave do Supabase
npm install
npm run dev
```

`npm run build` gera a versão final em `dist/`.

## Estrutura

```
src/
  pages/        telas (Início, Estante, Livro, Adicionar, Notas, Números, Ajustes, Login)
  components/   peças reutilizáveis (capa, formulário, scanner, navegação…)
  context/      login (AuthContext), dados (DataContext), avisos (ToastContext)
  lib/          Supabase, Google Books, CSV, datas, cores, estatísticas
supabase/schema.sql   tabelas e regras de segurança
prototipo/            protótipo visual estático usado no planejamento
```
