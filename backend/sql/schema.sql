-- Rode no SQL Editor do Supabase.
-- Antes: Database > Extensions > habilite "postgis".
-- Se der erro no tipo "geometry", troque por "extensions.geometry".

create table if not exists expressoes (
  id              uuid primary key default gen_random_uuid(),
  termo           text not null,
  significado     text not null,
  exemplo_de_uso  text,
  categoria       text not null
                  check (categoria in ('giria', 'sotaque', 'palavra', 'expressao')),
  audio_url       text,
  origem          geometry(Point, 4326) not null,
  abrangencia     geometry(Polygon, 4326),
  autor           text,
  criado_em       timestamptz not null default now()
);

create index if not exists idx_expressoes_origem
  on expressoes using gist (origem);

create index if not exists idx_expressoes_abrangencia
  on expressoes using gist (abrangencia);

create index if not exists idx_expressoes_termo
  on expressoes (lower(termo));

-- Dados de teste
insert into expressoes (termo, significado, exemplo_de_uso, categoria, origem, abrangencia, autor)
values (
  'oxente',
  'Interjeição de surpresa ou espanto.',
  'Oxente, tu já chegou?',
  'expressao',
  ST_SetSRID(ST_MakePoint(-37.8014, -6.7701), 4326),
  ST_SetSRID(ST_GeomFromText(
    'POLYGON((-38.2 -6.5, -37.4 -6.5, -37.4 -7.1, -38.2 -7.1, -38.2 -6.5))'
  ), 4326),
  'exemplo'
);