const R = 6378137; // raio da Terra em metros
const rad = (g) => (g * Math.PI) / 180;

export function distanciaM([lng1, lat1], [lng2, lat2]) {
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Área aproximada, usada só para ordenar da menor para a maior
export function areaAprox(geo) {
  if (!geo) return 0;
  return geo.coordinates.reduce((total, [anel]) => {
    let soma = 0;
    for (let i = 0; i < anel.length - 1; i++) {
      const [x1, y1] = anel[i];
      const [x2, y2] = anel[i + 1];
      soma += rad(x2 - x1) * (2 + Math.sin(rad(y1)) + Math.sin(rad(y2)));
    }
    return total + Math.abs((soma * R * R) / 2);
  }, 0);
}

// Retângulo visível do mapa como GeoJSON. As bordas ganham pontos intermediários
// porque o MongoDB liga os vértices por arcos, não por linhas retas do mapa.
// Devolve null quando a tela mostra uma área grande demais para um polígono.
export function retangulo(minLng, minLat, maxLng, maxLat) {
  const o = Math.max(minLng, -180);
  const l = Math.min(maxLng, 180);
  const s = Math.max(minLat, -85);
  const n = Math.min(maxLat, 85);
  if (l - o >= 170 || l <= o || n <= s) return null;

  const passos = Math.max(1, Math.ceil((l - o) / 2));
  const xs = Array.from({ length: passos + 1 }, (_, i) => o + ((l - o) * i) / passos);
  const base = xs.map((x) => [x, s]);
  const topo = [...xs].reverse().map((x) => [x, n]);
  return { type: "Polygon", coordinates: [[...base, ...topo, [o, s]]] };
}
