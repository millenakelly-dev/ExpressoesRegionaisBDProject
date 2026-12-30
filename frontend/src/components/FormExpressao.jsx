import { useEffect, useRef, useState } from "react";
import { buscarLocal, listarEstados } from "../api.js";
import { CATEGORIAS, montarCorpo, validarFormulario } from "../utils/geo.js";

const REGIOES = ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"];

export default function FormExpressao({
  item,
  rascunho,
  setRascunho,
  onFoco,
  onSalvar,
  onCancelar,
  salvando,
}) {
  const editando = Boolean(item);

  const [termo, setTermo] = useState(item?.termo ?? "");
  const [significado, setSignificado] = useState(item?.significado ?? "");
  const [exemplo, setExemplo] = useState(item?.exemplo_de_uso ?? "");
  const [categoria, setCategoria] = useState(item?.categoria ?? "giria");
  const [autor, setAutor] = useState(item?.autor ?? "");
  const [modoArea, setModoArea] = useState(
    item ? (item.estados?.length ? "estados" : item.abrangencia ? "desenho" : "sem") : "estados"
  );
  const [estadosSel, setEstadosSel] = useState(item?.estados ?? []);
  const [tentou, setTentou] = useState(false);

  const [imagemUrl, setImagemUrl] = useState(item?.imagem_url ?? null);
  const [arquivo, setArquivo] = useState(null);
  const [previa, setPrevia] = useState(null);
  const [erroImagem, setErroImagem] = useState("");

  // Prévia do arquivo escolhido
  useEffect(() => {
    if (!arquivo) return setPrevia(null);
    const endereco = URL.createObjectURL(arquivo);
    setPrevia(endereco);
    return () => URL.revokeObjectURL(endereco);
  }, [arquivo]);

  function escolherImagem(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size > 5 * 1024 * 1024)
      return setErroImagem("Use uma imagem JPG, PNG ou WebP de até 5 MB.");
    setErroImagem("");
    setArquivo(f);
  }

  const [listaEstados, setListaEstados] = useState([]);
  const [erroEstados, setErroEstados] = useState("");

  const [busca, setBusca] = useState("");
  const [sugestoes, setSugestoes] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [erroBusca, setErroBusca] = useState("");
  const pularBusca = useRef(false);

  const { origem, vertices, ferramenta } = rascunho;

  // Lista de estados para escolher a abrangência
  useEffect(() => {
    const ctrl = new AbortController();
    listarEstados(ctrl.signal)
      .then(setListaEstados)
      .catch((e) => e.name !== "AbortError" && setErroEstados("Não foi possível carregar os estados."));
    return () => ctrl.abort();
  }, []);

  // Busca de localidades (Nominatim) depois que a pessoa para de digitar
  useEffect(() => {
    if (pularBusca.current) {
      pularBusca.current = false;
      return;
    }
    const q = busca.trim();
    if (q.length < 3) {
      setSugestoes([]);
      setErroBusca("");
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBuscando(true);
      setErroBusca("");
      try {
        const achados = await buscarLocal(q, ctrl.signal);
        setSugestoes(achados);
        if (achados.length === 0) setErroBusca("Nenhum local encontrado.");
      } catch (e) {
        if (e.name !== "AbortError") setErroBusca(e.message);
      } finally {
        if (!ctrl.signal.aborted) setBuscando(false);
      }
    }, 800);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [busca]);

  function escolherSugestao(s) {
    pularBusca.current = true;
    setBusca(s.nome.split(",").slice(0, 2).join(",").trim());
    setSugestoes([]);
    onFoco({ lat: s.lat, lng: s.lng, bbox: s.bbox });
    setRascunho((r) => ({ ...r, origem: [s.lng, s.lat], ferramenta: null }));
  }

  function escolherModo(modo) {
    setModoArea(modo);
    setRascunho((r) => ({
      ...r,
      ferramenta: modo === "desenho" && r.vertices.length === 0 ? "area" : null,
    }));
  }

  const alternarEstado = (sigla) =>
    setEstadosSel((atual) =>
      atual.includes(sigla) ? atual.filter((s) => s !== sigla) : [...atual, sigla]
    );

  const campos = { termo, significado, exemplo, categoria, autor, origem, modoArea, estados: estadosSel, vertices };
  const erros = validarFormulario(campos);

  async function enviar(e) {
    e.preventDefault();
    setTentou(true);
    if (Object.keys(erros).length > 0) return;
    await onSalvar({ ...montarCorpo(campos), imagem_url: imagemUrl }, arquivo);
  }

  const erro = (chave) => tentou && erros[chave] && <p className="erro-campo">{erros[chave]}</p>;

  return (
    <form className="form" onSubmit={enviar} noValidate>
      <div className="form-topo">
        <h2>{editando ? "Editar expressão" : "Nova expressão"}</h2>
        <button type="button" className="btn-link" onClick={onCancelar}>
          Cancelar
        </button>
      </div>

      <section className="bloco">
        <h3>1. De onde vem?</h3>
        <label className="campo">
          <span>Buscar local</span>
          <input
            type="search"
            className="entrada"
            placeholder="Cidade, bairro ou endereço"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            autoComplete="off"
          />
        </label>
        {buscando && <p className="dica">Buscando…</p>}
        {erroBusca && <p className="dica">{erroBusca}</p>}
        {sugestoes.length > 0 && (
          <ul className="sugestoes">
            {sugestoes.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => escolherSugestao(s)}>
                  {s.nome}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="linha-origem">
          <button
            type="button"
            className={`btn secundario${ferramenta === "origem" ? " ativo" : ""}`}
            onClick={() =>
              setRascunho((r) => ({ ...r, ferramenta: r.ferramenta === "origem" ? null : "origem" }))
            }
          >
            {ferramenta === "origem" ? "Clique no mapa…" : origem ? "Mover o ponto" : "Marcar no mapa"}
          </button>
          <span className="dica">
            {origem
              ? `${origem[1].toFixed(4)}, ${origem[0].toFixed(4)}`
              : "Nenhum ponto marcado"}
          </span>
        </div>
        {erro("origem")}
        <p className="dica">Dá para arrastar o pino roxo no mapa para ajustar a posição.</p>
      </section>

      <section className="bloco">
        <h3>2. O que significa?</h3>
        <label className="campo">
          <span>Termo *</span>
          <input
            className="entrada"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            maxLength={80}
          />
          {erro("termo")}
        </label>
        <label className="campo">
          <span>Significado *</span>
          <textarea
            className="entrada"
            rows={3}
            value={significado}
            onChange={(e) => setSignificado(e.target.value)}
          />
          {erro("significado")}
        </label>
        <label className="campo">
          <span>Exemplo de uso</span>
          <input
            className="entrada"
            value={exemplo}
            onChange={(e) => setExemplo(e.target.value)}
            placeholder="Uma frase usando o termo"
          />
        </label>
        <div className="duas-colunas">
          <label className="campo">
            <span>Categoria</span>
            <select
              className="entrada"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
            >
              {CATEGORIAS.map((c) => (
                <option key={c.valor} value={c.valor}>
                  {c.rotulo}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Seu nome (opcional)</span>
            <input
              className="entrada"
              value={autor}
              onChange={(e) => setAutor(e.target.value)}
              maxLength={60}
            />
          </label>
        </div>
        <label className="campo">
          <span>Imagem (opcional)</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={escolherImagem} />
          {erroImagem && <p className="erro-campo">{erroImagem}</p>}
        </label>
        {(previa || imagemUrl) && (
          <>
            <img className="foto" src={previa || imagemUrl} alt="Prévia da imagem" />
            <button
              type="button"
              className="btn-link"
              onClick={() => {
                setArquivo(null);
                setImagemUrl(null);
              }}
            >
              Remover imagem
            </button>
          </>
        )}
      </section>

      <section className="bloco">
        <h3>3. Onde se fala?</h3>
        <div className="abas pequenas" role="tablist">
          {[
            ["estados", "Estados"],
            ["desenho", "Desenhar"],
            ["sem", "Sem área"],
          ].map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={modoArea === valor}
              className={modoArea === valor ? "ativa" : ""}
              onClick={() => escolherModo(valor)}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {modoArea === "estados" && (
          <div className="estados-escolha">
            {erroEstados && <p className="erro-campo">{erroEstados}</p>}
            {REGIOES.map((regiao) => {
              const doGrupo = listaEstados.filter((e) => e.regiao === regiao);
              if (doGrupo.length === 0) return null;
              return (
                <div key={regiao} className="grupo-regiao">
                  <span className="rotulo-regiao">{regiao}</span>
                  <div className="chips-estados">
                    {doGrupo.map((e) => (
                      <button
                        key={e.sigla}
                        type="button"
                        title={e.nome}
                        className={estadosSel.includes(e.sigla) ? "chip-estado ativo" : "chip-estado"}
                        onClick={() => alternarEstado(e.sigla)}
                      >
                        {e.sigla}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            <p className="dica">
              {estadosSel.length === 0
                ? "A área será a união dos estados escolhidos."
                : `${estadosSel.length} estado(s): ${estadosSel.join(", ")}`}
            </p>
          </div>
        )}

        {modoArea === "desenho" && (
          <div className="desenho">
            <div className="linha-origem">
              <button
                type="button"
                className={`btn secundario${ferramenta === "area" ? " ativo" : ""}`}
                onClick={() =>
                  setRascunho((r) => ({ ...r, ferramenta: r.ferramenta === "area" ? null : "area" }))
                }
              >
                {ferramenta === "area" ? "Concluir desenho" : "Desenhar no mapa"}
              </button>
              <button
                type="button"
                className="btn secundario"
                disabled={vertices.length === 0}
                onClick={() => setRascunho((r) => ({ ...r, vertices: r.vertices.slice(0, -1) }))}
              >
                Desfazer ponto
              </button>
              <button
                type="button"
                className="btn secundario"
                disabled={vertices.length === 0}
                onClick={() => setRascunho((r) => ({ ...r, vertices: [], ferramenta: "area" }))}
              >
                Limpar
              </button>
            </div>
            <p className="dica">
              {ferramenta === "area"
                ? "Clique no mapa para marcar os cantos da área."
                : `${vertices.length} ponto(s) marcado(s).`}
            </p>
          </div>
        )}

        {modoArea === "sem" && (
          <p className="dica">A expressão aparece só como um ponto, sem área colorida.</p>
        )}
        {erro("area")}
      </section>

      <div className="form-rodape">
        <button type="button" className="btn secundario" onClick={onCancelar}>
          Cancelar
        </button>
        <button type="submit" className="btn primario" disabled={salvando}>
          {salvando ? "Salvando…" : editando ? "Salvar alterações" : "Cadastrar"}
        </button>
      </div>
    </form>
  );
}
