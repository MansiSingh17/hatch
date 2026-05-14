# Whiteboard

Real-time collaborative whiteboard. Shapes, multi-cursor presence, custom CRDT for conflict resolution.

## Stack

- **Frontend**: React + TypeScript + Vite + Tailwind, Canvas-based rendering
- **Backend**: Node + TypeScript + Fastify, native `ws` for WebSockets
- **Persistence**: Postgres (documents, users, ACL), Redis (presence, pub/sub)
- **Sync**: Custom shape CRDT (last-write-wins per field with hybrid logical clocks)
- **Infra**: AWS via Terraform (ECS Fargate + ALB + RDS + S3 + CloudFront)

## Local dev

```bash
npm install
docker compose up -d        # postgres + redis
npm run dev:server          # in one terminal
npm run dev:web             # in another
```

Server runs on :3001, web on :5173. WebSocket on the same server port at `/ws`.

## Deploying

See `infra/README.md`. Short version:

```bash
cd infra
terraform init
terraform apply             # spin up
terraform destroy           # tear down after demo
```

Frontend (S3 + CloudFront) is meant to stay always-on. Backend (ECS + RDS + ALB) is the destroy/recreate part.

## Project layout

```
apps/
  server/         Fastify API + WebSocket server
  web/            Vite + React frontend
packages/
  shared/         Types and wire protocol shared by client and server
infra/            Terraform for AWS
```

## Build order (suggested)

1. Shape CRDT (apps/server/src/crdt, apps/web/src/lib/crdt.ts)
2. WebSocket protocol and presence
3. Persistence (snapshots to Postgres)
4. Auth (sessions)
5. AWS deploy
6. Image uploads via S3 presigned URLs

## License

MIT
