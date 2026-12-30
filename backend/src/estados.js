import fs from "node:fs";

const { features } = JSON.parse(
  fs.readFileSync(new URL("../data/estados.geojson", import.meta.url), "utf-8")
);
const porSigla = new Map(features.map((f) => [f.properties.sigla, f.geometry]));

export const listaEstados = features
  .map(({ properties: { sigla, nome, regiao } }) => ({ sigla, nome, regiao }))
  .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

export const estadoExiste = (sigla) => porSigla.has(sigla);

const poligonos = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

// Abrangência: os polígonos dos estados escolhidos; se não houver, o desenho enviado
export function montarAbrangencia(siglas, desenho) {
  const partes = siglas.length
    ? siglas.flatMap((s) => poligonos(porSigla.get(s)))
    : desenho ? poligonos(desenho) : [];
  return partes.length ? { type: "MultiPolygon", coordinates: partes } : null;
}
