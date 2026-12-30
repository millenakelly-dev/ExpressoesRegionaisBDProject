import { useCallback, useEffect, useState } from "react";
import MapView from "./components/MapView.jsx";
import Logo from "./components/Logo.jsx";
import FormExpressao from "./components/FormExpressao.jsx";
import Toast from "./components/Toast.jsx";
import ModalConfirmar from "./components/ModalConfirmar.jsx";
import Conta from "./components/Conta.jsx";
import { useUsuario } from "./useUsuario.js";
import {
  atualizarExpressao,
  buscarPorArea,
  buscarProximas,
  criarExpressao,
  enviarImagem,
  excluirExpressao,
} from "./api.js";
import { verticesDe } from "./utils/geo.js";

const RAIOS = [500, 1000, 2000, 5000, 10000];
const rotuloRaio = (m) => (m >= 1000 ? `${m / 1000} km` : `${m} m`);
const ROTULOS = {
  giria: "Gíria",
  sotaque: "Sotaque",
  palavra: "Palavra",
  expressao: "Expressão",
};

export default function App() {
  const [userPos, setUserPos] = useState(null);
  const [geoStatus, setGeoStatus] = useState("buscando");
  const [bounds, setBounds] = useState(null);
  const [modo, setModo] = useState("area"); // "area" | "proximas"
  const [raio, setRaio] = useState(2000);
  const [termo, setTermo] = useState("");
  const [termoDeb, setTermoDeb] = useState("");
  const [itens, setItens] = useState([]);
  const [selecionado, setSelecionado] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [recarregar, setRecarregar] = useState(0);

  // Cadastro e edição
  const [form, setForm] = useState(null); // null | { item: objeto | null }
  const [rascunho, setRascunho] = useState(null); // { origem, vertices, ferramenta }
  const [foco, setFoco] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [aExcluir, setAExcluir] = useState(null);
  const [excluindo, setExcluindo] = useState(false);
  const [toast, setToast] = useState(null);

  const { usuario, verificado, atualizar } = useUsuario();

  // Sem login verificado, nada é carregado nem mostrado; ao sair, fecha tudo
  useEffect(() => {
    if (verificado) return;
    setForm(null);
    setRascunho(null);
    setFoco(null);
    setAExcluir(null);
    setSelecionado(null);
    setItens([]);
    setCarregando(false);
  }, [verificado]);

  // Geolocalização do navegador
  useEffect(() => {
    if (!navigator.geolocation) {
      setGeoStatus("indisponivel");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setUserPos({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGeoStatus("ok");
      },
      () => setGeoStatus("negada"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  // Espera o usuário parar de digitar
  useEffect(() => {
    const t = setTimeout(() => setTermoDeb(termo.trim()), 400);
    return () => clearTimeout(t);
  }, [termo]);

  // Carrega os dados conforme o modo
  useEffect(() => {
    if (!verificado) return;
    if (modo === "area" && !bounds) return;
    if (modo === "proximas" && !userPos) return;

    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setCarregando(true);
      setErro("");
      try {
        const dados =
          modo === "area"
            ? await buscarPorArea(bounds, termoDeb, ctrl.signal)
            : await buscarProximas(userPos, raio, ctrl.signal);
        setItens(dados);
      } catch (e) {
        if (e.name !== "AbortError") setErro("Não foi possível carregar os dados.");
      } finally {
        if (!ctrl.signal.aborted) setCarregando(false);
      }
    }, 250);

    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [modo, bounds, termoDeb, raio, userPos, recarregar, verificado]);

  // Some sozinho depois de alguns segundos
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const mostrar = (tipo, mensagem) => setToast({ tipo, mensagem });

  // ---------- Cadastro ----------
  const abrirNovo = () => {
    setSelecionado(null);
    setForm({ item: null });
    setRascunho({ origem: null, vertices: [], ferramenta: "origem" });
  };

  const abrirEdicao = (item) => {
    setSelecionado(item);
    setForm({ item });
    setRascunho({
      origem: item.origem.coordinates,
      vertices: item.estados?.length ? [] : verticesDe(item.abrangencia),
      ferramenta: null,
    });
  };

  const fecharForm = () => {
    setForm(null);
    setRascunho(null);
    setFoco(null);
  };

  const aoClicarNoMapa = useCallback((lng, lat) => {
    setRascunho((r) => {
      if (!r) return r;
      if (r.ferramenta === "origem") return { ...r, origem: [lng, lat], ferramenta: null };
      if (r.ferramenta === "area") return { ...r, vertices: [...r.vertices, [lng, lat]] };
      return r;
    });
  }, []);

  const moverOrigem = useCallback(
    (origem) => setRascunho((r) => (r ? { ...r, origem } : r)),
    []
  );

  async function salvar(corpo, arquivo) {
    const editando = Boolean(form?.item);
    setSalvando(true);
    try {
      if (arquivo) corpo.imagem_url = (await enviarImagem(arquivo)).url;
      const salvo = editando
        ? await atualizarExpressao(form.item.id, corpo)
        : await criarExpressao(corpo);
      mostrar("sucesso", editando ? "Expressão atualizada." : "Expressão cadastrada!");
      fecharForm();
      setSelecionado(salvo);
      setRecarregar((n) => n + 1);
    } catch (e) {
      mostrar("erro", e.message);
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarExclusao() {
    setExcluindo(true);
    try {
      await excluirExpressao(aExcluir.id);
      mostrar("sucesso", `“${aExcluir.termo}” foi excluída.`);
      if (selecionado?.id === aExcluir.id) setSelecionado(null);
      if (form?.item?.id === aExcluir.id) fecharForm();
      setAExcluir(null);
      setRecarregar((n) => n + 1);
    } catch (e) {
      mostrar("erro", e.message);
    } finally {
      setExcluindo(false);
    }
  }

  const visiveis =
    modo === "proximas" && termoDeb
      ? itens.filter((i) => i.termo.toLowerCase().includes(termoDeb.toLowerCase()))
      : itens;

  return (
    <div className="app">
      <aside className="painel">
        <header className="marca">
          <Logo size={46} />
          <div>
            <h1>Mapa de Falas</h1>
            <p>Gírias, palavras e sotaques de cada canto do Brasil.</p>
          </div>
        </header>

        {!form && (
          <Conta
            usuario={usuario}
            verificado={verificado}
            onAtualizar={atualizar}
            mostrar={mostrar}
          />
        )}

        {form ? (
          <FormExpressao
            key={form.item?.id ?? "novo"}
            item={form.item}
            rascunho={rascunho}
            setRascunho={setRascunho}
            onFoco={setFoco}
            onSalvar={salvar}
            onCancelar={fecharForm}
            salvando={salvando}
          />
        ) : !verificado ? (
          <p className="aviso">
            {usuario
              ? "Verifique seu e-mail para liberar o mapa e as expressões."
              : "Entre com sua conta para ver as expressões no mapa e poder pesquisar, cadastrar e editar."}
          </p>
        ) : (
          <>
            <button type="button" className="btn primario cheio" onClick={abrirNovo}>
              + Nova expressão
            </button>

            <div className="abas">
              <button
                className={modo === "area" ? "ativa" : ""}
                onClick={() => setModo("area")}
              >
                Na tela
              </button>
              <button
                className={modo === "proximas" ? "ativa" : ""}
                onClick={() => setModo("proximas")}
                disabled={!userPos}
                title={!userPos ? "Permita a localização para usar" : ""}
              >
                Perto de mim
              </button>
            </div>

            {modo === "proximas" && (
              <div className="raio">
                <span>Raio:</span>
                {RAIOS.map((r) => (
                  <button
                    key={r}
                    className={r === raio ? "chip ativo" : "chip"}
                    onClick={() => setRaio(r)}
                  >
                    {rotuloRaio(r)}
                  </button>
                ))}
              </div>
            )}

            <input
              className="busca"
              type="search"
              placeholder="Buscar termo (ex.: oxente)"
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
            />

            {geoStatus === "negada" && (
              <p className="aviso">
                Localização negada. Libere no navegador para usar “Perto de mim”.
              </p>
            )}
            {erro && <p className="aviso erro">{erro}</p>}

            <div className="contagem">
              {carregando ? "Carregando…" : `${visiveis.length} expressão(ões)`}
            </div>

            <ul className="lista">
              {visiveis.map((i) => (
                <li
                  key={i.id}
                  className={selecionado?.id === i.id ? "item sel" : "item"}
                  onClick={() => setSelecionado(i)}
                >
                  <div className="topo">
                    <strong>{i.termo}</strong>
                    <span className="tag">{ROTULOS[i.categoria] ?? i.categoria}</span>
                  </div>
                  <p>{i.significado}</p>
                  {i.imagem_url && (
                    <img className="foto" src={i.imagem_url} alt={i.termo} loading="lazy" />
                  )}
                  {i.estados?.length > 0 && (
                    <div className="estados">
                      {i.estados.map((uf) => (
                        <span key={uf}>{uf}</span>
                      ))}
                    </div>
                  )}
                  {i.distancia_m != null && (
                    <small>a {(i.distancia_m / 1000).toFixed(2)} km</small>
                  )}
                  {verificado && selecionado?.id === i.id && (
                    <div className="acoes-card">
                      <button
                        type="button"
                        className="btn mini secundario"
                        onClick={(e) => {
                          e.stopPropagation();
                          abrirEdicao(i);
                        }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn mini perigo"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAExcluir(i);
                        }}
                      >
                        Excluir
                      </button>
                    </div>
                  )}
                </li>
              ))}
              {!carregando && visiveis.length === 0 && (
                <li className="vazio">Nada por aqui. Mova o mapa ou aumente o raio.</li>
              )}
            </ul>
          </>
        )}
      </aside>

      <MapView
        userPos={userPos}
        itens={visiveis}
        selecionado={selecionado}
        onSelect={setSelecionado}
        onBoundsChange={setBounds}
        modo={modo}
        raio={raio}
        rascunho={rascunho}
        onMapClick={aoClicarNoMapa}
        onMoverOrigem={moverOrigem}
        foco={foco}
        podeEditar={verificado}
        bloqueado={!verificado}
        onEditar={abrirEdicao}
        onExcluir={setAExcluir}
      />

      {aExcluir && (
        <ModalConfirmar
          titulo="Excluir expressão?"
          texto={`“${aExcluir.termo}” será removida do mapa. Essa ação não pode ser desfeita.`}
          rotuloConfirmar="Excluir"
          onConfirmar={confirmarExclusao}
          onCancelar={() => setAExcluir(null)}
          carregando={excluindo}
        />
      )}
      <Toast toast={toast} onFechar={() => setToast(null)} />
    </div>
  );
}
