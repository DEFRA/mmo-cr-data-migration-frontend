import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi
} from 'vitest'
import * as cheerio from 'cheerio'
import { config } from '#/config/config.js'
import { createServer } from '#/server/server.js'

describe('migration proxy routes', () => {
  let server
  let originalBackendUrl

  beforeAll(async () => {
    originalBackendUrl = config.get('backendApiUrl')
    config.set('backendApiUrl', 'http://backend.example')
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
    config.set('backendApiUrl', originalBackendUrl)
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  async function getCrumbAndCookie() {
    const response = await server.inject({ method: 'GET', url: '/' })
    const $ = cheerio.load(response.payload)

    return {
      crumb: $('#migration-app').attr('data-crumb'),
      cookie: response.headers['set-cookie'].join('; ')
    }
  }

  test('renders external JavaScript without exposing the backend URL', async () => {
    const response = await server.inject({ method: 'GET', url: '/' })
    const $ = cheerio.load(response.payload)

    expect($('[onclick]')).toHaveLength(0)
    expect($('script[src*="application.js"]')).toHaveLength(1)
    expect(response.payload).not.toContain('backend.example')
  })

  test('forwards uploads server-to-server with the CSRF token removed', async () => {
    fetch.mockResolvedValue(
      new Response(JSON.stringify({ message: 'File uploaded successfully' }))
    )
    const { crumb, cookie } = await getCrumbAndCookie()

    const response = await server.inject({
      method: 'POST',
      url: '/upload',
      headers: { cookie },
      payload: { crumb, objectKey: 'records.json', input: [] }
    })

    expect(response.statusCode, response.payload).toBe(200)
    expect(JSON.parse(response.payload).message).toBe(
      'File uploaded successfully'
    )
    expect(fetch).toHaveBeenCalledWith(
      'http://backend.example/upload',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ objectKey: 'records.json', input: [] })
      })
    )
  })

  test('rejects attempts to replace the port lookup file', async () => {
    const { crumb, cookie } = await getCrumbAndCookie()

    const response = await server.inject({
      method: 'POST',
      url: '/upload',
      headers: { cookie },
      payload: { crumb, objectKey: 'P0DATA.JSON', input: [] }
    })

    expect(response.statusCode).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })

  test('preserves backend error messages for the client', async () => {
    fetch.mockResolvedValue(
      new Response(JSON.stringify({ message: 'Input file was not found' }), {
        status: 422
      })
    )
    const { crumb, cookie } = await getCrumbAndCookie()

    const response = await server.inject({
      method: 'POST',
      url: '/migration',
      headers: { cookie },
      payload: { crumb, file: 'missing.json' }
    })

    expect(response.statusCode, response.payload).toBe(422)
    expect(JSON.parse(response.payload).message).toBe(
      'Input file was not found'
    )
  })
})
