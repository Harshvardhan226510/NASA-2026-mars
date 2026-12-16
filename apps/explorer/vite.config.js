// The deployed routes are Vercel functions. Mount the same handlers for local development.
import { defineConfig } from 'vite'
import space from './api/space.mjs'
import world from './api/world.mjs'
import planet from './api/planet.mjs'
import tars from './api/tars.mjs'

export default defineConfig({
  plugins: [
    {
      name: 'explorer-local-api',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const url = new URL(req.url, 'http://localhost')
          const route =
            url.pathname === '/api/space'
              ? space
              : url.pathname === '/api/world'
                ? world
                : url.pathname === '/api/tars'
                  ? tars
                  : url.pathname === '/api/planet'
                    ? planet
                    : null
          if (!route) return next()
          try {
            req.query = Object.fromEntries(url.searchParams)
            if (req.method === 'POST') {
              let body = ''
              for await (const chunk of req) {
                body += chunk
                if (body.length > 4096) {
                  res.writeHead(413)
                  return res.end()
                }
              }
              try {
                req.body = JSON.parse(body)
              } catch {
                res.writeHead(400)
                return res.end()
              }
            }
            res.status = (status) => {
              res.statusCode = status
              return res
            }
            res.json = (data) => {
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify(data))
            }
            await route(req, res)
          } catch (error) {
            next(error)
          }
        })
      },
    },
  ],
})
