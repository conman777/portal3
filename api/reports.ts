import { BlobStore } from './_lib/blob-store.js'
import { handleReports } from './_lib/reports-handler.js'
import { firstQuery, wrap } from './_lib/vercel.js'

const store = new BlobStore()

// GET (list open) · POST (submit) · DELETE ?id=V-… (query-param fallback for dismiss)
export default wrap((req) => handleReports(req.method ?? 'GET', req.body, firstQuery(req.query.id), store))
