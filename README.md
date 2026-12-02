# Amdavad Eats

A focused AI restaurant suggestion chatbot for Ahmedabad. The browser sends a message to a small Node.js/Express backend; the backend sends it to Gemini along with a curated restaurant catalogue. Gemini returns restaurant IDs and a short explanation. The server validates those IDs against the catalogue before returning restaurant cards to the page.

## What it can do

- Understand a natural-language request about cuisine, area, budget, group, or vegetarian preference.
- Suggest up to three restaurants from the local catalogue only.
- Show approximate cost-for-two figures where a listing provided one.
- Link to restaurant or listing pages so people can verify details.
- Keep the Gemini key on the server in `.env`, outside the browser code.

## Run it locally

1. Install Node.js 20 or newer.
2. Open this folder in VS Code.
3. In the terminal, run `npm install`.
4. Copy `.env.example` to a new file named `.env`.
5. Put your new Gemini key in `.env` as `GEMINI_API_KEY=your_key_here`. Never paste the key into `public/` files or commit `.env`.
6. Run `npm run dev`.
7. Open `http://localhost:3000` in your browser.

The `.env.example` file is only a template; it does not contain a working key. The chatbot returns a clear setup message until a real key is added.

## Catalogue and accuracy

The initial catalogue is intentionally small and editable in `data/restaurants.json`. Approximate costs are snapshots from restaurant or listing pages and can change. The chatbot does not check live opening hours, table availability, or current menus, and it does not make bookings.

## Deploying

This is a Node.js web service. On Render, create a Web Service for this project, set the build command to `npm install`, the start command to `npm start`, and add `GEMINI_API_KEY` and (optionally) `GEMINI_MODEL` under the service's Environment settings. Keep the key in Render's environment settings, never in the Git repository.

## Data references

- Swati Snacks, Law Garden: https://www.swatisnacks.com/restaurants/ahmedabad/law-garden
- Vishalla: https://www.vishalla.com/
- Gordhan Thal listing: https://www.district.in/dining/ahmedabad/gordhan-thaal-satellite
- Dinng: https://dinng.in/
- Navrang Restaurant: https://www.navrangrestaurant.com/
- Girni Mehak Kathiyawadi: https://www.girnimehakkathiywadi.in/

Third-party cost listings are linked in the restaurant data file. Always recheck costs and venue details before visiting.
