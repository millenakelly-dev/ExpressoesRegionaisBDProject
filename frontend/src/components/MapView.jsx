import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Polyline,
  Circle,
  CircleMarker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";

const CENTRO_PADRAO = [-14.2, -51.9]; // Brasil
// Limite do mapa: caixa que envolve o Brasil, com uma folga para as bordas
const LIMITE_BRASIL = [[-35.5, -75.0], [6.5, -33.0]]; // [sul, oeste], [norte, leste]
const toLatLng = ([lng, lat]) => [lat, lng];

// Aceita Polygon ou MultiPolygon (GeoJSON) e devolve o formato do Leaflet
function areaParaPositions(geo) {
  if (!geo) return null;
  const poligonos = geo.type === "Polygon" ? [geo.coordinates] : geo.coordinates;
  return poligonos.map((poligono) => poligono.map((anel) => anel.map(toLatLng)));
}

const CORAL = "#FB7185";
const ROSA_CLARO = "#F4E9F8";
const FUNDO = "#130B17";
const LILAS = "#C084FC";

// Marcador no formato do logo: pin com barras de voz
const pinHtml = (cor) =>
  `<svg viewBox="0 0 48 48" width="100%" height="100%">` +
  `<path d="M24 45C24 45 9 30 9 19a15 15 0 0 1 30 0c0 11-15 26-15 26z" fill="${cor}"/>` +
  `<rect x="16.5" y="16" width="3" height="7" rx="1.5" fill="${FUNDO}"/>` +
  `<rect x="22.5" y="12" width="3" height="15" rx="1.5" fill="${FUNDO}"/>` +
  `<rect x="28.5" y="14.5" width="3" height="10" rx="1.5" fill="${FUNDO}"/></svg>`;

const criarIcone = (cor, tamanho) =>
  L.divIcon({
    className: "pin",
    html: pinHtml(cor),
    iconSize: [tamanho, tamanho],
    iconAnchor: [tamanho / 2, tamanho * 0.94],
    popupAnchor: [0, -tamanho * 0.83],
  });

const ICONE = criarIcone(CORAL, 36);
const ICONE_SEL = criarIcone(ROSA_CLARO, 46);
const ICONE_RASCUNHO = criarIcone(LILAS, 42);

