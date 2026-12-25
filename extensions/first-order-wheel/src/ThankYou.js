/* global shopify */
// Thank-you page: a customer's first order earned them a spin on the prize wheel. Shows nothing for repeat customers,
// and nothing at all in any store but the owner's. The wheel page itself checks the order, so this is only a link.
const SHOP = "onlyultrafrags.myshopify.com";

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

export default function extension() {
  const confirmation = shopify.orderConfirmation;
  let shown = false;
  const draw = () => {
    const order = confirmation?.value;
    if (shown || shopify.shop?.myshopifyDomain !== SHOP || !order?.isFirstOrder || !order.number) return;
    shown = true;
    const base = String(shopify.shop.storefrontUrl || `https://${SHOP}`).replace(/\/$/, "");
    document.body.append(
      el("s-section", { heading: "You earned a spin!" },
        el("s-stack", { gap: "base" },
          el("s-text", {}, "Your first order gets one turn on our prize wheel, and every spin wins. You could win a free frag, $5 credit or a Euphyllia. Spin now so a coral can ship with this order."),
          el("s-button", { variant: "primary", href: `${base}/apps/hellfire-auctions/spin?c=${encodeURIComponent(order.number)}`, target: "_blank" }, "Spin the wheel now"),
        ),
      ),
    );
  };
  draw();
  confirmation?.subscribe?.(draw);
}
