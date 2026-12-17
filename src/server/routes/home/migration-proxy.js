import Joi from 'joi'
import { config } from '#/config/config.js'

const uploadPayload = Joi.object({
  objectKey: Joi.string()
    .trim()
    .max(255)
    .pattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)
    .custom((value, helpers) =>
      value.toLowerCase() === 'p0data.json'
        ? helpers.error('any.invalid')
        : value
    )
    .required(),
  input: Joi.alternatives().try(Joi.array(), Joi.object()).required()
})

const migrationPayload = Joi.object({
  file: Joi.string().trim().min(1).max(255).required()
})

async function forwardRequest(path, payload, request, h) {
  const backendApiUrl = config.get('backendApiUrl')
  if (!backendApiUrl) {
    return h
      .response({ message: 'Migration backend URL is not configured' })
      .code(503)
  }

  try {
    const response = await fetch(`${backendApiUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const text = await response.text()
    let responsePayload = {}

    if (text) {
      try {
        responsePayload = JSON.parse(text)
      } catch {
        responsePayload = { message: text }
      }
    }

    return h.response(responsePayload).code(response.status)
  } catch (error) {
    request.logger?.error(error, 'Migration backend request failed')
    return h
      .response({ message: 'Unable to reach the migration backend' })
      .code(502)
  }
}

export const migrationProxyRoutes = [
  {
    method: 'POST',
    path: '/upload',
    options: { validate: { payload: uploadPayload } },
    handler: (request, h) => {
      const { crumb, ...payload } = request.payload
      return forwardRequest('/upload', payload, request, h)
    }
  },
  {
    method: 'POST',
    path: '/migration',
    options: { validate: { payload: migrationPayload } },
    handler: (request, h) => {
      const { crumb, ...payload } = request.payload
      return forwardRequest('/migration', payload, request, h)
    }
  }
]
