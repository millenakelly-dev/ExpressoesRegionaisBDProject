// Carrega os 27 estados e as expressões de exemplo no banco.
// Uso (dentro de backend/):  npm run seed
// Pode rodar mais de uma vez: estados e expressões com o mesmo termo são atualizados.
import "dotenv/config";
import fs from "node:fs";
import pg from "pg";

const ler = (nome) =>
  JSON.parse(fs.readFileSync(new URL(`../data/${nome}`, import.meta.url), "utf-8"));

const estados = ler("estados.geojson");
const expressoes = ler("expressoes.json");

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false },
});

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const f of estados.features) {
      const { sigla, nome, regiao } = f.properties;
      await client.query(
        `INSERT INTO estados (sigla, nome, regiao, geom)
         VALUES ($1, $2, $3, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)))
         ON CONFLICT (sigla) DO UPDATE
           SET nome = EXCLUDED.nome, regiao = EXCLUDED.regiao, geom = EXCLUDED.geom`,
        [sigla, nome, regiao, JSON.stringify(f.geometry)]
      );
    }
    console.log(`${estados.features.length} estados carregados`);

    for (const e of expressoes) {
      const origem = JSON.stringify({ type: "Point", coordinates: [e.lng, e.lat] });
      const existente = await client.query(
        "SELECT id FROM expressoes WHERE lower(termo) = lower($1)",
        [e.termo]
      );

      let id;
      if (existente.rows.length) {
        id = existente.rows[0].id;
        await client.query(
          `UPDATE expressoes
              SET significado = $2, exemplo_de_uso = $3, categoria = $4,
                  origem = ST_SetSRID(ST_GeomFromGeoJSON($5), 4326),
                  autor = COALESCE(autor, 'Equipe do projeto')
            WHERE id = $1`,
          [id, e.significado, e.exemplo_de_uso, e.categoria, origem]
        );
      } else {
        const r = await client.query(
          `INSERT INTO expressoes
             (termo, significado, exemplo_de_uso, categoria, origem, autor)
           VALUES ($1, $2, $3, $4, ST_SetSRID(ST_GeomFromGeoJSON($5), 4326), 'Equipe do projeto')
           RETURNING id`,
          [e.termo, e.significado, e.exemplo_de_uso, e.categoria, origem]
        );
        id = r.rows[0].id;
      }

      await client.query("DELETE FROM expressao_estados WHERE expressao_id = $1", [id]);
      await client.query(
        "INSERT INTO expressao_estados (expressao_id, estado_sigla) SELECT $1, unnest($2::text[])",
        [id, e.estados]
      );
      // A abrangência é a união dos polígonos dos estados escolhidos
      await client.query(
        `UPDATE expressoes
            SET abrangencia = (SELECT ST_Multi(ST_Union(geom)) FROM estados WHERE sigla = ANY($2::text[]))
          WHERE id = $1`,
        [id, e.estados]
      );
    }
    console.log(`${expressoes.length} expressões carregadas`);

    await client.query("COMMIT");
  } catch (erro) {
    await client.query("ROLLBACK");
    console.error("Falha no seed, nada foi alterado:", erro.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
