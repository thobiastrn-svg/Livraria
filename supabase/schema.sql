-- Execute este script no SQL Editor do seu projeto Supabase
-- (Supabase Dashboard > SQL Editor > New query > cole e clique em "Run")

-- Tabela de livros
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  authors text,
  isbn text,
  cover_url text,
  synopsis text,
  categories text[] default '{}',
  status text not null default 'quero_ler' check (status in ('quero_ler', 'lendo', 'lido', 'abandonado')),
  rating smallint check (rating between 0 and 5),
  start_date date,
  end_date date,
  created_at timestamptz not null default now()
);

-- Tabela de anotações de leitura (várias por livro)
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists books_user_id_idx on public.books(user_id);
create index if not exists notes_book_id_idx on public.notes(book_id);
create index if not exists notes_user_id_idx on public.notes(user_id);

-- Segurança: cada usuário só vê/edita seus próprios dados
alter table public.books enable row level security;
alter table public.notes enable row level security;

create policy "books_select_own" on public.books
  for select using (auth.uid() = user_id);
create policy "books_insert_own" on public.books
  for insert with check (auth.uid() = user_id);
create policy "books_update_own" on public.books
  for update using (auth.uid() = user_id);
create policy "books_delete_own" on public.books
  for delete using (auth.uid() = user_id);

create policy "notes_select_own" on public.notes
  for select using (auth.uid() = user_id);
create policy "notes_insert_own" on public.notes
  for insert with check (auth.uid() = user_id);
create policy "notes_update_own" on public.notes
  for update using (auth.uid() = user_id);
create policy "notes_delete_own" on public.notes
  for delete using (auth.uid() = user_id);
