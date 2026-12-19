import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { validSignature } from "../app/proxy-signature.js";

const secret = "s3cret";
const now = 1_700_000_000;
const sign = (message) => crypto.createHmac("sha256", secret).update(message).digest("hex");

test("a normal signed request is accepted", () => {
  const sig = sign(`shop=a.myshopify.com` + `timestamp=${now}`);
  assert.equal(validSignature(`shop=a.myshopify.com&timestamp=${now}&signature=${sig}`, secret, now), true);
});

test("a parameter name containing '=' is refused even when the signature matches", () => {
  // key "shop=a.myshopify.com" with an empty value builds the same message as key "shop" with value "a.myshopify.com"
  const sig = sign(`shop=a.myshopify.com` + `timestamp=${now}`);
  const forged = `${encodeURIComponent("shop=a.myshopify.com")}=&timestamp=${now}&signature=${sig}`;
  assert.equal(validSignature(forged, secret, now), false);
});

test("a wrong signature or old timestamp is still refused", () => {
  assert.equal(validSignature(`shop=a&timestamp=${now}&signature=00`, secret, now), false);
  const sig = sign(`shop=a` + `timestamp=${now - 500}`);
  assert.equal(validSignature(`shop=a&timestamp=${now - 500}&signature=${sig}`, secret, now), false);
});
