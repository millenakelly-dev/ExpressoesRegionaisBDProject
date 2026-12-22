export default function Toast({ toast, onFechar }) {
  if (!toast) return null;
  return (
    <div className={`toast ${toast.tipo}`} role="status" onClick={onFechar}>
      {toast.mensagem}
    </div>
  );
}
