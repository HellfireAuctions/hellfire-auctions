// One button that adds a page of the app to the store's own menu, so nobody has to edit menus by hand.
import { menuWith, toMenuInput } from "./store-menu.js";

const FIELDS = "id title type url resourceId tags";
async function readMenus(admin) {
  const res = await admin.graphql(`#graphql
    query StoreMenus {
      menus(first: 25) { nodes { id handle title items { ${FIELDS} items { ${FIELDS} items { ${FIELDS} } } } } }
    }`);
  const body = await res.json();
  if (!body?.data?.menus) throw new Error((body?.errors || []).map((e) => e.message).join("; ") || "no menus in the answer");
  return body.data.menus.nodes;
}

// { found } or null when Shopify can't say (then no button is offered).
export async function findInMenus(admin, path) {
  try {
    return { found: (await readMenus(admin)).some((m) => menuWith(m.items, path)) };
  } catch (error) {
    console.error("[menu] could not be read:", error?.message || error);
    return null;
  }
}

export async function addToMainMenu(admin, { title, path }) {
  try {
    const menus = await readMenus(admin);
    const menu = menus.find((m) => m.handle === "main-menu") || menus[0];
    if (!menu) return { error: "Your store doesn't have a menu yet. Make one in Shopify under Content, Menus, then try again." };
    if (menuWith(menu.items, path)) return { message: "It's already in your store's menu." };
    // Shopify replaces the whole list, so every link already there is sent back as it is, with ours at the end.
    const res = await admin.graphql(`#graphql
      mutation AddToMenu($id: ID!, $title: String!, $handle: String, $items: [MenuItemUpdateInput!]!) {
        menuUpdate(id: $id, title: $title, handle: $handle, items: $items) { menu { id } userErrors { message } }
      }`, { variables: { id: menu.id, title: menu.title, handle: menu.handle, items: [...toMenuInput(menu.items), { title, type: "HTTP", url: path, items: [] }] } });
    const body = await res.json();
    const problems = [...(body?.errors || []), ...(body?.data?.menuUpdate?.userErrors || [])];
    if (problems.length || !body?.data?.menuUpdate?.menu) throw new Error(problems.map((e) => e.message).join("; ") || "no answer");
    return { message: `"${title}" is in your store's menu now (${menu.title}).` };
  } catch (error) {
    console.error("[menu] could not be changed:", error?.message || error);
    return { error: "Shopify couldn't change your menu. Nothing was changed. Please try again in a minute." };
  }
}
