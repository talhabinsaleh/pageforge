export const site = {
  name: "PageForge",
  by: "Talha Labs",
  byUrl: "https://talha-labs.pages.dev",
  productUrl: "https://talha-labs.pages.dev/products/pageforge",
  url: "https://pageforge-atx.pages.dev",
  email: "talhabinsalehasif32@gmail.com",
  whatsapp: "8801700547094",
  price: "$5 / month",
  trialDays: 7,
};
export const waMe = (text: string) => `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
