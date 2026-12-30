-- =====================================================================
-- Minha Livraria — script completo do banco de dados (Supabase)
--
-- Como usar: Supabase Dashboard > SQL Editor > New query > cole tudo
-- e clique em "Run". O script pode ser executado mais de uma vez sem
-- apagar dados: ele só cria o que ainda não existe.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Função que mantém a coluna updated_at sempre atualizada
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Livros
-- ---------------------------------------------------------------------
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  authors text,
  isbn text,
  cover_url text,
  synopsis text,
  categories text[] not null default '{}',
  status text not null default 'quero_ler',
  rating smallint,
  start_date date,
  end_date date,
  created_at timestamptz not null default now()
);

-- Colunas adicionadas na versão 1.0 (seguro rodar de novo)
alter table public.books alter column user_id set default auth.uid();
alter table public.books add column if not exists format text not null default 'fisico';
alter table public.books add column if not exists pages integer;
alter table public.books add column if not exists current_page integer not null default 0;
alter table public.books add column if not exists publisher text;
alter table public.books add column if not exists published_year text;
alter table public.books add column if not exists purchase_place text;
alter table public.books add column if not exists loaned_to text;
alter table public.books add column if not exists loaned_at date;
alter table public.books add column if not exists spine_color text;
alter table public.books add column if not exists shelf_order integer;
alter table public.books add column if not exists updated_at timestamptz not null default now();
-- Versão 1.1: a frase que fica, escrita ao fechar o livro (colofão)
alter table public.books add column if not exists colophon text;
-- Versão 1.9: séries e sagas (ver o fim do script)
alter table public.books add column if not exists series_name text;
alter table public.books add column if not exists series_number numeric(6,2);
alter table public.books add column if not exists series_total integer;
-- Versão 2.0: lista de compras (status quero_comprar; ver o fim do script)
alter table public.books add column if not exists wish_price numeric(10,2);
alter table public.books add column if not exists wish_store text;
alter table public.books add column if not exists wish_price_at date;

alter table public.books drop constraint if exists books_status_check;
alter table public.books add constraint books_status_check
  check (status in ('quero_comprar', 'quero_ler', 'lendo', 'lido', 'abandonado'));

alter table public.books drop constraint if exists books_format_check;
alter table public.books add constraint books_format_check
  check (format in ('fisico', 'ebook', 'audiolivro'));

alter table public.books drop constraint if exists books_rating_check;
alter table public.books add constraint books_rating_check
  check (rating is null or rating between 0 and 5);

alter table public.books drop constraint if exists books_pages_check;
alter table public.books add constraint books_pages_check
  check ((pages is null or pages >= 0) and current_page >= 0);

drop trigger if exists books_set_updated_at on public.books;
create trigger books_set_updated_at
  before update on public.books
  for each row execute function public.set_updated_at();

create index if not exists books_user_id_idx on public.books(user_id);

-- ---------------------------------------------------------------------
-- Anotações e citações (várias por livro)
-- ---------------------------------------------------------------------
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.notes alter column user_id set default auth.uid();
alter table public.notes add column if not exists kind text not null default 'nota';
alter table public.notes add column if not exists page integer;

alter table public.notes drop constraint if exists notes_kind_check;
alter table public.notes add constraint notes_kind_check
  check (kind in ('nota', 'citacao'));

create index if not exists notes_user_id_idx on public.notes(user_id);
create index if not exists notes_book_id_idx on public.notes(book_id);

-- ---------------------------------------------------------------------
-- Estantes personalizadas (Favoritos, Clube do livro, ...)
-- ---------------------------------------------------------------------
create table if not exists public.shelves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.book_shelves (
  book_id uuid not null references public.books(id) on delete cascade,
  shelf_id uuid not null references public.shelves(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  primary key (book_id, shelf_id)
);

create index if not exists book_shelves_user_id_idx on public.book_shelves(user_id);

-- ---------------------------------------------------------------------
-- Meta de leitura por ano
-- ---------------------------------------------------------------------
create table if not exists public.goals (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year integer not null,
  target integer not null check (target > 0),
  primary key (user_id, year)
);

-- ---------------------------------------------------------------------
-- Dias em que houve leitura (para a sequência de dias seguidos)
-- ---------------------------------------------------------------------
create table if not exists public.reading_days (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  pages integer not null default 0,
  primary key (user_id, day)
);

-- ---------------------------------------------------------------------
-- Diário de leitura: cada vez que a página do livro avança
-- (versão 1.1; alimenta o diário na página do livro)
-- ---------------------------------------------------------------------
create table if not exists public.reading_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  day date not null default current_date,
  from_page integer not null default 0,
  to_page integer not null,
  created_at timestamptz not null default now(),
  check (from_page >= 0 and to_page >= from_page)
);

create index if not exists reading_log_user_id_idx on public.reading_log(user_id);
create index if not exists reading_log_book_id_idx on public.reading_log(book_id);

-- ---------------------------------------------------------------------
-- Segurança: cada pessoa só vê e altera os próprios dados
-- ---------------------------------------------------------------------
alter table public.books enable row level security;
alter table public.notes enable row level security;
alter table public.shelves enable row level security;
alter table public.book_shelves enable row level security;
alter table public.goals enable row level security;
alter table public.reading_days enable row level security;
alter table public.reading_log enable row level security;

