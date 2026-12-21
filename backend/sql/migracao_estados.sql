-- Relação N:N entre expressões e estados + abrangência como MultiPolygon.
-- Rode no SQL Editor do Supabase. Pode rodar mais de uma vez.
-- Se der erro no tipo "geometry", troque por "extensions.geometry".

create table if not exists estados (
  sigla   char(2) primary key,
  nome    text    not null,
  regiao  text    not null,
  geom    geometry(MultiPolygon, 4326) not null
);

create index if not exists idx_estados_geom on estados using gist (geom);

create table if not exists expressao_estados (
  expressao_id  uuid    not null references expressoes(id) on delete cascade,
  estado_sigla  char(2) not null references estados(sigla),
  primary key (expressao_id, estado_sigla)
);

create index if not exists idx_expressao_estados_estado
  on expressao_estados (estado_sigla);

-- A abrangência passa a aceitar vários polígonos (estados que não se tocam).
alter table expressoes
  alter column abrangencia type geometry(MultiPolygon, 4326)
  using ST_Multi(abrangencia);
