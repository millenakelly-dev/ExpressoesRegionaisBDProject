import express from "express";
import cors from "cors";
import { ObjectId } from "mongodb";
import { conectar, expressoes } from "./db.js";
import { listaEstados, estadoExiste, montarAbrangencia } from "./estados.js";
import { distanciaM, areaAprox, retangulo } from "./geo.js";

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "1mb" }));

const CATEGORIAS = ["giria", "sotaque", "palavra", "expressao"];

// Formato que o frontend já espera
const paraApi = ({ _id, area_m2, ...doc }) => ({ id: _id.toString(), ...doc });

const idValido = (id) => /^[a-f\d]{24}$/i.test(id);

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
  if (normalizarEstados(estados).some((s) => !estadoExiste(s)))
    return "Sigla de estado inexistente.";
  return null;
}

function montarDocumento(b) {
  const estados = normalizarEstados(b.estados).sort();
  const abrangencia = montarAbrangencia(estados, b.abrangencia);
  return {
    termo: b.termo.trim(),
    significado: b.significado.trim(),
    exemplo_de_uso: b.exemplo_de_uso ?? null,
    categoria: b.categoria,
    audio_url: b.audio_url ?? null,
    autor: b.autor ?? null,
    origem: { type: "Point", coordinates: b.origem.coordinates.map(Number) },
    abrangencia,
    estados,
    area_m2: areaAprox(abrangencia),
  };
}

// 16755 = o MongoDB recusou a geometria (ex.: linhas que se cruzam)
const falhar = (res, e, mensagem) => {
  if (e.code === 16755)
    return res.status(400).json({ erro: "Área ou ponto inválido. Verifique se as linhas não se cruzam." });
  console.error(e);
  res.status(500).json({ erro: mensagem });
};

// ---------- Estados ----------
app.get("/estados", (_req, res) => res.json(listaEstados));

// ---------- READ: área visível do mapa (bbox) ----------
// GET /expressoes?bbox=minLng,minLat,maxLng,maxLat&termo=oxente
app.get("/expressoes", async (req, res) => {
  try {
    const caixa = String(req.query.bbox ?? "").split(",").map(Number);
    if (caixa.length !== 4 || caixa.some(Number.isNaN))
      return res.status(400).json({ erro: "Informe bbox=minLng,minLat,maxLng,maxLat." });

    const filtro = {};
    const area = retangulo(...caixa);
    if (area) {
      const naTela = { $geoIntersects: { $geometry: area } };
      filtro.$or = [{ origem: naTela }, { abrangencia: naTela }];
    }
    if (req.query.termo) {
      const seguro = String(req.query.termo).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filtro.termo = { $regex: seguro, $options: "i" };
    }
    const docs = await expressoes.find(filtro).limit(500).toArray();
    res.json(docs.map(paraApi));
  } catch (e) {
    falhar(res, e, "Erro ao buscar expressões.");
  }
});

// ---------- READ: pontos a uma distância do usuário ($near) ----------
// GET /expressoes/proximas?lat=-6.77&lng=-37.8&raio=2000   (raio em metros)
app.get("/expressoes/proximas", async (req, res) => {
  try {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    const raio = num(req.query.raio ?? 2000);
    if ([lat, lng, raio].some(Number.isNaN))
      return res.status(400).json({ erro: "Informe lat, lng e raio (metros)." });

    const docs = await expressoes
      .find({
        origem: {
          $near: { $geometry: { type: "Point", coordinates: [lng, lat] }, $maxDistance: raio },
        },
      })
      .limit(500)
      .toArray();
    res.json(
      docs.map((d) => ({ ...paraApi(d), distancia_m: distanciaM([lng, lat], d.origem.coordinates) }))
    );
  } catch (e) {
    falhar(res, e, "Erro na busca por proximidade.");
  }
});

// ---------- READ: "o que se fala aqui?" ($geoIntersects) ----------
app.get("/expressoes/no-ponto", async (req, res) => {
  try {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    if ([lat, lng].some(Number.isNaN))
      return res.status(400).json({ erro: "Informe lat e lng." });

    const docs = await expressoes
      .find({
        abrangencia: { $geoIntersects: { $geometry: { type: "Point", coordinates: [lng, lat] } } },
      })
      .sort({ area_m2: 1 })
      .toArray();
    res.json(docs.map(paraApi));
  } catch (e) {
    falhar(res, e, "Erro ao consultar o ponto.");
  }
});

// ---------- READ: uma expressão ----------
app.get("/expressoes/:id", async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ erro: "ID inválido." });
  try {
    const doc = await expressoes.findOne({ _id: new ObjectId(req.params.id) });
    if (!doc) return res.status(404).json({ erro: "Não encontrada." });
    res.json(paraApi(doc));
  } catch (e) {
    falhar(res, e, "Erro ao buscar.");
  }
});

// ---------- CREATE ----------
app.post("/expressoes", async (req, res) => {
  const erro = validar(req.body);
  if (erro) return res.status(400).json({ erro });
  try {
    const doc = { ...montarDocumento(req.body), criado_em: new Date() };
    const { insertedId } = await expressoes.insertOne(doc);
    res.status(201).json(paraApi({ ...doc, _id: insertedId }));
  } catch (e) {
    falhar(res, e, "Erro ao cadastrar.");
  }
});

// ---------- UPDATE ----------
app.put("/expressoes/:id", async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ erro: "ID inválido." });
  const erro = validar(req.body);
  if (erro) return res.status(400).json({ erro });
  try {
    const doc = await expressoes.findOneAndUpdate(
      { _id: new ObjectId(req.params.id) },
      { $set: montarDocumento(req.body) },
      { returnDocument: "after" }
    );
    if (!doc) return res.status(404).json({ erro: "Não encontrada." });
    res.json(paraApi(doc));
  } catch (e) {
    falhar(res, e, "Erro ao atualizar.");
  }
});

// ---------- DELETE ----------
app.delete("/expressoes/:id", async (req, res) => {
  if (!idValido(req.params.id)) return res.status(400).json({ erro: "ID inválido." });
  try {
    const { deletedCount } = await expressoes.deleteOne({ _id: new ObjectId(req.params.id) });
    if (!deletedCount) return res.status(404).json({ erro: "Não encontrada." });
    res.status(204).end();
  } catch (e) {
    falhar(res, e, "Erro ao excluir.");
  }
});

app.get("/", (_req, res) => res.json({ status: "ok", api: "falas-backend" }));

const PORT = process.env.PORT || 3000;
conectar()
  .then(() => app.listen(PORT, () => console.log(`API rodando na porta ${PORT}`)))
  .catch((e) => {
    console.error("Não foi possível conectar ao MongoDB:", e.message);
    process.exit(1);
  });