-- Políticas antigas (versão inicial do projeto)
drop policy if exists "books_select_own" on public.books;
drop policy if exists "books_insert_own" on public.books;
drop policy if exists "books_update_own" on public.books;
drop policy if exists "books_delete_own" on public.books;
drop policy if exists "notes_select_own" on public.notes;
drop policy if exists "notes_insert_own" on public.notes;
drop policy if exists "notes_update_own" on public.notes;
drop policy if exists "notes_delete_own" on public.notes;

drop policy if exists "books_own" on public.books;
create policy "books_own" on public.books
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "notes_own" on public.notes;
create policy "notes_own" on public.notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "shelves_own" on public.shelves;
create policy "shelves_own" on public.shelves
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "book_shelves_own" on public.book_shelves;
create policy "book_shelves_own" on public.book_shelves
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "goals_own" on public.goals;
create policy "goals_own" on public.goals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "reading_days_own" on public.reading_days;
create policy "reading_days_own" on public.reading_days
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "reading_log_own" on public.reading_log;
create policy "reading_log_own" on public.reading_log
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- Permissões de acesso pela API
-- Projetos novos do Supabase não liberam as tabelas para usuários logados
-- automaticamente. As regras acima (RLS) continuam limitando cada pessoa
-- aos próprios dados; visitantes sem login (anon) não recebem acesso.
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.books,
  public.notes,
  public.shelves,
  public.book_shelves,
  public.goals,
  public.reading_days,
  public.reading_log
to authenticated;

-- =====================================================================
-- Versão 1.2 — Empréstimo entre contas
--
-- Você empresta um livro para alguém que também usa o app (procurando
-- pelo e-mail ou mandando um convite pelo WhatsApp). Ao aceitar, a
-- pessoa ganha uma cópia do livro na conta dela, onde marca o próprio
-- avanço, notas e citações. Quando devolve, a cópia continua com ela.
--
-- As contas continuam separadas: ninguém lê os livros do outro. Tudo o
-- que atravessa de uma conta para a outra passa pelas funções abaixo,
-- que conferem quem está pedindo antes de fazer qualquer coisa.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfil: o nome que aparece para os amigos e se dá para ser achado
-- pelo e-mail
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text,
  findable boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Empréstimos: o elo entre o livro de quem empresta e a cópia de quem
-- pegou emprestado
--   kind:   email (achou pelo e-mail), link (convite pelo WhatsApp),
--           nome (só anotou o nome de quem não usa o app)
--   status: convite → ativo → devolvendo → devolvido
--           (ou recusado / cancelado)
-- ---------------------------------------------------------------------
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  owner_book_id uuid references public.books(id) on delete set null,
  borrower_id uuid references auth.users(id) on delete set null,
  borrower_book_id uuid references public.books(id) on delete set null,
  kind text not null default 'nome',
  status text not null default 'convite',
  token text unique,
  share_progress boolean not null default false,
  owner_name text,
  borrower_name text,
  book_title text not null,
  book_authors text,
  book_cover text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  returned_at timestamptz,
  closed_at timestamptz,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.loans drop constraint if exists loans_kind_check;
alter table public.loans add constraint loans_kind_check
  check (kind in ('email', 'link', 'nome'));

alter table public.loans drop constraint if exists loans_status_check;
alter table public.loans add constraint loans_status_check
  check (status in ('convite', 'ativo', 'devolvendo', 'devolvido', 'recusado', 'cancelado'));

drop trigger if exists loans_set_updated_at on public.loans;
create trigger loans_set_updated_at
  before update on public.loans
  for each row execute function public.set_updated_at();

create index if not exists loans_owner_id_idx on public.loans(owner_id);
create index if not exists loans_borrower_id_idx on public.loans(borrower_id);
create index if not exists loans_owner_book_id_idx on public.loans(owner_book_id);

-- A cópia de quem pegou emprestado sabe de qual empréstimo veio
alter table public.books add column if not exists loan_id uuid references public.loans(id) on delete set null;

-- ---------------------------------------------------------------------
-- Segurança
-- Perfil: cada um mexe só no seu.
-- Empréstimos: cada um vê os empréstimos em que está (dos dois lados),
-- e ninguém altera direto: só pelas funções abaixo.
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.loans enable row level security;

drop policy if exists "profiles_own" on public.profiles;
create policy "profiles_own" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "loans_parties" on public.loans;
create policy "loans_parties" on public.loans
  for select using (auth.uid() = owner_id or auth.uid() = borrower_id);

grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.loans to authenticated;

-- ---------------------------------------------------------------------
-- Funções
-- ---------------------------------------------------------------------

-- O nome de uma pessoa para os amigos: o que ela escolheu no Perfil ou,
-- se não escolheu, o começo do e-mail
create or replace function public.reader_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(trim(p.display_name), ''), initcap(split_part(u.email, '@', 1)))
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = p_user;
$$;

