// Carrega as expressões de exemplo no MongoDB.  Uso (dentro de backend/):  npm run seed
// Pode rodar mais de uma vez: expressões com o mesmo termo são atualizadas.
import fs from "node:fs";
import { client, conectar, expressoes } from "../src/db.js";
import { montarAbrangencia } from "../src/estados.js";
import { areaAprox } from "../src/geo.js";

const dados = JSON.parse(
  fs.readFileSync(new URL("../data/expressoes.json", import.meta.url), "utf-8")
);

try {
  await conectar();
  for (const e of dados) {
    const estados = [...e.estados].sort();
    const abrangencia = montarAbrangencia(estados);
    await expressoes.updateOne(
      { termo: e.termo },
      {
        $set: {
          significado: e.significado,
          exemplo_de_uso: e.exemplo_de_uso,
          categoria: e.categoria,
          origem: { type: "Point", coordinates: [e.lng, e.lat] },
          abrangencia,
          estados,
          area_m2: areaAprox(abrangencia),
        },
        $setOnInsert: { autor: "Equipe do projeto", audio_url: null, criado_em: new Date() },
      },
      { upsert: true }
    );
  }
  console.log(`${dados.length} expressões carregadas`);
} catch (erro) {
  console.error("Falha no seed:", erro.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
