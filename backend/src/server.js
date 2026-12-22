import "dotenv/config";
import express from "express";
import cors from "cors";
import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false },
});

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "1mb" }));

const CATEGORIAS = ["giria", "sotaque", "palavra", "expressao"];

// Colunas devolvidas ao frontend (geometrias em GeoJSON e lista de estados)
const COLS = `
  expressoes.id, expressoes.termo, expressoes.significado, expressoes.exemplo_de_uso,
  expressoes.categoria, expressoes.audio_url, expressoes.autor, expressoes.criado_em,
  ST_AsGeoJSON(expressoes.origem)::json      AS origem,
  ST_AsGeoJSON(expressoes.abrangencia)::json AS abrangencia,
  COALESCE(
    (SELECT array_agg(ee.estado_sigla::text ORDER BY ee.estado_sigla)
       FROM expressao_estados ee WHERE ee.expressao_id = expressoes.id),
    '{}'::text[]
  ) AS estados
`;

// Abrangência: união dos estados escolhidos; se não houver, usa o desenho enviado
const abrangenciaSql = (pEstados, pGeo) => `
  CASE
    WHEN cardinality(${pEstados}::text[]) > 0
      THEN (SELECT ST_Multi(ST_Union(geom)) FROM estados WHERE sigla = ANY(${pEstados}::text[]))
    WHEN ${pGeo}::text IS NOT NULL
      THEN ST_Multi(ST_CollectionExtract(
             ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${pGeo}::text), 4326)), 3))
    ELSE NULL
  END`;

const num = (v) => (v === undefined || v === "" ? NaN : Number(v));

const normalizarEstados = (lista) => [
  ...new Set((Array.isArray(lista) ? lista : []).map((s) => String(s).trim().toUpperCase())),
];

function validar(body) {
  const { termo, significado, categoria, origem, abrangencia, estados } = body ?? {};
  if (!termo?.trim()) return "O campo 'termo' é obrigatório.";
  if (!significado?.trim()) return "O campo 'significado' é obrigatório.";
  if (!CATEGORIAS.includes(categoria))
    return `Categoria inválida. Use: ${CATEGORIAS.join(", ")}.`;
  if (origem?.type !== "Point" || !Array.isArray(origem.coordinates))
    return "'origem' deve ser um GeoJSON do tipo Point.";
  if (abrangencia && !["Polygon", "MultiPolygon"].includes(abrangencia.type))
    return "'abrangencia' deve ser um GeoJSON do tipo Polygon ou MultiPolygon.";
  if (estados !== undefined && !Array.isArray(estados))
    return "'estados' deve ser uma lista de siglas, ex.: [\"PB\", \"PE\"].";
  if (normalizarEstados(estados).some((s) => !/^[A-Z]{2}$/.test(s)))
    return "Cada estado deve ser uma sigla de duas letras.";
  return null;
}

async function vincularEstados(client, id, estados) {
  await client.query("DELETE FROM expressao_estados WHERE expressao_id = $1", [id]);
  if (estados.length) {
    await client.query(
      "INSERT INTO expressao_estados (expressao_id, estado_sigla) SELECT $1, unnest($2::text[])",
      [id, estados]
    );
  }
}

const erroDeEstado = (e) => e.code === "23503"; // chave estrangeira: sigla inexistente

// ---------- Estados ----------
app.get("/estados", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT sigla::text AS sigla, nome, regiao FROM estados ORDER BY nome"
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro ao listar estados." });
  }
});

// ---------- READ: área visível do mapa (bbox) ----------
// GET /expressoes?bbox=minLng,minLat,maxLng,maxLat&termo=oxente
app.get("/expressoes", async (req, res) => {
  try {
    const [minLng, minLat, maxLng, maxLat] = String(req.query.bbox ?? "")
      .split(",")
      .map(Number);
    if ([minLng, minLat, maxLng, maxLat].some(Number.isNaN))
      return res
        .status(400)
        .json({ erro: "Informe bbox=minLng,minLat,maxLng,maxLat." });

    const params = [minLng, minLat, maxLng, maxLat];
    let filtroTermo = "";
    if (req.query.termo) {
      params.push(`%${req.query.termo}%`);
      filtroTermo = `AND termo ILIKE $5`;
    }

    const { rows } = await pool.query(
      `SELECT ${COLS} FROM expressoes
       WHERE (origem && ST_MakeEnvelope($1,$2,$3,$4,4326)
              OR abrangencia && ST_MakeEnvelope($1,$2,$3,$4,4326))
       ${filtroTermo}
       LIMIT 500`,
      params
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro ao buscar expressões." });
  }
});

// ---------- READ: pontos a uma distância do usuário ----------
// GET /expressoes/proximas?lat=-6.77&lng=-37.8&raio=2000   (raio em metros)
app.get("/expressoes/proximas", async (req, res) => {
  try {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    const raio = num(req.query.raio ?? 2000);
    if ([lat, lng, raio].some(Number.isNaN))
      return res.status(400).json({ erro: "Informe lat, lng e raio (metros)." });

    const { rows } = await pool.query(
      `SELECT ${COLS},
              ST_Distance(origem::geography, p.g) AS distancia_m
       FROM expressoes,
            LATERAL (SELECT ST_SetSRID(ST_MakePoint($1,$2),4326)::geography AS g) p
       WHERE ST_DWithin(origem::geography, p.g, $3)
       ORDER BY distancia_m
       LIMIT 500`,
      [lng, lat, raio]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro na busca por proximidade." });
  }
});

// ---------- READ: "o que se fala aqui?" ----------
// GET /expressoes/no-ponto?lat=-6.77&lng=-37.8
app.get("/expressoes/no-ponto", async (req, res) => {
  try {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    if ([lat, lng].some(Number.isNaN))
      return res.status(400).json({ erro: "Informe lat e lng." });

    const { rows } = await pool.query(
      `SELECT ${COLS} FROM expressoes
       WHERE abrangencia IS NOT NULL
         AND ST_Contains(abrangencia, ST_SetSRID(ST_MakePoint($1,$2),4326))
       ORDER BY ST_Area(abrangencia::geography)`,
      [lng, lat]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro ao consultar o ponto." });
  }
});

// ---------- READ: uma expressão ----------
app.get("/expressoes/:id", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLS} FROM expressoes WHERE id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ erro: "Não encontrada." });
    res.json(rows[0]);
  } catch (e) {
    res.status(400).json({ erro: "ID inválido." });
  }
});

