import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase.js";

export function useUsuario() {
  const [usuario, setUsuario] = useState(null);
  const [verificado, setVerificado] = useState(false);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUsuario(u);
      setVerificado(Boolean(u?.emailVerified));
    });
  }, []);

  // Depois de clicar no link do e-mail: recarrega a conta e gera um token novo
  async function atualizar() {
    await usuario.reload();
    await usuario.getIdToken(true);
    setVerificado(usuario.emailVerified);
    return usuario.emailVerified;
  }

  return { usuario, verificado, atualizar };
}
