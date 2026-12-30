import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const BUCKET = "imagens";
export const TIPOS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const url = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const chave = (process.env.SUPABASE_SECRET_KEY ?? "").trim();
if (!/^https?:\/\//.test(url) || !chave)
  throw new Error("Defina SUPABASE_URL (com https://) e SUPABASE_SECRET_KEY no backend/.env");

const bucket = createClient(url, chave, { auth: { persistSession: false } }).storage.from(BUCKET);
const prefixo = bucket.getPublicUrl("x").data.publicUrl.slice(0, -1);

export const imagemNossa = (endereco) => typeof endereco === "string" && endereco.startsWith(prefixo);

export async function salvarImagem(conteudo, tipo) {
  const nome = `${randomUUID()}.${TIPOS[tipo]}`;
  const { error } = await bucket.upload(nome, conteudo, { contentType: tipo });
  if (error) throw error;
  return bucket.getPublicUrl(nome).data.publicUrl;
}

export async function apagarImagem(endereco) {
  if (!imagemNossa(endereco)) return;
  const { error } = await bucket.remove([endereco.slice(prefixo.length)]);
  if (error) console.warn("Não foi possível apagar a imagem:", error.message);
}
