BEGIN;

INSERT INTO products (name, category, price, rating, review_count)
SELECT seed.name, seed.category, seed.price, seed.rating, seed.review_count
FROM (
    VALUES
        ('Premium Wireless Headphones', 'Electronics', 4999.00, 4.80, 1284),
        ('Smart Fitness Watch', 'Wearables', 3499.00, 4.70, 986),
        ('Mechanical Gaming Keyboard', 'Gaming', 2799.00, 4.60, 742),
        ('USB-C Fast Charging Hub', 'Accessories', 1499.00, 4.50, 524),
        ('4K Ultra HD Monitor', 'Electronics', 24999.00, 4.80, 634),
        ('Wireless Gaming Mouse', 'Gaming', 2299.00, 4.60, 821),
        ('Portable Bluetooth Speaker', 'Audio', 2999.00, 4.50, 418),
        ('Premium Laptop Stand', 'Accessories', 1899.00, 4.70, 392)
) AS seed(name, category, price, rating, review_count)
WHERE NOT EXISTS (
    SELECT 1
    FROM products AS existing
    WHERE existing.name = seed.name
);

COMMIT;
