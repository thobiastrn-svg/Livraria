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

alter table public.books drop constraint if exists books_status_check;
alter table public.books add constraint books_status_check
  check (status in ('quero_ler', 'lendo', 'lido', 'abandonado'));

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
