# Heart Hotel

A page where teachers build their own Heart Hotel, Heart Boat or Heart Flight from the "Love Is a Human Thing" training. Each level (floor, deck or row) is a kind of closeness and each room, cabin or seat is a person. Link straight to one picture with #hotel, #boat or #plane. Every question has 10 starter choices and a box to type your own. Labelled parts of each picture can be tapped to see what they stand for: the luggage cart on the hotel; the wind, anchor, crew, captain, safety raft and rough water on the boat; passport control, security, return ticket, bumpy air, crew, oxygen masks and more on the plane. The "Make it yours" chat changes the look, adds choices or adds new questions.

- `docs/index.html`: the whole page. Hotels are saved only in the visitor's own browser, and can be downloaded, opened again or printed.
- `chat/`: the "Make it yours" helper, a Cloudflare Worker that calls the Claude API. It stores nothing and only receives the request, the question names and the colours, never rooms or people. Until `CHAT_URL` in `docs/index.html` is set, the page uses a built-in helper that handles the common requests (looks, renaming, adding a choice or a question).

Try it locally: `python3 -m http.server 8790 --directory docs`

Chat helper: `cd chat && npm install && npm test`. To go live: `npx wrangler secret put ANTHROPIC_API_KEY`, then `npm run deploy`, then put the Worker address plus `/v1/customize` in `CHAT_URL`.

Live page: https://amberbellou.github.io/heart-hotel/ (GitHub Pages, from the `docs` folder on `master`; push to update).
