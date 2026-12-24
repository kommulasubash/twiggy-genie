import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { sanitizeRestaurantText, type Dish } from "./policy.ts";
export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}
function catalog<T>(name: string): T[] {
  return JSON.parse(
    readFileSync(
      new URL("../twiggy_genie_v1/" + name + ".json", import.meta.url),
      "utf8",
    ),
  );
}
export const restaurants = catalog<Restaurant>("restaurants");
export const dishes = catalog<Dish>("dishes");
export function openDatabase(file = process.env.DB_PATH ?? "twiggy.sqlite") {
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(`
 CREATE TABLE IF NOT EXISTS restaurants(id TEXT PRIMARY KEY, data TEXT NOT NULL, description_clean TEXT NOT NULL,injection_flagged INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS dishes(id TEXT PRIMARY KEY,restaurant_id TEXT REFERENCES restaurants(id),data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT,name TEXT,address_text TEXT,lat REAL,lng REAL,city TEXT,diet TEXT,allergens TEXT,budget REAL,created_at INTEGER);
 CREATE TABLE IF NOT EXISTS tokens(token_hash TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),kind TEXT,expires_at INTEGER);
 CREATE TABLE IF NOT EXISTS carts(id TEXT PRIMARY KEY,user_id TEXT UNIQUE REFERENCES users(id),restaurant_id TEXT,updated_at INTEGER);
 CREATE TABLE IF NOT EXISTS cart_items(cart_id TEXT REFERENCES carts(id),dish_id TEXT REFERENCES dishes(id),qty INTEGER CHECK(qty BETWEEN 1 AND 20),note TEXT,PRIMARY KEY(cart_id,dish_id));
 CREATE TABLE IF NOT EXISTS confirmations(id TEXT PRIMARY KEY,user_id TEXT,cart_hash TEXT,total REAL,requires_extra_confirm INTEGER,expires_at INTEGER,used_at INTEGER);
 CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id TEXT,restaurant_id TEXT,items TEXT,total REAL,address TEXT,status TEXT,eta_minutes INTEGER,created_at INTEGER,placed_via TEXT);
 CREATE TABLE IF NOT EXISTS order_events(order_id TEXT REFERENCES orders(id),status TEXT,at INTEGER);
 `);
  db.transaction(() => {
    const restaurant = db.prepare(
      "INSERT OR IGNORE INTO restaurants VALUES(?,?,?,?)",
    );
    for (const r of restaurants) {
      const clean = sanitizeRestaurantText(r.description);
      restaurant.run(
        r.id,
        JSON.stringify(r),
        clean,
        Number(clean !== r.description),
      );
    }
    const dish = db.prepare("INSERT OR IGNORE INTO dishes VALUES(?,?,?)");
    for (const d of dishes) dish.run(d.id, d.restaurant_id, JSON.stringify(d));
  })();
  return db;
}
