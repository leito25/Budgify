# Run Budgify

Start both servers to run the project locally. Always run them in the background.

## Steps

1. Start the frontend (Vite):

```bash
npm run dev 2>&1 &
```

Confirm it's listening at **http://localhost:5173**

2. Start the API (FastAPI/uvicorn):

```bash
npm run dev:api 2>&1 &
```

Confirm it's listening at **http://127.0.0.1:8765**

3. Report both URLs to the user once both servers are ready.

## Notes

- If a server is already running on the port, skip that step.
- The frontend connects to the API at port 8765 — both must be running for full functionality.
- To verify the app is working after the last merge, use the `ui-check` agent against http://localhost:5173.
