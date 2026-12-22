export const CATEGORIAS = [
  { valor: "giria", rotulo: "Gíria" },
  { valor: "expressao", rotulo: "Expressão" },
  { valor: "palavra", rotulo: "Palavra" },
  { valor: "sotaque", rotulo: "Sotaque" },
];

// Anel externo do polígono (sem repetir o ponto final) para editar um desenho existente
export function verticesDe(abrangencia) {
  if (!abrangencia) return [];
  const poligono =
    abrangencia.type === "Polygon" ? abrangencia.coordinates : abrangencia.coordinates?.[0];
  const anel = poligono?.[0];
  if (!anel || anel.length < 4) return [];
  return anel.slice(0, -1).map(([lng, lat]) => [lng, lat]);
}

// GeoJSON fechado (o primeiro ponto é repetido no fim) a partir dos cliques
export function poligonoDe(vertices) {
  return { type: "Polygon", coordinates: [[...vertices, vertices[0]]] };
}

export function validarFormulario({ termo, significado, origem, modoArea, estados, vertices }) {
  const erros = {};
  if (!termo.trim()) erros.termo = "Informe o termo.";
  if (!significado.trim()) erros.significado = "Explique o significado.";
  if (!origem) erros.origem = "Marque o ponto de origem no mapa ou busque um local.";
  if (modoArea === "estados" && estados.length === 0)
    erros.area = "Escolha ao menos um estado ou use “Sem área”.";
  if (modoArea === "desenho" && vertices.length < 3)
    erros.area = "Marque pelo menos 3 pontos para fechar a área.";
  return erros;
}

export function montarCorpo({
  termo, significado, exemplo, categoria, autor, origem, modoArea, estados, vertices,
}) {
  const corpo = {
    termo: termo.trim(),
    significado: significado.trim(),
    exemplo_de_uso: exemplo.trim() || null,
    categoria,
    autor: autor.trim() || null,
    origem: { type: "Point", coordinates: origem },
  };
  if (modoArea === "estados") corpo.estados = estados;
  else if (modoArea === "desenho") corpo.abrangencia = poligonoDe(vertices);
  return corpo;
}
