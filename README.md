# itue301-exam-D25CS123-A — SwiftParcel

SwiftParcel is a courier booking and tracking app built for ITUE301 Set A with React, Vite, Express, MongoDB, and Mongoose.

## Requirements

- Node.js 20 or later and npm
- MongoDB running locally, or a MongoDB Atlas connection string

## Configure and run

1. Copy `.env.example` to `backend/.env` and set `MONGO_URI`, a long random `JWT_SECRET`, and `PORT`.
2. Copy `frontend/.env.example` to `frontend/.env`. Change `VITE_API_URL` if the backend is not at `http://localhost:5000/api/v1`.
3. In `backend/`, run `npm install`, then `npm run seed` to create three sample hubs. Start the API with `npm start` (or `node server.js`).
4. In a second terminal, run `npm install` and `npm run dev` from `frontend/`; open the Vite URL printed in the terminal.

The backend listens on `PORT` (5000 by default). The Vite frontend uses `VITE_API_URL`. The committed example files are templates; keep real `.env` files untracked.

### MongoDB setup

Start MongoDB locally and use `mongodb://127.0.0.1:27017/swiftparcel`, or create an Atlas database and put its connection string in `backend/.env`. Run `npm run seed` after configuring the backend. The seed script upserts Ahmedabad Central and Vadodara Hub as operational, and Surat South as non-operational.

To create an agent, register a normal account, then promote that account in `mongosh`:

```javascript
use swiftparcel
db.customers.updateOne({ email: "agent@example.com" }, { $set: { role: "agent" } })
```

Sign in again to receive an agent token. Public registration always creates a customer account.

## API overview

| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Public |
| POST | `/api/v1/auth/login` | Public |
| GET | `/api/v1/hubs` | Public, cached |
| PATCH | `/api/v1/hubs/:id` | Agent |
| POST | `/api/v1/parcels` | Customer |
| GET | `/api/v1/parcels/my` | Customer |
| PATCH | `/api/v1/parcels/:id/cancel` | Owning customer |
| PATCH | `/api/v1/parcels/:id/status` | Agent |

Protected endpoints use a Bearer JWT. Customers can cancel only parcels they own and only while the parcel is booked. Agents move parcels forward one status at a time. Parcel charges are calculated on the server: `round((₹50 + ₹20 × weightKg) × (express ? 1.5 : 1))`.

## Richardson Maturity Model

The API reaches **Level 2**: it exposes resources through URIs, uses HTTP methods for actions, and returns meaningful status codes. It does not return hypermedia controls that guide the client through state transitions, so it does not reach Level 3.

## Performance evidence

### Lazy loading bundle comparison

Run `npm run build` from `frontend/` for each measurement. The baseline row is built with `AgentPanel` imported directly; the lazy row is the submitted `React.lazy` + `Suspense` implementation. Sizes are the raw entry JavaScript asset sizes from Vite output.

| Build | Main JS bundle | AgentPanel chunk |
| --- | ---: | ---: |
| Before lazy loading | 179.04 kB | Included in main bundle |
| After lazy loading | 179.57 kB | 0.62 kB |

The direct-import and lazy-load builds were both run with Vite 5.4.21. The main entry is 0.53 kB larger because this AgentPanel is a very small placeholder, while Vite emits its own `AgentPanel-*.js` chunk. The build output and a browser Network panel capture under Slow 3G should be included in the PDF report. The Network capture should show the AgentPanel chunk loading only when `/agent` is opened.

### Hub cache timings

`GET /api/v1/hubs` sets `X-Cache: MISS` on the database read and `X-Cache: HIT` on a cached response. The cache key is `hubs:all`, with a 60-second TTL; an agent hub update invalidates it.

| Request | 1 | 2 | 3 | Average |
| --- | ---: | ---: | ---: | ---: |
| MISS (ms) | 3.35 | 3.63 | 1.92 | 2.97 |
| HIT (ms) | 0.42 | 0.47 | 0.35 | 0.41 |

These are local `requestLogger` processing times from three cache-invalidated MISS requests and three following HIT requests; the `X-Cache` header was checked on each response. In this run the cache lowered average server processing time from 2.97 ms to 0.41 ms; Postman round-trip timings can vary with machine and network load. Include a Postman screenshot of the MISS and HIT headers in the PDF report.

### Background notification

Booking emits `parcel-booked` after saving the parcel. The listener simulates a two-second SMS delay asynchronously, so the HTTP 201 response and request log complete before `[NOTIFY] done` appears.

### Three-instance scaling analysis

With three backend instances, each process has its own node-cache, so a cache fill or invalidation on one instance does not update the other two. Replace it with Redis or another shared cache. The in-process EventEmitter reaches only the instance that accepted the request; replace it with a durable shared queue such as RabbitMQ or Kafka. Shared services keep the API instances stateless, so a load balancer can send each request to any instance.

## Report screenshots

Save the required screenshots in `D25CS123_SetA_Report.pdf`: parcel cards and filter, a successful parcel booking, a 400/409 response, the build and lazy-load Network evidence, cache headers, asynchronous notification logs, and the saved MongoDB parcel document. Do not include credentials or a real `.env` file in the public repository.
