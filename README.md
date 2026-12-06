# Minha Livraria

Aplicativo web para catalogar seus livros: sinopse, categorias, status de leitura,
datas de início/fim e anotações de leitura. Busca automática de dados do livro
via Google Books API.

**Stack:** HTML/CSS/JS puro (sem build) + [Supabase](https://supabase.com) (banco
de dados + autenticação) + GitHub Pages (hospedagem gratuita).

---

## Passo 1 — Criar o projeto no Supabase

1. Acesse https://supabase.com e crie uma conta gratuita (pode usar login com GitHub).
2. Clique em **New project**.
   - Escolha um nome (ex: `livraria`).
   - Defina uma senha de banco de dados (guarde-a, mas você não vai precisar dela no app).
   - Escolha a região mais próxima de você.
3. Aguarde o projeto ser criado (leva ~1 minuto).

## Passo 2 — Criar as tabelas

1. No menu lateral do Supabase, abra **SQL Editor**.
2. Clique em **New query**.
3. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql) deste
   repositório, cole no editor e clique em **Run**.
4. Isso cria as tabelas `books` e `notes`, já com as regras de segurança (cada
   usuário só vê os próprios livros).

## Passo 3 — Pegar as credenciais da API

1. No menu lateral, vá em **Project Settings** (ícone de engrenagem) → **API**.
2. Copie:
   - **Project URL**
   - **anon public key**

## Passo 4 — Configurar o app com suas credenciais

1. Edite o arquivo [`js/config.js`](js/config.js) neste repositório.
2. Substitua:
   ```js
   window.SUPABASE_CONFIG = {
     url: "COLOQUE_AQUI_A_SUPABASE_URL",
     anonKey: "COLOQUE_AQUI_A_SUPABASE_ANON_KEY",
   };
   ```
   pelos valores que você copiou no Passo 3.
3. Faça commit dessa alteração (pode editar direto pelo GitHub, no navegador,
   clicando no ícone de lápis no arquivo).

> A `anonKey` é uma chave pública por design — pode ficar neste arquivo mesmo o
> repositório sendo público. A segurança real vem das políticas de RLS criadas
> no Passo 2, que garantem que cada pessoa só acesse os próprios dados.

## Passo 5 — Publicar no GitHub Pages

Este repositório já inclui um workflow (`.github/workflows/pages.yml`) que publica
o site automaticamente a cada push na branch `main`. Só falta habilitar o Pages:

1. No GitHub, vá em **Settings** → **Pages** (menu lateral).
2. Em **Build and deployment** → **Source**, selecione **GitHub Actions**.
3. Faça um push para a branch `main` (ou vá em **Actions** → selecione o workflow
   "Deploy GitHub Pages" → **Run workflow**).
4. Após o workflow terminar (ícone verde), o link do seu site aparece em
   **Settings → Pages**, algo como:
   `https://thobiastrn-svg.github.io/Livraria/`

## Passo 6 — Confirmação de e-mail (opcional, recomendado)

Por padrão, o Supabase exige confirmação de e-mail ao criar conta. Isso é bom
para segurança. Se preferir pular isso (uso só por você):

1. No Supabase: **Authentication** → **Providers** → **Email**.
2. Desative **Confirm email**.

## Como usar o app

1. Acesse o link do GitHub Pages.
2. Na primeira vez, clique em **Criar conta**, informe e-mail e senha.
3. Clique em **Adicionar livro**:
   - Digite o título (ou ISBN) no campo de busca e pressione Enter.
   - Clique no resultado correto — capa, autor, sinopse e categoria são
     preenchidos automaticamente.
   - Ajuste o status (quero ler / lendo / lido / abandonado), datas de início e
     término, e nota.
   - Salve.
4. Clique em um livro da estante para editá-lo, adicionar anotações de leitura
   (pode adicionar várias ao longo do tempo) ou excluí-lo.
5. Use a busca e o filtro de status no topo para encontrar livros na sua estante.

---

## Estrutura do projeto

```
index.html              → página principal (login + app)
css/style.css            → estilos
js/config.js             → credenciais do Supabase (editar com suas chaves)
js/app.js                → lógica do app (autenticação, CRUD, busca de livros)
supabase/schema.sql      → script SQL para criar as tabelas no Supabase
.github/workflows/pages.yml → publica automaticamente no GitHub Pages
```

## Rodando localmente (opcional)

Não há build — basta abrir `index.html` num servidor estático simples, por exemplo:

```bash
python3 -m http.server 8000
```

E acessar `http://localhost:8000`.
