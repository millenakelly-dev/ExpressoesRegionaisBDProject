import { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Circle,
  CircleMarker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";

const CENTRO_PADRAO = [-14.2, -51.9]; // Brasil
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

const ICONE = L.divIcon({
  className: "pin",
  html: pinHtml(CORAL),
  iconSize: [36, 36],
  iconAnchor: [18, 34],
  popupAnchor: [0, -30],
});

const ICONE_SEL = L.divIcon({
  className: "pin",
  html: pinHtml(ROSA_CLARO),
  iconSize: [46, 46],
  iconAnchor: [23, 43],
  popupAnchor: [0, -38],
});

// Avisa o App sempre que a área visível muda
function ObservaArea({ onBoundsChange }) {
  const map = useMap();
  useMapEvents({ moveend: () => onBoundsChange(map.getBounds()) });
  useEffect(() => {
    onBoundsChange(map.getBounds());
  }, [map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// Move o mapa conforme usuário, modo e seleção
function Controlador({ userPos, modo, raio, selecionado }) {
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
}) {
  return (
    <MapContainer center={CENTRO_PADRAO} zoom={4} className="map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        className="tiles-escuros"
        maxZoom={19}
      />
      <ObservaArea onBoundsChange={onBoundsChange} />
      <Controlador
        userPos={userPos}
        modo={modo}
        raio={raio}
        selecionado={selecionado}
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
            key={item.id}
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
              {item.estados?.length > 0 && (
                <p style={{ margin: "6px 0", opacity: 0.8 }}>
                  <small>Usado em: {item.estados.join(", ")}</small>
                </p>
              )}
              {item.exemplo_de_uso && <em>“{item.exemplo_de_uso}”</em>}
              {item.audio_url && (
                <audio controls src={item.audio_url} style={{ width: "100%", marginTop: 6 }} />
              )}
            </Popup>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
