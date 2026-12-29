# vaishnavi-landing

Shopify theme for [Vaishnavi Estate](https://vaishnaviestate.com), a family coffee estate in Coorg, Karnataka, growing single-origin Robusta since 1928.

It is a custom Online Store 2.0 theme with no build step: Liquid, plain CSS and small custom elements. Every page is made of sections and blocks that can be added, moved and edited in Shopify's theme editor.

## Getting started

You need the [Shopify CLI](https://shopify.dev/docs/api/shopify-cli) and a staff account with the **Themes** permission on the store.

```powershell
git clone https://github.com/Pratik-on-Git/vaishnavi-landing.git
cd vaishnavi-landing
shopify theme dev --store vaishnavi-estate.myshopify.com
```

Open http://127.0.0.1:9292. The command uploads to a private development theme and reloads the page when a file is saved. The live theme is not touched. Products, menus, photos and articles come from the real store.

In the terminal, press `t` to open the local preview, `p` for the shareable preview and `e` for the theme editor.

| Command | What it does |
|---|---|
| `shopify theme dev` | Local preview with reloading |
| `shopify theme check` | Checks Liquid, JSON and translations |
| `shopify theme list` | Lists the store's themes and their ids |
| `shopify theme pull --theme <id> --only "templates/*.json" --only "config/*.json" --only "sections/*.json"` | Copies changes made in the theme editor into this folder. It overwrites local versions, so commit first |

The cart always looks empty at `127.0.0.1`. Test it on the shareable preview instead.

## Structure

| Folder | Contents |
|---|---|
| `sections/` | Page sections, plus the header and footer groups |
| `blocks/` | Reusable blocks: heading, text, button, image, video, group and more. Names starting with `_` belong to a specific parent |
| `snippets/` | Shared markup: product card, marquee, section heading, cart lines, filters |
| `templates/` | Which sections appear on each page |
| `assets/` | `critical.css`, `theme.js`, `motion.js`, Lenis smooth scrolling and the hero clips |
| `config/` | Theme settings and their saved values |
| `locales/` | Interface text |

### Homepage sections, in order

1. **Film hero**: a playlist of the store's own videos from Shopify Files, with large scrolling phrases. Each clip has a start, stop and crop setting
2. **Collection pills**: shortcuts with a video preview on hover
3. **Product tabs**: bestsellers, pure coffee, blends, vegan and gifts
4. **Pinned story reel**: estate philosophy. On computers the cards lock in place and move sideways as the page scrolls. Each card is a **Story card** block whose text shows on hover or tap, and which accepts any theme block inside it
5. **Brew picker**: "Whatever Floats Your Pot". One block per brew method, each with a list of coffees, one per roast. Visitors pick a brew, a roast and a size, and add to cart without leaving the page
6. **Promo tiles**: filter and espresso
7. **Product row**: blends
8. **Statement carousel**: about the estate
9. **Product table**: a price list
10. **Product spotlight**: brew of the month
11. **Product row**: gift sets
12. **Image with text**: brew guides
13. **Blog posts**: latest from the journal

The **wishlist** is part of the theme and needs no app. Visitors save coffees with the heart, and the list stays in their own browser. Turn it off in **Theme settings > Wishlist**.

The **25% off offer** opens as a popup on a visitor's first visit, then stays as a small tab. Its button applies the `GETME25` code automatically, and the discount appears in the cart from ₹1,000. It shows again if they clear their site data or you change the code. Edit or switch it off in the theme editor under **Footer > Offer popup and tab**.

Other sections, such as Split hero, Coffee finder and Quotes and photos rail, are not used by default but can be added in the theme editor.

## Design

- **Fonts:** Ovo for headings and Mulish for everything else, loaded from Google Fonts
- **Colours:** white, dark brown `#341706`, oxblood `#7B1526`, pale tint `#F4ECEE`, and amber `#FFCF71` on dark backgrounds
- **Shapes:** 12px corners on photos and cards, pill buttons, thin lines between cells

**Space between sections** is set once in **Theme settings > Layout**, separately for computers and phones. To change one section only, open it and use **Space above and below**.

Fonts, colours, corners, logo size, motion and the free shipping amount are in **Theme settings**. The menu, name and header height are in the **Header** section.

## Before publishing

- [x] Assign the `estate-story` template to **About us** and `estate-contact` to **Contact us** in Shopify admin.
- [ ] Confirm the hero clips in `assets/` are licensed for commercial use and for sharing in this repository.
- [x] Check the claims. Grinding and dispatch within 1 working day matches the store's shipping policy. The picker wage claim had no source and was removed.
- [x] Check that the `GETME25` offer code is active.
- [ ] Merge duplicate values in the `custom.grind_type` product metafield: use "Moka Pot", not "Mokapot", and "Whole Beans", not "Whole Bean".
- [x] Check the main pages in Firefox and WebKit (Safari's engine), and that cart, checkout and account sign-in open.
- [ ] By hand: place a paid order, send the contact and newsletter forms, sign in to an account, try the theme editor, and check Safari on an iPhone or Mac.

This repository is not connected to the live theme. Pushing here does not change the website.

## Contributing

Read [AGENTS.md](AGENTS.md) for conventions and known pitfalls. It is written for both people and AI coding tools. Run `shopify theme check` before committing; there should be no errors.

## Credits

Built from Shopify's [Skeleton Theme](https://github.com/Shopify/skeleton-theme). See [LICENSE.md](LICENSE.md) for its terms. Smooth scrolling uses [Lenis](https://github.com/darkroomengineering/lenis) (MIT).
