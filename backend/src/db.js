import "dotenv/config";
import { MongoClient } from "mongodb";

if (!process.env.MONGODB_URI) throw new Error("Defina MONGODB_URI no arquivo backend/.env");

export const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
export const expressoes = client.db(process.env.MONGODB_DB || "falas").collection("expressoes");

export async function conectar() {
  await client.connect();
  await expressoes.createIndex({ origem: "2dsphere" });
  await expressoes.createIndex({ abrangencia: "2dsphere" });
}
