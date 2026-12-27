PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,pass TEXT,diet TEXT NOT NULL CHECK(diet IN('veg','jain','eggetarian','nonveg')),allergens TEXT NOT NULL,city TEXT NOT NULL,budget INTEGER NOT NULL CHECK(budget>0),version INTEGER NOT NULL DEFAULT 1,pending TEXT);
CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users);
CREATE TABLE IF NOT EXISTS restaurants(id TEXT PRIMARY KEY,name TEXT,city TEXT,open INTEGER CHECK(open IN(0,1)),cuisine TEXT,rating REAL,lat REAL,lng REAL,price_band INTEGER,open_hours TEXT,description TEXT);
CREATE TABLE IF NOT EXISTS dishes(id TEXT PRIMARY KEY,restaurant_id TEXT NOT NULL REFERENCES restaurants,name TEXT,price INTEGER CHECK(price>=0),food TEXT,jain INTEGER,allergens TEXT,spicy INTEGER,prep INTEGER,rating REAL);
CREATE TABLE IF NOT EXISTS cart(user_id TEXT REFERENCES users,dish_id TEXT REFERENCES dishes,qty INTEGER CHECK(qty>0),PRIMARY KEY(user_id,dish_id));
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users,total INTEGER,items TEXT,status TEXT);