-- Procura alguém pelo e-mail exato. Devolve só o nome, e só de quem
-- deixou ser encontrado.
create or replace function public.find_reader(p_email text)
returns table (id uuid, name text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  return query
    select u.id, public.reader_name(u.id)
    from auth.users u
    left join public.profiles p on p.id = u.id
    where lower(u.email) = lower(trim(p_email))
      and u.id <> auth.uid()
      and coalesce(p.findable, true)
    limit 1;
end;
$$;

-- Empresta um livro seu.
--   p_kind 'email': p_borrower é a pessoa achada pelo e-mail (convite no app dela)
--   p_kind 'link':  cria um convite com link, válido por 7 dias
--   p_kind 'nome':  só anota o nome (p_name) de quem não usa o app
create or replace function public.create_loan(p_book uuid, p_kind text, p_borrower uuid default null, p_name text default null)
returns public.loans
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  b public.books;
  l public.loans;
begin
  if me is null then raise exception 'Entre na sua conta.'; end if;
  select * into b from public.books where id = p_book and user_id = me;
  if not found then raise exception 'Livro não encontrado.'; end if;
  if b.loan_id is not null then raise exception 'Este livro foi emprestado a você; ele não pode ser emprestado de novo.'; end if;
  if b.loaned_to is not null or exists (
    select 1 from public.loans where owner_book_id = b.id and status in ('convite', 'ativo', 'devolvendo')
  ) then
    raise exception 'Este livro já está emprestado ou com um convite aberto.';
  end if;

  if p_kind = 'email' then
    if p_borrower is null or p_borrower = me or not exists (select 1 from auth.users where id = p_borrower) then
      raise exception 'Pessoa não encontrada.';
    end if;
    insert into public.loans (owner_id, owner_book_id, borrower_id, kind, status, owner_name, borrower_name, book_title, book_authors, book_cover)
    values (me, b.id, p_borrower, 'email', 'convite', public.reader_name(me), public.reader_name(p_borrower), b.title, b.authors, b.cover_url)
    returning * into l;
  elsif p_kind = 'link' then
    insert into public.loans (owner_id, owner_book_id, kind, status, token, expires_at, owner_name, book_title, book_authors, book_cover)
    values (me, b.id, 'link', 'convite', substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), now() + interval '7 days',
            public.reader_name(me), b.title, b.authors, b.cover_url)
    returning * into l;
  elsif p_kind = 'nome' then
    if coalesce(trim(p_name), '') = '' then raise exception 'Digite para quem você emprestou.'; end if;
    insert into public.loans (owner_id, owner_book_id, kind, status, owner_name, borrower_name, book_title, book_authors, book_cover, accepted_at)
    values (me, b.id, 'nome', 'ativo', public.reader_name(me), trim(p_name), b.title, b.authors, b.cover_url, now())
    returning * into l;
    update public.books set loaned_to = trim(p_name), loaned_at = current_date where id = b.id;
  else
    raise exception 'Tipo de empréstimo inválido.';
  end if;
  return l;
end;
$$;

