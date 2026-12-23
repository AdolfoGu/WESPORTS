-- PostgreSQL 17. IDs hex de 24 caracteres: preservan las referencias históricas.
-- Ejecutar como propietario de esquema, nunca con la cuenta de la aplicación.
CREATE SCHEMA IF NOT EXISTS wesports;
SET search_path TO wesports, pg_catalog;
CREATE DOMAIN entity_id AS text CHECK (VALUE ~ '^[0-9a-f]{24}$');
CREATE TABLE users (
 id entity_id PRIMARY KEY, name text NOT NULL, puesto text NOT NULL,
 email text NOT NULL UNIQUE CHECK (email=lower(email)),
 password_hash text NOT NULL,
 role text NOT NULL DEFAULT 'consulta' CHECK (role IN ('admin','ventas','almacen','consulta'))
);
CREATE TABLE catalog (
 id entity_id PRIMARY KEY, title text NOT NULL UNIQUE, description text NOT NULL,
 filename text NOT NULL UNIQUE, path text NOT NULL, originalname text NOT NULL,
 mimetype text NOT NULL, size integer NOT NULL CHECK(size>=0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory (
 id entity_id PRIMARY KEY, codigo text NOT NULL UNIQUE, descripcion text NOT NULL,
 cantidad bigint NOT NULL CHECK(cantidad BETWEEN 0 AND 9007199254740991),
 stock_revision bigint NOT NULL DEFAULT 0 CHECK(stock_revision BETWEEN 0 AND 9007199254740991)
);
CREATE TABLE orders (
 id entity_id PRIMARY KEY, nombre text NOT NULL, cliente text NOT NULL,
 pedido text NOT NULL UNIQUE, fecha text NOT NULL, user_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 UNIQUE(id,user_id)
);
CREATE TABLE order_items (
 id entity_id PRIMARY KEY, modelo text NOT NULL, descripcion text NOT NULL,
 talla text NOT NULL, cantidad bigint NOT NULL CHECK(cantidad BETWEEN 1 AND 9007199254740991),
 user_id entity_id NOT NULL, order_id entity_id NOT NULL,
 FOREIGN KEY(order_id,user_id) REFERENCES orders(id,user_id) ON DELETE CASCADE
);
CREATE TABLE sales (
 id entity_id PRIMARY KEY, cantidad bigint NOT NULL CHECK(cantidad BETWEEN 1 AND 9007199254740991),
 modelo text NOT NULL, fecha text NOT NULL, user_id entity_id NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 inventory_id entity_id REFERENCES inventory(id) ON DELETE RESTRICT,
 status text NOT NULL CHECK(status IN ('confirmed','cancelled','legacy')),
 registered_at timestamptz, cancelled_at timestamptz,
 cancelled_by entity_id REFERENCES users(id) ON DELETE RESTRICT,
 CHECK((status='legacy' AND inventory_id IS NULL AND cancelled_at IS NULL AND cancelled_by IS NULL)
 OR (status='confirmed' AND inventory_id IS NOT NULL AND registered_at IS NOT NULL AND cancelled_at IS NULL AND cancelled_by IS NULL)
 OR (status='cancelled' AND inventory_id IS NOT NULL AND registered_at IS NOT NULL AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancelled_by=user_id))
);
CREATE INDEX orders_user_idx ON orders(user_id);
CREATE INDEX order_items_order_idx ON order_items(order_id,user_id);
CREATE INDEX sales_user_idx ON sales(user_id);
CREATE INDEX sales_inventory_idx ON sales(inventory_id);
CREATE TABLE schema_version(version integer PRIMARY KEY);
INSERT INTO schema_version VALUES(1);