// Avisa o App sempre que a área visível muda
function ObservaArea({ onBoundsChange }) {
  const map = useMap();
  useMapEvents({ moveend: () => onBoundsChange(map.getBounds()) });
  useEffect(() => {
    onBoundsChange(map.getBounds());
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// Cliques no mapa (marcar origem e desenhar área)
function CliqueNoMapa({ onMapClick }) {
  useMapEvents({ click: (e) => onMapClick(e.latlng.lng, e.latlng.lat) });
  return null;
}

// Move o mapa conforme usuário, modo, seleção e busca de local
function Controlador({ userPos, modo, raio, selecionado, foco }) {
  const map = useMap();

  useEffect(() => {
    if (userPos) map.setView([userPos.lat, userPos.lng], 13);
  }, [userPos, map]);

  useEffect(() => {
    if (modo === "proximas" && userPos) {
      const limites = L.latLng(userPos.lat, userPos.lng).toBounds(raio * 2);
      map.fitBounds(limites, { padding: [30, 30] });
    }
  }, [modo, raio, userPos, map]);

  useEffect(() => {
    if (!selecionado) return;
    const positions = areaParaPositions(selecionado.abrangencia);
    if (positions) {
      map.flyToBounds(L.polygon(positions).getBounds(), { padding: [40, 40], maxZoom: 8 });
    } else {
      map.flyTo(toLatLng(selecionado.origem.coordinates), Math.max(map.getZoom(), 11));
    }
  }, [selecionado, map]);

  useEffect(() => {
    if (!foco) return;
    if (foco.bbox) {
      const [sul, norte, oeste, leste] = foco.bbox;
      map.flyToBounds([[sul, oeste], [norte, leste]], { padding: [30, 30], maxZoom: 14 });
    } else {
      map.flyTo([foco.lat, foco.lng], 13);
    }
  }, [foco, map]);

  return null;
}

export default function MapView({
  userPos,
  itens,
  selecionado,
  onSelect,
  onBoundsChange,
  modo,
  raio,
  rascunho,
  onMapClick,
  onMoverOrigem,
  foco,
  podeEditar,
  onEditar,
  onExcluir,
  bloqueado,
}) {
  const vertices = rascunho?.vertices ?? [];

  return (
    <div className={`mapa-wrap${rascunho?.ferramenta ? " mirando" : ""}`}>
      <MapContainer
        center={CENTRO_PADRAO}
        zoom={4}
        minZoom={3}
        maxBounds={LIMITE_BRASIL}
        maxBoundsViscosity={1.0}
        className="map"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="tiles-escuros"
          maxZoom={19}
        />
        <ObservaArea onBoundsChange={onBoundsChange} />
        {rascunho && <CliqueNoMapa onMapClick={onMapClick} />}
        <Controlador
          userPos={userPos}
          modo={modo}
          raio={raio}
          selecionado={selecionado}
          foco={foco}
        />

        {userPos && (
          <CircleMarker
            center={[userPos.lat, userPos.lng]}
            radius={8}
            pathOptions={{ color: ROSA_CLARO, weight: 3, fillColor: LILAS, fillOpacity: 1 }}
          >
            <Popup>Você está aqui</Popup>
          </CircleMarker>
        )}

        {modo === "proximas" && userPos && (
          <Circle
            center={[userPos.lat, userPos.lng]}
            radius={raio}
            pathOptions={{ color: LILAS, weight: 1.5, fillColor: LILAS, fillOpacity: 0.1 }}
          />
        )}

        {selecionado?.abrangencia && (
          <Polygon
            positions={areaParaPositions(selecionado.abrangencia)}
            pathOptions={{ color: CORAL, weight: 2, fillColor: CORAL, fillOpacity: 0.2 }}
          />
        )}

        {itens.map((item) => {
          const sel = selecionado?.id === item.id;
          return (
            <Marker
              // Durante o cadastro os pins ficam sem clique, para não atrapalhar a marcação
              key={`${item.id}${rascunho ? "-edicao" : ""}`}
              interactive={!rascunho}
              position={toLatLng(item.origem.coordinates)}
              icon={sel ? ICONE_SEL : ICONE}
              zIndexOffset={sel ? 1000 : 0}
              eventHandlers={{ click: () => onSelect(item) }}
            >
              <Popup>
                <strong>{item.termo}</strong>
                <br />
                <small>{item.categoria}</small>
                <p style={{ margin: "6px 0" }}>{item.significado}</p>
                {item.imagem_url && <img className="foto" src={item.imagem_url} alt={item.termo} />}
                {item.estados?.length > 0 && (
                  <p style={{ margin: "6px 0", opacity: 0.8 }}>
                    <small>Usado em: {item.estados.join(", ")}</small>
                  </p>
                )}
                {item.exemplo_de_uso && <em>“{item.exemplo_de_uso}”</em>}
                {item.audio_url && (
                  <audio controls src={item.audio_url} style={{ width: "100%", marginTop: 6 }} />
                )}
                {podeEditar && (
                  <div className="popup-acoes">
                    <button type="button" className="btn mini secundario" onClick={() => onEditar(item)}>
                      Editar
                    </button>
                    <button type="button" className="btn mini perigo" onClick={() => onExcluir(item)}>
                      Excluir
                    </button>
                  </div>
                )}
              </Popup>
            </Marker>
          );
        })}

        {/* Rascunho do cadastro: ponto de origem e área desenhada */}
        {rascunho?.origem && (
          <Marker
            position={toLatLng(rascunho.origem)}
            icon={ICONE_RASCUNHO}
            draggable
            zIndexOffset={2000}
            eventHandlers={{
              dragend: (e) => {
                const { lat, lng } = e.target.getLatLng();
                onMoverOrigem([lng, lat]);
              },
            }}
          />
        )}
        {vertices.length >= 3 && (
          <Polygon
            positions={vertices.map(toLatLng)}
            interactive={false}
            pathOptions={{ color: LILAS, weight: 2, dashArray: "6 6", fillColor: LILAS, fillOpacity: 0.18 }}
          />
        )}
        {vertices.length === 2 && (
          <Polyline
            positions={vertices.map(toLatLng)}
            interactive={false}
            pathOptions={{ color: LILAS, weight: 2, dashArray: "6 6" }}
          />
        )}
        {vertices.map((v, i) => (
          <CircleMarker
            key={`v-${i}`}
            center={toLatLng(v)}
            radius={5}
            interactive={false}
            pathOptions={{ color: FUNDO, weight: 2, fillColor: LILAS, fillOpacity: 1 }}
          />
        ))}
      </MapContainer>
      {bloqueado && (
        <div className="mapa-bloqueado" role="status">
          <div>
            <strong>Mapa bloqueado</strong>
            <p>Entre com sua conta verificada para ver e explorar as expressões.</p>
          </div>
        </div>
      )}
    </div>
  );
}
