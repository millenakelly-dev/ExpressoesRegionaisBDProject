import { auth } from "./firebase.js";

const BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

async function requisitar(metodo, caminho, { params, corpo, arquivo, signal } = {}) {
  const query = params ? `?${new URLSearchParams(params)}` : "";
  const headers = {};
  if (corpo) headers["Content-Type"] = "application/json";
  if (arquivo) headers["Content-Type"] = arquivo.type;
  // Leituras também exigem login; o token vai em todas as chamadas
  if (auth?.currentUser)
    headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;

  const res = await fetch(`${BASE}${caminho}${query}`, {
    method: metodo,
    headers,
    body: arquivo ?? (corpo ? JSON.stringify(corpo) : undefined),
    signal,
  });
  if (!res.ok) {
    let mensagem = `Erro ${res.status} ao falar com a API`;
    try {
      const json = await res.json();
      if (json.erro) mensagem = json.erro;
    } catch {
      /* resposta sem corpo */
    }
    throw new Error(mensagem);
  }
  return res.status === 204 ? null : res.json();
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
  return requisitar("GET", "/expressoes", { params, signal });
}

// Pontos a uma distância (em metros) da localização do usuário
export function buscarProximas({ lat, lng }, raio, signal) {
  return requisitar("GET", "/expressoes/proximas", { params: { lat, lng, raio }, signal });
}

export const listarEstados = (signal) => requisitar("GET", "/estados", { signal });
export const enviarImagem = (arquivo) => requisitar("POST", "/imagens", { arquivo });
export const criarExpressao = (corpo) => requisitar("POST", "/expressoes", { corpo });
export const atualizarExpressao = (id, corpo) =>
  requisitar("PUT", `/expressoes/${id}`, { corpo });
export const excluirExpressao = (id) => requisitar("DELETE", `/expressoes/${id}`);

// Geocodificação com o Nominatim (OpenStreetMap). Uso moderado: o formulário espera
// o usuário parar de digitar antes de consultar.
export async function buscarLocal(texto, signal) {
  const params = new URLSearchParams({
    q: texto,
    format: "jsonv2",
    limit: "5",
    countrycodes: "br",
    "accept-language": "pt-BR",
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, { signal });
  if (!res.ok) throw new Error("Não foi possível buscar o local agora.");
  const dados = await res.json();
  return dados.map((d) => ({
    id: d.place_id,
    nome: d.display_name,
    lat: Number(d.lat),
    lng: Number(d.lon),
    // Nominatim devolve [sul, norte, oeste, leste]
    bbox: d.boundingbox ? d.boundingbox.map(Number) : null,
  }));
}
