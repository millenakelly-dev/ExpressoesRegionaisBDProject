import { useEffect } from "react";

export default function ModalConfirmar({
  titulo,
  texto,
  rotuloConfirmar = "Confirmar",
  onConfirmar,
  onCancelar,
  carregando,
}) {
  useEffect(() => {
    const aoTeclar = (e) => e.key === "Escape" && onCancelar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onCancelar]);

  return (
    <div className="modal-fundo" onClick={onCancelar}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="modal-titulo">{titulo}</h2>
        <p>{texto}</p>
        <div className="modal-acoes">
          <button type="button" className="btn secundario" onClick={onCancelar}>
            Cancelar
          </button>
          <button type="button" className="btn perigo" onClick={onConfirmar} disabled={carregando}>
            {carregando ? "Excluindo…" : rotuloConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
