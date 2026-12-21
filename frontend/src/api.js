const BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

async function get(path, params, signal) {
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Erro ${res.status} ao consultar a API`);
  return res.json();
}

// Só o que está dentro da área visível do mapa
export function buscarPorArea(bounds, termo, signal) {
  const bbox = [
    bounds.getWest(),
    bounds.getSouth(),
    bounds.getEast(),
    bounds.getNorth(),
  ].join(",");
  const params = { bbox };
  if (termo) params.termo = termo;
  return get("/expressoes", params, signal);
}

// Pontos a uma distância (em metros) da localização do usuário
export function buscarProximas({ lat, lng }, raio, signal) {
  return get("/expressoes/proximas", { lat, lng, raio }, signal);
}
