# Mapa de Falas

Mapa de **gírias, palavras, expressões e sotaques regionais do Brasil**. Cada expressão tem um ponto de origem e uma área de abrangência (um ou mais estados, ou uma área desenhada à mão), guardados como objetos espaciais no PostGIS.

Trabalho da disciplina de **Bancos de Dados**.

## Links

|                 |                                                                  |
| --------------- | ---------------------------------------------------------------- |
| Aplicação no ar | https://expressoesregionaisbdproject1.vercel.app/                |
| API no ar       | https://expressoes-backend.onrender.com                          |
| Repositório     | https://github.com/millenakelly-dev/ExpressoesRegionaisBDProject |

> A API pode levar de 30 a 60 segundos para responder na primeira visita, porque o plano gratuito da hospedagem "dorme" quando fica parado.

## Equipe

| Nome          | GitHub                                                   |
| ------------- | -------------------------------------------------------- |
| Millena Kelly | [@millenakelly-dev](https://github.com/millenakelly-dev) |

## O que o sistema faz

- Abre o mapa na **localização do navegador** (geolocalização).
- Mostra só as expressões da **área visível do mapa**: a cada movimento, o frontend pede à API apenas o que está na tela.
- **Busca por distância**: lista as expressões a um raio escolhido (500 m a 10 km) da localização da pessoa.
- **Cadastro** de novas expressões com:
  - busca de local por **geocodificação** (Nominatim), com sugestões;
  - ponto de origem marcado com um clique no mapa (o pino pode ser arrastado);
  - abrangência escolhida por **estados** (a área é a união deles) ou **desenhada à mão** no mapa.
- **Edição** e **exclusão** (com confirmação) de qualquer expressão.
- Ao selecionar uma expressão, o mapa destaca toda a sua área de abrangência.
- Busca por termo e interface responsiva em tema escuro.

## Como os requisitos do trabalho foram atendidos

| Requisito                              | Como foi feito                                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aplicação web                          | Frontend em React + Vite, backend em Node.js (Express)                                                                                            |
| CRUD de uma entidade com localização   | Entidade `expressoes`: rotas `POST`, `GET`, `PUT` e `DELETE`, com telas de cadastro, edição e exclusão                                            |
| Objetos espaciais no PostGIS           | `origem` como `geometry(Point, 4326)` e `abrangencia` como `geometry(MultiPolygon, 4326)`, ambas com índice GiST. Não são só latitude e longitude |
| Mapa para inserir e ler dados          | Leaflet (react-leaflet), tanto na listagem quanto no cadastro                                                                                     |
| Mapa abre na localização do navegador  | `navigator.geolocation`                                                                                                                           |
| Busca de localidades no cadastro       | Nominatim (OpenStreetMap)                                                                                                                         |
| Pontos a uma dada distância do usuário | `ST_DWithin` com `geography`, rota `/expressoes/proximas`                                                                                         |
| Carregar só a área visível             | `bbox` do mapa enviado à API e filtrado com o operador `&&` e `ST_MakeEnvelope`                                                                   |
| Banco na nuvem                         | Supabase (PostgreSQL com PostGIS)                                                                                                                 |
| Backend e frontend implantados         | Frontend na Vercel e backend na hospedagem indicada na seção Links                                                                                |

### Modelo de dados

```
estados                      expressao_estados             expressoes
-------                      -----------------             ----------
sigla (PK)                   expressao_id (FK) ──────────► id (PK)
nome                         estado_sigla (FK) ─┐          termo
regiao                       (PK composta)      │          significado
geom  MultiPolygon  ◄────────────────────────────┘          exemplo_de_uso
                                                           categoria
                                                           autor
                                                           origem       Point
                                                           abrangencia  MultiPolygon
```

Uma expressão pode pertencer a **vários estados** (relação N:N). Quando estados são escolhidos, a `abrangencia` é calculada com `ST_Union` dos contornos. Áreas desenhadas à mão passam por `ST_MakeValid` antes de serem gravadas.

### Rotas da API

| Método | Rota                                                  | Descrição                                    |
| ------ | ----------------------------------------------------- | -------------------------------------------- |
| GET    | `/estados`                                            | Lista os 27 estados                          |
| GET    | `/expressoes?bbox=minLng,minLat,maxLng,maxLat&termo=` | Expressões da área visível                   |
| GET    | `/expressoes/proximas?lat=&lng=&raio=`                | Expressões em um raio, em metros             |
| GET    | `/expressoes/no-ponto?lat=&lng=`                      | O que se fala em um ponto (`ST_Contains`)    |
| GET    | `/expressoes/:id`                                     | Uma expressão                                |
| POST   | `/expressoes`                                         | Cadastra (aceita `estados` ou `abrangencia`) |
| PUT    | `/expressoes/:id`                                     | Atualiza                                     |
| DELETE | `/expressoes/:id`                                     | Exclui                                       |

## Tecnologias

- **Frontend:** React 18, Vite, Leaflet e react-leaflet
- **Backend:** Node.js, Express, `pg`
- **Banco:** PostgreSQL com PostGIS (Supabase)
- **Mapa e geocodificação:** OpenStreetMap e Nominatim

## Estrutura do repositório

```
.
├── backend/
│   ├── src/server.js            # API
│   ├── sql/
│   │   ├── schema.sql           # tabela expressoes
│   │   └── migracao_estados.sql # estados, relação N:N e MultiPolygon
│   ├── data/
│   │   ├── estados.geojson      # contornos dos 27 estados (simplificados)
│   │   └── expressoes.json      # expressões de exemplo
│   └── scripts/seed.js          # carrega os dados de exemplo
└── frontend/
    ├── public/                  # logo e favicon
    └── src/
        ├── App.jsx
        ├── api.js
        ├── components/          # MapView, FormExpressao, Logo, Toast, ModalConfirmar
        └── utils/geo.js
```

## Como rodar localmente

Pré-requisitos: Node.js 18 ou superior e um projeto no Supabase com a extensão **PostGIS** habilitada (_Database > Extensions_).

### 1. Banco de dados

No _SQL Editor_ do Supabase, rode nesta ordem:

1. `backend/sql/schema.sql`
2. `backend/sql/migracao_estados.sql`

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env     # preencha DATABASE_URL
npm run seed             # carrega os 27 estados e as expressões de exemplo
npm run dev              # http://localhost:3000
```

Variáveis do `backend/.env`:

| Variável       | Descrição                                                     |
| -------------- | ------------------------------------------------------------- |
| `DATABASE_URL` | Connection string do Supabase (use a do _Session pooler_)     |
| `PORT`         | Porta da API (padrão 3000)                                    |
| `CORS_ORIGIN`  | Endereço do frontend permitido (em produção, a URL da Vercel) |

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env     # VITE_API_URL=http://localhost:3000
npm run dev              # http://localhost:5173
```

## Fluxo de trabalho no Git

- `main`: versão estável, a que foi entregue.
- `Development`: integração do trabalho em andamento.
- Uma branch por issue (por exemplo `featcadastro-edicao-exclusao`), com Pull Request para a `Development`.

## Créditos e fontes

- **Mapa:** © colaboradores do [OpenStreetMap](https://www.openstreetmap.org/copyright). Mapa-base escurecido por filtro de CSS.
- **Geocodificação:** [Nominatim](https://nominatim.org/), serviço do OpenStreetMap.
- **Biblioteca de mapas:** [Leaflet](https://leafletjs.com/).
- **Limites dos estados:** malha estadual em GeoJSON público derivada de dados do IBGE, simplificada para o projeto.
- **Gírias e expressões:** reunidas a partir de [Dicio](https://www.dicio.com.br/), [BlaBlaCar](https://blog.blablacar.com.br/), [Correio Braziliense (Flipar)](https://www.correiobraziliense.com.br/), [Portal Amazônia](https://portalamazonia.com/), [NSC Total](https://www.nsctotal.com.br/), [Concursos no Brasil](https://concursosnobrasil.com/) e [Brasil Post](https://brasilpost.com.br/). Significados e estados de uso são aproximados e podem ser corrigidos pela própria pessoa usuária pela tela de edição.
- **Fontes tipográficas:** Poppins e Inter, via Google Fonts.
- **Logo e identidade visual:** criados para este projeto.
