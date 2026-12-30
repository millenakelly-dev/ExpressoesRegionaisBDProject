import { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { auth } from "../firebase.js";

const MENSAGENS = {
  "auth/invalid-email": "E-mail inválido.",
  "auth/missing-password": "Informe a senha.",
  "auth/invalid-credential": "E-mail ou senha incorretos.",
  "auth/email-already-in-use": "Já existe uma conta com esse e-mail.",
  "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
  "auth/password-does-not-meet-requirements": "A senha não atende aos requisitos.",
  "auth/too-many-requests": "Muitas tentativas. Espere um pouco e tente de novo.",
  "auth/network-request-failed": "Sem conexão com o servidor de login.",
};
const traduzir = (e) => MENSAGENS[e.code] ?? "Não foi possível concluir. Tente de novo.";

const TITULOS = { entrar: "Entrar", cadastrar: "Criar conta", senha: "Recuperar senha" };

function ModalConta({ onFechar, mostrar }) {
  const [modo, setModo] = useState("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const aoTeclar = (e) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const trocar = (novo) => {
    setModo(novo);
    setErro("");
  };

  async function enviar(e) {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      if (modo === "entrar") {
        await signInWithEmailAndPassword(auth, email.trim(), senha);
      } else if (modo === "cadastrar") {
        const { user } = await createUserWithEmailAndPassword(auth, email.trim(), senha);
        try {
          await sendEmailVerification(user);
          mostrar("sucesso", "Conta criada! Abra o link enviado para o seu e-mail.");
        } catch {
          mostrar("erro", "Conta criada, mas o e-mail não saiu. Use “Reenviar e-mail”.");
        }
      } else {
        await sendPasswordResetEmail(auth, email.trim());
        mostrar("sucesso", "Se houver uma conta, o link para trocar a senha foi enviado.");
      }
      onFechar();
    } catch (err) {
      setErro(traduzir(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form
        className="modal conta-form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="conta-titulo"
        onClick={(e) => e.stopPropagation()}
        onSubmit={enviar}
        noValidate
      >
        <h2 id="conta-titulo">{TITULOS[modo]}</h2>
        <label className="campo">
          <span>E-mail</span>
          <input
            type="email"
            className="entrada"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoFocus
          />
        </label>
        {modo !== "senha" && (
          <label className="campo">
            <span>Senha</span>
            <input
              type="password"
              className="entrada"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete={modo === "entrar" ? "current-password" : "new-password"}
            />
          </label>
        )}
        {erro && <p className="erro-campo">{erro}</p>}
        <div className="modal-acoes">
          <button type="button" className="btn secundario" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn primario" disabled={enviando}>
            {enviando ? "Aguarde…" : modo === "senha" ? "Enviar link" : TITULOS[modo]}
          </button>
        </div>
        <div className="conta-links">
          {modo !== "entrar" && (
            <button type="button" className="btn-link" onClick={() => trocar("entrar")}>
              Já tenho conta
            </button>
          )}
          {modo !== "cadastrar" && (
            <button type="button" className="btn-link" onClick={() => trocar("cadastrar")}>
              Criar conta
            </button>
          )}
          {modo !== "senha" && (
            <button type="button" className="btn-link" onClick={() => trocar("senha")}>
              Esqueci a senha
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

export default function Conta({ usuario, verificado, onAtualizar, mostrar }) {
  const [aberto, setAberto] = useState(false);

  if (!auth) return <p className="aviso">Login não configurado neste ambiente.</p>;

  if (!usuario)
    return (
      <>
        <button type="button" className="btn secundario cheio" onClick={() => setAberto(true)}>
          Entrar ou criar conta
        </button>
        {aberto && <ModalConta onFechar={() => setAberto(false)} mostrar={mostrar} />}
      </>
    );

  // Executa uma ação da conta e mostra o resultado
  const tentar = async (acao, sucesso) => {
    try {
      await acao();
      if (sucesso) mostrar("sucesso", sucesso);
    } catch (e) {
      mostrar("erro", traduzir(e));
    }
  };

  return (
    <div className="conta">
      <span className="conta-email">{usuario.email}</span>
      {!verificado && (
        <>
          <p className="aviso">Verifique seu e-mail para ver, criar, editar ou excluir expressões.</p>
          <div className="conta-links">
            <button
              type="button"
              className="btn mini primario"
              onClick={() =>
                tentar(async () => {
                  if (!(await onAtualizar()))
                    mostrar("erro", "O e-mail ainda não foi verificado.");
                })
              }
            >
              Já verifiquei
            </button>
            <button
              type="button"
              className="btn mini secundario"
              onClick={() => tentar(() => sendEmailVerification(usuario), "E-mail reenviado.")}
            >
              Reenviar e-mail
            </button>
          </div>
        </>
      )}
      <div className="conta-links">
        <button
          type="button"
          className="btn-link"
          onClick={() =>
            tentar(
              () => sendPasswordResetEmail(auth, usuario.email),
              "Enviamos um e-mail para trocar a senha."
            )
          }
        >
          Trocar senha
        </button>
        <button type="button" className="btn-link" onClick={() => tentar(() => signOut(auth))}>
          Sair
        </button>
      </div>
    </div>
  );
}
