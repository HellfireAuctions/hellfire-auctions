// Plan definitions shared by the server and the admin pages (no server-only code here).
export const BILLING_NAMES = {
  BLAZE: "Hellfire Auctions Blaze",
  INFERNO: "Hellfire Auctions Inferno",
};

export const PLANS = {
  SPARK: {
    key: "SPARK",
    name: "Spark",
    price: 0,
    monthlyLimit: 10,
    emails: false,
    branding: true,
    hotBadge: false,
    insights: false,
    autoExtend: false,
    rewards: false, // the Rewards program comes with every paid plan
    giveaways: false, // the wheel and duck race giveaways
    wheel: false, // the first-order prize wheel
    carts: false, // Live Carts
    calendar: "SIMPLE", // what the calendar can do: see CALENDAR_LEVELS in calendar-core.js
  },
  BLAZE: {
    key: "BLAZE",
    name: "Blaze",
    price: 10,
    monthlyLimit: 90,
    emails: true,
    branding: false,
    hotBadge: false,
    insights: false,
    autoExtend: false,
    rewards: true,
    giveaways: false,
    wheel: false,
    carts: false,
    calendar: "FULL",
  },
  INFERNO: {
    key: "INFERNO",
    name: "Inferno",
    price: 25,
    monthlyLimit: Infinity,
    emails: true,
    branding: false,
    hotBadge: true,
    insights: true,
    autoExtend: true,
    rewards: true,
    giveaways: true,
    wheel: true,
    carts: true,
    calendar: "ALL",
  },
};

export const HOT_BID_THRESHOLD = 10;
export const TRIAL_DAYS = 7;
