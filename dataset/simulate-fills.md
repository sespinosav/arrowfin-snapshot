# Simulating Live Fills

For the WebSocket portion of Task 2, you need a way to generate new fills coming in over time so the widget can update in real time.

You don't have to build anything fancy. Three options:

## Option 1 - Manual trigger

Add a POST endpoint to your backend like `POST /dev/fills` that accepts a fill body, persists it, recomputes the snapshot, and publishes to the WebSocket channel. You hit it from curl, Postman, or a button in the UI. Easiest path.

```bash
curl -X POST http://localhost:3000/dev/fills \
  -H "Content-Type: application/json" \
  -d '{"account_id":"ACC-1001","instrument_symbol":"ES","side":"BUY","quantity":1,"price":5840.00}'
```

## Option 2 - Replay script

Write a small Node script that reads `fills.csv`, sleeps a few seconds between rows, and POSTs each one to your backend. Lets you visually demo the widget updating.

## Option 3 - Random walk

A NestJS scheduled task / cron that picks a random open account and emits a small random fill every few seconds. Most realistic, slightly more work.

Pick whichever fits your time budget. Don't over-engineer this - it's scaffolding, not the deliverable.

## Important

When you publish over WebSocket, think about who's allowed to receive the message. A fill on `ACC-1001` shouldn't be visible to a client connected as `T-003` on a different broker. We care more that you thought about this than that you built a slick simulation.