// ---------- CREATE ----------
// Corpo: { termo, significado, categoria, origem (Point),
//          estados: ["PB","PE"]  (opcional)  OU  abrangencia (Polygon/MultiPolygon, opcional) }
app.post("/expressoes", async (req, res) => {
  const erro = validar(req.body);
  if (erro) return res.status(400).json({ erro });

  const b = req.body;
  const estados = normalizarEstados(b.estados);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ins = await client.query(
      `INSERT INTO expressoes
         (termo, significado, exemplo_de_uso, categoria, audio_url, autor, origem, abrangencia)
       VALUES ($1,$2,$3,$4,$5,$6,
               ST_SetSRID(ST_GeomFromGeoJSON($7),4326),
               ${abrangenciaSql("$8", "$9")})
       RETURNING id`,
      [
        b.termo.trim(),
        b.significado.trim(),
        b.exemplo_de_uso ?? null,
        b.categoria,
        b.audio_url ?? null,
        b.autor ?? null,
        JSON.stringify(b.origem),
        estados,
        b.abrangencia ? JSON.stringify(b.abrangencia) : null,
      ]
    );
    const id = ins.rows[0].id;
    await vincularEstados(client, id, estados);
    await client.query("COMMIT");

    const { rows } = await pool.query(`SELECT ${COLS} FROM expressoes WHERE id = $1`, [id]);
    res.status(201).json(rows[0]);
  } catch (e) {
    await client.query("ROLLBACK");
    console.error(e);
    if (erroDeEstado(e)) return res.status(400).json({ erro: "Sigla de estado inexistente." });
    res.status(500).json({ erro: "Erro ao cadastrar." });
  } finally {
    client.release();
  }
});

// ---------- UPDATE ----------
app.put("/expressoes/:id", async (req, res) => {
  const erro = validar(req.body);
  if (erro) return res.status(400).json({ erro });

  const b = req.body;
  const estados = normalizarEstados(b.estados);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const up = await client.query(
      `UPDATE expressoes SET
         termo = $2, significado = $3, exemplo_de_uso = $4, categoria = $5,
         audio_url = $6, autor = $7,
         origem = ST_SetSRID(ST_GeomFromGeoJSON($8),4326),
         abrangencia = ${abrangenciaSql("$9", "$10")}
       WHERE id = $1
       RETURNING id`,
      [
        req.params.id,
        b.termo.trim(),
        b.significado.trim(),
        b.exemplo_de_uso ?? null,
        b.categoria,
        b.audio_url ?? null,
        b.autor ?? null,
        JSON.stringify(b.origem),
        estados,
        b.abrangencia ? JSON.stringify(b.abrangencia) : null,
      ]
    );
    if (!up.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ erro: "Não encontrada." });
    }
    await vincularEstados(client, req.params.id, estados);
    await client.query("COMMIT");

    const { rows } = await pool.query(`SELECT ${COLS} FROM expressoes WHERE id = $1`, [
      req.params.id,
    ]);
    res.json(rows[0]);
  } catch (e) {
    await client.query("ROLLBACK");
    console.error(e);
    if (erroDeEstado(e)) return res.status(400).json({ erro: "Sigla de estado inexistente." });
    if (e.code === "22P02") return res.status(400).json({ erro: "ID inválido." });
    res.status(500).json({ erro: "Erro ao atualizar." });
  } finally {
    client.release();
  }
});

// ---------- DELETE ----------
app.delete("/expressoes/:id", async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      "DELETE FROM expressoes WHERE id = $1",
      [req.params.id]
    );
    if (!rowCount) return res.status(404).json({ erro: "Não encontrada." });
    res.status(204).end();
  } catch (e) {
    res.status(400).json({ erro: "ID inválido." });
  }
});

app.get("/", (_req, res) => res.json({ status: "ok", api: "falas-backend" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API rodando na porta ${PORT}`));
