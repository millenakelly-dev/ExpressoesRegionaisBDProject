import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// Para validar o token basta o ID do projeto: não é preciso chave de serviço
const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) throw new Error("Defina FIREBASE_PROJECT_ID no arquivo backend/.env");

const auth = getAuth(initializeApp({ projectId }));

// Só deixa passar quem enviou um token válido e já verificou o e-mail.
// A mensagem muda conforme a rota (ler, criar, editar ou excluir).
const exigirComMensagem = (mensagemSemVerificacao) => async (req, res, next) => {
  const [tipo, token] = (req.headers.authorization ?? "").split(" ");
  if (tipo !== "Bearer" || !token) return res.status(401).json({ erro: "Faça login para continuar." });

  let usuario;
  try {
    usuario = await auth.verifyIdToken(token);
  } catch (e) {
    console.warn("Token recusado:", e.code ?? e.message);
    return res.status(401).json({ erro: "Sessão inválida ou expirada. Entre novamente." });
  }
  if (!usuario.email_verified) return res.status(403).json({ erro: mensagemSemVerificacao });
  next();
};

// Para criar, editar e excluir (e enviar imagens)
export const exigirVerificado = exigirComMensagem(
  "Verifique seu e-mail para criar, editar ou excluir."
);

// Para ver as expressões no mapa, buscar e consultar
export const exigirLogin = exigirComMensagem("Verifique seu e-mail para ver as expressões.");
