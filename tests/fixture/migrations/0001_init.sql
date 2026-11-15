-- +goose Up
CREATE TABLE orders (
    id          UUID PRIMARY KEY,
    customer_id UUID NOT NULL,
    status      TEXT NOT NULL DEFAULT 'pending',
    total_cents BIGINT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_items (
    id       UUID PRIMARY KEY,
    order_id UUID NOT NULL REFERENCES orders (id),
    sku      TEXT NOT NULL,
    quantity INT NOT NULL
);

CREATE TABLE refunds (
    id         UUID PRIMARY KEY,
    order_id   UUID NOT NULL REFERENCES orders (id),
    amount_cents BIGINT NOT NULL
);

-- +goose Down
DROP TABLE refunds;
DROP TABLE order_items;
DROP TABLE orders;
