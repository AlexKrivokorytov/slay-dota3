import mongoose from 'mongoose';

type MongoCache = { connection: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const globalForMongo = globalThis as typeof globalThis & { mongoCache?: MongoCache };
const cache = (globalForMongo.mongoCache ??= { connection: null, promise: null });

export async function connectToDatabase() {
  if (cache.connection) return cache.connection;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is missing. Add your MongoDB Atlas connection string to .env.local.');

  cache.promise ??= mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).then(async (connection) => {
    await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
    return connection;
  });
  try {
    cache.connection = await cache.promise;
    return cache.connection;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}
