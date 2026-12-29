import assert from "node:assert/strict";
import { cartToken, cartsView, claimWaiting, forgetPerson, fromRows, mergeInto, onCart, onCheckout, onHello, onOrder, prune, statusOf, toRows } from "../app/live-carts-core.js";

const now = Date.parse("2026-12-29T19:00:00Z"), iso = (min) => new Date(now - min * 60000).toISOString();
const T = "made-up-cart-one", U = "made-up-cart-two";
const line = (title, price, quantity = 1, product_id = 11) => ({ product_id, title, price: String(price), quantity, line_price: String(price * quantity), variant_title: "Default Title" });
const cart = (token, min, items) => ({ id: token, token: token + "?key=abc", created_at: iso(min + 5), updated_at: iso(min), line_items: items });
const book = new Map(), waiting = new Map();

assert.equal(cartToken(T + "?key=1"), T);
assert.equal(cartToken("<script>"), null);

// a cart fills, changes, and goes away when emptied
assert.ok(onCart(book, cart(T, 3, [line("Dragon Soul Torch", 125), line("Zoa", 10.5, 2)]), now));
assert.equal(book.get(T).total, 14600);
assert.equal(book.get(T).items[0].v, "");
assert.equal(statusOf(book.get(T), now), "NOW");
assert.equal(onCart(book, cart(T, 9, [line("Old news", 1)]), now), false, "late notices don't overwrite newer ones");
assert.ok(onCart(book, cart(U, 40, [line("Hammer", 60)]), now));
assert.equal(statusOf(book.get(U), now), "WAITING");
assert.ok(onCart(book, cart(U, 39, []), now));
assert.ok(!book.has(U), "an emptied cart is gone, not abandoned");

// names: from a signed-in page (before or after the cart is known) and from checkout
onHello(book, U, "77", waiting);
onCart(book, cart(U, 2, [line("Hammer", 60)]), now);
assert.ok(claimWaiting(book, waiting));
assert.equal(book.get(U).who.id, "77");
assert.ok(onCheckout(book, { cart_token: T, updated_at: iso(1), email: "a@b.co", customer: { id: 5, first_name: "Amy", last_name: "Test" }, line_items: [line("Dragon Soul Torch", 125)] }, now));
assert.equal(statusOf(book.get(T), now), "CHECKOUT");
assert.deepEqual(book.get(T).who, { id: "5", name: "Amy Test", email: "a@b.co" });

// buying: the emptied cart that follows doesn't erase it
assert.ok(onOrder(book, { id: 900, name: "#1001", cart_token: T, created_at: iso(0.5), total_price: "150.00", customer: { id: 5 }, line_items: [line("Dragon Soul Torch", 125)] }, now));
onCart(book, cart(T, 0, []), now);
assert.equal(statusOf(book.get(T), now), "BOUGHT");
assert.equal(book.get(T).who.name, "Amy Test");
assert.ok(onOrder(book, { id: 901, name: "#1002", cart_token: null, created_at: iso(0), total_price: "60", customer: { id: 77 }, line_items: [line("Hammer", 60)] }, now), "matched by the signed-in shopper");
assert.equal(statusOf(book.get(U), now), "BOUGHT");
assert.equal(onOrder(book, { id: 902, cart_token: null, line_items: [line("x", 1)] }, now), false, "orders made by hand are not carts");

const view = cartsView(book, { now, dayStart: now - 3600_000, photos: new Map([["11", "https://cdn.test/p.jpg"]]) });
assert.deepEqual(view.counts, { now: 0, checkout: 0, bought: 2 });
assert.equal(view.rows[1].items[0].photo, "https://cdn.test/p.jpg");

// saving, two servers at once, erasing a person, and clearing out old carts
const again = fromRows(JSON.parse(JSON.stringify(toRows(book))));
assert.equal(again.size, 2);
again.get(U).at += 5; again.get(U).total = 1;
mergeInto(book, again); assert.equal(book.get(U).total, 1);
book.delete(U); mergeInto(book, again, new Set([U])); assert.ok(!book.has(U), "a cart dropped here doesn't come back");
assert.ok(forgetPerson(book, "gid://shopify/Customer/5")); assert.equal(book.get(T).who, undefined);
prune(book, now + 15 * 86_400_000); assert.equal(book.size, 0);
for (const bad of [null, {}, { token: 5 }, { token: T, line_items: "x" }]) assert.ok(!onCart(new Map(), bad, now));
console.log("live carts: all good");
