// The store's menu: is a page in it (submenus too), and the same list again in the shape Shopify takes.
export const menuWith = (items, path) => (Array.isArray(items) ? items : []).some((i) => String(i?.url || "").split(/[?#]/)[0].replace(/\/$/, "").endsWith(path) || menuWith(i?.items, path));

export const toMenuInput = (items) => (items || []).map((i) => ({
  id: i.id, title: i.title, type: i.type,
  ...(i.url ? { url: i.url } : {}), ...(i.resourceId ? { resourceId: i.resourceId } : {}), ...(i.tags?.length ? { tags: i.tags } : {}),
  items: toMenuInput(i.items),
}));
