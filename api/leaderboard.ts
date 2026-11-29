import { BlobStore } from './_lib/blob-store.js'
import { handleLeaderboard } from './_lib/leaderboard-handler.js'
import { wrap } from './_lib/vercel.js'

const store = new BlobStore()

export default wrap((req) => handleLeaderboard(req.method ?? 'GET', req.body, req.query, store))
