import "dotenv/config";
import express from "express";
import cors from "cors";
import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "1mb" }));

const CATEGORIAS = ["giria", "sotaque", "palavra", "expressao"];

// Colunas devolvidas ao frontend (geometrias em GeoJSON)
const COLS = `
  id, termo, significado, exemplo_de_uso, categoria, audio_url, autor, criado_em,
  ST_AsGeoJSON(origem)::json      AS origem,
  ST_AsGeoJSON(abrangencia)::json AS abrangencia
`;

const num = (v) => (v === undefined || v === "" ? NaN : Number(v));

function validar(body) {
  const { termo, significado, categoria, origem, abrangencia } = body ?? {};
  if (!termo?.trim()) return "O campo 'termo' é obrigatório.";
  if (!significado?.trim()) return "O campo 'significado' é obrigatório.";
  if (!CATEGORIAS.includes(categoria))
    return `Categoria inválida. Use: ${CATEGORIAS.join(", ")}.`;
  if (origem?.type !== "Point" || !Array.isArray(origem.coordinates))
    return "'origem' deve ser um GeoJSON do tipo Point.";
  if (abrangencia && abrangencia.type !== "Polygon")
    return "'abrangencia' deve ser um GeoJSON do tipo Polygon.";
  return null;
}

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
app.post("/expressoes", async (req, res) => {
  const erro = validar(req.body);
  if (erro) return res.status(400).json({ erro });

  const b = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO expressoes
         (termo, significado, exemplo_de_uso, categoria, audio_url, autor, origem, abrangencia)
       VALUES ($1,$2,$3,$4,$5,$6,
               ST_SetSRID(ST_GeomFromGeoJSON($7),4326),
               CASE WHEN $8::text IS NULL THEN NULL
                    ELSE ST_SetSRID(ST_GeomFromGeoJSON($8),4326) END)
       RETURNING ${COLS}`,
      [
        b.termo.trim(),
        b.significado.trim(),
        b.exemplo_de_uso ?? null,
        b.categoria,
        b.audio_url ?? null,
        b.autor ?? null,
        JSON.stringify(b.origem),
        b.abrangencia ? JSON.stringify(b.abrangencia) : null,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro ao cadastrar." });
  }
});

// ---------- UPDATE ----------
app.put("/expressoes/:id", async (req, res) => {
  const erro = validar(req.body);
  if (erro) return res.status(400).json({ erro });

  const b = req.body;
  try {
    const { rows } = await pool.query(
      `UPDATE expressoes SET
         termo = $2, significado = $3, exemplo_de_uso = $4, categoria = $5,
         audio_url = $6, autor = $7,
         origem = ST_SetSRID(ST_GeomFromGeoJSON($8),4326),
         abrangencia = CASE WHEN $9::text IS NULL THEN NULL
                            ELSE ST_SetSRID(ST_GeomFromGeoJSON($9),4326) END
       WHERE id = $1
       RETURNING ${COLS}`,
      [
        req.params.id,
        b.termo.trim(),
        b.significado.trim(),
        b.exemplo_de_uso ?? null,
        b.categoria,
        b.audio_url ?? null,
        b.autor ?? null,
        JSON.stringify(b.origem),
        b.abrangencia ? JSON.stringify(b.abrangencia) : null,
      ]
    );
    if (!rows.length) return res.status(404).json({ erro: "Não encontrada." });
    res.json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro ao atualizar." });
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