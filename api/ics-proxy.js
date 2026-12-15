import { allowedIcsHost, readTextWithLimit, setSecurityHeaders } from './_serverSecurity.js'

const MAX_REDIRECTS = 5
const FETCH_TIMEOUT_MS = 15000

function normalizeExternalIcalUrl(value) {
  let url = Array.isArray(value) ? value[0] : value
  if (!url || typeof url !== 'string') return ''

  url = url.trim()

  // req.query.url normalmente YA llega decodificado por Vercel/Node.
  // Volver a ejecutar decodeURIComponent() sobre una URL firmada puede
  // modificar parámetros %2B, %2F, %3D, etc. y provocar HTTP 403.
  if (!/^(https?|webcal):\/\//i.test(url)) {
    try {
      const decoded = decodeURIComponent(url)
      if (/^(https?|webcal):\/\//i.test(decoded)) url = decoded
    } catch (_) {}
  }

  if (url.startsWith('webcal://')) {
    url = `https://${url.slice('webcal://'.length)}`
  }

  return url
}

function parseAndValidateUrl(url) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    parsed = null
  }

  if (!parsed || !['https:', 'http:'].includes(parsed.protocol)) {
    const error = new Error('Missing or invalid url')
    error.statusCode = 400
    throw error
  }

  if (!allowedIcsHost(parsed.hostname)) {
    const error = new Error(
      `Dominio iCal no permitido: ${parsed.hostname}. Se permiten Airbnb regional, Estei/DigitalOcean Spaces, Booking, VRBO/HomeAway, Google Calendar o dominios configurados en ICAL_PROXY_ALLOWED_HOSTS.`
    )
    error.statusCode = 403
    throw error
  }

  return parsed
}

function requestProfiles() {
  return [
    {
      name: 'browser',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
        accept: 'text/calendar,text/plain;q=0.9,*/*;q=0.8',
        'accept-language': 'es-ES,es;q=0.9,en;q=0.8',
        'cache-control': 'no-cache',
        pragma: 'no-cache',
      },
    },
    {
      name: 'calendar',
      headers: {
        'user-agent': 'Alohandote-iCal/1.0',
        accept: 'text/calendar,application/calendar,text/plain;q=0.9,*/*;q=0.5',
        'cache-control': 'no-cache',
        pragma: 'no-cache',
      },
    },
    {
      name: 'minimal',
      headers: {
        accept: 'text/calendar,text/plain,*/*',
        'cache-control': 'no-cache',
        pragma: 'no-cache',
      },
    },
  ]
}

async function fetchWithValidatedRedirects(startUrl, headers, controller) {
  let currentUrl = startUrl

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const parsed = parseAndValidateUrl(currentUrl)

    const response = await fetch(parsed.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      cache: 'no-store',
      signal: controller.signal,
    })

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location')
      if (!location) {
        return { response, finalUrl: parsed.toString(), redirects: hop }
      }

      if (hop >= MAX_REDIRECTS) {
        const error = new Error('Demasiadas redirecciones leyendo el calendario iCal.')
        error.statusCode = 508
        throw error
      }

      currentUrl = new URL(location, parsed).toString()
      continue
    }

    return { response, finalUrl: parsed.toString(), redirects: hop }
  }

  const error = new Error('No se pudo resolver la URL iCal.')
  error.statusCode = 502
  throw error
}

async function fetchExternalCalendar(url, controller) {
  const attempts = []
  let lastResult = null

  for (const profile of requestProfiles()) {
    const result = await fetchWithValidatedRedirects(url, profile.headers, controller)
    const contentType = result.response.headers.get('content-type') || ''
    const server = result.response.headers.get('server') || ''

    attempts.push({
      profile: profile.name,
      status: result.response.status,
      finalUrl: result.finalUrl,
      contentType,
      server,
      redirects: result.redirects,
    })

    lastResult = { ...result, profile: profile.name, contentType, server, attempts }

    if (result.response.ok) return lastResult
    if (![401, 403, 406, 429].includes(result.response.status)) break
  }

  return lastResult
}

export default async function handler(req, res) {
  let timeout = null

  try {
    setSecurityHeaders(res)

    const url = normalizeExternalIcalUrl(req.query.url)
    if (!url) {
      res.status(400).send('Missing url')
      return
    }

    const parsed = parseAndValidateUrl(url)

    const controller = new AbortController()
    timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

    const result = await fetchExternalCalendar(parsed.toString(), controller)
    const response = result?.response

    if (!response) {
      res.status(502).send('No se pudo iniciar la lectura del calendario iCal.')
      return
    }

    res.setHeader('X-Ical-Request-Profile', result.profile || 'unknown')
    res.setHeader('X-Ical-Final-Host', new URL(result.finalUrl).hostname)
    res.setHeader('X-Ical-Redirects', String(result.redirects || 0))
    if (result.contentType) res.setHeader('X-Ical-Content-Type', result.contentType)

    if (!response.ok) {
      const finalHost = new URL(result.finalUrl).hostname
      const attemptSummary = (result.attempts || [])
        .map((item) => `${item.profile}:${item.status}`)
        .join(',')

      console.warn('ics-proxy remote error', {
        sourceHost: parsed.hostname,
        finalHost,
        status: response.status,
        profile: result.profile,
        redirects: result.redirects,
        contentType: result.contentType,
        server: result.server,
        attempts: result.attempts,
      })

      res
        .status(response.status)
        .send(
          `No se pudo leer el iCal. HTTP ${response.status}. ` +
          `Origen remoto: ${finalHost}. Intentos: ${attemptSummary || 'sin detalle'}.`
        )
      return
    }

    const text = await readTextWithLimit(response)

    if (!/^\s*BEGIN:VCALENDAR\s*$/im.test(text) || !/^\s*END:VCALENDAR\s*$/im.test(text) || !/END:VCALENDAR\s*$/i.test(text)) {
      console.warn('ics-proxy invalid calendar response', {
        sourceHost: parsed.hostname,
        finalUrl: result.finalUrl,
        status: response.status,
        contentType: result.contentType,
        profile: result.profile,
      })

      res
        .status(422)
        .send(
          `El enlace respondió HTTP 200 desde ${new URL(result.finalUrl).hostname}, ` +
          'pero no parece ser un calendario iCal válido.'
        )
      return
    }

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
    res.setHeader('Content-Disposition', 'inline; filename="external-calendar.ics"')
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
    res.setHeader('CDN-Cache-Control', 'no-store')
    res.setHeader('Vercel-CDN-Cache-Control', 'no-store')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')
    res.setHeader('X-Ical-Fetched-At', new Date().toISOString())
    res.setHeader('X-Ical-Body-Length', String(Buffer.byteLength(text, 'utf8')))
    const upstreamEtag = response.headers.get('etag')
    const upstreamModified = response.headers.get('last-modified')
    if (upstreamEtag) res.setHeader('X-Ical-Upstream-Etag', upstreamEtag)
    if (upstreamModified)
      res.setHeader('X-Ical-Upstream-Last-Modified', upstreamModified)
    res.status(200).send(text)
  } catch (err) {
    console.error('ics-proxy error:', err)

    const statusCode = Number(err?.statusCode) || 500
    const message =
      err?.name === 'AbortError'
        ? 'Tiempo agotado leyendo el calendario iCal.'
        : err?.message || 'Could not fetch iCal'

    res.status(statusCode).send(message)
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}