-- O que aparece para quem abre um link de convite
create or replace function public.loan_invite(p_token text)
returns table (id uuid, owner_name text, book_title text, book_authors text, book_cover text, pages integer,
               status text, expired boolean, own boolean, accepted_by_me boolean, borrower_book_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  return query
    select l.id, l.owner_name, l.book_title, l.book_authors, l.book_cover, b.pages,
           l.status, (l.expires_at is not null and l.expires_at < now()), l.owner_id = auth.uid(),
           l.borrower_id = auth.uid(), case when l.borrower_id = auth.uid() then l.borrower_book_id end
    from public.loans l
    left join public.books b on b.id = l.owner_book_id
    where l.token = p_token;
end;
$$;

-- Versão 1.3: o mesmo livro escrito de jeitos diferentes ("O Príncipe Cruel",
-- "o principe cruel") vira uma chave só, sem acentos, maiúsculas nem pontuação
create or replace function public.book_key(p_text text)
returns text
language sql
immutable
as $$
  select regexp_replace(
    lower(translate(coalesce(p_text, ''),
      'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
      'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')),
    '[^a-z0-9]', '', 'g');
$$;

-- Aceita um convite.
-- Se você já tem o livro na estante (mesmo ISBN, ou mesmo título e mesmo
-- autor), o empréstimo se liga a esse livro: o seu status, avanço e notas
-- continuam como estão, e só o que estiver faltando (capa, sinopse,
-- páginas...) é completado. Se não tem, cria a cópia na sua conta.
create or replace function public.accept_loan(p_loan uuid, p_share boolean default true)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  l public.loans;
  b public.books;
  mine public.books;
  new_id uuid;
  who text;
begin
  if me is null then raise exception 'Entre na sua conta.'; end if;
  select * into l from public.loans where id = p_loan for update;
  if not found or l.status <> 'convite' then raise exception 'Este convite não está mais aberto.'; end if;
  if l.owner_id = me then raise exception 'Este convite é seu.'; end if;
  if l.kind = 'email' and l.borrower_id is distinct from me then raise exception 'Este convite é para outra pessoa.'; end if;
  if l.kind = 'link' and l.expires_at is not null and l.expires_at < now() then raise exception 'Este convite expirou.'; end if;
  select * into b from public.books where id = l.owner_book_id;
  if not found then raise exception 'O livro deste convite não existe mais.'; end if;

  -- o mesmo livro já na sua estante (e que não veio de outro empréstimo)
  select * into mine
    from public.books x
   where x.user_id = me
     and x.loan_id is null
     and (
       (nullif(regexp_replace(coalesce(x.isbn, ''), '[^0-9Xx]', '', 'g'), '') is not null
        and regexp_replace(x.isbn, '[^0-9Xx]', '', 'g') = regexp_replace(coalesce(b.isbn, ''), '[^0-9Xx]', '', 'g'))
       or (
         public.book_key(x.title) = public.book_key(b.title)
         and (public.book_key(x.authors) = '' or public.book_key(b.authors) = ''
              or public.book_key(split_part(x.authors, ',', 1)) = public.book_key(split_part(b.authors, ',', 1)))
       )
     )
   order by (x.status = 'quero_ler') desc, x.created_at
   limit 1;

  if found then
    update public.books
       set loan_id = l.id,
           cover_url = coalesce(nullif(cover_url, ''), b.cover_url),
           synopsis = coalesce(nullif(synopsis, ''), b.synopsis),
           categories = case when coalesce(array_length(categories, 1), 0) = 0 then b.categories else categories end,
           pages = coalesce(pages, b.pages),
           isbn = coalesce(nullif(isbn, ''), b.isbn),
           publisher = coalesce(nullif(publisher, ''), b.publisher),
           published_year = coalesce(nullif(published_year, ''), b.published_year),
           spine_color = coalesce(spine_color, b.spine_color),
           purchase_place = coalesce(nullif(purchase_place, ''), nullif(b.purchase_place, '')),
           series_name = coalesce(nullif(series_name, ''), nullif(b.series_name, '')),
           series_number = coalesce(series_number, b.series_number),
           series_total = coalesce(series_total, b.series_total)
     where id = mine.id;
    new_id := mine.id;
  else
    insert into public.books (user_id, title, authors, isbn, cover_url, synopsis, categories, status, format, pages, current_page,
                              publisher, published_year, spine_color, purchase_place, series_name, series_number, series_total,
                              shelf_order, loan_id)
    values (me, b.title, b.authors, b.isbn, b.cover_url, b.synopsis, b.categories, 'quero_ler', b.format, b.pages, 0,
            b.publisher, b.published_year, b.spine_color, nullif(b.purchase_place, ''),
            nullif(b.series_name, ''), b.series_number, b.series_total,
            (select coalesce(max(shelf_order), 0) + 1 from public.books where user_id = me), l.id)
    returning id into new_id;
  end if;

  who := public.reader_name(me);
  update public.loans
     set status = 'ativo', borrower_id = me, borrower_book_id = new_id, borrower_name = who,
         share_progress = coalesce(p_share, true), accepted_at = now()
   where id = l.id;
  update public.books set loaned_to = who, loaned_at = current_date where id = b.id;
  return new_id;
end;
$$;

-- Recusa um convite
create or replace function public.decline_loan(p_loan uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  l public.loans;
begin
  select * into l from public.loans where id = p_loan for update;
  if not found or l.status <> 'convite' or l.owner_id = me or (l.kind = 'email' and l.borrower_id is distinct from me) then
    raise exception 'Este convite não está mais aberto.';
  end if;
  update public.loans set status = 'recusado', borrower_id = me, borrower_name = public.reader_name(me), closed_at = now() where id = l.id;
end;
$$;

-- Quem emprestou cancela um convite que ninguém aceitou ainda
create or replace function public.cancel_loan(p_loan uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.loans set status = 'cancelado', closed_at = now()
   where id = p_loan and owner_id = auth.uid() and status = 'convite';
  if not found then raise exception 'Este convite não está mais aberto.'; end if;
end;
$$;

-- Quem pegou emprestado avisa que devolveu
create or replace function public.return_loan(p_loan uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.loans set status = 'devolvendo', returned_at = now()
   where id = p_loan and borrower_id = auth.uid() and status = 'ativo';
  if not found then raise exception 'Este empréstimo não está ativo.'; end if;
end;
$$;

-- Quem emprestou confirma que recebeu de volta (ou marca sozinho)
create or replace function public.confirm_return(p_loan uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.loans;
begin
  update public.loans set status = 'devolvido', returned_at = coalesce(returned_at, now()), closed_at = now()
   where id = p_loan and owner_id = auth.uid() and status in ('ativo', 'devolvendo')
   returning * into l;
  if not found then raise exception 'Este empréstimo não está ativo.'; end if;
  update public.books set loaned_to = null, loaned_at = null where id = l.owner_book_id and user_id = auth.uid();
end;
$$;

-- Quem emprestou diz que ainda não recebeu de volta
create or replace function public.deny_return(p_loan uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.loans set status = 'ativo', returned_at = null
   where id = p_loan and owner_id = auth.uid() and status = 'devolvendo';
  if not found then raise exception 'Este empréstimo não está esperando confirmação.'; end if;
end;
$$;

-- Quem pegou emprestado liga ou desliga o avanço visível para o dono
create or replace function public.set_loan_share(p_loan uuid, p_share boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.loans set share_progress = p_share where id = p_loan and borrower_id = auth.uid();
  if not found then raise exception 'Empréstimo não encontrado.'; end if;
end;
$$;

-- Para quem emprestou: em que pé está a leitura de quem pegou,
-- só quando a pessoa deixou mostrar
create or replace function public.lent_progress()
returns table (loan_id uuid, status text, current_page integer, pages integer, start_date date, end_date date)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, b.status, b.current_page, b.pages, b.start_date, b.end_date
  from public.loans l
  join public.books b on b.id = l.borrower_book_id
  where l.owner_id = auth.uid() and l.share_progress;
$$;

revoke all on function public.reader_name(uuid) from public, anon;
revoke all on function public.book_key(text) from public, anon;
revoke all on function public.find_reader(text) from public, anon;
revoke all on function public.create_loan(uuid, text, uuid, text) from public, anon;
revoke all on function public.loan_invite(text) from public, anon;
revoke all on function public.accept_loan(uuid, boolean) from public, anon;
revoke all on function public.decline_loan(uuid) from public, anon;
revoke all on function public.cancel_loan(uuid) from public, anon;
revoke all on function public.return_loan(uuid) from public, anon;
revoke all on function public.confirm_return(uuid) from public, anon;
revoke all on function public.deny_return(uuid) from public, anon;
revoke all on function public.set_loan_share(uuid, boolean) from public, anon;
revoke all on function public.lent_progress() from public, anon;

grant execute on function public.find_reader(text) to authenticated;
grant execute on function public.create_loan(uuid, text, uuid, text) to authenticated;
grant execute on function public.loan_invite(text) to authenticated;
grant execute on function public.accept_loan(uuid, boolean) to authenticated;
grant execute on function public.decline_loan(uuid) to authenticated;
grant execute on function public.cancel_loan(uuid) to authenticated;
grant execute on function public.return_loan(uuid) to authenticated;
grant execute on function public.confirm_return(uuid) to authenticated;
grant execute on function public.deny_return(uuid) to authenticated;
grant execute on function public.set_loan_share(uuid, boolean) to authenticated;
grant execute on function public.lent_progress() to authenticated;

-- =====================================================================
-- Versão 1.4: o que o dono completa no livro chega à cópia emprestada
--
-- Quando o dono preenche um dado do livro (capa, sinopse, gêneros,
-- páginas, ISBN, editora, ano, cor da lombada e, desde a versão 1.6,
-- onde foi comprado ou de quem foi ganho), a cópia de quem pegou
-- emprestado recebe o mesmo dado, só onde ela ainda está vazia. Vale
-- durante o empréstimo e depois da devolução. Avanço, status, nota,
-- anotações e citações nunca passam de uma conta para a outra.
-- =====================================================================
create or replace function public.share_book_details()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- só a mudança feita pelo dono; a cópia atualizada aqui não repassa nada
  if pg_trigger_depth() > 1 then return new; end if;

  update public.books c
     set cover_url = coalesce(nullif(c.cover_url, ''), nullif(new.cover_url, '')),
         synopsis = coalesce(nullif(c.synopsis, ''), nullif(new.synopsis, '')),
         categories = case when coalesce(array_length(c.categories, 1), 0) = 0 then new.categories else c.categories end,
         pages = coalesce(c.pages, new.pages),
         isbn = coalesce(nullif(c.isbn, ''), nullif(new.isbn, '')),
         publisher = coalesce(nullif(c.publisher, ''), nullif(new.publisher, '')),
         published_year = coalesce(nullif(c.published_year, ''), nullif(new.published_year, '')),
         spine_color = coalesce(c.spine_color, new.spine_color),
         purchase_place = coalesce(nullif(c.purchase_place, ''), nullif(new.purchase_place, '')),
         series_name = coalesce(nullif(c.series_name, ''), nullif(new.series_name, '')),
         series_number = coalesce(c.series_number, new.series_number),
         series_total = coalesce(c.series_total, new.series_total)
    from public.loans l
   where l.owner_book_id = new.id
     and l.owner_id = new.user_id
     and l.borrower_book_id = c.id
     and l.status in ('ativo', 'devolvendo', 'devolvido')
     and (
       (nullif(c.cover_url, '') is null and nullif(new.cover_url, '') is not null)
       or (nullif(c.synopsis, '') is null and nullif(new.synopsis, '') is not null)
       or (coalesce(array_length(c.categories, 1), 0) = 0 and coalesce(array_length(new.categories, 1), 0) > 0)
       or (c.pages is null and new.pages is not null)
       or (nullif(c.isbn, '') is null and nullif(new.isbn, '') is not null)
       or (nullif(c.publisher, '') is null and nullif(new.publisher, '') is not null)
       or (nullif(c.published_year, '') is null and nullif(new.published_year, '') is not null)
       or (c.spine_color is null and new.spine_color is not null)
       or (nullif(c.purchase_place, '') is null and nullif(new.purchase_place, '') is not null)
       or (nullif(c.series_name, '') is null and nullif(new.series_name, '') is not null)
       or (c.series_number is null and new.series_number is not null)
       or (c.series_total is null and new.series_total is not null)
     );

  -- a capa guardada no empréstimo, para o convite e os avisos
  if nullif(new.cover_url, '') is not null then
    update public.loans
       set book_cover = new.cover_url
     where owner_book_id = new.id and owner_id = new.user_id and nullif(book_cover, '') is null;
  end if;
  return new;
end;
$$;

revoke all on function public.share_book_details() from public, anon, authenticated;

drop trigger if exists books_share_details on public.books;
create trigger books_share_details
  after update of cover_url, synopsis, categories, pages, isbn, publisher, published_year, spine_color, purchase_place,
                  series_name, series_number, series_total on public.books
  for each row execute function public.share_book_details();

-- =====================================================================
-- Versão 1.5: atualização em tempo real
--
-- O app de quem pegou emprestado recebe na hora o que o dono completa
-- no livro, e os dois lados veem convites e devoluções sem sair do app.
-- Cada pessoa só recebe as mudanças das linhas que ela já pode ver.
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'books') then
      alter publication supabase_realtime add table public.books;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'loans') then
      alter publication supabase_realtime add table public.loans;
    end if;
  end if;
end $$;

-- =====================================================================
-- Versão 1.6: onde o dono comprou o livro (ou de quem ganhou) também vai
-- para a cópia emprestada. As funções acima já incluem esse campo; aqui
-- as cópias de empréstimos já aceitos recebem o dado, só onde está vazio.
-- =====================================================================
update public.books c
   set purchase_place = o.purchase_place
  from public.loans l
  join public.books o on o.id = l.owner_book_id
 where l.borrower_book_id = c.id
   and l.status in ('ativo', 'devolvendo', 'devolvido')
   and nullif(c.purchase_place, '') is null
   and nullif(o.purchase_place, '') is not null;

-- =====================================================================
-- Versão 1.7: capas da Amazon no tamanho original, sem o quadrado branco
--
-- Endereços como …/images/W/<código temporário>/images/I/<id>._AC_UF350,350_….jpg
-- viram …/images/I/<id>.jpg (a imagem original, grande e sem bordas).
-- Os endereços antigos ficam guardados em cover_url_backup, para desfazer
-- se for preciso. O app faz a mesma limpeza ao salvar uma capa nova.
-- =====================================================================
create table if not exists public.cover_url_backup (
  book_id uuid primary key references public.books(id) on delete cascade,
  old_url text not null,
  saved_at timestamptz not null default now()
);
alter table public.cover_url_backup enable row level security;  -- sem políticas: só o painel do Supabase lê

insert into public.cover_url_backup (book_id, old_url)
select id, cover_url
  from public.books
 where cover_url ~ '^https?://(m\.media-amazon\.com|images-[a-z]{2}\.ssl-images-amazon\.com)/images/(W/[^/]+/)?(images/)?I/[A-Za-z0-9+%-]+\.[^/]+$'
   and cover_url !~ '^https://m\.media-amazon\.com/images/I/[A-Za-z0-9+%-]+\.jpg$'
on conflict (book_id) do nothing;

update public.books
   set cover_url = regexp_replace(cover_url,
         '^https?://(m\.media-amazon\.com|images-[a-z]{2}\.ssl-images-amazon\.com)/images/(W/[^/]+/)?(images/)?I/([A-Za-z0-9+%-]+)\.[^/]+$',
         'https://m.media-amazon.com/images/I/\4.jpg')
 where cover_url ~ '^https?://(m\.media-amazon\.com|images-[a-z]{2}\.ssl-images-amazon\.com)/images/(W/[^/]+/)?(images/)?I/[A-Za-z0-9+%-]+\.[^/]+$'
   and cover_url !~ '^https://m\.media-amazon\.com/images/I/[A-Za-z0-9+%-]+\.jpg$';

-- =====================================================================
-- Versão 1.8: cópia das capas no armazenamento do app
--
-- Cada capa é baixada (função cover-fetch), tratada no aparelho (sem
-- bordas brancas, até 600 × 900) e guardada na pasta "covers", dentro de
-- uma subpasta com o id de quem é dono. A pasta é de leitura pública pelo
-- endereço exato da imagem, mas ninguém lista a pasta de outra pessoa, e
-- só a própria pessoa grava ou apaga as suas capas.
--
-- A função cover-fetch fica em supabase/functions/cover-fetch/index.ts.
-- =====================================================================
alter table public.books add column if not exists cover_original text;     -- de onde a capa veio
alter table public.books add column if not exists cover_w integer;         -- tamanho da imagem guardada (sem bordas)
alter table public.books add column if not exists cover_h integer;
alter table public.books add column if not exists cover_fail_at timestamptz;  -- última vez que a cópia não deu certo

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "covers_own_select" on storage.objects;
create policy "covers_own_select" on storage.objects for select to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "covers_own_insert" on storage.objects;
create policy "covers_own_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "covers_own_update" on storage.objects;
create policy "covers_own_update" on storage.objects for update to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "covers_own_delete" on storage.objects;
create policy "covers_own_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Versão 1.9: séries e sagas
--
-- Cada livro pode dizer de qual série é (series_name), o número dele na
-- série (series_number, aceita frações como 0,5 para contos e prelúdios)
-- e quantos volumes a série tem (series_total, opcional, igual em todos
-- os livros da mesma série). Livros com o mesmo nome de série, sem
-- diferença de maiúsculas e acentos, formam a série.
-- As colunas são criadas no começo do script (seção de Livros). Série,
-- número e total também vão para a cópia de quem pegou o livro emprestado
-- (funções accept_loan e share_book_details, acima).
-- =====================================================================
alter table public.books drop constraint if exists books_series_number_check;
alter table public.books add constraint books_series_number_check
  check (series_number is null or (series_number >= 0 and series_number < 10000));
alter table public.books drop constraint if exists books_series_total_check;
alter table public.books add constraint books_series_total_check
  check (series_total is null or (series_total between 1 and 500));
create index if not exists books_user_series_idx on public.books (user_id, lower(series_name)) where series_name is not null;

-- cópias de empréstimos já aceitos recebem a série do livro do dono, só onde está vazio
update public.books c
   set series_name = coalesce(nullif(c.series_name, ''), o.series_name),
       series_number = coalesce(c.series_number, o.series_number),
       series_total = coalesce(c.series_total, o.series_total)
  from public.loans l
  join public.books o on o.id = l.owner_book_id
 where l.borrower_book_id = c.id
   and l.status in ('ativo', 'devolvendo', 'devolvido')
   and nullif(o.series_name, '') is not null
   and (nullif(c.series_name, '') is null or c.series_number is null or c.series_total is null);

-- =====================================================================
-- Versão 2.0: Quero comprar e lembrete de leitura
--
-- Quero comprar: livros que você ainda não tem. O status quero_comprar
-- entra na regra de status dos livros (seção de Livros, no começo do
-- script), com três colunas opcionais: o preço que você viu (wish_price),
-- quando viu (wish_price_at) e onde comprar (wish_store). Ao tocar em
-- "Comprei", o livro passa para quero_ler e a loja vai para "Onde comprei".
--
-- Lembrete de leitura: um aviso por dia no celular, no horário e nos
-- dias que você escolhe em Ajustes. O perfil guarda as escolhas; cada
-- aparelho que aceitou receber avisos fica em push_subscriptions. A cada
-- 5 minutos o banco chama a função reading-reminder
-- (supabase/functions/reading-reminder/index.ts), que manda o aviso para
-- quem está no horário. A senha que o banco usa para chamar a função fica
-- guardada no cofre do Supabase (Vault) com o nome reminder_cron_secret,
-- criada à parte e nunca escrita neste script.
-- =====================================================================
alter table public.books drop constraint if exists books_wish_price_check;
alter table public.books add constraint books_wish_price_check check (wish_price is null or wish_price >= 0);

alter table public.profiles add column if not exists reminder_on boolean not null default false;
alter table public.profiles add column if not exists reminder_time time not null default '21:30';
alter table public.profiles add column if not exists reminder_days smallint[] not null default '{0,1,2,3,4,5,6}';  -- 0 = domingo
alter table public.profiles add column if not exists reminder_skip_read boolean not null default true;
alter table public.profiles add column if not exists reminder_tz text not null default 'America/Sao_Paulo';
alter table public.profiles add column if not exists reminder_last date;  -- último dia (no fuso da pessoa) em que o aviso saiu

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

drop policy if exists "push_own_select" on public.push_subscriptions;
create policy "push_own_select" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists "push_own_delete" on public.push_subscriptions;
create policy "push_own_delete" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
grant select, delete on public.push_subscriptions to authenticated;

-- Guarda o aparelho atual para receber avisos. Se outra conta já usou este
-- mesmo aparelho, ele passa a avisar só a conta que está entrando agora.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 2000 then raise exception 'Endereço de aviso inválido.'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end;
$$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- A função reading-reminder roda com a chave de serviço do Supabase:
-- ela lê o horário de cada pessoa, o livro que está lendo e os dias de
-- leitura, marca o dia do último aviso e esquece aparelhos que sumiram.
grant select, update on public.profiles to service_role;
grant select on public.books, public.reading_days to service_role;
grant select, delete on public.push_subscriptions to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'lembrete-de-leitura',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := 'https://wkjpaliuesmvrojjyywm.supabase.co/functions/v1/reading-reminder',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
  $job$
);


-- =====================================================================
-- Versão 2.1: leituras de antes do app no calendário
--
-- Livros lidos antes de a pessoa criar a conta (data final anterior ao
-- dia do cadastro) têm as páginas registradas nas datas da própria
-- leitura, e não no dia em que foram marcados no app:
--   * com data de início e data final: páginas divididas igualmente
--     pelos dias entre as duas datas;
--   * só com data final: todas as páginas no dia da data final.
-- Saltos de "Marcar página" feitos nesses livros (ao montar a estante)
-- saem do calendário. Livros lidos depois do cadastro seguem como
-- antes: contam no dia em que a página é marcada.
-- O registro é refeito sozinho quando o livro muda de status, datas ou
-- número de páginas.
-- =====================================================================

-- Dia em que a pessoa começou a usar o app (no fuso do lembrete)
create or replace function public.reading_since(p_user uuid)
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (u.created_at at time zone coalesce(p.reminder_tz, 'America/Sao_Paulo'))::date
    from auth.users u
    left join public.profiles p on p.id = u.id
   where u.id = p_user;
$$;

-- Tira do calendário e do diário tudo o que foi registrado para o livro
create or replace function public.undo_book_reading(p_book uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  affected date[];
  r record;
begin
  select user_id into owner from public.books where id = p_book;
  if owner is null then return; end if;
  affected := array(select distinct day from public.reading_log where book_id = p_book);
  for r in
    select day, sum(to_page - from_page)::int as pages
      from public.reading_log where book_id = p_book group by day
  loop
    update public.reading_days
       set pages = greatest(0, pages - r.pages)
     where user_id = owner and day = r.day;
  end loop;
  delete from public.reading_log where book_id = p_book;
  -- um dia que só existia por causa desse livro deixa de contar
  delete from public.reading_days rd
   where rd.user_id = owner
     and rd.day = any(affected)
     and rd.pages = 0
     and not exists (select 1 from public.reading_log l where l.user_id = owner and l.day = rd.day);
end;
$$;

-- Registra as páginas de um livro lido antes do app nas datas da leitura
create or replace function public.log_past_reading(p_book uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.books;
  since date;
  tz text;
  first_day date;
  n int;
  i int;
  share int;
  done int := 0;
  d date;
begin
  select * into b from public.books where id = p_book;
  if not found or b.status <> 'lido' or b.end_date is null or coalesce(b.pages, 0) <= 0 then return; end if;
  since := public.reading_since(b.user_id);
  if since is null or b.end_date >= since then return; end if;
  select coalesce(p.reminder_tz, 'America/Sao_Paulo') into tz from public.profiles p where p.id = b.user_id;
  tz := coalesce(tz, 'America/Sao_Paulo');

  perform public.undo_book_reading(b.id);

  first_day := case when b.start_date is not null and b.start_date <= b.end_date then b.start_date else b.end_date end;
  n := b.end_date - first_day + 1;
  for i in 1..n loop
    share := (b.pages::bigint * i / n - b.pages::bigint * (i - 1) / n)::int;
    continue when share <= 0;
    d := first_day + (i - 1);
    insert into public.reading_log (user_id, book_id, day, from_page, to_page, created_at)
    values (b.user_id, b.id, d, done, done + share, (d + time '12:00') at time zone tz);
    insert into public.reading_days (user_id, day, pages)
    values (b.user_id, d, share)
    on conflict (user_id, day) do update set pages = public.reading_days.pages + excluded.pages;
    done := done + share;
  end loop;
end;
$$;

-- Gatilho: refaz o registro quando status, datas ou páginas mudam
create or replace function public.books_past_reading()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  since date := public.reading_since(new.user_id);
  was_past boolean := false;
  is_past boolean;
begin
  if tg_op = 'UPDATE' then
    was_past := old.status = 'lido' and old.end_date is not null and old.end_date < since and coalesce(old.pages, 0) > 0;
  end if;
  is_past := new.status = 'lido' and new.end_date is not null and new.end_date < since and coalesce(new.pages, 0) > 0;
  if is_past then
    perform public.log_past_reading(new.id);
  elsif was_past then
    -- deixou de ser leitura de antes do app: sai o que foi distribuído
    perform public.undo_book_reading(new.id);
  end if;
  return null;
end;
$$;

drop trigger if exists books_past_reading_ins on public.books;
create trigger books_past_reading_ins
  after insert on public.books
  for each row execute function public.books_past_reading();

drop trigger if exists books_past_reading_upd on public.books;
create trigger books_past_reading_upd
  after update of status, start_date, end_date, pages on public.books
  for each row
  when (old.status is distinct from new.status
        or old.start_date is distinct from new.start_date
        or old.end_date is distinct from new.end_date
        or old.pages is distinct from new.pages)
  execute function public.books_past_reading();

-- Livro de antes do app excluído: suas páginas saem do calendário
create or replace function public.books_past_reading_del()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'lido' and old.end_date is not null
     and old.end_date < public.reading_since(old.user_id) then
    perform public.undo_book_reading(old.id);
  end if;
  return old;
end;
$$;

drop trigger if exists books_past_reading_del on public.books;
create trigger books_past_reading_del
  before delete on public.books
  for each row execute function public.books_past_reading_del();

revoke all on function public.books_past_reading_del() from public, anon, authenticated;
revoke all on function public.reading_since(uuid) from public, anon, authenticated;
revoke all on function public.undo_book_reading(uuid) from public, anon, authenticated;
revoke all on function public.log_past_reading(uuid) from public, anon, authenticated;
revoke all on function public.books_past_reading() from public, anon, authenticated;

-- Acerta de uma vez os livros que já estão no banco (pode rodar de novo:
-- cada livro é desfeito e refeito, sem somar duas vezes)
select public.log_past_reading(b.id)
  from public.books b
 where b.status = 'lido'
   and b.end_date is not null
   and coalesce(b.pages, 0) > 0
   and b.end_date < public.reading_since(b.user_id);

-- =====================================================================
-- Versão 2.2: páginas que voltam saem do calendário
--
-- Quando a página atual de um livro volta (por exemplo, de 226 para 0)
-- ou o livro volta para "Quero ler" / "Quero comprar", as páginas
-- registradas acima da nova página saem do diário e do calendário.
-- Assim, marcar de novo a mesma página não conta duas vezes, e um livro
-- desfeito não deixa páginas para trás. Livros lidos antes do app
-- seguem a regra da versão 2.1.
-- =====================================================================

-- Tira do diário e do calendário o que foi registrado acima de p_page
create or replace function public.trim_book_reading(p_book uuid, p_page int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  affected date[];
  r record;
begin
  select user_id into owner from public.books where id = p_book;
  if owner is null then return; end if;
  affected := array(select distinct day from public.reading_log where book_id = p_book and to_page > p_page);
  for r in
    select day, sum(to_page - greatest(from_page, p_page))::int as pages
      from public.reading_log
     where book_id = p_book and to_page > p_page
     group by day
  loop
    update public.reading_days
       set pages = greatest(0, pages - r.pages)
     where user_id = owner and day = r.day;
  end loop;
  delete from public.reading_log where book_id = p_book and from_page >= p_page and to_page > p_page;
  update public.reading_log set to_page = p_page where book_id = p_book and from_page < p_page and to_page > p_page;
  -- um dia que só existia por causa dessas páginas deixa de contar
  delete from public.reading_days rd
   where rd.user_id = owner
     and rd.day = any(affected)
     and rd.pages = 0
     and not exists (select 1 from public.reading_log l where l.user_id = owner and l.day = rd.day);
end;
$$;

create or replace function public.books_trim_reading()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- livro lido antes do app: a versão 2.1 cuida dele
  if new.status = 'lido' and new.end_date is not null
     and new.end_date < public.reading_since(new.user_id) then
    return null;
  end if;
  if new.status in ('quero_ler', 'quero_comprar') and old.status not in ('quero_ler', 'quero_comprar') then
    perform public.trim_book_reading(new.id, 0);
  elsif new.current_page < old.current_page then
    perform public.trim_book_reading(new.id, new.current_page);
  end if;
  return null;
end;
$$;

drop trigger if exists books_trim_reading on public.books;
create trigger books_trim_reading
  after update of current_page, status on public.books
  for each row
  when (new.current_page < old.current_page or old.status is distinct from new.status)
  execute function public.books_trim_reading();

revoke all on function public.trim_book_reading(uuid, int) from public, anon, authenticated;
revoke all on function public.books_trim_reading() from public, anon, authenticated;

-- =====================================================================
-- Versão 2.3: favoritos do anuário escolhidos à mão
--
-- favorite_rank marca um livro como um dos favoritos do ano em que foi
-- terminado: 1, 2 ou 3 é o lugar dele no anuário (da esquerda para a
-- direita). Sem nenhum escolhido no ano, o anuário mostra os três de
-- cinco estrelas terminados por último.
-- =====================================================================
alter table public.books add column if not exists favorite_rank smallint;
alter table public.books drop constraint if exists books_favorite_rank_check;
alter table public.books add constraint books_favorite_rank_check check (favorite_rank between 1 and 3);
